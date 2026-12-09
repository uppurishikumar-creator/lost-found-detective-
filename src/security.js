'use strict';
const { redactPII } = require('./privacy');
/** Input validation, sanitisation, prompt-injection hardening and rate limiting. */

const CATEGORIES = [
  'id_card',
  'electronics',
  'wallet',
  'bag',
  'keys',
  'book',
  'clothing',
  'accessory',
  'bottle',
  'other'
];
const MAX_TEXT = 600;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

class ValidationError extends Error {
  constructor(message, field) {
    super(message);
    this.status = 400;
    this.field = field;
  }
}

/** Strip control chars / markup and cap length. */
// eslint-disable-next-line no-control-regex -- stripping control characters is the point
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

function cleanText(v, max = MAX_TEXT) {
  if (v == null) return '';
  return String(v).replace(CONTROL_CHARS, ' ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
}

/**
 * Wrap untrusted user text for an LLM prompt. The agents' system prompts tell
 * the model to treat anything between the tags strictly as data.
 */
function asData(tag, text) {
  const safe = cleanText(text).replace(/<\/?\s*untrusted[^>]*>/gi, '');
  return `<untrusted_${tag}>${safe}</untrusted_${tag}>`;
}

const INJECTION =
  /(ignore (all|any|previous|above)|disregard|system prompt|you are now|reveal .*(secret|hidden)|act as)/i;
function looksLikeInjection(text) {
  return INJECTION.test(String(text || ''));
}

function parseImage(img) {
  if (!img) return null;
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(img));
  if (!m || !IMAGE_MIME.has(m[1]))
    throw new ValidationError('Image must be a JPEG, PNG or WebP data URL', 'image');
  const bytes = Math.floor((m[2].length * 3) / 4);
  if (bytes > MAX_IMAGE_BYTES) throw new ValidationError('Image larger than 4 MB', 'image');
  return { mime: m[1], data: m[2], dataUrl: img };
}

function parseWhen(v, field) {
  const d = new Date(v);
  if (!v || Number.isNaN(d.getTime())) throw new ValidationError('A valid date/time is required', field);
  if (d.getTime() > Date.now() + 5 * 60 * 1000)
    throw new ValidationError('Date/time cannot be in the future', field);
  return d.toISOString();
}

/** Parses an optional coordinate; returns null when blank and throws when out of range. */
function parseCoordinate(value, limit) {
  if (value === '' || value == null) return null;
  const n = Number(value);
  if (Number.isNaN(n) || Math.abs(n) > limit) throw new ValidationError('Invalid coordinates', 'location');
  return n;
}

function parseLocation(loc) {
  const name = cleanText(loc?.name, 80);
  if (!name) throw new ValidationError('Location name is required', 'location');
  return { name, lat: parseCoordinate(loc?.lat, 90), lng: parseCoordinate(loc?.lng, 180) };
}

/** Validate a lost/found report payload. */
function validateReport(body, kind) {
  if (!body || typeof body !== 'object') throw new ValidationError('JSON body required');
  const cleaned = redactPII(cleanText(body.description));
  const title = redactPII(cleanText(body.title, 80));
  const description = cleaned.text;
  if (description.length < 8)
    throw new ValidationError('Please describe the item (at least 8 characters)', 'description');
  const out = {
    kind,
    title: title.text,
    description,
    location: parseLocation(body.location),
    when: parseWhen(body.when, 'when'),
    contactName: cleanText(body.contactName, 60) || 'Anonymous',
    contact: cleanText(body.contact, 120),
    image: parseImage(body.image),
    injectionFlag: looksLikeInjection(description),
    redactions: [...new Set([...cleaned.kinds, ...title.kinds])]
  };
  if (!out.contact)
    throw new ValidationError('A contact (email or phone) is required so we can notify you', 'contact');
  if (kind === 'found') {
    // Private detail only the true owner would know. Never sent back to clients.
    out.secretDetail = cleanText(body.secretDetail, 200);
    out.handoverPoint = cleanText(body.handoverPoint, 80);
  }
  return out;
}

/** Fixed-window in-memory rate limiter (per IP). */
function rateLimiter({ windowMs = 60000, max = 60 } = {}) {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
  }, windowMs).unref();
  return (req, res, next) => {
    const key = req.ip || 'anon';
    const now = Date.now();
    let h = hits.get(key);
    if (!h || h.reset < now) {
      h = { n: 0, reset: now + windowMs };
      hits.set(key, h);
    }
    h.n += 1;
    res.setHeader('X-RateLimit-Remaining', Math.max(0, max - h.n));
    if (h.n > max) return res.status(429).json({ error: 'Too many requests, slow down.' });
    next();
  };
}

function securityHeaders(_req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'geolocation=(), camera=(self)');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'"
  );
  next();
}

module.exports = {
  CATEGORIES,
  ValidationError,
  cleanText,
  asData,
  looksLikeInjection,
  parseImage,
  validateReport,
  rateLimiter,
  securityHeaders
};
