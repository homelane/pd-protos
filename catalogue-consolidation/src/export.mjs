// Catalogue Consolidation: the baseline as an AI-readable file (PD, 28 Nov 2026: "extractable as an AI-readable file very,
// very quickly"). Two forms of the same content, from .data/inputs.json and the page's end-state choices:
//   JSON lines: one record per item, every field named (category, level, key, parent, names, codes, brands, description,
//               image and its description, utilisation, the category team's call, our draft, the end state)
//   Markdown:   the same, one line per item under its category and group, for reading or pasting into a chat
// No prices or costs go in it. Served by the app at /api/export.jsonl and /api/export.md (?cat=boards or shades);
//   npm run export     also writes them to .data/export/
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA = path.join(ROOT, '.data');
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const useOf = (u) => Object.fromEntries(['HL', 'DC'].map((b) => [b, u?.[b] ? { homes: u[b].homes, share: Math.round(u[b].share * 10000) / 10000, ...(u[b].front != null ? { fronts: u[b].front } : {}) } : null]));
const img = (p) => (p ? { file: `pictures/${p.file}`, colour: p.hex ?? null, source: p.source, closeness: p.closeness } : null);

export function records(inputs, settings, cat) {
  const out = [], ES = settings?.endState ?? {};
  const end = (c, k) => ES[c]?.[k]?.value ?? null;
  const b = inputs.categories.boards;
  if (b && (!cat || cat === 'boards')) {
    for (const n of [...b.tree, ...b.outside]) out.push({ category: 'boards', level: 'variant', key: n.key, name: n.name, grade: n.grade, band: n.band, team: n.team ? { HomeLane: n.team.H?.action ?? null, DesignCafe: n.team.C?.action ?? null } : null, ours: n.ours, end_state: end('boards', n.key), description: n.text, use: useOf(n.lenses.use) });
    const vk = (i) => [...b.tree, ...b.outside].find((n) => n.physical.some((p) => p.keys.includes(i.key)))?.key ?? null;
    for (const i of b.items.filter((x) => x.live)) out.push({ category: 'boards', level: 'board', key: i.key, parent: vk(i), name: i.name, grade: i.grade, thickness_mm: i.thickness, colour: i.colour, finish: i.finish, size: i.size, brands: i.tags, nucleus_id: i.id, maker_code: i.mfg || null, sap: { description: i.sap.desc, codes: i.sap.codes.map((c) => c.code) }, same_board_as: i.dupOf, description: i.text, image: img(i.picture), use: useOf(i.use), ours: i.ours, end_state: end('boards', `phys:${i.physical}`) });
  }
  for (const gk of ['shades', 'edgebands', 'handles', 'hardware', 'accessories', 'glass']) {
  const s = inputs.categories[gk];
  if (s && (!cat || cat === gk)) {
    const labels = Object.fromEntries(s.groups.map((g) => [g.key, g.label]));
    const L1 = { shades: 'decor', edgebands: 'edge band', handles: 'handle', hardware: 'part', accessories: 'accessory', glass: 'glass or leg' }[gk], L2 = { shades: 'laminate', edgebands: 'edge band row', handles: 'handle row', hardware: 'part row', accessories: 'accessory row', glass: 'glass or leg row' }[gk];
    for (const g of s.groups) out.push({ category: gk, level: 'group', key: `group:${g.key}`, name: g.label, live_rows: g.rows, laminates: g.physical, decors: g.items, in_team_list: g.teamItems });
    for (const it of s.items) out.push({ category: gk, level: L1, key: it.key, parent: `group:${it.group}`, group: labels[it.group], sub_group: it.sub, name: it.name, brands: it.families,
      team: it.team ? Object.fromEntries(['HL', 'DC'].filter((x) => it.team[x]).map((x) => [x === 'HL' ? 'HomeLane' : 'DesignCafe', { name: it.team[x].name, code: it.team[x].code, make: it.team[x].make, tier: it.team[x].abc, call: it.team[x].verdict }])) : null,
      codes: it.physical.map((k) => s.phys[k]?.code), description: it.text, image: img(it.picture), image_description: it.imageText, use: useOf(it.use), ours: it.ours, end_state: end(gk, it.key) });
    const rowsOf = new Map(); for (const r of s.rows.filter((x) => x.live)) rowsOf.set(r.physical, [...(rowsOf.get(r.physical) ?? []), r]);
    const owner = new Map(); for (const it of s.items) for (const k of it.physical) if (!owner.has(k) || it.team) owner.set(k, it.key);
    for (const p of Object.values(s.phys)) out.push({ category: gk, level: L2, key: `phys:${p.key}`, parent: owner.get(p.key) ?? null, name: p.name, family: p.family, maker_code: p.code, make: p.make || null, brands: p.families, listed_as: p.finishTypes ?? p.listed,
      nucleus_rows: (rowsOf.get(p.key) ?? []).map((r) => ({ id: r.id, ...(r.finishType ? { finish_type: r.finishType.name, series: r.series.name } : { name: r.name }) })), look: p.look, description: p.text, image: img(p.picture) ?? (p.colour ? { file: null, colour: p.colour.hex, source: p.colour.source, closeness: 'a measured colour, no picture' } : null), image_description: p.imageText, use: useOf(p.use), end_state: end(gk, `phys:${p.key}`) });
  }
  }
  return out;
}

export function markdown(inputs, settings, cat) {
  const rs = records(inputs, settings, cat), L = [];
  const pct = (u) => ['HL', 'DC'].filter((b) => u?.[b]).map((b) => `${b} ${u[b].homes} homes`).join(', ') || 'no homes';
  L.push(`# Catalogue baseline (HomeLane and DesignCafe)`, '', `Built ${inputs.made.slice(0, 10)}. Utilisation: homes that reached R2P in the 12 months, each on its R2P quote. Team: the category team's Catalogue Consolidation V1.1, Recommended. Ours: Claude's draft for PD to edit. End state: PD's Keep or Discard. No prices.`, '');
  if (!cat || cat === 'boards') {
    L.push('## Boards', '');
    for (const v of rs.filter((r) => r.level === 'variant')) {
      L.push(`### ${v.name}`, '', `${v.description} Team: HomeLane ${v.team?.HomeLane ?? 'n/a'}, DesignCafe ${v.team?.DesignCafe ?? 'n/a'}. Ours: ${v.ours.action}${v.ours.target ? ` (${v.ours.target})` : ''}, ${v.ours.rule}: ${v.ours.why}. End state: ${v.end_state ?? 'open'}.`, '');
      for (const bd of rs.filter((r) => r.level === 'board' && r.parent === v.key)) L.push(`- **${bd.name}** (Nucleus ${bd.nucleus_id}${bd.sap.codes.length ? `; SAP ${bd.sap.codes.join(', ')}` : ''}; ${bd.brands.join(', ')}): ${bd.description}${bd.image ? ` Image: ${bd.image.closeness}.` : ''}`);
      L.push('');
    }
  }
  for (const [gk, title] of [['shades', 'Laminates, prelam and other shades'], ['edgebands', 'Edge bands'], ['handles', 'Handles'], ['hardware', 'Hardware'], ['accessories', 'Accessories'], ['glass', 'Glass and legs']]) if (!cat || cat === gk) {
    L.push(`## ${title}`, '');
    for (const g of rs.filter((r) => r.level === 'group' && r.category === gk)) {
      L.push(`### ${g.name}`, '', `${g.live_rows} live rows, ${g.laminates} distinct, ${g.decors} items (${g.in_team_list} in the team's list).`, '');
      for (const d of rs.filter((r) => r.category === gk && ['decor', 'edge band', 'handle', 'part', 'accessory', 'glass or leg'].includes(r.level) && r.parent === g.key)) L.push(`- **${d.name}** [${d.sub_group}; ${(d.codes ?? []).join(', ')}]: ${d.description} ${d.image_description} Ours: ${d.ours.action}${d.ours.rule ? `, ${d.ours.rule}` : ''}. End state: ${d.end_state ?? 'open'}.`);
      L.push('');
    }
  }
  return L.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const inputs = read(path.join(DATA, 'inputs.json'), null), settings = read(path.join(DATA, 'settings.json'), {});
  if (!inputs) { console.error('not built yet: npm run inputs'); process.exit(1); }
  const dir = path.join(DATA, 'export'); fs.mkdirSync(dir, { recursive: true });
  const recs = records(inputs, settings);
  fs.writeFileSync(path.join(dir, 'catalogue-baseline.jsonl'), recs.map((r) => JSON.stringify(r)).join('\n') + '\n');
  fs.writeFileSync(path.join(dir, 'catalogue-baseline.md'), markdown(inputs, settings));
  console.log(`export: ${recs.length} records (${Object.entries(recs.reduce((m, r) => ((m[`${r.category}/${r.level}`] = (m[`${r.category}/${r.level}`] ?? 0) + 1), m), {})).map(([k, v]) => `${k} ${v}`).join(', ')}) in .data/export/`);
}
