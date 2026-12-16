// Module Analytics: find a module by asking for it in plain words (PD, 16 Dec 2026: "add a chat for searchability, so if I
// search for it, it should throw a module as a result"). Every module's code, Nucleus remarks, type, uses and its
// description (src/describe.mjs) are indexed; a question is read for a brand (HomeLane, DesignCafe), a status (live by
// default; old, ended or disabled when asked), sizes in mm, and the trade's own words for the same thing (handleless for
// Gola and G-profile, tandem for drawers, and so on). Ranked by how well the words match, then by the homes that had it
// last year. Pure and local: no Claude, nothing sent anywhere, so it runs on the deployed build too.

// the trade's words for the same thing: a word in a question also looks for these
export const SYNONYMS = {
  handleless: ['gola', 'profile', 'push'], gola: ['handleless'], 'g-profile': ['profile', 'gprofile'], gprofile: ['profile'],
  tandem: ['drawer'], drawers: ['drawer'], drawer: ['facia', 'fascia'], dr: ['drawer'], shutters: ['shutter'], door: ['shutter'], doors: ['shutter'], s: ['shutter'],
  wardrobe: ['wardrobe', 'hinged', 'hwd'], almirah: ['wardrobe'], cupboard: ['wardrobe', 'shutter'], closet: ['wardrobe'],
  overhead: ['wall'], upper: ['wall'], hanging: ['wall', 'suspended'], floor: ['base'], lower: ['base'], larder: ['tall', 'pantry'], pantry: ['tall'],
  corner: ['corner', 'blind', 'crn'], blind: ['corner'], magic: ['corner'], carousel: ['corner'],
  sink: ['sink'], hob: ['hob'], cooktop: ['hob'], stove: ['hob'], gas: ['cylinder'], cylinder: ['gas'], chimney: ['chimney', 'hood'],
  microwave: ['appliances', 'oven', 'mw'], oven: ['appliances', 'microwave'], fridge: ['refrigerator', 'appliances'], dishwasher: ['appliances', 'dw'],
  pullout: ['pull', 'basket', 'pullout'], 'pull-out': ['pull', 'pullout'], bottle: ['oil', 'spice', 'pullout'], spice: ['bottle', 'oil'], wicker: ['basket'], basket: ['wicker'],
  tv: ['tv', 'entertainment'], entertainment: ['tv'], puja: ['puja', 'mandir'], mandir: ['puja'], pooja: ['puja'], study: ['study', 'desk'], desk: ['study'],
  dresser: ['dresser', 'dressing'], dressing: ['dresser'], vanity: ['vanity', 'bathroom'], shoe: ['shoe', 'rack'], crockery: ['crockery', 'display'], bar: ['bar'],
  loft: ['loft'], glass: ['glass'], open: ['open'], filler: ['filler'], skirting: ['skirting', 'skt'], sliding: ['sliding'], hinged: ['hinged'],
  aluminium: ['aluminium', 'alu'], aluminum: ['aluminium'], jaali: ['jaali', 'jali', 'jalli'], jali: ['jaali'], shoji: ['shoji'],
  breakfast: ['breakfast', 'break'], table: ['table'], ro: ['aquaguard', 'ro'], aquaguard: ['ro'],
};
const STOP = new Set('a an the of and or with for in on to me i want show find any which that is are module modules unit units cabinet cabinets one has have do does give list all mm wide high deep size sized'.split(' '));
const NUMWORD = { one: 1, two: 2, three: 3, four: 4, five: 5, single: 1, double: 2, triple: 3 };
const BRANDS = [[/\b(design ?cafe|dc)\b/i, 'DesignCafe'], [/\b(home ?lane|hl)\b/i, 'HomeLane']];

const COUNT = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };
/** the counts a description states: "three drawer fronts" is 3drawer, "two shutters" 2shutter */
export function countTokens(text) {
  const out = [], front = /Front: ([^.]*)\./.exec(String(text ?? ''))?.[1] ?? '';
  for (const x of front.matchAll(/\b(one|two|three|four|five|six|seven|eight|\d+) (drawer front|shutter|flap)/g)) out.push(`${COUNT[x[1]] ?? x[1]}${x[2].split(' ')[0]}`);
  return out;
}
export const tokens = (s) => String(s ?? '').toLowerCase().replace(/g[ -]?profile/g, 'gprofile profile').replace(/pull[ -]out/g, 'pullout').split(/[^a-z0-9]+/).filter(Boolean);

/** the index: each module's words, by field, with the field's weight */
export function buildIndex(mods, descriptions, homesOf = () => 0) {
  const docs = mods.map((m) => {
    const tf = new Map();
    const add = (text, w) => { for (const t of tokens(text)) tf.set(t, (tf.get(t) ?? 0) + w); };
    // a code is read in parts too: GOLA-B3DR is gola, b3dr, b, 3, dr
    add(m.name, 4); add(String(m.name).replace(/([a-z])(\d)|(\d)([a-z])/gi, '$1$3 $2$4'), 2);
    add(m.remarks, 3); add(m.more, 1); add(m.type, 2); add((m.uses ?? []).join(' '), 2); add(m.kind, 0.5); add(m.shutters, 2);
    add(descriptions.get(m.id), 1);
    // counts as one word each, so "2 drawer" finds two drawers and not any module with a 2 in its code
    const counts = countTokens(descriptions.get(m.id));
    for (const t of counts) tf.set(t, (tf.get(t) ?? 0) + 3);
    const len = [...tf.values()].reduce((a, b) => a + b, 0);
    return { m, tf, len, counts, homes: homesOf(m) };
  });
  const df = new Map();
  for (const d of docs) for (const t of d.tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  const avg = docs.reduce((s, d) => s + d.len, 0) / Math.max(1, docs.length);
  return { docs, df, avg, n: docs.length };
}

/** a question read into what it asks for */
export function readQuestion(q) {
  const text = String(q ?? '');
  let brand = null; for (const [re, b] of BRANDS) if (re.test(text)) { brand = b; break; }
  const status = /\b(old|ended|past|expired|disabled|switched off|inactive|discontinued)\b/i.test(text) ? 'notlive' : /\b(any status|all status|every status|including old)\b/i.test(text) ? 'all' : 'live';
  // sizes: a number of 150 mm or more is a size; with "high" or "deep" after it, that dimension, else the width
  const sizes = [];
  for (const x of text.matchAll(/(\d{3,4})\s*(?:mm)?\s*(wide|width|w|high|height|h|tall|deep|depth|d)?\b/gi)) {
    const v = Number(x[1]); if (v < 150) continue;
    const k = /^(high|height|h|tall)$/i.test(x[2] ?? '') ? 'h' : /^(deep|depth|d)$/i.test(x[2] ?? '') ? 'd' : 'w';
    sizes.push({ k, v });
  }
  const words = [];
  // a count with what it counts: "2 drawers", "three door"
  const counted = [];
  for (const x of text.toLowerCase().matchAll(/\b(\d|one|two|three|four|five|six|single|double|triple)[ -]?(drawers?|shutters?|doors?|flaps?|dr|s)\b/g)) {
    const n = NUMWORD[x[1]] ?? Number(x[1]), what = /^d(oor|r$)/.test(x[2]) ? (/^dr$/.test(x[2]) ? 'drawer' : 'shutter') : /^s$/.test(x[2]) ? 'shutter' : x[2].replace(/s$/, '');
    counted.push(`${n}${what}`);
  }
  for (let t of tokens(text.replace(/\b(design ?cafe|dc|home ?lane|hl)\b/gi, ' '))) {
    if (STOP.has(t) || /^\d{3,4}$/.test(t)) continue;
    if (NUMWORD[t]) t = String(NUMWORD[t]);
    if (['old', 'ended', 'past', 'expired', 'disabled', 'inactive', 'discontinued', 'live', 'status'].includes(t)) continue;
    words.push(t);
  }
  return { brand, status, sizes, words: [...counted, ...words.filter((w) => !/^\d$/.test(w) || !counted.length)] };
}

/** the modules that best answer a question */
export function search(index, q, { limit = 12 } = {}) {
  const ask = readQuestion(q);
  const k1 = 1.2, b = 0.6;
  const idf = (t) => { const n = index.df.get(t) ?? 0; return n ? Math.log(1 + (index.n - n + 0.5) / (n + 0.5)) : 0; };
  // each word, and the words that mean the same, at a lower weight
  const terms = new Map();
  for (const w of ask.words) {
    terms.set(w, Math.max(terms.get(w) ?? 0, 1));
    for (const s of SYNONYMS[w] ?? []) for (const t of tokens(s)) terms.set(t, Math.max(terms.get(t) ?? 0, 0.6));
    // a count as Nucleus codes write it: 2 drawers is 2DR (B2DR), 2 shutters 2S (W2S)
    const c = /^(\d+)(drawer|shutter)$/.exec(w);
    if (c) terms.set(`${c[1]}${c[2] === 'drawer' ? 'dr' : 's'}`, Math.max(terms.get(`${c[1]}${c[2] === 'drawer' ? 'dr' : 's'}`) ?? 0, 0.8));
    if (w.endsWith('s') && w.length > 3) terms.set(w.slice(0, -1), Math.max(terms.get(w.slice(0, -1)) ?? 0, 0.9));
  }
  const rows = [];
  for (const d of index.docs) {
    const m = d.m;
    if (ask.brand && m.group !== ask.brand) continue;
    if (ask.status === 'live' && m.status !== 'live') continue;
    if (ask.status === 'notlive' && m.status === 'live') continue;
    // a size asked must be one the module is made at
    if (ask.sizes.some(({ k, v }) => { const r = m.size?.[k]; return !r || v < r[0] || v > r[1]; })) continue;
    let score = 0; const hit = [];
    for (const [t, w] of terms) {
      const f = d.tf.get(t); if (!f) continue;
      score += w * idf(t) * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.len) / index.avg)));
      if (w === 1) hit.push(t);
    }
    // every word asked should be there: a module missing one ranks below one that has them all
    const asked = new Set(ask.words), found = new Set(hit);
    const missing = [...asked].filter((w) => !found.has(w) && !(SYNONYMS[w] ?? []).some((s) => tokens(s).some((t) => d.tf.has(t))) && !(w.endsWith('s') && d.tf.has(w.slice(0, -1))));
    if (ask.words.length && !score) continue;
    score *= 1 / (1 + missing.length);
    // asked for drawers only, a unit that also has shutters (or the other way round) answers less well
    const askedKinds = new Set(ask.words.filter((w) => /^\d+(drawer|shutter|flap)$/.test(w)).map((w) => w.replace(/^\d+/, '')));
    if (askedKinds.size && d.counts.some((c) => !askedKinds.has(c.replace(/^\d+/, '')))) score *= 0.7;
    rows.push({ m, score: score + Math.log10(1 + d.homes) * 0.8, homes: d.homes, missing });
  }
  rows.sort((a, b2) => b2.score - a.score);
  return { ask, total: rows.length, rows: rows.slice(0, limit) };
}
