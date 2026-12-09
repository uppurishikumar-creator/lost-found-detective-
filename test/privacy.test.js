'use strict';
process.env.DISABLE_LLM = '1';
const test = require('node:test');
const assert = require('node:assert/strict');
const { redactPII } = require('../src/privacy');
const { validateReport } = require('../src/security');

test('redacts emails, phone numbers and card-like numbers', () => {
  const r = redactPII('Call me on +91 98765 43210 or mail a.b@example.com, card 4111 1111 1111 1111');
  assert.equal(r.text.includes('@'), false);
  assert.equal(/\d{5}/.test(r.text), false);
  assert.deepEqual(r.kinds.sort(), ['card', 'email', 'phone']);
});

test('leaves ordinary descriptions untouched', () => {
  const text = 'Black backpack with a 15 inch laptop and 2 keys';
  assert.deepEqual(redactPII(text), { text, kinds: [] });
});

test('validateReport redacts the description but keeps the contact field and secret detail', () => {
  const report = validateReport(
    {
      description: 'Blue wallet, reach me at me@example.com please',
      location: { name: 'Library' },
      when: new Date(Date.now() - 3600e3).toISOString(),
      contact: 'owner@example.com',
      secretDetail: 'photo of a cat',
      handoverPoint: 'Desk'
    },
    'found'
  );
  assert.equal(report.description.includes('me@example.com'), false);
  assert.deepEqual(report.redactions, ['email']);
  assert.equal(report.contact, 'owner@example.com');
  assert.equal(report.secretDetail, 'photo of a cat');
});
