'use strict';
/**
 * Agent 5 - RECOVERY COORDINATOR
 * Once ownership is verified: picks a safe public handover point, a pickup window and a
 * one-time handoff code, and closes the loop with both parties.
 */
const crypto = require('node:crypto');

function plan(found, now = new Date()) {
  const handoverPoint = found.handoverPoint || `Security / Lost & Found desk near ${found.location.name}`;
  const until = new Date(now.getTime() + 48 * 3600 * 1000);
  return {
    handoverPoint,
    window: `${now.toISOString().slice(0, 16).replace('T', ' ')} to ${until.toISOString().slice(0, 16).replace('T', ' ')} UTC`,
    code: String(crypto.randomInt(100000, 999999)),
    safetyNote:
      'Meet only at the staffed handover point. Carry a photo ID. Never share the code before arriving.'
  };
}

module.exports = { plan };
