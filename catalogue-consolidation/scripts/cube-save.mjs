// Project Atom: the simulation cube's saved pages into .data/cube (scripts/cube.sql; PD, 28 Nov 2026: "run multiple
// simulations ... without having to query Snowflake every time").
//   node scripts/cube-save.mjs <first result file> <folder of saved pages> --since <ISO time>
// The first result is the query's own row (counts, lengths and the key dictionary). Each later page is a SUBSTR of one
// text column, tagged 'cube:<column>@<start>', so pages can be found and ordered by their tag alone; each column must
// come out at its exact length.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..'), OUT = path.join(ROOT, '.data/cube');
const [first, dir] = process.argv.slice(2), since = (() => { const i = process.argv.indexOf('--since'); return i < 0 ? 0 : Date.parse(process.argv[i + 1]); })();
const parse = (f) => { let j = JSON.parse(fs.readFileSync(f, 'utf8')); if (Array.isArray(j)) j = JSON.parse(j[0].text); return j.result_set?.data?.[0] ?? null; };
const head = parse(first);
const [nKeys, nMods, nHomes, lDict, lMi, lHm, lHi, dict] = head;
const want = { mi: Number(lMi), hm: Number(lHm), hi: Number(lHi) };
if (dict.length !== Number(lDict)) throw new Error('the key dictionary is cut short');
const pages = { mi: [], hm: [], hi: [] };
for (const f of fs.readdirSync(dir)) {
  const p = path.join(dir, f);
  if (fs.statSync(p).mtimeMs < since || !/\.(txt|json)$/.test(f)) continue;
  let row; try { row = parse(p); } catch { continue; }
  const m = /^cube:(mi|hm|hi)@(\d+)$/.exec(row?.[0] ?? ''); if (!m) continue;
  pages[m[1]].push({ start: Number(m[2]), text: row[1] ?? '' });
}
const text = {};
for (const [col, ps] of Object.entries(pages)) {
  let t = '';
  for (const p of ps.sort((a, b) => a.start - b.start)) { if (p.start - 1 > t.length) throw new Error(`${col}: a gap before ${p.start}`); t = t.slice(0, p.start - 1) + p.text; }
  if (t.length !== want[col]) throw new Error(`${col}: ${t.length} characters, ${want[col]} expected (${ps.length} pages found)`);
  text[col] = t;
}
fs.mkdirSync(OUT, { recursive: true });
const keys = dict.split('\n').map((l) => { const [k, br, cls, ...mk] = l.split('^'); return { k: Number(k), br, cls, mk: mk.join('^') }; });
const moduleInput = text.mi.split('\n').map((l) => { const [br, st, m, pairs] = l.split('^'); return { br, st, m: m === '' ? null : Number(m), pairs: pairs.split(',').map((x) => x.split(':').map(Number)) }; });
const homeModule = text.hm.split('\n').map((l) => { const [br, id, ms] = l.split('^'); return { br, id, mods: ms.split(',').filter(Boolean) }; });
const homeInput = text.hi.split('\n').map((l) => { const [br, id, ks] = l.split('^'); return { br, id, keys: ks.split(',').map(Number) }; });
if (keys.length !== Number(nKeys) || moduleInput.length !== Number(nMods) || homeInput.length !== Number(nHomes) || homeModule.length !== Number(nHomes)) throw new Error(`counts: keys ${keys.length}/${nKeys}, modules ${moduleInput.length}/${nMods}, homes ${homeInput.length}, ${homeModule.length}/${nHomes}`);
const meta = { made: new Date().toISOString(), rule: 'every home that reached R2P in the 12 months to 28 Nov 2026, on its R2P quote (scripts/cube.sql); processing left out', keys: keys.length, modules: moduleInput.length, homes: homeInput.length, pairs: moduleInput.reduce((a, r) => a + r.pairs.length, 0), homeModules: homeModule.reduce((a, r) => a + r.mods.length, 0), homeInputs: homeInput.reduce((a, r) => a + r.keys.length, 0) };
for (const [f, v] of [['keys.json', keys], ['module-input.json', moduleInput], ['home-module.json', homeModule], ['home-input.json', homeInput], ['meta.json', meta]]) fs.writeFileSync(path.join(OUT, f), JSON.stringify(v));
console.log(JSON.stringify(meta));
