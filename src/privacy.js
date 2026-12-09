'use strict';
/**
 * Privacy layer: removes personal identifiers that people paste into free-text descriptions
 * (emails, phone numbers, card-like numbers) BEFORE the text is stored, matched or shown.
 * Contact details belong in the dedicated contact field, which is always masked in public output.
 */

const RULES = [
  { kind: 'email', pattern: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, token: '[email removed]' },
  { kind: 'card', pattern: /\b(?:\d[ -]?){13,19}\b/g, token: '[number removed]' },
  { kind: 'phone', pattern: /(?<!\w)\+?\d[\d\s().-]{7,}\d(?!\w)/g, token: '[phone removed]' }
];

/** @returns {{ text: string, kinds: string[] }} the cleaned text and which kinds of data were removed */
function redactPII(input) {
  let text = String(input ?? '');
  const kinds = [];
  for (const { kind, pattern, token } of RULES) {
    text = text.replace(pattern, () => {
      if (!kinds.includes(kind)) kinds.push(kind);
      return token;
    });
  }
  return { text, kinds };
}

module.exports = { redactPII };
