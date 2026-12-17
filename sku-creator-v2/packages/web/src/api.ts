// The screens talk to v2's server on their own origin: the session cookie it set when the page opened carries them,
// and a person's sign-in says who acts. The server keeps who on every change, checks it against their role, and every
// change can be undone from Activity.

export class ApiError extends Error { status = 0; }

const listeners = new Set<() => void>();
let signedOut: (() => void) | null = null;
/** the sign-in ended (a passcode changed, an admin switched them off): back to the sign-in */
export const onSignedOut = (f: () => void) => { signedOut = f; };
/** something changed: every screen reloads what it shows */
export function onChange(f: () => void) { listeners.add(f); return () => { listeners.delete(f); }; }
export const changed = () => listeners.forEach((f) => f());

/** Whose prices the screens show (PD, 9 Nov 2026: "if I select DesignCafe from my dropdown somewhere, it should show me
 *  the price version for DesignCafe"): a brand and a city, chosen in the top bar and kept in this browser. The base is
 *  HomeLane's in Bengaluru, the version's own; any other is priced on that brand's list for that city. */
export interface PricesAt { brand: string; city: string }
export const BASE_AT: PricesAt = { brand: 'homelane', city: 'Bengaluru' };
let at: PricesAt = (() => { try { const x = localStorage.getItem('v2.pricesAt'); return x ? { ...BASE_AT, ...(JSON.parse(x) as PricesAt) } : BASE_AT; } catch { return BASE_AT; } })();
export const pricesAt = () => at;
export const isBase = (x: PricesAt = at) => x.brand === BASE_AT.brand && x.city === BASE_AT.city;
/** choose whose prices: every screen reads again */
export function setPricesAt(x: PricesAt) { at = x; try { localStorage.setItem('v2.pricesAt', JSON.stringify(x)); } catch { /* nothing kept */ } changed(); }

export async function get<T>(path: string, q: Record<string, string | undefined> = {}): Promise<T> {
  // the catalogue prices for the brand and city chosen
  // (price_brand: the catalogue's own brand is a product's maker)
  // a brand always (its own levels apply in Bengaluru too); a city only when it isn't Bengaluru, the standard
  if (path.startsWith('/catalogue')) q = { ...q, price_brand: at.brand, ...(at.city !== BASE_AT.city ? { price_city: at.city } : {}) };
  const qs = Object.entries(q).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).join('&');
  const r = await fetch(`/api${path}${qs ? `?${qs}` : ''}`, { credentials: 'same-origin' });
  return reply<T>(r);
}

async function reply<T>(r: Response): Promise<T> {
  const j = await r.json().catch(() => ({ error: r.statusText }));
  if (r.status === 401 && (j as { sign_in?: boolean }).sign_in) signedOut?.();
  if (!r.ok) throw Object.assign(new ApiError((j as { error?: string }).error ?? r.statusText), { status: r.status });
  return j as T;
}

export async function post<T>(path: string, body: Record<string, unknown> = {}): Promise<T> {
  const r = await fetch(`/api${path}`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await reply<T>(r);
  changed();
  return j;
}

/** A question asked by POST that changes nothing (a preview, a turn of a conversation): the screens don't reload. */
export async function ask<T>(path: string, body: Record<string, unknown> = {}): Promise<T> {
  const r = await fetch(`/api${path}`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return reply<T>(r);
}

// --- who is signed in, and what their role may do
export type Cap =
  | 'see.costs' | 'see.activity' | 'see.agents' | 'see.factory'
  | 'items.draft' | 'masters.edit' | 'masters.retire' | 'prices.edit' | 'erp.propose' | 'checks.run' | 'agents.run'
  | 'items.checkin' | 'items.approve' | 'items.publish' | 'masters.approve' | 'prices.publish' | 'erp.approve' | 'approve.own'
  | 'undo.own' | 'undo.any' | 'people.manage' | 'roles.manage' | 'policy.manage' | 'discount.manage' | 'discount.approve';
export interface Me { id: string | null; name: string; kind: 'person' | 'agent' | 'system'; role: string; role_name: string; caps: Cap[]; scope: string[]; passcode: boolean }
export interface SignInPerson { id: string; name: string; role: string; passcode: boolean }
export interface CapDef { key: Cap; group: 'See' | 'Make' | 'Approve' | 'Undo' | 'Admin'; label: string; what: string; agent: boolean; scoped?: boolean }
export interface Role { key: string; name: string; about: string; caps: Cap[]; scope: string[]; built_in: boolean; state: 'live' | 'removed'; made_by: string; made_at: string; changed_by: string | null; changed_at: string | null; holders: string[] }
export interface Person { id: string; name: string; kind: 'person' | 'agent'; role: string; state: 'active' | 'off'; passcode: boolean; made_by: string; made_at: string; last_seen: string | null }
export interface OrgMember { id: string; name: string; level: 1 | 2 | 3 | 4; reports_to: string | null; person_id: string | null; scope: { cities?: string[]; units?: string[]; brands?: string[] }; cap_pct: number | null; cap_rs: number | null; external_ref: string | null; state: 'active' | 'off'; made_by: string; made_at: string }
export interface OrgData { levels: { level: number; name: string; role: string | null }[]; members: OrgMember[]; check: { ok: boolean; members: number; problems: { id: string | null; problem: string }[] }; people: { id: string; name: string; role: string; state: string }[] }
export interface Access { caps: CapDef[]; roles: Role[]; people: Person[]; categories: { key: string; items: number }[] }
export interface MasterRequest {
  id: number; kind: string; code: string; change: { data?: Record<string, unknown>; state?: string; is_new?: boolean; was?: Record<string, unknown> | null };
  state: 'open' | 'approved' | 'refused' | 'withdrawn'; made_by: string; made_at: string; reason: string | null; source: string;
  decided_by: string | null; decided_at: string | null; why: string | null; applied: number | null; yours?: boolean; may_decide?: boolean;
}
export interface Approvals {
  items: { id: number; code: string; sku_id: string; state: string; made_by: string; made_at: string; reason: string | null; risk: string | null; check_ok: boolean | null; no_worse: boolean; category: string | null; yours: boolean; may_approve: boolean; may_publish: boolean;
    /** a new module: waiting for the core design team's check-in, or who checked it in */
    checkin?: 'waiting' | { by: string; at: string } | null; version_id?: string }[];
  prices: { id: string; changes: number; makers: string[]; check: { ok: boolean; fresh: boolean; changed: number } | null; yours: boolean; may_publish: boolean } | null;
  masters: MasterRequest[]; decided: MasterRequest[];
  sets: SetRow[];
  erp: { waiting: number; ready: number; may_approve: boolean; rows: { id: number; code: string; sku_id: string; made_by: string; made_at: string; empty: string[] }[] };
  may: { items: boolean; masters: boolean; prices: boolean; erp: boolean; own: boolean };
}

// --- shapes the server sends
export interface VersionRecord {
  id: string; state: 'new' | 'latest' | 'old'; parent: string | null; cities: string[]; engine: string; reason: string;
  made_by: string; made_at: string; published_by: string | null; published_at: string | null; publish_note: string | null; snapshot: string | null;
}
export interface Overview {
  latest: VersionRecord | null;
  new: (VersionRecord & { changes: number; check: { ok: boolean; at: string; fresh: boolean } | null }) | null;
  items: number; masters: Record<string, number>; rules: number; proposals: number; sets: number;
}
export interface Change {
  id: number; at: string; who: string; action: string; version_id: string | null; subject: string; before: unknown; after: unknown;
  evidence: string | null; reason: string | null; undoes: number | null; undone_by: number | null; why_not: string | null;
  /** a cost or policy change, its values held back from a role that doesn't see costs */
  hidden?: 'costs';
}
export interface BoqLine { key: string; item: string; group: string; part: string | null; qty: number; unit: string; rate: number; cost: number; markup: number; price: number; source: string }
export interface Priced {
  price: number | null; cost: number | null; margin_pct: number | null; basis: string; class: string; missing: string[]; window: { low: number; target: number; high: number } | null; lines: BoqLine[];
  /** priced by Nucleus's bill: its product, markup and what a rule assumed; or why it is V2's own price */
  nucleus?: { product: number | null; product_name: string | null; markup: number | null; assumed: string[]; why: string | null };
  /** a size it isn't made at: each axis it misses, and the size it is priced, costed and drawn at (8 Nov 2026) */
  off_size?: string[]; at?: Record<string, number>;
}
export interface CheckResult {
  version: string; against: string | null; content: string; at: string; ok: boolean; cities: string[]; channels: string[]; brands: string[]; items: number;
  priced: { before: number | null; after: number };
  lost_price: { code: string; city: string; missing: string }[];
  selling_differs: { code: string; city: string; brand: string; cost_price: number | null; selling_price: number | null }[];
  rates_changed: { key: string; city: string; unit: string; before: number | null; after: number | null }[];
  policy_changed: { layer: string; key: string; before: unknown; after: unknown }[];
  rules_newly_broken?: { code: string; rule: string; message: string }[];
  rules_sweep?: { items: number; ms: number };
  offers?: { items: number; added: number; withheld: number; unpriced: { code: string; slot: string; finish: string; why: string; rule?: string; tier?: 'must' | 'good' }[]; changed: { code: string; slot: string; added: string[]; withheld: string[] }[] };
  moves: { code: string; category: string; before: number | null; after: number | null; pct: number | null }[];
  summary: { changed: number; unchanged: number; median_pct: number | null; p10_pct: number | null; p90_pct: number | null; by_category: Record<string, { items: number; median_pct: number }> };
  not_yet: string[];
}
export interface Proposal {
  id: number; kind: 'item'; sku_id: string; version_id: string; code: string; from_code: string | null;
  state: 'draft' | 'checked' | 'approved' | 'published' | 'refused';
  made_by: string; made_at: string; reason: string | null;
  check_result: { ok: boolean; stops: string[]; settings: number; finishes: number; priced: number; ms: number; against: string; prices: { setting: string; price: number | null }[]; rules: { level: string; code: string; message: string }[]; no_worse?: NoWorse } | null;
  checked_at: string | null; approved_by: string | null; approved_at: string | null; published_at: string | null; refused_why: string | null;
  /** phase 5: the agent run that made it, the Checker's grade and findings, and the evidence for each value */
  run_id?: number | null; risk?: 'low' | 'medium' | 'high' | null; findings?: string[] | null;
  evidence?: { field: string; value?: unknown; source: string; locator?: string; quote?: string; assumed?: boolean }[] | null;
  /** the change set it is one item of (6 Nov 2026): decided with the set */
  set_id?: number | null;
}
export interface Master {
  id: number; kind: 'material' | 'finish' | 'shade' | 'hardware'; code: string; state: 'live' | 'closed' | 'discontinued'; source: string; made_by: string; made_at: string; replaces: number | null; uses?: number;
  data: { name: string; finish_code?: string; hex?: string | null; surface?: string | null; roughness?: number | null; metalness?: number | null; texture?: string | null;
    erp_code?: string | null; hl_code?: string | null; vendor?: string | null; family?: string | null; shade_no?: string | null; use_on?: string[]; availability?: string | null;
    /** hardware: its make, its kind and model */
    make?: string | null; category?: string | null; model?: string | null };
}

// --- finishes offered by rule (5 Nov 2026)
export interface OfferRule {
  name: string; on: boolean; action: 'offer' | 'withhold'; tier?: 'must' | 'good'; finishes: string[]; shades?: string[];
  where: { categories?: string[]; slots?: string[]; substrates?: string[]; items?: string[]; except?: string[] }; note?: string;
}
export interface Reach { items: number; slots: number; added: number; withheld: number; sample: string[] }
export interface OffersData {
  version: VersionRecord; latest: string;
  rules: (OfferRule & { id: string; reach?: Reach; latest: OfferRule | null })[];
  removed: (OfferRule & { id: string })[];
  against_latest: { items: number; added: number; withheld: number; changed: OfferChanged[] } | null;
  known: { slots: { key: string; items: number; labels: string[]; substrates: string[] }[]; categories: { key: string; items: number }[]; finishes: { code: string; name: string; shades: number }[] };
  chat: { ready: boolean };
}
export interface OfferChanged { code: string; slot: string; added: string[]; withheld: string[] }
export interface OfferChange { id: string; rule: OfferRule | null }
export interface OfferPreview { items: number; added: number; withheld: number; changed: OfferChanged[]; unpriced: { code: string; slot: string; finish: string; why: string; rule?: string; tier?: 'must' | 'good' }[]; rules: Record<string, Reach> }
export interface ChatTurn { run: number; state: string; cost_usd: number; reply: string; proposal: { changes: OfferChange[]; preview: { items: number; added: number; withheld: number; unpriced: number } } | null }

// --- change sets (6 Nov 2026): one change over many items, or a shade or finish retired with its replacement
export type SetKind = 'bulk' | 'retire' | 'shades' | 'masters' | 'items' | 'withdraw';
export interface ItemEditBody {
  params?: Record<string, { min_value?: number | null; max_value?: number | null; step?: number | null; default_value?: number | string | boolean }>;
  slots?: Record<string, { default_shade_code?: string | null; add?: { finish_code: string; shade_code?: string | null }[]; remove?: string[] }>;
}
export interface PlannedItem { sku_id: string; code: string; name: string; category: string; changes: string[]; price_before: number | null; price_after: number | null }
export interface SetPlan {
  kind: SetKind; title: string; items: PlannedItem[]; skipped: { code: string; why: string }[]; open: { code: string; proposal: number }[];
  prices: { moved: number; up: number; down: number };
  master?: { kind: 'shade' | 'finish'; code: string; name: string; state: string; to: string; replacement: string; replacement_name: string; needs_default: number; suggest_default: string | null };
  card?: (CardRow & { state: 'new' | 'known' | 'skip'; code: string | null; why: string })[];
}
/** a row of a vendor's shade card (6 Nov 2026): a workbook's, or what the Librarian read off a PDF */
export interface CardRow { sheet: string; row: number; name: string; shade_no?: string | null; hl_code?: string | null; vendor?: string | null; family?: string | null; type?: string | null; category?: string | null; status?: string | null; remarks?: string | null; finish?: string | null }
export interface CardSheet { name: string; header: string[]; rows: CardRow[]; categories: string[]; finish: string | null }
/** a failing version against its live version: what only it has; none, and it may go live (PD, 6 Nov 2026) */
export interface NoWorse { ok: boolean; new: string[]; live_stops: string[] }
export interface SetCheck { against: string; at: string; ms: number; items: number; pass: number; no_worse: number; fail: { code: string; sku_id: string; stops: string[]; before: boolean; no_worse: boolean; new: string[] }[] }
export interface SetRow {
  id: number; kind: SetKind; title: string; state: 'draft' | 'checked' | 'approved' | 'published' | 'refused' | 'undone'; items: number; made_by: string; made_at: string; reason: string | null;
  check: SetCheck | null; yours: boolean; may_check: boolean; may_approve: boolean; may_publish: boolean; may_refuse: boolean;
}
export interface SetDetail {
  id: number; kind: SetKind; title: string; state: SetRow['state']; made_by: string; made_at: string; reason: string | null; check_result: SetCheck | null;
  approved_by: string | null; published_at: string | null; refused_why: string | null;
  spec: { skipped: { code: string; why: string }[]; master?: SetPlan['master'] };
  members: (Partial<PlannedItem> & { id: number; sku_id: string; code: string; state: Proposal['state']; ok: boolean | null; no_worse: NoWorse | null; stops: string[]; refused_why: string | null })[];
}

// --- the approval policy (6 Nov 2026): rules that let low-risk changes go live without a second person, all off to start
export interface ApprovalRule { key: string; label: string; what: string; params?: Record<string, { label: string; value: number; unit: string }>; on: boolean; values: Record<string, number>; changed_by: string | null; changed_at: string | null }
export interface PolicyWaiting { target: { kind: string; id: number }; label: string; rule: string | null; why: string }
export interface PolicyDone { rule: string | null; why: string; done: string | null; error?: boolean }

// --- the Configurator (7 Nov 2026): a live item at a setting, every option V2 holds for it, and why where the dump can't
export interface ConfShade { code: string; name: string; hex: string | null; state: string; why: string | null; note: string | null }
export interface Configuration {
  item: { sku_id: string; version_id: string; code: string; name: string; category: string; version_no: number; generator: string | null; model: boolean; closed: { why: string; rule: string | null; at: string; by: string } | null; evidence: number };
  on: 'latest' | 'new'; version: string; latest: string; new: string | null; nucleus_on: { latest: boolean; new: boolean };
  blocked: string[];
  setting: { params: Record<string, number | string | boolean>; picks: Record<string, string | null>; product: number | null; city: string | null; drawer: number | null };
  module: { id: number; code: string | null; name: string | null; class: string | null; gola: boolean; product: number | null; fronts: number; panels: number; kit: number } | null;
  nucleus_city: string | null; nucleus_why: string | null;
  options: {
    sizes: { key: string; label: string; unit: string | null; min: number | null; max: number | null; step: number | null; default: number | string | boolean; value: number; why: string | null; source: string | null;
      /** its own range and step, when another step is tried; why its steps are not a person's to change; why the step tried can't be */
      own: { min: number | null; max: number | null; step: number | null; default: number | string | boolean } | null; lock: string | null; step_why: string | null;
      /** the steps lib.steps holds this axis to, and what it says of a step that isn't one or a multiple */
      rule_step: number | null; off_rule: string | null }[];
    choices: { key: string; label: string; value: string; default: string; options: { value: string; label: string; why: string | null; note: string | null }[] }[];
    slots: { key: string; label: string; board: string | null; own: string | null; value: string | null; in_bill: boolean; finishes: { code: string; name: string; shades: ConfShade[]; priced: number | null; closed: number }[]; withheld: { finish: string; name: string; rule: string }[]; added: { finish: string; rule: string }[] }[];
    products: { id: number; name: string; markup?: number; own: boolean }[];
    cities: string[];
    hinge: { make: string; model: string | null; part_no: string | null; priced: string | null } | null;
    drawers: { id: number; name: string; make: string | null; fits: string[]; h: [number, number] | null; d: [number, number] | null; why: string | null; chosen: boolean; ruled: boolean }[];
    drawer_fronts: { name: string; h: number }[];
    internals: { section: string; own: { set: number; name: string } | null; options: { set: number; name: string; why: string }[] }[];
  };
  store: { code: string; why: string | null; source: string | null } | null;
  price: (Priced & { nucleus?: Priced['nucleus'] & { drawers?: { front: string; id: number; name: string; chosen: boolean }[] } }) | null;
  gaps: string[];
}

/** An item's drawings at a configuration (GET /items/:sku/drawings): views for everyone, the factory's parts for a role
 *  that sees them. */
export interface Drawings {
  item: { sku_id: string; version_id: string; code: string; name: string; category: string; generator: string | null; closed: { why: string } | null };
  title: string; size: { w: number; h: number; d: number } | null; basis: string; product: string | null; front: string | null; carcass: string | null;
  on: 'latest' | 'new'; version: string;
  views: { plan: string; front: string; side: string; section: string } | null; model: boolean; factory: boolean;
  drilling: {
    holes: number; hinges: number; panels: number; summary: { purpose: string; count: number }[]; notes: string[];
    issues: { n: number; level: 'error' | 'warning'; panel: string; message: string }[];
    hinge_marks: { door: string; edge: string; index: number; from_bottom: number; plate_on: string | null }[];
    sheets: { ref: string; group: string; /** the part it is on the canvas */ k: number; length: number; width: number; thickness: number; face_a: string; face_b: string; holes: number; by: Record<string, number>;
      dimensioned: { purpose: string; side: string; side_label: string; x: number; y: number; dia: number; depth: number }[]; svg: string }[] | null;
  } | null;
  cut_list: {
    source: 'nucleus' | 'model'; totals: { panels: number; area_sqm: number; sheets: number; edge_band_m: number };
    panels?: { group: string; name: string; qty: number; length: number; width: number; thickness: number | null; board: string; finish: string; inside: string | null; band: string; band_m: number }[];
    boards?: { board: string; thickness: number | null; colour: string; pieces: number; area_sqm: number; sheets: number; utilisation: number; oversize: string[] }[];
    edge_band?: { band: string; metres: number }[]; notes?: string[];
  } | null;
  bom: { source: 'nucleus' | 'model'; coded: number; of: number; lines?: { kind: string; description: string; qty: number; unit: string; on: string[]; nucleus: string | null; sap: string | null; basis: string }[] } | null;
  agree: { of: number; same: number; differs: { part: string; bill: string; drawn: string }[]; not_drawn: string[]; drawn_only: string[] } | null;
  notes: string[];
}

/** Create by asking Claude (7 Nov 2026): a turn of the conversation, with a live module at a setting or a draft. */
export interface CreateCard {
  kind: 'live' | 'draft'; code?: string; name?: string; sku_id?: string; version_id?: string; price?: number | null;
  setting?: Record<string, number | string | boolean>; picks?: Record<string, string>; drawer?: number | null; product?: number | null;
  proposal?: number; state?: string; risk?: string | null; check_ok?: boolean | null; stops?: string[];
}
export interface CreateTurn { run: number; state: string; cost_usd: number; reply: string; card: CreateCard | null;
  /** the Create form as Claude filled it, why each value, and where each comes from as the form's Check found it */
  form: { from_sku: string; fronts_from: string; code: string; name: string; reason: string; sizes?: Record<string, { min?: number; max?: number; step?: number; default?: number }>; shades?: Record<string, string>; handle?: string } | null;
  why: Record<string, string> | null; evidence: { field: string; locator?: string }[] | null }
export interface CreateData { ready: boolean; may: boolean; drafts: { id: number; code: string; name: string; sku_id: string; version_id: string; made_at: string; reason: string | null; risk: string | null; stands: string; why: string | null }[] }

/** The core design team's queue (GET /checkin). */
export interface CheckinItem {
  id: number; code: string; name: string; category: string; sku_id: string; version_id: string; from_code: string | null; made_by: string; made_at: string; reason: string | null; run: number | null;
  state: 'waiting' | 'checked in' | 'sent back' | 'not checked yet';
  checked_in: { by: string; at: string } | null; sent_back: { by: string; why: string } | null;
  risk: string | null; findings: string[]; evidence: { field: string; value?: unknown; source: string; locator?: string; quote?: string; assumed?: boolean }[];
  check: { ok: boolean; stops: string[]; price: number | null; settings: number; finishes: number; priced: number } | null;
  yours: boolean; may_checkin: boolean; may_send_back: boolean;
}

// --- the standard discount (10 Nov 2026)
export interface DiscountBand { from: number; pct: number }
export interface DiscountSchedule { bands: Record<string, DiscountBand[]>; note?: string; decided?: string }
export interface ScheduleProblem { class: string; from: number; pct: number; why: string; headroom_pct?: number }
export interface ScheduleData { version: string; schedule: DiscountSchedule | null; latest: DiscountSchedule | null; problems: ScheduleProblem[]; classes: string[]; from_offer: DiscountSchedule; may_edit: boolean }
export interface SimLineOut { id?: string; class: string; mrp: number; scheduled: number; headroom?: number | null; applied: number; capped: boolean; uncosted: boolean }
export interface SimResult { version: string; value: number; lines: SimLineOut[]; overall: number; off: number; capped: number; scheduled: boolean; unpriced: string[] }

// --- authority and quota (discount system step 3, 10 Nov 2026)
export interface LadderRow { pct: number; rs: number | null }
export interface Ladder { levels: Record<string, LadderRow>; floor_override: number[]; note?: string; decided?: string }
export interface QuotaRule { unit: 'rupees'; period: 'month' | 'quarter'; per_level: Record<string, number>; rollover: boolean; note?: string; decided?: string }
export interface FlowRule { routing: 'lowest_able' | 'direct_first'; sla_hours: number; grant_days: number; tolerance_pct: number; reasons: string[]; note?: string; decided?: string }
export interface AuthorityData {
  version: string; ladder: Ladder | null; quota: QuotaRule | null; flow: FlowRule | null; latest: { ladder: Ladder | null; quota: QuotaRule | null; flow: FlowRule | null };
  problems: { level?: number; member?: string; why: string }[]; start: { ladder: Ladder; quota: QuotaRule; flow: FlowRule }; may_edit: boolean;
}
// --- requests and grants (step 4)
export interface DiscountRequest {
  id: number; quote: string; requester: string; requester_name: string; value: number; amount: number; pct: number; reason_code: string | null; reason_text: string | null;
  state: 'pending' | 'granted' | 'declined' | 'cancelled' | 'refused'; approver: string | null; approver_name: string | null; approver_level: number | null; needed_level: number | null;
  due_at: string | null; escalations: number; flagged: boolean; decision: 'approved' | 'countered' | 'declined' | null; decided_by_name: string | null; decided_at: string | null;
  decided_amount: number | null; decline_reason: string | null; refused_why: string | null; raised_by: string; raised_at: string;
}
export interface DiscountGrant { id: number; request_id: number; quote: string; member_name: string; amount: number; pct: number; quote_value: number; given_by_name: string; granted_at: string; expires_at: string; state: 'active' | 'applied' | 'expired' | 'void'; ended_why: string | null }
export interface DiscountEvent { id: number; request_id: number; kind: string; actor: string; at: string; note: string | null; rule: string | null; quote?: string; requester_name?: string }
export interface RequestsData { requests: DiscountRequest[]; flow: FlowRule; flow_published: boolean; me: string | null; may_decide: boolean }
export interface RequestDetail { request: DiscountRequest; events: DiscountEvent[]; grants: DiscountGrant[] }
export interface QuotaRow { member: string; name: string; level: number; period: string; allocated: number; used: number; left: number; virtual: boolean; reports_to: string | null }
export interface QuotaData { rule: QuotaRule | null; rows: QuotaRow[]; me: string | null; may_transfer?: boolean }
