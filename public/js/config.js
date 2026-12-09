/** Static configuration: known places (so the Matcher can use real distances) and demo data. */

const PLACES = {
  'central library': [17.4, 78.48],
  canteen: [17.401, 78.479],
  'sports ground': [17.405, 78.47],
  'main gate': [17.399, 78.481],
  'computer lab block': [17.402, 78.4805],
  auditorium: [17.4015, 78.4815]
};

/** Builds the API location object, adding coordinates when the place is known. */
export function locationOf(name) {
  const trimmed = String(name).trim();
  const [lat, lng] = PLACES[trimmed.toLowerCase()] || [null, null];
  return { name: trimmed, lat, lng };
}

export const DEMOS = {
  lost: {
    title: 'Grey Samsung phone',
    description:
      'Grey Samsung phone with a cracked corner and a blue transparent case with a cricket ball sticker.',
    location: 'Computer Lab Block',
    contactName: 'Ravi',
    contact: 'ravi@example.com'
  },
  found: {
    title: 'Samsung phone',
    description: 'Found a grey Samsung mobile phone with a blue case, corner is cracked.',
    secretDetail:
      'Lock screen wallpaper is a golden retriever puppy; a folded Rs 100 note is behind the case.',
    location: 'Computer Lab Block',
    contactName: 'Lab assistant',
    contact: 'lab@example.com',
    handoverPoint: 'Lab help desk'
  }
};

/** Answer text that satisfies every question of the demo case. */
export const DEMO_ANSWER =
  'golden retriever puppy wallpaper, folded Rs 100 note behind the blue case, grey Samsung, cracked corner, cricket ball sticker';
