import type {
  RuleContext, RuleOutcome,
  ExtractionResult, InterfaceMatch, KitchenStyle, Meta, ModuleFront, ModuleSpec, Parameter, PresetComponent, PresetPlace, ReferenceDoc, ReviewEvent, Shade, Sku, SkuKind, ValidationIssue, VersionBody, VersionFull, VersionState,
} from '@sku/core';
import { at } from './look';

export interface Bundle {
  sku: Sku;
  versions: { id: string; version_no: number; state: VersionFull['state']; published_at: string | null }[];
  version: VersionFull;
  references: (ReferenceDoc & { file_name?: string; byte_size?: number; pages?: string | null })[];
  events: ReviewEvent[];
  validation: ValidationIssue[];
  matches: InterfaceMatch[];
  /** the construction rulebook's outcome for this version, and the context it used */
  rules?: RuleOutcome | null;
  rule_context?: RuleContext | null;
}

export interface LibraryRow {
  id: string; code: string; name: string; kind: Sku['kind']; status: Sku['status']; brand: string | null;
  category_code: string; category_name: string; latest_version_id: string; latest_version_no: number;
  latest_state: VersionFull['state']; current_version_id: string | null; thumbnail_key: string | null;
  reference_count: number; error_count: number; updated_at: string;
  build: { generator_key: string | null; width_mm: number | null; depth_mm: number | null; height_mm: number | null; parameters: VersionBody['parameters']; shades: Record<string, string> };
  /** the live version's definition, when it isn't the version in `build` (null when there is no live version, or it is that one) */
  live_build?: LibraryRow['build'] | null;
  // maker-checker: who made the open version, when it was sent, what a Category checker said
  maker: string | null; edited_by: string[]; submitted_at: string | null; submitted_by: string | null;
  sent_back: boolean; last_sent_back: { actor: string; comment: string; at: string } | null;
  // the live version, when there is one
  live_version_no: number | null; live_at: string | null; approved_by: string | null; live_thumbnail_key: string | null;
  live_pricing_model: VersionFull['pricing_model']; live_pricing: VersionFull['pricing'] | null;
  live_width_mm: number | null; live_depth_mm: number | null; live_height_mm: number | null;
}

export interface Pipeline { drafts: number; in_check: number; live: number; my_drafts: number; to_check: number; checker: boolean }
/** the live catalogue's push to SpaceCraft (server/src/services/catalogue.ts) */
export interface SyncStatus {
  every_min: number | null; running: boolean; trigger: string | null; started_at: string | null; finished_at: string | null;
  last_error: string | null; output: string[]; next_check_at: string | null; up_to_date: boolean;
  last_release: { id: number; no?: number; at: string; by: string; trigger: string; count: number; retired: number; added: number; changed: number; removed: number; reason?: string | null; rollback_of?: number | null } | null;
}
/** a release as its change record shows it: who, when, why, what changed, and the release it rolled back to */
export interface ReleaseRecord { id: number; no: number; created_at: string; created_by: string; trigger: string; reason: string | null; rollback_of: number | null; rules: string | null;
  count: number; retired_count: number; changes: { added: { code: string }[]; changed: { code: string }[]; removed: { code: string }[] } }
/** sign-in (server services/auth.ts): on once anyone has a passphrase */
export interface AuthMe { required: boolean; name: string | null; mode: 'open' | 'service' | 'signed-in' | 'guest'; people: { name: string; has_passphrase: boolean }[] }
/** the HomeLane Store as a source (server services/store.ts) */
export interface StoreRow { sku: string; name: string; url: string; section: string; category_code: string; brand: string | null; price: number | null; mrp: number | null; dims_text: string | null;
  w_mm: number | null; d_mm: number | null; h_mm: number | null; options: Record<string, string>; image: string | null; skipped: string | null; sku_id: string | null; sku_code: string | null; sku_status: string | null }
export interface StoreJob { kind: 'read' | 'make' | null; running: boolean; started_at: string | null; finished_at: string | null; by: string | null; total: number; done: number; made: number; sent: number; skipped: Record<string, number>; errors: string[]; note: string | null }
export interface StoreSummary { sections: { path: string; label: string; category: string }[]; by: { section: string; category_code: string; n: number; sized: number; made: number; live: number; skipped: number; read_at: string | null }[];
  why: { why: string; n: number }[]; job: StoreJob }
export interface Checker { name: string; added_by: string; created_at: string; /** may approve versions they worked on (db/migrations/013) */ self_approve?: boolean }

const ACTOR_KEY = 'sku-creator.actor';
export function getActor(): string {
  try { return localStorage.getItem(ACTOR_KEY) || ''; } catch { return ''; }
}
export function setActor(name: string) {
  try { localStorage.setItem(ACTOR_KEY, name); } catch { /* private mode */ }
}

/** a kitchen style as the Kitchen styles page shows it (server/src/services/kitchenStyles.ts) */
export type KitchenStyleRow = KitchenStyle & { problems: string[]; not_offered: string[] };
export interface KitchenStyles { styles: KitchenStyleRow[]; shades: Record<string, Shade>; kitchen_finishes: string[]; unit_finishes?: Record<'kitchen' | 'wardrobe' | 'tv', string[]> }

/** a shade as the Core finish board shows it (server/src/routes/shades.ts) */
export interface BoardShade extends Shade {
  hl_code: string | null; erp_code: string | null; shade_no: string | null; vendor: string | null; family: string | null; surface: string | null;
  use_on: string[]; availability: 'all_cities' | 'select_cities' | 'ending' | null;
  colour_source: 'image' | 'ral' | 'ral-design' | null; colour_ref: string | null; texture_url: string | null;
  /** what the Core Finish Sheet says; null: not on the sheet */
  sheet: null | {
    file?: string; tabs: { tab: string; row: number }[]; ranges?: string[]; eb_code?: string; eb_match?: string; applications?: string;
    customer_type?: string; remarks?: string; thickness?: string; status_text: string; limited_in?: string[]; also_codes?: string[];
  };
  used_by_skus: number; used_by_styles: number;
  /** a colour not on the sheet: the sheet shade the Category team says it is */
  sheet_code?: string | null; sheet_code_by?: string | null; sheet_code_at?: string | null;
}
export interface ShadeBoard { shades: BoardShade[]; finishes: { code: string; name: string }[]; imported: { at: string | null; by: string | null; file: string | null } | null }

/** the Next page (server/src/services/next/rank.ts) */
export type NextBasis = 'real' | 'estimate' | 'test' | 'collected';
export interface NextOpportunity {
  id: string; kind: 'build' | 'carpentry' | 'price' | 'direction' | 'finish' | 'demand' | 'quality';
  title: string; summary: string; area: string; stake_inr: number | null; rank_value: number; tier: 'now' | 'next' | 'watch'; basis: NextBasis;
  themes: { id: string; title: string; weight: number }[];
  evidence: { text: string; source: string; basis: NextBasis }[];
  items: { label: string; detail?: string; value?: number; module_id?: number; sku_id?: string; shade?: string }[];
  actions: { label: string; href: string }[];
  call: { call: 'doing' | 'not_now' | 'done'; note: string | null; by_name: string; at: string } | null;
}
export interface NextData {
  opportunities: NextOpportunity[]; at: string; direction_source: string;
  themes: { id: string; title: string; says: string; weight: number; weight_by?: string | null }[];
  sources: { id: string; label: string; basis: NextBasis; ok: boolean; detail: string }[];
}

/** the catalogue (server/src/services/control) */
export type CtlSource = 'sim' | 'data';
export type CtlState = 'live' | 'closed_new' | 'discontinued';
export type CtlStage = 'designing' | 'booked' | 'production' | 'installation' | 'handed' | 'cancelled' | 'quoted';
export interface CtlUsage { projects: number; units: number; in_flight: number; designs: number; last: string | null; months: number[]; by_stage: Partial<Record<CtlStage, number>>; last_install_by: string | null }
export interface CtlSwitched { state: CtlState; by: string | null; at: string | null; reason: string | null; switch_id: number | null; via?: string }
export interface CtlFlag { id: string; tone: 'act' | 'review' | 'info'; title: string; detail: string; refs: string[]; basis: 'simulated' | 'real' | 'catalogue' | 'test'; ask: string }
export interface CtlSku { code: string; name: string; sku_id: string; version_id: string; module_id: number | null; module_combo?: string | null; status: 'current' | 'discontinued'; closeups: string[]; category_code: string; category_name: string; kind: string; width_mm: number | null; group: string; group_label: string;
  product_line: string | null; thumbnail: string | null; price: number | null; state: CtlState; because: string | null; because_label: string | null; usage: CtlUsage; flag: 'not_used' | 'barely' | null; parts: number }
/** a maker's handle model (catalogues/handles-*.json): its order number, size and finish as the maker's own page states them */
export interface CtlHandle { make: string; make_label: string; order_no: string; model: string; type: 'bar' | 'knob' | 'profile' | 'insert'; style: string | null; cc_mm: number | null;
  l_mm: number | null; w_mm: number | null; h_mm: number | null; material: string | null; finish: string; fits: 'bar' | 'long' | 'knob' | null; url: string; fits_units: number }
export interface CtlInput { ref: string; cls: string; label: string; unit: string | null; rate_key: string | null; rate: number | null; finish?: string | null; hex?: string | null; texture_url?: string | null; handle?: CtlHandle;
  hl_code?: string | null; on_sheet?: boolean; own_status?: string | null; note?: string; state: CtlState; built: number; offered: number; default_of: number; styles: number; usage: CtlUsage; switched: CtlSwitched | null }
export interface CtlGroup { key: string; category_code: string; category_name: string; label: string; rule: string; codes: string[]; live: number }
export interface CtlNeed { id: string; room: string; label: string; why: string | null; live: number; off: number; codes: string[]; finishes: string[]; projects: number; status: 'gap' | 'thin' | 'covered' }
export interface CtlSwitch { id: number; ref: string; label: string; state: CtlState; reason: string | null; proposed_by: string; proposed_at: string; via: 'page' | 'agent'; status: 'proposed' | 'made' | 'declined' | 'withdrawn';
  decided_by: string | null; decided_at: string | null; note: string | null; verdict: CtlVerdict | null; source: CtlSource | null }
export interface CtlVerdict { closed_new: { ok: boolean; lines: string[] }; discontinued: { ok: boolean; lines: string[]; after: string | null }; live: { ok: boolean; lines: string[] } }
export interface CtlOverview { at: string; source: CtlSource; simulated: boolean; as_of: string; window_days: number; notes: { id: string; label: string; basis: string; ok: boolean; detail: string }[];
  stages: Record<CtlStage, string>; in_flight_stages: CtlStage[]; classes: Record<string, string>;
  totals: { projects: number; in_flight: number; designs: number; skus: number; costed: number };
  flags: CtlFlag[]; skus: CtlSku[]; inputs: CtlInput[]; groups: CtlGroup[]; coverage: CtlNeed[]; switches: CtlSwitch[] }
export interface CtlProjectRef { id: string; stage: CtlStage; stage_label: string; date: string; install_by: string | null; basis: string }
export interface CtlBomLine { ref: string | null; group: string; item: string; qty: number; unit: string; rate: number; amount: number; state: CtlState }
export interface CtlItemBase { ref: string; state: CtlState; switched: CtlSwitched | null; usage: CtlUsage; in_flight_projects: CtlProjectRef[]; simulated: boolean; as_of: string; label: string;
  history: { id: number; state: CtlState; reason: string | null; proposed_by: string; proposed_at: string; via: string; status: string; decided_by: string | null; decided_at: string | null; note: string | null }[] }
export interface CtlSkuItem extends CtlItemBase { kind: 'sku'; because: string | null; because_label: string | null;
  sku: { code: string; name: string; sku_id: string; version_id: string; status: 'current' | 'discontinued'; closeups: string[]; category: string; kind: string; width_mm: number | null; height_mm: number | null; depth_mm: number | null; module_code: string | null; module_class: string | null;
    price: number | null; thumbnail: string | null; product_line: string | null; brand: string | null; shutter_finishes: string[]; default_shutter: string | null; default_shade: string | null; handles: string[]; costed: boolean };
  bom: CtlBomLine[] | null; offers: { ref: string; how: string; component?: string; label: string; state: CtlState; hex: string | null }[];
  group: { key: string; label: string; rule: string; siblings: { code: string; name: string; width_mm: number | null; state: CtlState; projects: number; in_flight: number; thumbnail: string | null }[] };
  needs: { id: string; label: string; room: string; live: number }[] }
export interface CtlInputItem extends CtlItemBase { kind: 'input'; input: CtlInput;
  users: { code: string; name: string; category: string; how: string[]; qty: number | null; unit: string | null; state: CtlState; projects: number; in_flight: number }[];
  styles: { ref: string; style: string; name: string; room: string; role: string }[]; nearest: { ref: string; label: string; hex: string | null; d: number; state: CtlState }[];
  closeup: { sku_id: string; version_id: string; code: string; name: string; focus: string } | null }
export type CtlItem = CtlSkuItem | CtlInputItem;
/** one item of a bulk switch: what it is now, and what happened (or would) */
export interface CtlBulkResult { ref: string; label: string; now: CtlState | null; ok: boolean; status: 'checked' | 'made' | 'proposed' | 'unchanged' | 'refused';
  message: string | null; /** refused as discontinued (a project in flight has it), but it can be closed to new designs */ can_close: boolean }
export interface CtlImpact { ref: string; label: string; to: CtlState; now: CtlState; source: CtlSource; simulated: boolean; as_of: string;
  close: { code: string; name: string; in_flight: number }[]; default_moves: { code: string; name: string; to: string | null }[]; loses_option: { code: string; name: string }[];
  styles: { style: string; name: string; room: string; role: string }[]; groups_emptied: { key: string; label: string }[]; needs_lost: { id: string; label: string; room: string }[];
  usage: CtlUsage; in_flight_projects: CtlProjectRef[]; verdict: CtlVerdict }
export interface CtlAnswer { text: string; steps: { tool: string; input: Record<string, unknown> }[]; proposals: { id: number; ref: string; label: string; to: string }[];
  closeups: { sku_id: string; version_id: string; code: string; name: string; part: string }[]; model: string; cost_usd: number }

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

// One copy of what the server sends, shared by every page (PD, 20 Oct 2026: the catalogue loaded very slowly, each page
// fetching the same lists again). A read already on its way is shared; the big lists are kept for half a minute, so going
// from page to page shows them at once; any change made through the API forgets them, so a page after it reads afresh.
// Each caller gets its own copy, so a page sorting or editing its list can't change another's.
const KEEP_MS = 30_000;
const KEPT = /^\/api\/(skus(\?|$)|catalogue$|control\?|shades$|meta$|team$|pipeline$)/;
const inflight = new Map<string, Promise<unknown>>();
const kept = new Map<string, { at: number; data: unknown }>();
/** Forget the kept lists (any write does this). */
export function forgetKept() { kept.clear(); }
async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  if (method !== 'GET' || body !== undefined) {
    try { return await send<T>(method, url, body); } finally { kept.clear(); }
  }
  // what some reads answer depends on who is asking (the pipeline's "mine", may-release), so they are kept by person
  const key = `${getActor()}|${url}`;
  const k = kept.get(key);
  if (k && Date.now() - k.at < KEEP_MS) return structuredClone(k.data) as T;
  let p = inflight.get(key) as Promise<T> | undefined;
  if (!p) {
    p = send<T>(method, url).then((d) => { if (KEPT.test(url)) kept.set(key, { at: Date.now(), data: d }); return d; }).finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  return structuredClone(await p) as T;
}

async function send<T>(method: string, url: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { 'x-actor': getActor() || 'creator' };
  let payload: BodyInit | undefined;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) { headers['content-type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(at(url), { method, headers, body: payload });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? `Request failed (${res.status})`);
  return data as T;
}

/** The storefront (server/src/routes/storefront.ts): what it was built on, SpaceCraft's latest release, a build running. */
export interface StorefrontStatus {
  built: { at: string | null; release: number | null; units: number | null } | null;
  release: number | null; behind: boolean;
  job: { running: boolean; step: 'cards' | 'photos' | null; started: string | null; finished: string | null; ok: boolean | null; tail: string[] };
}

/** A step on the approval path (db/migrations/034): whether it needs approval, and whether a checker may approve their own work. */
export interface ApprovalStep { action: string; label: string; needs_approval: boolean; approvers: string; own_work: 'never' | 'if_allowed' | 'always'; note: string | null; updated_by: string | null; updated_at: string }

/** The standards on record, the rule register and the live catalogue against it (GET /api/standards). */
export interface StdStandard { id: string; code: string; body: string; title: string; scope: string; takes: string[]; status: 'adopted' | 'reference'; source: { url: string; verified: boolean; note?: string } }
export interface StdRule { id: string; title: string; why: string; tier: 'must' | 'good' | 'sets'; domain: string; basis: string; kind: string; standards: string[]; source: string; since: string; checked: number; failing: { code: string; sku_id: string; message: string }[] }
export interface StandardsData {
  adopted: string; standards: StdStandard[]; spec: Record<string, unknown> & { boards: Record<string, { name: string; standard: string; grade: string; emission: string; wet: boolean }>; hinges: [number, number][]; sheet: { label: string } };
  rules: StdRule[]; survey: { at: string | null; updating: boolean; stale: boolean; closed?: string[] };
  ruleset: { version: string; since: string; fingerprint: string; rules: number; log: { date: string; rules: string[] | 'all'; retired?: string[]; what: string }[] };
  /** SpaceCraft's space, kitchen and material rules (core rules/spacecraft.ts), sent to it in the catalogue */
  spacecraft: { rules: { id: string; title: string; why: string; domain: string; source: string; since: string; values: unknown }[] };
  /** hardware by make and model: the makes the module library lists, and the defaults the hardware rules pick */
  hardware: { makes: { code: string; name: string; drawers: number; lifts: number; other: number; hinges: number; runners: number }[]; defaults: { component: string; pick: string; source: string }[] };
  board_rule: { zones: Record<string, { label: string; why: string; carcass: string[]; shutter: string[] }>; finishes: { finishes: string[]; boards: string[] | null; why: string }[] };
  rates: { card: { id: string; title: string; compiled: string; effective_from: string | null }; cards: { id: string; title: string; compiled: string; effective_from: string | null; active: boolean }[];
    contract: { path: string; pattern: boolean; unit: string; per: string; required: boolean }[]; issues: { path: string; level: string; message: string }[] };
  pricing: { policy: { discount: { min: number; max: number }; margin: { floor: number; target: number; ceiling: number } }; gst_pct: number; example: { full: number; window: { low: number; target: number; high: number } } } | null;
}

export interface PriceListFull {
  id: number; name: string; city: string | null; effective_from: string; effective_to: string | null; status: 'draft' | 'in_review' | 'published' | 'retired'; notes: string | null;
  created_by: string; created_at: string; submitted_by: string | null; approved_by: string | null; approved_at: string | null; retired_by: string | null; comment: string | null;
  surcharges: { id?: number; applies_to: string; pct: number | null; flat: number | null; reason: string }[];
  lines: { sku_id: string; code: string; name: string; mrp: number; base: number | null; reason: string | null }[];
}
export interface PriceQuote { sku: { id: string; code: string; name: string }; city: string | null; on: string; in_force: string | null; mrp: number; base: number; how: string[] }

export interface PolicyRuleRow { id: string; label: string; why: string; params: Record<string, unknown>; enabled: boolean; set_by: string | null; set_at: string | null; note: string | null }
export interface ReviewJob { kind: 'refresh' | 'apply' | null; running: boolean; done: number; total: number; approved: number; failed: string[]; started_at: string | null; finished_at: string | null; by: string | null }
export interface ReviewItem { version_id: string; sku_id: string; code: string; name: string; version_no: number; submitted_at: string | null; grade: 'low' | 'medium' | 'high' | null; reason: string | null; would: string[]; covered_by: string[] | null; fresh: boolean; price: number | null; live_price: number | null; agent_review: string | null }
export interface ReviewQueue { total: number; stale: number; job: ReviewJob; grades: { high: number; medium: number; low: number }; covered_now: number; would_by_rules: Record<string, number>; rules: PolicyRuleRow[]; items: ReviewItem[] }
export interface PolicyApprovalRow { id: number; code: string; name: string; version_no: number; rules: string[]; params: Record<string, unknown>; reason: string | null; approved_by: string; approved_at: string; undone_by: string | null; undone_at: string | null; can_undo: boolean }

/** a picture in the image library (server routes/images.ts): of a shade, handle, fitting by make and part number, board, ... */
export interface LibImage { ref: string; source: 'homelane' | 'maker' | 'vendor' | 'store' | 'person' | 'drawn'; source_ref: string; page: string | null; title: string;
  match: 'exact' | 'same-range' | 'representative' | 'name-only' | 'placeholder'; make: string | null; code: string | null; kind: string | null; added_by: string; added_at: string;
  url: string; size: [number, number] | null }
export const api = {
  meta: () => call<Meta>('GET', '/api/meta'),
  images: () => call<{ images: LibImage[]; by: Record<string, number> }>('GET', '/api/images'),
  standards: () => call<StandardsData>('GET', '/api/standards'),
  authMe: () => call<AuthMe>('GET', '/api/auth/me'),
  signIn: (name: string, passphrase: string) => call<{ name: string }>('POST', '/api/auth/sign-in', { name, passphrase }),
  signOut: () => call<{ ok: boolean }>('POST', '/api/auth/sign-out', {}),
  setPassphrase: (name: string, passphrase: string) => call<AuthMe>('POST', '/api/auth/passphrase', { name, passphrase }),
  clearPassphrase: (name: string) => call<AuthMe>('DELETE', `/api/auth/passphrase/${encodeURIComponent(name)}`),
  priceOwner: (name: string, add: boolean) => (add ? call<{ name: string; self_approve: boolean }[]>('POST', '/api/prices/owners', { name }) : call<{ name: string; self_approve: boolean }[]>('DELETE', `/api/prices/owners/${encodeURIComponent(name)}`)),
  storeSummary: () => call<StoreSummary>('GET', '/api/store/summary'),
  storeRows: (q: { q?: string; section?: string; state?: 'made' | 'new' | 'skipped'; limit?: number }) => call<StoreRow[]>('GET', `/api/store?${new URLSearchParams(Object.entries(q).filter(([, v]) => v != null && v !== '').map(([k, v]) => [k, String(v)])).toString()}`),
  storeRead: (sections: string[] | null) => call<StoreJob>('POST', '/api/store/read', { sections }),
  storeMake: (b: { sections?: string[]; limit?: number; send?: boolean }) => call<StoreJob>('POST', '/api/store/make', b),
  prices: () => call<{ lists: PriceListFull[]; owners: { name: string; self_approve: boolean }[] }>('GET', '/api/prices'),
  priceCreate: (b: { name: string; city: string | null; effective_from: string; effective_to?: string | null }) => call<PriceListFull>('POST', '/api/prices', b),
  priceUpdate: (id: number, b: { name?: string; city?: string | null; effective_from?: string; effective_to?: string | null; notes?: string | null }) => call<PriceListFull>('PATCH', `/api/prices/${id}`, b),
  priceSurcharges: (id: number, list: PriceListFull['surcharges']) => call<PriceListFull>('PUT', `/api/prices/${id}/surcharges`, list),
  priceLine: (id: number, sku: string, mrp: number, reason: string | null) => call<PriceListFull>('PUT', `/api/prices/${id}/lines`, { sku, mrp, reason }),
  priceStep: (id: number, step: 'submit' | 'publish' | 'send-back' | 'retire', comment?: string) => call<PriceListFull>('POST', `/api/prices/${id}/${step}`, comment ? { comment } : {}),
  priceQuote: (sku: string, city: string | null, on: string) => call<PriceQuote>('GET', `/api/prices/quote?sku=${encodeURIComponent(sku)}${city ? `&city=${encodeURIComponent(city)}` : ''}&on=${on}`),
  kitchenStyles: () => call<KitchenStyles>('GET', '/api/kitchen-styles'),
  shadeBoard: () => call<ShadeBoard>('GET', '/api/shades'),
  setSheetCode: (code: string, sheet_code: string | null) => call<{ code: string; sheet_code: string | null }>('POST', `/api/shades/${code}/sheet-code`, { sheet_code }),
  next: () => call<NextData>('GET', '/api/next'),
  control: (source: CtlSource) => call<CtlOverview>('GET', `/api/control?source=${source}`),
  controlItem: (ref: string, source: CtlSource) => call<CtlItem>('GET', `/api/control/item?ref=${encodeURIComponent(ref)}&source=${source}`),
  controlImpact: (ref: string, to: CtlState, source: CtlSource) => call<CtlImpact>('POST', '/api/control/impact', { ref, to, source }),
  controlPropose: (ref: string, to: CtlState, reason: string | null, source: CtlSource) => call<{ id: number; impact: CtlImpact }>('POST', '/api/control/switches', { ref, to, reason, source }),
  controlDecide: (id: number, decision: 'make' | 'decline' | 'withdraw', note: string | null, source: CtlSource) => call<{ id: number; status: string }>('POST', `/api/control/switches/${id}/${decision}`, { note, source }),
  /** many items switched in one go (POST /api/control/switches/bulk): each through its own impact check; check_only says
   *  what would happen; make (the Category team) switches at once, else each is proposed for the Category check */
  controlBulk: (refs: string[], to: CtlState, reason: string | null, source: CtlSource, opts: { check_only?: boolean; make?: boolean }) =>
    call<{ results: CtlBulkResult[] }>('POST', '/api/control/switches/bulk', { refs, to, reason, source, ...opts }),
  controlAsk: (messages: { role: 'user' | 'assistant'; text: string }[], source: CtlSource) => call<CtlAnswer>('POST', '/api/control/ask', { messages, source }),
  nextCall: (opportunity: string, c: string | null, note?: string | null) => call<{ ok: boolean }>('POST', '/api/next/calls', { opportunity, call: c, note: note ?? null }),
  nextTheme: (id: string, weight: number | null) => call<{ ok: boolean }>('PUT', `/api/next/themes/${id}`, { weight }),
  nextBrief: () => call<{ text: string; model: string; cost_usd: number }>('POST', '/api/next/brief', {}),
  editStyle: (code: string, patch: Partial<KitchenStyle>) => call<KitchenStyleRow>('PATCH', `/api/kitchen-styles/${code}`, patch),
  approveStyles: (codes: string[]) => call<{ results: { code: string; ok: boolean; message: string }[] }>('POST', '/api/kitchen-styles/approve', { codes }),
  retireStyle: (code: string) => call<KitchenStyleRow>('POST', `/api/kitchen-styles/${code}/retire`, {}),
  reinstateStyle: (code: string) => call<KitchenStyleRow>('POST', `/api/kitchen-styles/${code}/reinstate`, {}),
  library: (q: { kind?: string; q?: string; catalogue?: string } = {}) =>
    call<LibraryRow[]>('GET', `/api/skus?${new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][])}`),
  catalogue: () => call<Record<string, unknown>[]>('GET', '/api/catalogue'),
  pipeline: () => call<Pipeline>('GET', '/api/pipeline'),
  storefront: () => call<StorefrontStatus>('GET', '/api/storefront'),
  storefrontBuild: (photos = true) => call<StorefrontStatus>('POST', '/api/storefront/build', { photos }),
  team: () => call<Checker[]>('GET', '/api/team'),
  approvals: () => call<ApprovalStep[]>('GET', '/api/approvals'),
  setApproval: (action: string, patch: { needs_approval?: boolean; own_work?: ApprovalStep['own_work'] }) => call<ApprovalStep[]>('PATCH', `/api/approvals/${action}`, patch),
  mayRelease: () => call<{ allowed: boolean; why: string | null }>('GET', '/api/catalogue/may-release'),
  catalogueSync: () => call<SyncStatus>('GET', '/api/catalogue/sync'),
  syncNow: (reason: string, rollback_to?: number) => call<{ started: boolean; reason?: string }>('POST', '/api/catalogue/sync', { reason, ...(rollback_to ? { rollback_to } : {}) }),
  releases: () => call<ReleaseRecord[]>('GET', '/api/catalogue/releases'),
  addChecker: (name: string) => call<Checker[]>('POST', '/api/team', { name }),
  setSelfApprove: (name: string, self_approve: boolean) => call<Checker[]>('PATCH', `/api/team/${encodeURIComponent(name)}`, { self_approve }),
  removeChecker: (name: string) => call<Checker[]>('DELETE', `/api/team/${encodeURIComponent(name)}`),
  applyCosting: (versionId: string, tier: 'low' | 'typical' | 'high') => call<{ pricing: Record<string, number> }>('POST', `/api/versions/${versionId}/apply-costing`, { tier }),
  bundle: (id: string, version?: string) => call<Bundle>('GET', `/api/skus/${id}${version ? `?version=${version}` : ''}`),
  create: (b: { code: string; name: string; kind: string; category_code: string; generator_key?: string | null; brand?: string | null; param_defaults?: Record<string, string | number | boolean> }) =>
    call<Bundle>('POST', '/api/skus', b),
  deleteSku: (id: string) => call<void>('DELETE', `/api/skus/${id}`),
  save: (versionId: string, sku: object, version: VersionBody) => call<Bundle>('PUT', `/api/versions/${versionId}`, { sku, version }),
  // the Category checker confirms sizes estimated from a photo (all, or the fields named)
  confirmEstimates: (versionId: string, fields?: string[]) => call<Bundle>('POST', `/api/versions/${versionId}/confirm-estimates`, { fields: fields ?? null }),
  workflow: (versionId: string, action: 'submit' | 'reject' | 'publish' | 'recall', comment?: string) =>
    call<Bundle>('POST', `/api/versions/${versionId}/${action}`, { comment: comment || null }),
  newVersion: (skuId: string) => call<Bundle>('POST', `/api/skus/${skuId}/new-version`, {}),
  /** a Category checker approving several versions at once; each goes through the same checks */
  publishMany: (versionIds: string[], comment?: string) =>
    call<{ approved: number; results: { version_id: string; code: string; ok: boolean; error?: string }[] }>('POST', '/api/versions/publish-many', { version_ids: versionIds, comment: comment || null }),
  // the Category check's pre-review and PD's approval policy (server services/review)
  reviewQueue: () => call<ReviewQueue>('GET', '/api/review/queue'),
  reviewJob: () => call<ReviewJob>('GET', '/api/review/job'),
  reviewRefresh: (force = false) => call<ReviewJob>('POST', '/api/review/refresh', { force }),
  setPolicyRule: (id: string, patch: { enabled?: boolean; params?: Record<string, unknown> }) => call<PolicyRuleRow[]>('PATCH', `/api/review/policy/${id}`, patch),
  previewPolicy: () => call<{ dry_run: true; rules_on: string[]; count: number; by_rules: Record<string, number>; sample: string[] }>('POST', '/api/review/policy/apply', { dry_run: true }),
  applyPolicy: (expect: number) => call<{ dry_run: false; started: number; job: ReviewJob }>('POST', '/api/review/policy/apply', { dry_run: false, expect }),
  policyApprovals: () => call<PolicyApprovalRow[]>('GET', '/api/review/policy/approvals'),
  undoPolicyApproval: (id: number) => call<{ restored_version_id: string; requeued_version_id: string }>('POST', `/api/review/policy/approvals/${id}/undo`, {}),
  agentReview: (versionIds: string[]) => call<{ reviews: { version_id: string; review: string }[]; model: string; cost_usd: number }>('POST', '/api/review/agent', { version_ids: versionIds }),
  discontinue: (skuId: string, discontinued: boolean, comment?: string) =>
    call<Bundle>('POST', `/api/skus/${skuId}/discontinue`, { discontinued, comment: comment || null }),
  uploadReference: (skuId: string, file: File, refType?: string) => {
    const fd = new FormData();
    if (refType) fd.append('ref_type', refType);
    fd.append('file', file);
    return call<Bundle>('POST', `/api/skus/${skuId}/references/upload`, fd);
  },
  addReference: (skuId: string, b: { ref_type: string; title: string; url?: string; source_path?: string }) =>
    call<Bundle>('POST', `/api/skus/${skuId}/references`, b),
  deleteReference: (id: string) => call<Bundle>('DELETE', `/api/references/${id}`),
  extract: (versionId: string, mode: 'ai' | 'heuristic', text?: string, text_reference_id?: string | null) =>
    call<ExtractionResult>('POST', `/api/versions/${versionId}/extract`, { mode, text, text_reference_id }),
  uploadModel: (versionId: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return call<Bundle>('POST', `/api/versions/${versionId}/model`, fd);
  },
  deleteAsset: (versionId: string, role: string) => call<Bundle>('DELETE', `/api/versions/${versionId}/assets/${role}`),
  thumbnail: (versionId: string, dataUrl: string) => call<Bundle>('POST', `/api/versions/${versionId}/thumbnail`, { data_url: dataUrl }),
  modelCheck: () => call<ModelCheckRow[]>('GET', '/api/model-check'),
  presetParts: (q: string) => call<PresetPartHit[]>('GET', `/api/presets/parts?q=${encodeURIComponent(q)}&in_progress=1`),
  presetPart: (ref: string) => call<PresetComponent>('GET', `/api/presets/part/${encodeURIComponent(ref)}`),
  createPreset: (b: { name: string; room?: string; role?: string; category_code?: string; parts: { sku: string; place: PresetPlace; y?: number }[] }) => call<Bundle>('POST', '/api/presets', b),
};

/** A live SKU a preset can take */
export interface PresetPartHit { code: string; name: string; kind: string; category: string; used_as: string | null; size_mm: (number | null)[]; price: number | null   /** false for a SKU still being made (a draft, or in Category check) */
  live?: boolean; state?: string;
}

/** A live library module, its model as built now, and what the construction rules find on it */
export interface ModelCheckRow {
  sku_id: string; code: string; name: string; version_id: string; version_no: number; latest_state: string; module_class: string | null; size: number[] | null;
  build: { generator_key: string | null; geometry: unknown; parameters: Parameter[]; width_mm: number | null; depth_mm: number | null; height_mm: number | null; shades: Record<string, string | null> };
  findings: { level: 'error' | 'warning'; code: string; rule: string; field: string | null; message: string }[];
  counter_top: string | null;
}

// ------------------------------------------------------------ module library --

export interface LibraryModule {
  id: number; code: string; name: string; module_class: string; shutter_class: string | null; front_combo: string; construction: string;
  flags: ModuleSpec['flags']; min_w: number | null; max_w: number | null; min_h: number | null; max_h: number | null; min_d: number | null; max_d: number | null;
  steps: { w: number | null; h: number | null; d: number | null }; allow_accessories: boolean; skirt_mm: number | null;
  brands: string[]; enabled: boolean; modified_at: string | null; category_code: string;
  fronts: ModuleFront[]; layout: string;
  /** every front layout the library lists for this module, the first its default (the export lists each on its own row) */
  front_combos: string[]; layouts: { combo: string; layout: string; fronts: string }[];
  /** the module's code in the layout read: W1S, or W1S-ALU (a family of its own) */
  layout_code?: string;
}
export interface LibraryModuleDetail extends LibraryModule {
  accessories: { id: number; name: string; make: string | null; data: Record<string, string> }[];
  hardware: { hardware: string; make: string | null; qty: number | null; formula: string | null }[];
  exported: string | null;
}
export interface ModuleQuery { q?: string; brand?: string; module_class?: string; limit?: number; offset?: number }

export const modulesApi = {
  search: (q: ModuleQuery) => call<{ total: number; rows: LibraryModule[] }>('GET', `/api/modules?${new URLSearchParams(Object.entries(q).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)]))}`),
  classes: (brand?: string) => call<{ module_class: string; count: number }[]>('GET', `/api/modules/classes${brand ? `?brand=${encodeURIComponent(brand)}` : ''}`),
  get: (id: number, combo?: string) => call<LibraryModuleDetail>('GET', `/api/modules/${id}${combo ? `?combo=${encodeURIComponent(combo)}` : ''}`),
  status: () => call<{ dir: string; available: boolean; last: { exported_on: string | null; counts: Record<string, number>; imported_at: string } | null }>('GET', '/api/modules/status'),
  createSku: (id: number, body: { width_mm?: number; height_mm?: number; depth_mm?: number; name?: string; code?: string; own_top?: boolean; category_code?: string; front_combo?: string }) =>
    call<{ sku_id: string; code: string }>('POST', `/api/modules/${id}/skus`, body),
};

/** The definition the generator builds from, as a SKU would carry it. */
export function moduleSpecOf(m: LibraryModule): ModuleSpec {
  return { source: 'nucleus', id: m.id, code: m.code, name: m.name, module_class: m.module_class, construction: m.construction, front_combo: m.front_combo, flags: m.flags, skirt_mm: m.skirt_mm, fronts: m.fronts };
}

// ------------------------------------------------------------ chat creator --

export interface ChatAction { name: string; summary: string; ok: boolean; /** a look at the model or a page's photo, under /files */ image?: string; /** a live unit that already covers the ask, so nothing was made: opens it */ reuse?: { sku_id: string; code: string; name: string; range: string; at: string | null } }
export interface TurnRecord { status: 'running' | 'succeeded' | 'failed' | 'skipped'; error: string | null; input_tokens: number | null; output_tokens: number | null; cost_usd: number | null; model: string | null; finished_at: string | null }
export interface ChatMessage {
  id: number; role: 'user' | 'assistant'; text: string; created_at: string;
  attachments?: { label: string; file_name: string; mime_type: string; storage_key: string }[];
  actions?: ChatAction[]; progress?: string[];
  /** on replies: where each value of the SKUs this turn touched came from (made by rules, not the model) */
  status?: SkuStatus[];
  /** on replies: answered by the rules engine, no model call */
  rules?: boolean;
  run?: TurnRecord | null;
}
export interface SkuStatus { code: string; name: string; from_files: string[]; from_you: string[]; defaults: string[]; to_confirm: number; to_fix: string[]; checked?: number; sent?: boolean; estimated?: string[] }
export interface DeletePlan { drop: { code: string; name: string; state: string }[]; keep: { code: string; name: string; why: string }[] }
export interface ChatListItem {
  id: string; title: string | null; actor: string; created_at: string; updated_at: string;
  sku_id: string | null; sku_code: string | null; sku_name: string | null; sku_codes: string[];
  prompts: number; files: number; input_tokens: number; output_tokens: number; cost_usd: number;
  last_status: string | null; last_error: string | null; running: boolean;
}
export interface ChatAttachment { asset_id: string; label: string; file_name: string; mime_type: string; storage_key: string; reference_id: string | null; prompted: boolean }
export interface ChatView {
  session: { id: string; sku_id: string | null; actor: string; title: string | null; created_at: string; updated_at: string };
  messages: ChatMessage[];
  pending: ChatAttachment[];
  running: boolean;
  usage: { input_tokens: number; output_tokens: number; cost_usd: number; turns: number };
  /** the per-chat spend limit and the model that answers */
  budget: { limit_usd: number; model: string; model_label: string | null; price: { input: number; output: number } | null };
  /** every SKU made in this chat, in order; `current` is the one Claude edits next */
  skus: ChatSku[];
  bundle: Bundle | null;
}
export interface ChatSku { id: string; code: string; name: string; kind: SkuKind; state: VersionState; version_no: number; errors: number; current: boolean }
export type TurnEvent =
  | { type: 'status' | 'progress' | 'text'; text: string }
  | { type: 'action'; action: ChatAction }
  | { type: 'error'; message: string }
  | { type: 'done'; view: ChatView | null };

export const creatorApi = {
  create: (skuId?: string | null) => call<ChatView>('POST', '/api/creator/sessions', { sku_id: skuId ?? null }),
  get: (id: string) => call<ChatView>('GET', `/api/creator/sessions/${id}`),
  list: () => call<ChatListItem[]>('GET', '/api/creator/sessions'),
  // what deleting a chat takes with it (its never-live SKUs), then delete
  deletePlan: (id: string) => call<DeletePlan>('GET', `/api/creator/sessions/${id}/delete-plan`),
  remove: (id: string) => call<DeletePlan>('DELETE', `/api/creator/sessions/${id}`),
  setCurrent: (id: string, skuId: string) => call<ChatView>('POST', `/api/creator/sessions/${id}/current`, { sku_id: skuId }),
  forSku: (skuId: string) => call<{ id: string; title: string | null; updated_at: string; prompts: number }[]>('GET', `/api/creator/sessions?sku_id=${skuId}`),
  attach: (id: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return call<ChatView>('POST', `/api/creator/sessions/${id}/attachments`, fd);
  },
  /** Send a message; events arrive as they happen, the final view is returned. */
  async turn(id: string, body: { text: string; attachment_ids: string[] }, onEvent: (e: TurnEvent) => void): Promise<ChatView | null> {
    forgetKept();   // a chat turn can make or change SKUs
    const res = await fetch(`/api/creator/sessions/${id}/turn`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-actor': getActor() || 'creator' }, body: JSON.stringify(body),
    });
    if (!res.ok || !res.body) {
      const data = await res.json().catch(() => ({}));
      throw new ApiError(res.status, (data as { error?: string }).error ?? `Request failed (${res.status})`);
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '', view: ChatView | null = null;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line) continue;
        const e = JSON.parse(line) as TurnEvent;
        if (e.type === 'done') view = e.view;
        onEvent(e);
      }
    }
    return view;
  },
};
