// Atom Simple: the whole catalogue from utilisation, with the category team's choices (PD, 2 Dec 2026: "build the entire
// catalogue with a choice between A, B, or none"). Every category of Project Atom's working catalogue (its .data/abc.json,
// from src/abc.mjs: every row with the projects that used it in each brand, its use and its pre-work tier), each row's
// tier for each brand: a person's choice if one was made (here or on Atom's page, the later wins: src/choices.mjs), else
// the pre-work. A section PD has confirmed (src/confirmed.mjs) is shown as his decision; every other section is a
// proposal, never shown as decided: its pre-work is Atom's starting point until the team chooses.
import { SECTIONS } from './confirmed.mjs';

export const BRANDS = ['HL', 'DC'];
const IN = ['A', 'B'];
const sectionOf = (id) => SECTIONS.find((s) => s.id === id) ?? null;

/** a row's tier for brand j: the choice in force if there is one, else Atom's pre-work */
export function tierOf(row, choices, j) {
  const pre = row.p?.[j] ?? null, c = choices?.[row.k]?.[BRANDS[j]];
  return c !== undefined ? { t: c.t ?? null, pre, by: c.by ?? null, at: c.at ?? null, src: c.src ?? null } : { t: pre, pre };
}
function head(c, rows) {
  const s = sectionOf(c.id), confirmed = !!s?.confirmed;
  const count = Object.fromEntries(BRANDS.map((b, j) => [b, { A: rows.filter((x) => x.t[j].t === 'A').length, B: rows.filter((x) => x.t[j].t === 'B').length, none: rows.filter((x) => !IN.includes(x.t[j].t)).length }]));
  return {
    id: c.id, label: c.label, unit: c.unit, note: c.note ?? '', status: confirmed ? 'confirmed' : 'proposal', confirmed: s?.confirmed ?? null,
    rule: confirmed ? s.rule : null, waiting: !confirmed ? s?.waiting ?? null : null, linesSaved: c.linesSaved ?? null, rows: rows.length, count,
    changed: rows.filter((x) => x.t.some((t) => t.by)).length,
  };
}
const withTiers = (c, choices) => c.rows.map((r) => ({ r, t: [0, 1].map((j) => tierOf(r, choices, j)) }));
/** every category, confirmed sections first: its status and its counts in force */
export function catalogueSummary(abc, choices = {}) {
  const cats = (abc?.cats ?? []).map((c) => head(c, withTiers(c, choices)));
  cats.sort((a, b) => (a.status === 'confirmed' ? 0 : 1) - (b.status === 'confirmed' ? 0 : 1));
  return { made: abc?.made ?? null, rule: abc?.rule ?? '', homes: abc?.homes ?? null, cats };
}
/** one category's rows, each with its pre-work and the tier in force for each brand */
export function categoryRows(abc, choices = {}, id) {
  const c = (abc?.cats ?? []).find((x) => x.id === id); if (!c) return null;
  const rows = withTiers(c, choices);
  return {
    ...head(c, rows), summary: c.summary ?? null,
    items: rows.map(({ r, t }) => ({
      k: r.k, n: r.n, d: r.d ?? '', h: r.h, u: r.u, of: r.of ?? [], img: r.img ?? null, hex: r.hex ?? null, v: r.v ?? null, rg: r.rg ?? null,
      w: Array.isArray(r.w) ? r.w : [r.w ?? '', r.w ?? ''], pre: [r.p?.[0] ?? null, r.p?.[1] ?? null], tier: t.map((x) => x.t),
      changed: t.map((x) => (x.by ? { by: x.by, at: x.at, src: x.src } : null)),
    })),
  };
}
/** the keys of every row, for checking a choice */
export const keysOf = (abc) => new Set((abc?.cats ?? []).flatMap((c) => c.rows.map((r) => r.k)));

/** the whole catalogue as CSV, with the tiers in force (projects and use only) */
export function catalogueCsv(abc, choices = {}) {
  const q = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = [['Category', 'Section', 'Item', 'Description', 'HomeLane', 'DesignCafe', 'HomeLane set by', 'DesignCafe set by', 'HomeLane projects', 'DesignCafe projects', 'HomeLane use', 'DesignCafe use', 'Unit', 'Key'].join(',')];
  for (const c of abc?.cats ?? []) {
    const status = sectionOf(c.id)?.confirmed ? `Confirmed ${sectionOf(c.id).confirmed}` : 'Proposal';
    for (const { r, t } of withTiers(c, choices)) lines.push([c.label, status, r.n, r.d ?? '', t[0].t ?? 'none', t[1].t ?? 'none', t[0].by ? `${t[0].by} ${String(t[0].at).slice(0, 10)}` : 'pre-work', t[1].by ? `${t[1].by} ${String(t[1].at).slice(0, 10)}` : 'pre-work', r.h?.[0] ?? 0, r.h?.[1] ?? 0, r.u?.[0] ?? 0, r.u?.[1] ?? 0, c.unit, r.k].map(q).join(','));
  }
  return `${lines.join('\n')}\n`;
}
