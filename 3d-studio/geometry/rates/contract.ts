// The units of cost (PD, 19 Oct 2026: "as long as the placeholders are right and we are picking the correct units of
// cost ... the right numbers can be ingested very simply"). Every rate on a rate card has one unit, and costing
// multiplies it by a quantity in that unit: board by the sq ft cut, edge band by the metre banded, a hinge by the
// piece, a drawer's runners by the pair. This contract says which unit each rate must carry and what it is per, so a
// card with a wrong unit is refused before it prices anything, and a procurement card can be ingested from a CSV.

import type { Rate, RateCard } from '../costing.js';

export interface RateSlot {
  /** the rate's path on the card: boards.bwr-plywood.18, hardware.hinge; a pattern for families of rates */
  path: string | RegExp;
  unit: Rate['unit'];
  /** what one unit is: the quantity costing multiplies the rate by */
  per: string;
  /** a card must carry it (a pattern is never required) */
  required?: boolean;
}

export const RATE_CONTRACT: RateSlot[] = [
  { path: /^boards\.[a-z0-9-]+\.\d+$/, unit: 'sqft', per: 'sq ft of board cut, before the wastage costing adds' },
  { path: 'boards.bwr-plywood.18', unit: 'sqft', per: 'sq ft of 18 mm plywood cut', required: true },
  { path: /^finishes\.[a-z0-9-]+$/, unit: 'sqft', per: 'sq ft of one face (fronts: the outer face; glass and mirror: the pane)' },
  { path: 'liner', unit: 'sqft', per: 'sq ft of one face of balancing laminate', required: true },
  { path: /^stone\.[a-z0-9-]+$/, unit: 'sqft', per: 'sq ft of slab' },
  { path: 'edge_band.thin', unit: 'm', per: 'metre of edge banded, carcass (0.8 mm)', required: true },
  { path: 'edge_band.thick', unit: 'm', per: 'metre of edge banded, fronts (2 mm)', required: true },
  { path: 'hardware.hinge', unit: 'piece', per: 'hinge, with its mounting plate', required: true },
  { path: 'hardware.drawer_runner', unit: 'pair', per: 'drawer (a left and a right runner)', required: true },
  { path: 'hardware.lift_up', unit: 'pair', per: 'flap (two gas struts)' },
  { path: 'hardware.minifix', unit: 'set', per: 'joint (a cam and its bolt)', required: true },
  { path: 'hardware.dowel', unit: 'piece', per: 'dowel' },
  { path: 'hardware.shelf_support', unit: 'piece', per: 'shelf pin (four to a shelf)' },
  { path: 'hardware.leg', unit: 'piece', per: 'leg' },
  { path: 'hardware.skirting_m', unit: 'm', per: 'metre of skirting' },
  { path: 'hardware.handle', unit: 'piece', per: 'handle up to 200 mm' },
  { path: 'hardware.handle_long', unit: 'piece', per: 'handle over 200 mm' },
  { path: 'hardware.knob', unit: 'piece', per: 'knob' },
  { path: 'hardware.wall_hanger', unit: 'pair', per: 'wall-hung unit (a left and a right hanging bracket)', required: true },
  { path: 'hardware.anti_tip', unit: 'set', per: 'tall unit or wardrobe (a wall-fixing bracket with its screws and plugs)', required: true },
  { path: 'hardware.slide_set', unit: 'set', per: 'sliding wardrobe (its doors\' tracks, rollers, guides and soft close)' },
  { path: 'hardware.slide_set_light', unit: 'set', per: 'low cabinet with sliding shutters' },
  { path: /^hardware\.[a-z0-9_]+_m$/, unit: 'm', per: 'metre of profile or rail' },
  { path: 'labour.fabrication_sqft', unit: 'sqft', per: 'sq ft of board processed (cutting, edge banding, boring)', required: true },
  { path: /^delivery\.(packing|install|consumables)_(unit|piece)$/, unit: 'piece', per: 'cabinet (_unit) or loose piece such as a filler (_piece)' },
  { path: 'delivery.transport_m3', unit: 'm3', per: 'cubic metre packed, factory to warehouse to site' },
  // the price rule's inputs for work on site, curtains and blinds, and bought pieces (priceRule.ts)
  { path: /^site\.[a-z0-9_]+_sqft$/, unit: 'sqft', per: 'sq ft of the work, material and labour' },
  { path: /^site\.[a-z0-9_]+_rft$/, unit: 'rft', per: 'running foot of the work' },
  { path: /^site\.elec_point(_heavy)?$/, unit: 'point', per: 'electrical point, wired from the board' },
  { path: /^site\.(downlight)$/, unit: 'piece', per: 'light, supplied and fixed' },
  { path: /^site\.led_strip_roll$/, unit: 'roll', per: '5 m roll of LED strip with its driver, fixed' },
  { path: /^soft\.fabric_[a-z]+_m$/, unit: 'm', per: 'metre of curtain fabric' },
  { path: /^soft\.stitch_[a-z]+_panel$/, unit: 'piece', per: 'curtain panel stitched' },
  { path: /^soft\.(rod|track)_rft$/, unit: 'rft', per: 'running foot of rod or track, with its brackets' },
  { path: /^soft\.blind_[a-z_]+_sqft$/, unit: 'sqft', per: 'sq ft of blind' },
  { path: 'soft.fit_window', unit: 'window', per: 'window fitted' },
  { path: /^bought\.[a-z_]+$/, unit: 'piece', per: 'piece delivered, assembled or installed' },
];

/** Every rate on a card, by path. */
export function ratesOf(card: RateCard): { path: string; rate: Rate }[] {
  const out: { path: string; rate: Rate }[] = [];
  for (const [m, byT] of Object.entries(card.boards)) for (const [t, r] of Object.entries(byT)) out.push({ path: `boards.${m}.${t}`, rate: r });
  for (const [k, r] of Object.entries(card.finishes)) out.push({ path: `finishes.${k}`, rate: r });
  out.push({ path: 'liner', rate: card.liner });
  for (const [k, r] of Object.entries(card.stone ?? {})) out.push({ path: `stone.${k}`, rate: r });
  out.push({ path: 'edge_band.thin', rate: card.edge_band.thin }, { path: 'edge_band.thick', rate: card.edge_band.thick });
  for (const [k, r] of Object.entries(card.hardware)) out.push({ path: `hardware.${k}`, rate: r });
  out.push({ path: 'labour.fabrication_sqft', rate: card.labour.fabrication_sqft });
  for (const [k, r] of Object.entries(card.delivery ?? {})) out.push({ path: `delivery.${k}`, rate: r as Rate });
  for (const sec of ['site', 'soft', 'bought'] as const) for (const [k, r] of Object.entries(card[sec] ?? {})) out.push({ path: `${sec}.${k}`, rate: r });
  return out;
}

/** The contract slot a path falls under: an exact path first, then a pattern. */
export function slotOf(path: string): RateSlot | undefined {
  return RATE_CONTRACT.find((s) => s.path === path) ?? RATE_CONTRACT.find((s) => s.path instanceof RegExp && s.path.test(path));
}

export interface RateIssue { path: string; level: 'error' | 'warning'; message: string }

/** A rate card against the contract: every rate in its unit, low <= typical <= high, a source or marked assumed, and
 *  every required rate present. Errors stop a card from being used. */
export function validateRateCard(card: RateCard): RateIssue[] {
  const issues: RateIssue[] = [];
  const have = new Set<string>();
  for (const { path, rate } of ratesOf(card)) {
    have.add(path);
    const slot = slotOf(path);
    if (!slot) { issues.push({ path, level: 'error', message: `${path} is not a rate costing knows: no unit is set for it.` }); continue; }
    if (rate.unit !== slot.unit) issues.push({ path, level: 'error', message: `${path} is per ${rate.unit}; it must be per ${slot.unit} (${slot.per}).` });
    const nums = [rate.low, rate.typical, rate.high];
    if (nums.some((x) => typeof x !== 'number' || !Number.isFinite(x) || x < 0)) issues.push({ path, level: 'error', message: `${path}: low, typical and high must be numbers of 0 or more.` });
    else if (!(rate.typical > 0)) issues.push({ path, level: 'error', message: `${path}: the typical rate must be more than 0.` });
    else if (rate.low > rate.typical || rate.typical > rate.high) issues.push({ path, level: 'error', message: `${path}: low (${rate.low}) <= typical (${rate.typical}) <= high (${rate.high}) does not hold.` });
    if (!rate.assumed && !(rate.sources?.length)) issues.push({ path, level: 'warning', message: `${path}: no source, and not marked assumed.` });
  }
  for (const s of RATE_CONTRACT) if (s.required && typeof s.path === 'string' && !have.has(s.path)) issues.push({ path: s.path, level: 'error', message: `${s.path} is missing (per ${s.unit}: ${s.per}).` });
  if (!(card.gst_pct >= 0 && card.gst_pct <= 40)) issues.push({ path: 'gst_pct', level: 'error', message: `GST ${card.gst_pct}% is not a rate.` });
  return issues;
}

// ------------------------------------------------------------------ CSV in and out

export const RATE_CSV_HEADER = ['path', 'label', 'unit', 'per', 'low', 'typical', 'high', 'gst_included', 'assumed', 'sources', 'note'] as const;

const cell = (v: unknown) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

/** The card as a CSV a buyer can fill in: one row a rate, with the unit it must be in and what it is per. */
export function rateCardToCsv(card: RateCard): string {
  const rows = ratesOf(card).map(({ path, rate }) => [path, rate.label, rate.unit, slotOf(path)?.per ?? '', rate.low, rate.typical, rate.high,
    rate.gst_included ? 'yes' : 'no', rate.assumed ? 'yes' : 'no', (rate.sources ?? []).join(' | '), rate.note ?? ''].map(cell).join(','));
  return [RATE_CSV_HEADER.join(','), ...rows].join('\n') + '\n';
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some((c) => c.trim())) rows.push(row); row = []; }
    else cur += ch;
  }
  row.push(cur); if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}

const yes = (s: string | undefined) => /^(y|yes|true|1)$/i.test((s ?? '').trim());

function setRate(card: RateCard, path: string, rate: Rate): boolean {
  const [head, a, b] = path.split('.');
  if (head === 'boards' && a && b) { (card.boards[a] ??= {})[Number(b)] = rate; return true; }
  if (head === 'finishes' && a) { card.finishes[a] = rate; return true; }
  if (head === 'liner' && !a) { card.liner = rate; return true; }
  if (head === 'stone' && a) { (card.stone ??= {})[a] = rate; return true; }
  if (head === 'edge_band' && (a === 'thin' || a === 'thick')) { card.edge_band[a] = rate; return true; }
  if (head === 'hardware' && a) { card.hardware[a] = rate; return true; }
  if (head === 'labour' && a === 'fabrication_sqft') { card.labour.fabrication_sqft = rate; return true; }
  if (head === 'delivery' && a && card.delivery) { (card.delivery as Record<string, Rate>)[a] = rate; return true; }
  if ((head === 'site' || head === 'soft' || head === 'bought') && a && !b) { (card[head] ??= {})[a] = rate; return true; }
  return false;
}

/** A new card from a CSV of rates over a base card: each row replaces that rate, rows left out keep the base's.
 *  Refused rows (an unknown path, a wrong unit, bad numbers) come back as errors and are not applied. */
export function rateCardFromCsv(csv: string, base: RateCard, meta: { id: string; title: string; compiled: string; effective_from?: string }): { card: RateCard; issues: RateIssue[]; replaced: number } {
  const card: RateCard = { ...structuredClone(base), id: meta.id, title: meta.title, compiled: meta.compiled, ...(meta.effective_from ? { effective_from: meta.effective_from } : {}) };
  const [head, ...rows] = parseCsv(csv);
  const issues: RateIssue[] = [];
  const col = (name: (typeof RATE_CSV_HEADER)[number]) => head?.findIndex((h) => h.trim().toLowerCase() === name) ?? -1;
  for (const need of ['path', 'unit', 'typical'] as const) if (col(need) < 0) issues.push({ path: need, level: 'error', message: `The CSV has no "${need}" column.` });
  if (issues.length) return { card, issues, replaced: 0 };
  let replaced = 0;
  for (const r of rows) {
    const get = (name: (typeof RATE_CSV_HEADER)[number]) => { const i = col(name); return i >= 0 ? (r[i] ?? '').trim() : ''; };
    const path = get('path'), unit = get('unit') as Rate['unit'];
    const slot = slotOf(path);
    if (!slot) { issues.push({ path, level: 'error', message: `${path || '(no path)'} is not a rate costing knows.` }); continue; }
    if (unit !== slot.unit) { issues.push({ path, level: 'error', message: `${path} is given per ${unit || '(no unit)'}; it must be per ${slot.unit} (${slot.per}).` }); continue; }
    const typical = Number(get('typical').replace(/[,₹\s]/g, ''));
    const low = get('low') ? Number(get('low').replace(/[,₹\s]/g, '')) : typical;
    const high = get('high') ? Number(get('high').replace(/[,₹\s]/g, '')) : typical;
    if (![low, typical, high].every((x) => Number.isFinite(x) && x >= 0) || !(typical > 0) || low > typical || typical > high) {
      issues.push({ path, level: 'error', message: `${path}: low ${get('low') || '-'}, typical ${get('typical') || '-'}, high ${get('high') || '-'} are not a valid range.` }); continue;
    }
    const prev = ratesOf(base).find((x) => x.path === path)?.rate;
    const sources = get('sources') ? get('sources').split('|').map((x) => x.trim()).filter(Boolean) : [];
    const rate: Rate = { label: get('label') || prev?.label || path, unit, low, typical, high, sources,
      ...(yes(get('gst_included')) ? { gst_included: true } : {}), ...(yes(get('assumed')) ? { assumed: true } : {}), ...(get('note') ? { note: get('note') } : {}) };
    if (setRate(card, path, rate)) replaced++;
    else issues.push({ path, level: 'error', message: `${path}: this card has no place for it.` });
  }
  issues.push(...validateRateCard(card).filter((x) => !issues.some((y) => y.path === x.path && y.message === x.message)));
  return { card, issues, replaced };
}
