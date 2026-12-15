// Project Atom: the R2P materials extract (scripts/r2p.sql), rendered for Snowflake and saved from its pages.
//   node scripts/r2p.mjs sql keys            the query: every line key on R2P quotes, per brand, with homes, quantity, value, cost
//   node scripts/r2p.mjs sql homes           the query: every R2P home's bill by class, and its cost on keys the baseline lacks
//   node scripts/r2p.mjs save keys|homes <page files…>   the saved result pages (the one text cell, in order) into .data/modules-use
// The connector returns one LISTAGG cell; a big one is read in pages with SUBSTR over RESULT_SCAN, each page saved to a file.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, '.data/modules-use');
const CLS = ['board', 'finish', 'edge', 'hardware', 'handle', 'accessory', 'glass', 'legs', 'profile', 'processing', 'other'];

const SELECTS = {
  keys: () => `, k AS (SELECT br, cls, mk, COUNT(DISTINCT customer_id) h, COUNT(*) n, SUM(q) q, ANY_VALUE(u) u, SUM(sp) sp, SUM(net) net, SUM(cost) cost, MODE(src) src, ANY_VALUE(LEFT(REGEXP_REPLACE(nn, '[\\\\^\\\\n\\\\r]', ' '), 70)) nn FROM y GROUP BY 1, 2, 3),
tot AS (SELECT br, COUNT(DISTINCT customer_id) homes, COUNT(DISTINCT quote_id) quotes, COUNT(DISTINCT IFF(own = 1, customer_id, NULL)) own, COUNT(*) lines, COUNT(DISTINCT module_id) modules, SUM(sp) sp, SUM(net) net, SUM(cost) cost,
  SUM(IFF(src = 's', cost, 0)) cs, SUM(IFF(src = 'r', cost, 0)) cr, SUM(IFF(src = 'a', cost, 0)) ca, SUM(IFF(src = 'v', cost, 0)) cv FROM y GROUP BY 1)
SELECT (SELECT COUNT(*) FROM k) n,
  (SELECT LISTAGG(br || '=' || n, ',') FROM (SELECT br, COUNT(*) n FROM r2p GROUP BY 1)) r2phomes,
  (SELECT LISTAGG(br || '^' || homes || '^' || quotes || '^' || own || '^' || lines || '^' || modules || '^' || ROUND(sp) || '^' || ROUND(net) || '^' || ROUND(cost) || '^' || ROUND(cs) || '^' || ROUND(cr) || '^' || ROUND(ca) || '^' || ROUND(cv), '\\n') FROM tot) totals,
  (SELECT LISTAGG(br || '^' || cls || '^' || REPLACE(mk, '^', ' ') || '^' || h || '^' || n || '^' || COALESCE(ROUND(q, 1)::string, '') || '^' || COALESCE(u, '') || '^' || ROUND(sp) || '^' || ROUND(net) || '^' || ROUND(cost) || '^' || src || '^' || COALESCE(nn, ''), '\\n') WITHIN GROUP (ORDER BY br, cost DESC) FROM k) t`,
  homes: (unmatched) => {
    // the keys the live baseline lacks, as {off|none: {brand: {level: [rest of key]}}}; lines with no Nucleus ID (pd:) are
    // matched by pattern instead of listed
    const j = {}; for (const u of unmatched) { if (u.mk.startsWith('pd:')) continue; const [lvl, ...rest] = u.mk.split(':'); ((j[u.st] ??= {})[u.br] ??= {})[lvl] ??= []; j[u.st][u.br][lvl].push(rest.join(':')); }
    return `, um AS (SELECT DISTINCT SPLIT_PART(f.path, '.', 1) st, SPLIT_PART(f.path, '.', 2) br, REGEXP_SUBSTR(SPLIT_PART(f.path, '.', 3), '^[a-z]+') || ':' || f.value::string mk FROM TABLE(FLATTEN(INPUT => PARSE_JSON('${JSON.stringify(j).replace(/'/g, "''")}'), RECURSIVE => TRUE)) f WHERE f.index IS NOT NULL),
hm AS (SELECT y.br, y.customer_id, ANY_VALUE(y.quote_id) quote_id, COUNT(*) n, COUNT(DISTINCT y.module_id) mods, SUM(y.sp) sp, SUM(y.net) net, SUM(y.cost) cost,
  ${CLS.map((c) => `SUM(IFF(y.cls = '${c}', y.cost, 0)) c_${c}`).join(', ')},
  SUM(IFF(um.st = 'off', y.cost, 0)) c_off, SUM(IFF(um.st = 'none' OR (y.mk LIKE 'pd:%' AND y.cls <> 'processing'), y.cost, 0)) c_none
  FROM y LEFT JOIN um ON um.br = y.br AND um.mk = y.mk GROUP BY 1, 2)
SELECT COUNT(*) n, LISTAGG(hm.br || '^' || hm.customer_id || '^' || hm.quote_id || '^' || r.r2p || '^' || hm.n || '^' || hm.mods || '^' || ROUND(hm.sp) || '^' || ROUND(hm.net) || '^' || ROUND(hm.cost) || '^' || ${CLS.map((c) => `ROUND(hm.c_${c})`).join(" || '^' || ")} || '^' || ROUND(hm.c_off) || '^' || ROUND(hm.c_none), '\\n') WITHIN GROUP (ORDER BY hm.br, hm.cost DESC) t
FROM hm JOIN rq r ON r.br = hm.br AND r.customer_id = hm.customer_id`;
  },
};

/** the query, ready to run */
export function render(which) {
  const base = fs.readFileSync(path.join(ROOT, 'scripts/r2p.sql'), 'utf8').replace(/^--.*\n/gm, '');
  let sel;
  if (which === 'homes') {
    const m = JSON.parse(fs.readFileSync(path.join(ROOT, '.data/r2p.json'), 'utf8'));
    sel = SELECTS.homes(m.unmatchedKeys ?? []);
  } else sel = SELECTS.keys();
  return base.replace('{{SELECT}}', sel).replace(/\s*\n\s*/g, '\n');
}

/** the text cell of a saved result page (the connector's JSON, or the bare text) */
function cell(file) {
  const raw = fs.readFileSync(file, 'utf8');
  try { const j = JSON.parse(raw); const rows = j.result_set?.data ?? j.data ?? j; return rows; } catch { return raw; }
}

function save(which, files) {
  // the first file is the query's own row (n, its small columns, then the start of the text if it fitted); the rest are
  // SUBSTR pages of the text, in order
  const row = cell(files[0])[0];
  let t = row[row.length - 1] ?? '';
  for (const f of files.slice(1)) { const c = cell(f); t += Array.isArray(c) ? c[0][c[0].length - 1] : c; } // a page's text is its last column
  const out = { made: new Date().toISOString(), rule: 'homes that reached R2P (production_start) in the 12 months to 28 Nov 2026, each on its R2P quote: the latest production_start quote on or before its R2P date', n: Number(row[0]) };
  if (which === 'keys') {
    out.r2pHomes = Object.fromEntries(String(row[1]).split(',').map((x) => x.split('=')).map(([b, n]) => [b, Number(n)]));
    out.totals = Object.fromEntries(String(row[2]).split('\n').map((l) => l.split('^')).map(([b, homes, quotes, own, lines, modules, sp, net, cost, cs, cr, ca, cv]) => [b, { homes: +homes, quotes: +quotes, own: +own, lines: +lines, modules: +modules, list: +sp, net: +net, cost: +cost, costBy: { sap: +cs, ratio: +cr, assumed: +ca, processing: +cv } }]));
    out.keys = t.split('\n').filter(Boolean).map((l) => { const [br, cls, mk, h, n, q, u, sp, net, cost, src, ...nn] = l.split('^'); return { br, cls, mk, h: +h, n: +n, q: q === '' ? null : +q, u: u || null, list: +sp, net: +net, cost: +cost, src, nn: nn.join('^') || null }; });
    if (out.keys.length !== out.n) throw new Error(`keys: ${out.keys.length} read, ${out.n} in the query; a page is missing`);
  } else {
    out.homes = t.split('\n').filter(Boolean).map((l) => { const v = l.split('^'); const [br, id, quote, r2p, n, mods, sp, net, cost] = v; const c = Object.fromEntries(CLS.map((k, i) => [k, +v[9 + i]])); return { br, id, quote, r2p, n: +n, mods: +mods, list: +sp, net: +net, cost: +cost, c, off: +v[9 + CLS.length], none: +v[10 + CLS.length] }; });
    if (out.homes.length !== out.n) throw new Error(`homes: ${out.homes.length} read, ${out.n} in the query; a page is missing`);
  }
  const file = path.join(OUT, `r2p-${which}.json`);
  fs.writeFileSync(file, JSON.stringify(out));
  console.log(`${which}: ${out.n.toLocaleString('en-IN')} rows into ${path.relative(ROOT, file)} (${t.length.toLocaleString('en-IN')} characters)`);
}

const [cmd, which, ...files] = process.argv.slice(2);
if (cmd === 'sql') process.stdout.write(render(which));
else if (cmd === 'save') save(which, files);
else if (cmd) { console.error('node scripts/r2p.mjs sql keys|homes, or save keys|homes <pages>'); process.exit(1); }
