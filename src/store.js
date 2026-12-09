'use strict';
/**
 * In-memory store (Cloud Run friendly, zero setup). The interface is small so
 * it can be swapped for Firestore without touching the agents.
 */
const crypto = require('node:crypto');

const MAX_ITEMS = Number(process.env.MAX_ITEMS || 5000);
const id = (p) => `${p}_${crypto.randomBytes(4).toString('hex')}`;

class Store {
  constructor() {
    this.reset();
  }

  reset() {
    this.items = new Map(); // id -> report (lost or found)
    this.cases = new Map(); // id -> match case
    this.outbox = []; // simulated notifications
    this.traces = new Map(); // caseId|itemId -> agent steps
  }

  /** Plain-JSON snapshot for shared storage. Photos are dropped to keep it small. */
  snapshot() {
    const items = [...this.items.entries()].map(([k, v]) => [k, { ...v, image: null }]);
    return {
      items,
      cases: [...this.cases.entries()],
      outbox: this.outbox,
      traces: [...this.traces.entries()]
    };
  }

  restore(data) {
    this.items = new Map(data.items);
    this.cases = new Map(data.cases);
    this.outbox = data.outbox;
    this.traces = new Map(data.traces);
  }

  addItem(item) {
    if (this.items.size >= MAX_ITEMS) {
      const e = new Error('The demo is at capacity. Please try again later.');
      e.status = 503;
      throw e;
    }
    const rec = {
      id: id(item.kind === 'lost' ? 'L' : 'F'),
      createdAt: new Date().toISOString(),
      status: 'open',
      ...item
    };
    this.items.set(rec.id, rec);
    return rec;
  }
  getItem(i) {
    return this.items.get(i) || null;
  }
  listItems(kind, status = 'open') {
    return [...this.items.values()].filter((x) => x.kind === kind && (!status || x.status === status));
  }

  addCase(c) {
    const rec = {
      id: id('C'),
      createdAt: new Date().toISOString(),
      status: 'pending_verification',
      attempts: 0,
      ...c
    };
    this.cases.set(rec.id, rec);
    return rec;
  }
  getCase(i) {
    return this.cases.get(i) || null;
  }
  listCases() {
    return [...this.cases.values()].sort((a, b) => b.score - a.score);
  }
  caseExists(lostId, foundId) {
    return [...this.cases.values()].some((c) => c.lostId === lostId && c.foundId === foundId);
  }

  notify(n) {
    const rec = { id: id('N'), at: new Date().toISOString(), ...n };
    this.outbox.unshift(rec);
    this.outbox = this.outbox.slice(0, 200);
    return rec;
  }

  trace(key, step) {
    const arr = this.traces.get(key) || [];
    arr.push({ at: new Date().toISOString(), ...step });
    this.traces.set(key, arr);
  }
  getTrace(key) {
    return this.traces.get(key) || [];
  }

  stats() {
    const cases = [...this.cases.values()];
    return {
      lostOpen: this.listItems('lost').length,
      foundOpen: this.listItems('found').length,
      cases: cases.length,
      recovered: cases.filter((c) => c.status === 'recovered_pending_pickup' || c.status === 'closed').length,
      notifications: this.outbox.length
    };
  }
}

/** Demo data so judges see a working system immediately (timestamps are relative to "now"). */
function seedReports(now = Date.now()) {
  const h = (hrs) => new Date(now - hrs * 3600 * 1000).toISOString();
  const base = (o) => ({ contactName: 'Demo', image: null, injectionFlag: false, ...o });
  const lost = [
    base({
      kind: 'lost',
      title: 'Black Dell laptop bag',
      description:
        'Black Dell laptop backpack with a red keychain and a sticker of a mountain on the front pocket. Contains a laptop and charger.',
      location: { name: 'Central Library', lat: 17.4, lng: 78.48 },
      when: h(30),
      contactName: 'Ananya',
      contact: 'ananya@example.com'
    }),
    base({
      kind: 'lost',
      title: 'Student ID card',
      description: 'College student ID card in a blue lanyard, name Karthik, CSE department.',
      location: { name: 'Canteen', lat: 17.401, lng: 78.479 },
      when: h(20),
      contactName: 'Karthik',
      contact: 'karthik@example.com'
    })
  ];
  const found = [
    base({
      kind: 'found',
      title: 'Black backpack',
      description:
        'Found a black backpack with a red keychain near the reading hall. Has a small mountain sticker.',
      location: { name: 'Central Library', lat: 17.4002, lng: 78.4801 },
      when: h(26),
      contactName: 'Library Desk',
      contact: 'desk@example.com',
      secretDetail:
        'Inside the front pocket there is a yellow sticky note with the text "Lab 4 viva - Friday" and a Dell 65W charger.',
      handoverPoint: 'Library help desk'
    }),
    base({
      kind: 'found',
      title: 'Wallet',
      description: 'Brown leather wallet found on a bench near the ground.',
      location: { name: 'Sports Ground', lat: 17.405, lng: 78.47 },
      when: h(5),
      contactName: 'Coach',
      contact: 'coach@example.com',
      secretDetail: 'Contains a 500 rupee note and a metro card ending 4821.',
      handoverPoint: 'Security desk'
    })
  ];
  return { found, lost }; // submitted through the Orchestrator so they get fingerprints + matches
}

module.exports = { Store, seedReports };
