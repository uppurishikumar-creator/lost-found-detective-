'use strict';
/**
 * Thin Gemini client (REST, no SDK) used by every agent.
 *  - JSON-mode responses, validated by the caller.
 *  - Hard timeout + one retry on transient errors.
 *  - Returns null when no API key / on failure so each agent can fall back to
 *    its deterministic heuristic. The system therefore never hard-fails.
 */

const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const ENDPOINT = (m) => `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`;
const TIMEOUT_MS = Number(process.env.LLM_TIMEOUT_MS || 20000);

function llmEnabled() {
  return Boolean(process.env.GEMINI_API_KEY) && process.env.DISABLE_LLM !== '1';
}

function parseJson(text) {
  if (typeof text !== 'string') return null;
  const cleaned = text
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const m = cleaned.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
    if (m) {
      try {
        return JSON.parse(m[0]);
      } catch {
        /* fallthrough */
      }
    }
    return null;
  }
}

/**
 * @param {object} o
 * @param {string} o.system   system instruction (agent persona + rules)
 * @param {string} o.prompt   user content (UNTRUSTED data is wrapped by caller)
 * @param {Array<{mime:string,data:string}>} [o.images] base64 images
 * @returns {Promise<object|null>} parsed JSON or null
 */
async function askJson({ system, prompt, images = [] }) {
  if (!llmEnabled()) return null;
  const body = buildBody(system, prompt, images);
  for (let attempt = 0; attempt < 2; attempt++) {
    const outcome = await callOnce(body);
    if (outcome.done) return outcome.value;
  }
  return null;
}

function buildBody(system, prompt, images) {
  const parts = [{ text: prompt }];
  for (const img of images) parts.push({ inline_data: { mime_type: img.mime, data: img.data } });
  return {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts }],
    generationConfig: { temperature: 0.2, responseMimeType: 'application/json', maxOutputTokens: 1024 }
  };
}

/** One HTTP attempt. `done: false` means a transient failure worth retrying. */
async function callOnce(body) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(ENDPOINT(MODEL), {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify(body),
      signal: ctrl.signal
    });
    if (res.status === 429 || res.status >= 500) {
      await new Promise((resolve) => setTimeout(resolve, 400));
      return { done: false };
    }
    if (!res.ok) return { done: true, value: null };
    const json = await res.json();
    const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
    return { done: true, value: parseJson(text) };
  } catch {
    return { done: false }; // timeout / network error: retry once
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { askJson, llmEnabled, parseJson, MODEL };
