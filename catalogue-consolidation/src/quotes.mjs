// Project Atom: the year's quotes on this Mac (.data/quotes, from scripts/quotes-store.sql and scripts/quotes-save.mjs;
// PD, 30 Nov 2026: "store it in our system so that we can apply different analytics or cuts seamlessly"). Every home
// that reached R2P in the 12 months to 28 Nov 2026, on its R2P quote: its modules (size, room, position, the boards,
// finishes, handle and accessories each carries) and its quantity and value of every element. Read-only; a cut reads
// what it needs. Columns are kept as arrays, one per field, so a year of modules loads in a second or two.
import fs from 'node:fs';
import path from 'node:path';

const DIR = path.resolve(import.meta.dirname, '../.data/quotes');
const lines = (f) => fs.readFileSync(path.join(DIR, f), 'utf8').split('\n');
export const hasQuotes = () => fs.existsSync(path.join(DIR, 'meta.json'));
export const quotesMeta = () => JSON.parse(fs.readFileSync(path.join(DIR, 'meta.json'), 'utf8'));

/** the homes: hid -> { hid, br, id (customer), quote, r2p, lines, sp, base } */
export function homes() {
  return lines('homes.txt').map((l) => { const [hid, br, id, quote, r2p, n, sp, base] = l.split('^'); return { hid: +hid, br, id, quote, r2p: r2p || null, lines: +n, sp: +sp, base: +base }; });
}
/** the element keys: kid -> { kid, br, cls, mk } (mk as scripts/r2p.sql and cube.sql make it) */
export function keys() {
  return lines('keys.txt').map((l) => { const [kid, br, cls, ...mk] = l.split('^'); return { kid: +kid, br, cls, mk: mk.join('^') }; });
}
/** the Nucleus modules homes chose: module id -> { name, description, construction, constructionText } */
export function modules() {
  return new Map(lines('modules.txt').map((l) => { const [id, name, description, construction, constructionText] = l.split('^'); return [+id, { name, description, construction, constructionText }]; }));
}
/** every module in every home, as columns: hid, iid, module, w, d, h (mm, from the quote's W x D x H), room type, room,
 *  category, subcategory, position, construction id, verticality, lines, sp, and kids (the keys it carries) */
export function instances() {
  const L = lines('inst.txt'), n = L.length;
  const c = { hid: new Int32Array(n), iid: new Int32Array(n), module: new Int32Array(n), w: new Float32Array(n), d: new Float32Array(n), h: new Float32Array(n), lines: new Int32Array(n), sp: new Float64Array(n), roomType: [], room: [], category: [], subcategory: [], position: [], construction: [], verticality: [], dimension: [], kids: [] };
  L.forEach((l, i) => {
    const f = l.split('^'), dims = String(f[3]).split('x').map(Number);
    c.hid[i] = +f[0]; c.iid[i] = +f[1]; c.module[i] = f[2] === '' ? -1 : +f[2]; c.dimension[i] = f[3];
    c.w[i] = dims[0] || 0; c.d[i] = dims[1] || 0; c.h[i] = dims[2] || 0;
    c.roomType[i] = f[4]; c.room[i] = f[5]; c.category[i] = f[6]; c.subcategory[i] = f[7]; c.position[i] = f[8]; c.construction[i] = f[9]; c.verticality[i] = f[10];
    c.lines[i] = +f[11]; c.sp[i] = +f[12]; c.kids[i] = f[13] ? f[13].split(',').map(Number) : [];
  });
  c.n = n; return c;
}
/** each home's elements, as columns: hid, kid, qty, base, sp */
export function homeElements() {
  const L = lines('hk.txt'), n = L.length, c = { hid: new Int32Array(n), kid: new Int32Array(n), qty: new Float64Array(n), base: new Float64Array(n), sp: new Float64Array(n), n };
  L.forEach((l, i) => { const f = l.split('^'); c.hid[i] = +f[0]; c.kid[i] = +f[1]; c.qty[i] = +f[2]; c.base[i] = +f[3]; c.sp[i] = +f[4]; });
  return c;
}
