'use strict';
/**
 * Orchestrator - the agentic workflow.
 *
 *   report -> Intake -> Matcher -> (per match) Verifier.generate -> Notifier
 *   claim  -> Verifier.grade -> pass: Coordinator -> Notifier(both)  | fail: retry / lock
 *
 * Every step is written to an audit trace so the decision path is fully explainable.
 */
const intake = require('./agents/intake');
const matcher = require('./agents/matcher');
const verifier = require('./agents/verifier');
const notifier = require('./agents/notifier');
const coordinator = require('./agents/coordinator');
const { llmEnabled } = require('./llm');

class Orchestrator {
  constructor(store) {
    this.store = store;
  }

  async submit(report) {
    const t0 = Date.now();
    const rec = this.store.addItem(report);
    const trace = (agent, summary, extra = {}) => this.store.trace(rec.id, { agent, summary, ...extra });

    if (rec.injectionFlag)
      trace('Guard', 'Report text looked like a prompt-injection attempt; treated strictly as data.');

    const { fingerprint, summary } = await intake.run(rec);
    rec.fingerprint = fingerprint;
    trace('Intake Agent', summary, { fingerprint });

    const opposite = this.store
      .listItems(rec.kind === 'lost' ? 'found' : 'lost')
      .filter((c) => c.fingerprint);
    const matches = await matcher.run(rec, opposite, { useLlm: llmEnabled() });
    trace(
      'Matcher Agent',
      `Compared against ${opposite.length} ${rec.kind === 'lost' ? 'found' : 'lost'} report(s); ${matches.length} above threshold ${matcher.THRESHOLD}.`,
      {
        top: matches.map((m) => ({
          lost: m.lost.id,
          found: m.found.id,
          score: Math.round(m.score * 100) / 100
        }))
      }
    );

    const cases = [];
    for (const m of matches) {
      if (this.store.caseExists(m.lost.id, m.found.id)) continue;
      const c = await this.openCase(m);
      trace('Notifier Agent', `Case ${c.id} opened; both parties notified.`);
      cases.push(c);
    }
    trace(
      'Orchestrator',
      `Done in ${Date.now() - t0} ms. LLM: ${llmEnabled() ? 'Gemini' : 'heuristic fallback'}.`
    );
    return { item: rec, cases };
  }

  /** Creates the case for one match, writes its audit trail and notifies both sides. */
  async openCase(m) {
    const { questions, source } = await verifier.generate(m.found);
    const c = this.store.addCase({
      lostId: m.lost.id,
      foundId: m.found.id,
      score: Math.round(m.score * 100) / 100,
      breakdown: m.breakdown,
      reasons: m.reasons,
      questions
    });
    this.store.trace(c.id, {
      at: new Date().toISOString(),
      agent: 'Matcher Agent',
      summary: `Case opened with score ${(c.score * 100).toFixed(0)}%`,
      reasons: m.reasons
    });
    this.store.trace(c.id, {
      agent: 'Verifier Agent',
      summary: `Prepared ${questions.length} ownership questions (${source}). Expected answers kept server-side.`
    });
    notifier.send(this.store, 'possible_match', m.lost, {
      name: m.lost.contactName,
      score: c.score,
      title: m.lost.title || 'your item',
      category: m.lost.fingerprint.category,
      questions: questions.length,
      caseId: c.id
    });
    notifier.send(this.store, 'finder_heads_up', m.found, {
      name: m.found.contactName,
      title: m.found.title || 'the item',
      caseId: c.id
    });
    this.store.trace(c.id, {
      agent: 'Notifier Agent',
      summary: 'Owner and finder notified (contact details withheld).'
    });
    return c;
  }

  /** Grades a claimant's answers and moves the case to pickup, back to open, or to locked. */
  async verify(caseId, answers) {
    const c = this.store.getCase(caseId);
    const blocked = this.verifyBlocker(c);
    if (blocked) return blocked;

    const found = this.store.getItem(c.foundId);
    const lost = this.store.getItem(c.lostId);
    c.attempts += 1;
    const g = await verifier.grade(c.questions, answers || {});
    this.store.trace(c.id, {
      agent: 'Verifier Agent',
      summary: `Attempt ${c.attempts}/${verifier.MAX_ATTEMPTS}: score ${(g.overall * 100).toFixed(0)}% (${g.source}) -> ${g.passed ? 'PASSED' : 'not passed'}`
    });

    if (g.passed) {
      const handoff = this.approve(c, lost, found);
      return { passed: true, score: g.overall, handoff };
    }
    if (c.attempts >= verifier.MAX_ATTEMPTS) this.lock(c, lost);
    return {
      passed: false,
      score: g.overall,
      attemptsLeft: Math.max(0, verifier.MAX_ATTEMPTS - c.attempts),
      locked: c.status === 'locked'
    };
  }

  /** Returns an HTTP-style error when a case cannot be verified right now, otherwise null. */
  verifyBlocker(c) {
    if (!c) return { error: 'Case not found', status: 404 };
    if (c.status === 'locked') return { error: 'Case is locked pending manual review', status: 423 };
    if (c.status !== 'pending_verification') return { error: `Case already ${c.status}`, status: 409 };
    return null;
  }

  /** Ownership proven: plan the handover and tell both sides. */
  approve(c, lost, found) {
    const handoff = coordinator.plan(found);
    c.status = 'recovered_pending_pickup';
    c.handoff = handoff;
    found.status = 'matched';
    lost.status = 'matched';
    const base = {
      caseId: c.id,
      handoverPoint: handoff.handoverPoint,
      window: handoff.window,
      code: handoff.code,
      title: found.title || 'item'
    };
    notifier.send(this.store, 'verified', lost, { ...base, name: lost.contactName });
    notifier.send(this.store, 'verified_finder', found, { ...base, name: found.contactName });
    this.store.trace(c.id, {
      agent: 'Recovery Coordinator',
      summary: `Handover at "${handoff.handoverPoint}", window ${handoff.window}. One-time code issued.`
    });
    return handoff;
  }

  /** Too many failed claims: freeze the case and escalate to staff. */
  lock(c, lost) {
    c.status = 'locked';
    notifier.send(this.store, 'failed_attempts', lost, {
      name: lost.contactName,
      caseId: c.id,
      attempts: c.attempts
    });
    this.store.trace(c.id, {
      agent: 'Orchestrator',
      summary: 'Case locked after maximum failed attempts; escalated to staff.'
    });
  }

  /** Public projection of a case: no secrets, no contacts, no expected answers. */
  publicCase(c) {
    const lost = this.store.getItem(c.lostId);
    const found = this.store.getItem(c.foundId);
    return {
      id: c.id,
      status: c.status,
      score: c.score,
      breakdown: c.breakdown,
      reasons: c.reasons,
      privacy: { redacted: redactedKinds(lost, found) },
      attemptsLeft: Math.max(0, verifier.MAX_ATTEMPTS - c.attempts),
      questions: c.questions.map(({ id, text }) => ({ id, text })),
      lost: lost && publicLost(lost),
      found: found && publicFound(found),
      handoff: c.status === 'recovered_pending_pickup' ? c.handoff : undefined
    };
  }
}

/** Kinds of personal data removed from either report of a case (never the data itself). */
function redactedKinds(...items) {
  return [...new Set(items.flatMap((item) => item?.redactions || []))];
}

const publicLost = (item) => ({
  id: item.id,
  title: item.title,
  location: item.location.name,
  when: item.when,
  category: item.fingerprint?.category
});

const publicFound = (item) => ({
  id: item.id,
  location: item.location.name,
  when: item.when,
  category: item.fingerprint?.category,
  hasPhoto: Boolean(item.image)
});

module.exports = { Orchestrator };
