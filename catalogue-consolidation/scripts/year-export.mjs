// Project Atom: every item of the year's R2P quotes in one list (PD, 30 Nov 2026: "a dump of all the items together in a
// single list ... the number of projects something was used in, in a single list across the board"; and "all the
// long-tail items that have less than 100 homes coverage"). Reads .data/year.json (npm run year) and writes, into
// .data/export (this Mac only):
//   items-year.csv           every material and module, one row each: list, name, homes (both brands, each brand),
//                            share of homes, units and unit, the item's share of its list's units and where it starts in
//                            the list's running total, value before discount, the size bands for a cabinet
//   long-tail-under-<n>.md   the items used by fewer than <n> homes, list by list, most homes first
//   node scripts/year-export.mjs [--under 100]
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..'), OUT = path.join(ROOT, '.data/export');
const UNDER = Number(process.argv[process.argv.indexOf('--under') + 1]) || 100;
const Y = JSON.parse(fs.readFileSync(path.join(ROOT, '.data/year.json'), 'utf8'));
const HOMES = Y.overview.homes, LIST = Object.fromEntries(Y.catTotals.map((c) => [c.id, c.label]));
const rows = [];
for (const x of Y.materials) rows.push({ list: LIST[x.cat] ?? x.cat, kind: 'material', name: x.name, about: x.sub ?? '', hl: x.homes.HL, dc: x.homes.DC, units: x.qty, unit: x.unit ?? '', value: x.value, key: x.key });
for (const m of Y.modules) rows.push({ list: m.part ? 'Modules: parts cut to the site' : 'Modules: cabinets', kind: 'module', name: m.code, about: [m.name, m.cat, m.sub].filter(Boolean).join(' · '), hl: m.homes.HL, dc: m.homes.DC, units: m.pieces, unit: 'pieces', value: m.value, key: String(m.id),
  listed: m.part ? '' : m.std, range: m.part ? '' : m.range, outside: m.part ? '' : m.nonstd });
// each item's share of its list's units, and where it starts in the list's running total (most units first)
const byList = new Map(); for (const r of rows) (byList.get(r.list) ?? byList.set(r.list, []).get(r.list)).push(r);
for (const rs of byList.values()) {
  rs.sort((a, b) => b.units - a.units || (b.hl + b.dc) - (a.hl + a.dc));
  const tot = rs.reduce((a, r) => a + r.units, 0); let run = 0;
  rs.forEach((r, i) => { r.rank = i + 1; r.of = rs.length; r.share = tot ? r.units / tot : 0; r.startsAt = tot ? run / tot : 0; run += r.units; });
}
const cell = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const pc = (x, d = 2) => (x * 100).toFixed(d);
const head = ['list', 'kind', 'name', 'about', 'homes', 'homes_hl', 'homes_dc', 'share_of_homes_pct', 'units', 'unit', 'share_of_list_units_pct', 'starts_at_list_running_total_pct', 'rank_in_list_by_units', 'items_in_list', 'value_before_discount_inr', 'cabinet_pieces_at_listed_size', 'cabinet_pieces_made_to_measure_in_range', 'cabinet_pieces_outside_range', 'key'];
const order = [...byList.keys()];
const all = order.flatMap((l) => byList.get(l));
const csv = [head.join(',')].concat(all.map((r) => [r.list, r.kind, r.name, r.about, r.hl + r.dc, r.hl, r.dc, pc((r.hl + r.dc) / HOMES.all), Math.round(r.units * 100) / 100, r.unit, pc(r.share, 3), pc(r.startsAt, 3), r.rank, r.of, r.value, r.listed ?? '', r.range ?? '', r.outside ?? '', r.key].map(cell).join(','))).join('\n');
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'items-year.csv'), csv + '\n');

// the long tail: used by fewer than UNDER homes
const num = (n) => Math.round(n).toLocaleString('en-IN');
const tail = all.filter((r) => r.hl + r.dc < UNDER);
const esc = (s) => String(s ?? '').replace(/\|/g, '/').replace(/\n/g, ' ');
let md = `# Long tail: items used by fewer than ${UNDER} homes\n\nThe year's R2P quotes: every home that reached R2P in the 12 months to 28 Nov 2026, on its R2P quote (${num(HOMES.all)} homes: HomeLane ${num(HOMES.HL)}, DesignCafe ${num(HOMES.DC)}). Built ${Y.made.slice(0, 10)} from .data/year.json; the full list of every item is items-year.csv beside this file.\n\n`;
md += `${num(tail.length)} of ${num(all.length)} items are used by fewer than ${UNDER} homes; together they carry the share of each list's units shown below.\n\n| List | Items under ${UNDER} homes | Of the list's items | Share of the list's units |\n|---|---|---|---|\n`;
for (const l of order) { const rs = byList.get(l), t = rs.filter((r) => r.hl + r.dc < UNDER); md += `| ${l} | ${num(t.length)} | ${num(rs.length)} | ${pc(t.reduce((a, r) => a + r.share, 0), 1)}% |\n`; }
for (const l of order) {
  const t = byList.get(l).filter((r) => r.hl + r.dc < UNDER).sort((a, b) => (b.hl + b.dc) - (a.hl + a.dc) || b.units - a.units);
  if (!t.length) continue;
  md += `\n## ${l} (${num(t.length)})\n\n| Item | About | Homes | HomeLane | DesignCafe | Units | Share of list units |\n|---|---|---|---|---|---|---|\n`;
  for (const r of t) md += `| ${esc(r.name)} | ${esc(r.about)} | ${r.hl + r.dc} | ${r.hl} | ${r.dc} | ${num(r.units)} ${esc(r.unit)} | ${pc(r.share, 3)}% |\n`;
}
fs.writeFileSync(path.join(OUT, `long-tail-under-${UNDER}.md`), md);
console.log(JSON.stringify({ items: all.length, tail: tail.length, lists: order.map((l) => [l, byList.get(l).length, byList.get(l).filter((r) => r.hl + r.dc < UNDER).length]) }));
