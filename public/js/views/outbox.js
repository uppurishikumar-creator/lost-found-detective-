/** Notifications page: renders the simulated email/SMS outbox. */
import { $, el, stagger } from '../dom.js';
import { api } from '../api.js';

export async function loadOutbox() {
  const { notifications } = await api('/api/outbox');
  const notes = notifications.length
    ? notifications.map((n) =>
        el(
          'div',
          { class: 'note' },
          el('h2', { class: 'nt', text: n.subject }),
          el('p', { text: n.body }),
          el('p', {
            class: 'muted',
            text: `${n.channel} to ${n.toMasked} | ${new Date(n.at).toLocaleTimeString()}`
          })
        )
      )
    : [el('p', { class: 'muted', text: 'Nothing sent yet.' })];
  $('#outbox').replaceChildren(...notes);
  stagger(notes);
}
