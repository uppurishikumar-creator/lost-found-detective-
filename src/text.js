'use strict';
/** Shared deterministic NLP helpers (used as fallback and as a scoring signal alongside Gemini). */

const STOP = new Set(
  'a an the and or of in on at near by with from to is was were has have had it its this that my our found lost item small big one two'.split(
    ' '
  )
);

const CATEGORY_WORDS = {
  id_card: ['id', 'card', 'lanyard', 'identity', 'student id', 'aadhaar', 'badge'],
  electronics: [
    'laptop',
    'phone',
    'mobile',
    'iphone',
    'earbuds',
    'airpods',
    'charger',
    'tablet',
    'ipad',
    'headphones',
    'calculator',
    'camera',
    'watch',
    'smartwatch',
    'powerbank'
  ],
  wallet: ['wallet', 'purse', 'cardholder'],
  bag: ['bag', 'backpack', 'rucksack', 'satchel', 'handbag', 'pouch'],
  keys: ['key', 'keys', 'keychain', 'keyring'],
  book: ['book', 'notebook', 'diary', 'textbook', 'notes', 'record'],
  clothing: [
    'jacket',
    'hoodie',
    'sweater',
    'sweatshirt',
    'shirt',
    'scarf',
    'cap',
    'hat',
    'umbrella',
    'shoe',
    'shoes'
  ],
  accessory: ['spectacles', 'glasses', 'sunglasses', 'ring', 'bracelet', 'necklace', 'earring', 'band'],
  bottle: ['bottle', 'flask', 'tiffin', 'lunchbox', 'tumbler']
};

const COLORS = [
  'black',
  'white',
  'red',
  'blue',
  'green',
  'yellow',
  'brown',
  'grey',
  'gray',
  'silver',
  'gold',
  'pink',
  'purple',
  'orange',
  'navy',
  'maroon',
  'beige'
];
// Product lines that imply a brand (general knowledge, used by the offline fallback).
const BRAND_ALIASES = {
  iphone: 'apple',
  ipad: 'apple',
  macbook: 'apple',
  airpods: 'apple',
  galaxy: 'samsung',
  thinkpad: 'lenovo',
  redmi: 'xiaomi'
};
const BRANDS = [
  'dell',
  'hp',
  'lenovo',
  'apple',
  'samsung',
  'oneplus',
  'xiaomi',
  'redmi',
  'realme',
  'boat',
  'sony',
  'jbl',
  'nike',
  'adidas',
  'puma',
  'wildcraft',
  'skybags',
  'american tourister',
  'casio',
  'titan',
  'fastrack',
  'asus',
  'acer',
  'canon',
  'milton',
  'cello'
];

// words that mean the same thing for matching purposes
const SYNONYMS = {
  backpack: 'bag',
  rucksack: 'bag',
  satchel: 'bag',
  handbag: 'bag',
  mobile: 'phone',
  iphone: 'phone',
  smartphone: 'phone',
  earbuds: 'earphones',
  airpods: 'earphones',
  headphones: 'earphones',
  keychain: 'key',
  keys: 'key',
  keyring: 'key',
  spectacles: 'glasses',
  purse: 'wallet',
  gray: 'grey',
  notebook: 'book',
  textbook: 'book',
  diary: 'book',
  flask: 'bottle',
  tumbler: 'bottle',
  lanyard: 'id',
  badge: 'id',
  sweatshirt: 'hoodie',
  sweater: 'hoodie',
  smartwatch: 'watch',
  powerbank: 'powerbank',
  lunchbox: 'bottle',
  tiffin: 'bottle',
  suitcase: 'bag',
  luggage: 'bag',
  trolley: 'bag'
};

function tokens(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w) && w.length > 1)
    .map((w) => SYNONYMS[w] || w);
}

function jaccard(a, b) {
  const A = new Set(a),
    B = new Set(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}

/** Overlap coefficient: forgiving when one description is much shorter. */
function overlap(a, b) {
  const A = new Set(a),
    B = new Set(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / Math.min(A.size, B.size);
}

/** `title`'s last word is usually the head noun ("laptop BAG"), so it gets extra weight. */
function guessCategory(text, title = '') {
  const t = ` ${String(text || '').toLowerCase()} `;
  const head = String(title || '')
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .pop();
  let best = 'other',
    bestN = 0;
  for (const [cat, words] of Object.entries(CATEGORY_WORDS)) {
    const n = words.filter((w) => t.includes(` ${w}`)).length + (head && words.includes(head) ? 1.5 : 0);
    if (n > bestN) {
      best = cat;
      bestN = n;
    }
  }
  return best;
}

function findAll(text, list) {
  const t = ` ${String(text || '').toLowerCase()} `;
  return [
    ...new Set(
      list
        .filter((w) => t.includes(` ${w} `) || t.includes(` ${w},`) || t.includes(` ${w}.`))
        .map((w) => SYNONYMS[w] || w)
    )
  ];
}

// Words too generic to identify what KIND of object something is.
const GENERIC_TYPE = new Set(['card', 'band', 'notes', 'record', 'badge', 'cap', 'id']);
const TYPE_VOCAB = new Set(
  [...Object.values(CATEGORY_WORDS).flat(), 'powerbank', 'suitcase', 'luggage', 'trolley', 'umbrella', 'ring']
    .map((w) => SYNONYMS[w] || w)
    .filter((w) => !GENERIC_TYPE.has(w) && !w.includes(' '))
);

/** Canonical "kind of object" nouns mentioned in a text (phone, earphones, bag, watch...). */
function itemTypes(text) {
  const out = new Set();
  for (const w of String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)) {
    const c = SYNONYMS[w] || w;
    if (TYPE_VOCAB.has(c)) out.add(c);
  }
  return out;
}

function haversineKm(a, b) {
  if (a?.lat == null || a?.lng == null || b?.lat == null || b?.lng == null) return null;
  const R = 6371,
    rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat),
    dLng = rad(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

module.exports = {
  itemTypes,
  tokens,
  jaccard,
  overlap,
  guessCategory,
  findAll,
  haversineKm,
  COLORS,
  BRANDS,
  BRAND_ALIASES,
  CATEGORY_WORDS
};
