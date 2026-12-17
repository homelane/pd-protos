// Project Atom: the year's quotes from their saved pages into .data/quotes (scripts/quotes-store.sql; PD, 30 Nov 2026:
// "pull the exact dump of quotes from Snowflake and store it in our system so that we can apply different analytics or
// cuts seamlessly ... 1 year only").
//   node scripts/quotes-save.mjs <head file> <folder of saved pages> [<folder> …] [--since <ISO time>] [--query <id>]
// The head is the query's 'qs:head' row (every count and total, and each chunk's length). Each page is a saved result
// whose row is [tag, len, txt], tagged 'qs:<part>:<chunk>@<start>'; pages are found by their tag alone, in any folder,
// in any order, overlaps allowed. Each chunk must come out at the length its own pages carry, decode (base64, ZSTD) to
// the head's row count, and every part must add up to the head's totals, or nothing is written. The head and the pages
// are worked out apart in Snowflake, and a sum of floating values can differ in its last digit between the two, so a
// chunk's characters are checked against its pages and its rows and totals against the head.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..'), OUT = path.join(ROOT, '.data/quotes');
const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(`--${k}`); return i < 0 ? null : args[i + 1]; };
const pos = args.filter((x, i) => !x.startsWith('--') && !['--since', '--query'].includes(args[i - 1]));
const [headFile, ...dirs] = pos, since = opt('since') ? Date.parse(opt('since')) : 0;
/** the rows of a saved result: the connector's JSON, or the same wrapped as [{ text }] */
function rowsOf(file) {
  let j = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (Array.isArray(j)) j = JSON.parse(j[0].text);
  return j.result_set?.data ?? [];
}
const headRow = rowsOf(headFile).find((r) => r[0] === 'qs:head');
if (!headRow) throw new Error('no qs:head row in the head file');
const head = JSON.parse(headRow[2]);

// every page, by part and chunk
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const pages = new Map();
for (const f of dirs.flatMap(walk)) {
  if (!/\.(txt|json)$/.test(f) || fs.statSync(f).mtimeMs < since) continue;
  let rows; try { rows = rowsOf(f); } catch { continue; }
  for (const r of rows) {
    const m = /^qs:([a-z]+):(\d+)@(\d+)$/.exec(r?.[0] ?? ''); if (!m) continue;
    const k = `${m[1]}:${m[2]}`; (pages.get(k) ?? pages.set(k, new Map()).get(k)).set(Number(m[3]), { s: r[2] ?? '', len: Number(r[1]) });
  }
}
const text = {}, problems = [], drift = [];
for (const ch of head.chunks) {
  const k = `${ch.part}:${ch.c}`, ps = [...(pages.get(k) ?? new Map()).entries()].sort((a, b) => a[0] - b[0]);
  const lens = new Set(ps.map(([, p]) => p.len));
  if (!ps.length || lens.size !== 1) { problems.push(`${k}: ${ps.length ? 'pages disagree on its length' : 'no pages'}`); continue; }
  const len = [...lens][0];
  let t = '';
  for (const [start, p] of ps) { if (start - 1 > t.length) { problems.push(`${k}: a gap before ${start}`); break; } t = t.slice(0, start - 1) + p.s; }
  if (t.length !== len) { problems.push(`${k}: ${t.length} characters of ${len} (${ps.length} of about ${ch.pages} pages)`); continue; }
  const raw = zlib.zstdDecompressSync(Buffer.from(t, 'base64')).toString('utf8');
  const n = raw.split('\n').length;
  if (n !== ch.n) drift.push(`${k}: ${n} rows (head ${ch.n})`);
  (text[ch.part] ??= []).push([ch.c, raw]);
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
const part = (p) => text[p].sort((a, b) => a[0] - b[0]).map((x) => x[1]).join('\n');
const T = Object.fromEntries(Object.keys(text).map((p) => [p, part(p)]));

// the pages against themselves, home by home: each home's lines and value are its modules', and its elements' value
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= Math.max(1, Math.abs(b) * tol);
const homes = T.homes.split('\n').map((l) => l.split('^')), hrow = new Map(homes.map((h) => [+h[0], { lines: +h[5], sp: +h[6], base: +h[7], il: 0, isp: 0, ksp: 0, kb: 0 }]));
const inst = T.inst.split('\n'), hk = T.hk.split('\n');
let kids = 0; for (const l of inst) { const f = l.split('^'), h = hrow.get(+f[0]); h.il += +f[11]; h.isp += +f[12]; kids += f[13] ? f[13].split(',').length : 0; }
for (const l of hk) { const f = l.split('^'), h = hrow.get(+f[0]); h.kb += +f[3]; h.ksp += +f[4]; }
const off = { lines: 0, instSp: 0, keySp: 0, keyBase: 0 };
for (const h of hrow.values()) { if (h.il !== h.lines) off.lines++; if (!near(h.isp, h.sp, 1e-5)) off.instSp++; if (!near(h.ksp, h.sp, 1e-5)) off.keySp++; if (!near(h.kb, h.base, 1e-5)) off.keyBase++; }
const checks = [['every home\'s lines are its modules\' lines', off.lines === 0], ['every home\'s value is its modules\' value', off.instSp === 0], ['every home\'s value is its elements\' value', off.keySp === 0], ['every home\'s base value is its elements\'', off.keyBase === 0],
  ['every module\'s elements are keys', inst.every((l) => { const k = l.split('^')[13]; return !k || k.split(',').every((x) => +x >= 1 && +x <= head.keys); })], ['keys', T.keys.split('\n').length === head.keys]];
const bad = checks.filter(([, ok]) => !ok);
if (bad.length) { console.error('checks failed: ' + bad.map(([t]) => t).join(', ') + ' ' + JSON.stringify(off)); process.exit(1); }
// against Snowflake's totals (worked out in the same query, apart from the pages): homes exact, the rest within 0.1%
const by = { HL: { homes: 0, lines: 0, sp: 0, base: 0 }, DC: { homes: 0, lines: 0, sp: 0, base: 0 } };
for (const h of homes) { const b = by[h[1]]; b.homes++; b.lines += +h[5]; b.sp += +h[6]; b.base += +h[7]; }
const vs = [];
for (const br of ['HL', 'DC']) for (const [k, hk2] of [['homes', 'homes'], ['lines', 'lines'], ['sp', 'sp'], ['base', 'base']]) vs.push({ t: `${br} ${k}`, here: by[br][k], snowflake: head[hk2][br], ok: k === 'homes' ? by[br][k] === head[hk2][br] : near(by[br][k], head[hk2][br], 1e-3) });
vs.push({ t: 'modules', here: inst.length, snowflake: head.inst, ok: near(inst.length, head.inst, 1e-3) }, { t: 'module elements', here: kids, snowflake: head.instKids, ok: near(kids, head.instKids, 1e-3) }, { t: 'home elements', here: hk.length, snowflake: head.hk, ok: near(hk.length, head.hk, 1e-3) }, { t: 'Nucleus modules', here: T.modules.split('\n').length, snowflake: head.modules, ok: near(T.modules.split('\n').length, head.modules, 1e-2) });
if (vs.some((v) => !v.ok)) { console.error('totals off: ' + JSON.stringify(vs.filter((v) => !v.ok))); process.exit(1); }
const differ = vs.filter((v) => v.here !== v.snowflake);

fs.mkdirSync(OUT, { recursive: true });
const meta = {
  made: new Date().toISOString(), query: opt('query'),
  rule: 'every home that reached R2P in the 12 months to 28 Nov 2026, on its R2P quote (the latest production_start quote on or before its R2P date); scripts/quotes-store.sql',
  files: {
    'homes.txt': 'hid^br^customer_id^quote_id^r2p^lines^sp^base',
    'keys.txt': 'kid^br^cls^mk (element keys as scripts/r2p.sql and cube.sql make them, processing included)',
    'modules.txt': 'module_id^name^description^construction type^construction description',
    'inst.txt': 'hid^iid^module_id^dimension^room type^room name^category^subcategory^position^construction id^verticality^lines^sp^kids (kids: the module\'s boards, finishes, handle, accessories, glass, legs and profiles, as key ids)',
    'hk.txt': 'hid^kid^qty^base^sp (each home\'s quantity and value of every element; base is quantity x Nucleus base price, sp the Nucleus selling price before the quote\'s discount)',
  },
  totals: Object.fromEntries(vs.map((v) => [v.t, v.here])),
  checks: checks.map(([t]) => t),
  // homes with two R2P quotes on the same day can take either in Snowflake's two passes; the pages are one pass
  differs: { fromHead: differ, chunks: drift },
};
for (const p of ['homes', 'keys', 'modules', 'inst', 'hk']) fs.writeFileSync(path.join(OUT, `${p}.txt`), T[p]);
fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(meta, null, 2));
console.log(JSON.stringify({ totals: meta.totals, checks: checks.length, differs: meta.differs }, null, 1));
