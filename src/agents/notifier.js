'use strict';
/**
 * Agent 4 - NOTIFIER
 * Drafts and "sends" notifications into the outbox. A real deployment would plug an
 * email/SMS/FCM provider in `deliver()`; the demo records them so they can be inspected in the UI.
 * Contact details are never put in a message body: parties only learn each other's handoff point.
 */

const TEMPLATES = {
  possible_match: (d) => ({
    subject: `Possible match for your lost ${d.category.replace('_', ' ')}`,
    body: `Good news, ${d.name}! Our Detective found a ${(d.score * 100).toFixed(0)}% match for your lost item "${d.title}". To protect the owner, please answer ${d.questions} short ownership questions in the app (case ${d.caseId}).`
  }),
  finder_heads_up: (d) => ({
    subject: 'Someone may be the owner of the item you reported',
    body: `Hi ${d.name}, a lost report matches the item you found ("${d.title}"). We are verifying ownership; you do not need to do anything yet. Case ${d.caseId}.`
  }),
  verified: (d) => ({
    subject: 'Ownership verified - arrange pickup',
    body: `Hi ${d.name}, ownership is verified for case ${d.caseId}. Pickup point: ${d.handoverPoint}. Window: ${d.window}. Show handoff code ${d.code} to the desk.`
  }),
  verified_finder: (d) => ({
    subject: 'Owner verified - please hand the item to the pickup point',
    body: `Hi ${d.name}, the owner of "${d.title}" passed verification. Please leave the item at: ${d.handoverPoint} before ${d.window}. The owner will quote code ${d.code}.`
  }),
  failed_attempts: (d) => ({
    subject: 'Verification attempts exhausted',
    body: `Case ${d.caseId} was locked after ${d.attempts} unsuccessful ownership checks. Staff will review manually.`
  })
};

function send(store, type, to, data) {
  const t = TEMPLATES[type](data);
  return store.notify({
    type,
    to: to.contactName,
    channel: /@/.test(to.contact) ? 'email' : 'sms',
    toMasked: mask(to.contact),
    subject: t.subject,
    body: t.body,
    caseId: data.caseId
  });
}

function mask(c) {
  if (/@/.test(c)) {
    const [u, d] = c.split('@');
    return `${u.slice(0, 2)}***@${d}`;
  }
  return `${'*'.repeat(Math.max(0, c.length - 3))}${c.slice(-3)}`;
}

module.exports = { send, mask, TEMPLATES };
