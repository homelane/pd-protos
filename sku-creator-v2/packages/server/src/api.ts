// The screens' API (phase 4, docs/v2-architecture.md "The screens"): every layer read and changed by a person, through
// the same store functions an agent will call in phase 5. Reads are internal (costs and margins are in them), so they
// need the screens' session or the write token, never a cross-origin page. Every write says who, and every change it
// makes can be undone from Activity. Every read and write is by a member, a person signed in or an agent, and is
// checked against their role (5 Nov 2026): a role without "Costs and margins" is sent none.
import { configure, listProblems, nucleusDrawn, offeredSlots, type Configured, type Offers, type Policy, type PriceList } from '@v2/engine';
import { buildGeometry, elevationSvg, getGenerator, machinePrograms, offSizeOf, partExtent, RULE_PARAMS, settingAt, type MaterialSlot, type ParamValue, type Part, type VersionFull } from '@v2/geometry';
import { AGENTS, askTurn, createTurn, moduleTurn, reviewTurn, type Picture, hasKey, INBOX, KEY_FILE, offersTurn, pdfPages, runOn, SOURCE_ROOTS, sourcePath, spent, type AgentName, type Api, type ModelPort, type Source } from '@v2/agents';
import {
  approveProposal, catalogue, checkProposal, checkVersion, editItem, lastCheck, master, masterHistory, masters, proposal, proposals, proposeItem,
  publishProposal, publishVersion, refuseProposal, register, rowsDiff, setMaster, undo, usesOfMaster, whyNot,
  agentRun, agentRuns, agentSteps, draftItem, spend, aliases, findTwins, foldItem, approveErp, erpFromItem, erpMappings, hsnTable, proposeErp, sweepCatalogue, sweepFindings, sweeps,
  actorOf, CAPS, decideMaster, ensureAccess, masterRequest, masterRequests, need, needScope, notOwn, passcodeOk, people, person, removeRole, requestMaster, role, roles, saveOrgMember, orgCheck, orgMembers, LEVELS, type OrgInput,
  savePerson, saveRole, setPasscode, inScope, offerImpact, offerKnown, offerLive, saveOffers, suggestOffers, type Actor, type Cap, type OfferChange,
  accessoryList, itemsWith, addsMasters, approveSet, changeSet, changeSets, checkSet, previewSet, proposeSet, publishSet, refuseSet, setMembers, goesLive, cardSheets, type BulkSpec, type ItemsSpec, type RetireSpec, type SetKind, type ShadesSpec, type WithdrawSpec,
  applyPolicy, approvalRules, setApprovalRule, waitingUnderPolicy, type PolicyTarget, needsCheckin, checkInProposal, sendBackProposal,
  type Draft, type ItemEdit, type Layer, type MasterKind, type MasterState, type Store, type StoredItem,
  applyGrant, entitlementFor, askRequest, cancelRequest, checkGrant, decideRequest, escalateRequest, eventsOf, expireGrants, flowOf, grantsFor, ledger as discountLedger, requestOf, requestsList, runSla, voidGrant,
  saveSchedule, scheduleOf, simulate, authorityOf, saveAuthority, quotaBoard, quotaEntries, quotaRule, subtreeOf, transferQuota, orgMember as orgMemberOf,
  aggregate, cancelModel, project, projectProfit, projects, setCancelStage, setProjectStage, type ProjectIn, type Stage, rulesOn, type Tiers,
} from '@v2/store';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkVersion as checkNew, sha256 } from '@v2/store';
import { factoryOf } from './factory.ts';
import { zip } from './zip.ts';
import { configureView, stepsPlan, withSteps } from './configurator.ts';
import { bomFile, cutListFile, drawingsOf, drawingsPack, holesModel, machineZip, panelsDxf } from './drawings.ts';
import { checkCreate, createDraft, type CreateSpec } from './create.ts';
import { BASE, BRAND_NAMES, nucleusLists, pricebookOf, pricesAt } from './pricebook.ts';
import { trialRoute } from './trials.ts';
import { analyticsOf, missingPictures, platformModel, platformOf, platformPhoto, platformPicture, type Listing, type ListedRow } from './platform.ts';
import { catalogueRoute, cataloguePhoto, type PlatformBody } from './catalogue.ts';
import { readCsv, readXlsx } from './xlsx.ts';
import { irToGlb } from './glb.ts';
import { models3dRoutes } from './models3d-api.ts';
import type { Models3D } from './models3d.ts';

type Body = Record<string, unknown>;
export interface ApiReply { status?: number; type?: string; body: unknown; event?: boolean; /** a file to save, by this name */ filename?: string; /** the same key is always the same body: the server keeps it compressed */ cache?: string }
const str = (b: Body, k: string, need = true) => { const v = b[k]; if (need && (v == null || String(v).trim() === '')) throw new Error(`say ${k}`); return v == null ? undefined : String(v); };
const r0 = (n: number | null | undefined) => (n == null ? null : Math.round(n));
const SIZE_KEYS = ['width_mm', 'height_mm', 'depth_mm'];

/** A configured item as the screens show it: the price, what it costs us, the margin, and each line. */
/** Nucleus-layer rows changed between two versions, counted by what they are (markup, board, shade...). */
function nucleusDiff(rows: { key: string; before: number | null; after: number | null }[]) {
  if (!rows.length) return null;
  const by: Record<string, { added: number; changed: number; removed: number }> = {};
  for (const r of rows) {
    const k = r.key.split(':')[0], x = (by[k] ??= { added: 0, changed: 0, removed: 0 });
    if (r.before == null) x.added++; else if (r.after == null) x.removed++; else x.changed++;
  }
  return by;
}

function priced(c: Configured, gst: number) {
  const ex = c.boq.price == null ? null : c.boq.price / (1 + gst / 100);
  return {
    price: c.boq.price, cost: r0(c.boq.cost), margin_pct: ex ? +((1 - c.boq.cost / ex) * 100).toFixed(1) : null, basis: c.basis, class: c.class,
    missing: c.boq.missing, window: c.boq.window,
    // priced by Nucleus's bill: its product, markup and what a rule assumed; or why it is V2's own price (N9)
    ...(c.nucleus ? { nucleus: (({ cuts: _cuts, ...n }) => n)(c.nucleus) } : {}),
    lines: c.boq.lines.map((l) => ({ key: l.key, item: l.item, group: l.group, part: l.part ?? null, qty: +l.qty.toFixed(3), unit: l.unit, rate: l.rate, cost: +l.cost.toFixed(2), markup: +l.markup.toFixed(3), price: +l.price.toFixed(2), source: l.source })),
  };
}

export interface ApiOptions {
  /** one write at a time: the server's queue (an agent's writes join it; its run does not hold it) */
  serial?: <T>(f: () => Promise<T>) => Promise<T>;
  /** the model an agent runs on: Claude with V2's key, or a script in tests; null when there is no key */
  model?: () => ModelPort | null;
  /** a write that consumers should hear of (an agent's tools write outside the request that started them) */
  onEvent?: () => void;
  /** the 3D platform (docs/3d-platform.md): its screen's routes, and the kept model an item's model.glb serves */
  models3d?: Models3D;
  /** the Claude port the 3D platform's Claude route uses (tests pass their own); V2's key when absent */
  claudePort?: () => import('@v2/agents').ModelPort | null;
}

/** HomeLane's own ERP list of hardware, from the Nucleus dump on this Mac (read only), found by words. */
const NUCLEUS_ERP = process.env.V2_NUCLEUS_ERP ?? path.join(os.homedir(), 'Downloads/HLCatalog/Catalogue Awareness AI - Base Data/Nucleus Dump AI/ERP_SKU_Hardware.csv');
let nucleusErp: Record<string, string>[] | null = null;
function nucleusLookup(q: string) {
  if (!nucleusErp) {
    if (!fs.existsSync(NUCLEUS_ERP)) return { found: 0, rows: [], why: 'the Nucleus dump is not on this Mac' };
    const lines = fs.readFileSync(NUCLEUS_ERP, 'utf8').split(/\r?\n/).filter(Boolean);
    const cells = (l: string) => [...l.matchAll(/"((?:[^"]|"")*)"|([^,]+)|(?<=,)(?=,|$)/g)].map((m) => (m[1] ?? m[2] ?? '').replace(/""/g, '"'));
    const head = cells(lines[0]);
    nucleusErp = lines.slice(1).map((l) => Object.fromEntries(cells(l).map((v, i) => [head[i], v])));
  }
  const ws = q.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1);
  const rows = nucleusErp.filter((r) => ws.every((w) => (r.ParamName ?? '').toLowerCase().includes(w))).slice(0, 25);
  return { found: rows.length, rows: rows.map((r) => ({ nucleus_id: r.NucleusID, name: r.ParamName, uom: r.UOM, conv: r.ConvFactor, type: r.SKUType })) };
}

/** Reads that need more than the catalogue: path, and the capability. */
const SEE_NEEDS: [RegExp, Cap][] = [
  [/^\/api\/(costs|policy)$/, 'see.costs'], [/^\/api\/projects/, 'see.costs'], [/^\/api\/activity$/, 'see.activity'], [/^\/api\/agents/, 'see.agents'], [/^\/api\/items\/[^/]+\/factory\./, 'see.factory'],
  [/^\/api\/items\/[^/]+\/drawings\/(cutlist\.csv|bom\.csv|panels\.dxf|homag\.zip|biesse\.zip|pack\.html)$/, 'see.factory'],
];
// what a cost, a margin or a markup is called wherever one is sent: taken out for a role that doesn't see costs
const COSTLY = new Set(['cost', 'margin_pct', 'rate', 'markup', 'buy', 'cost_price', 'rates_changed', 'policy_changed', 'inputs', 'window']);
const COSTLY_FIELD = /cost|buy|rate|margin|markup/i;
function strip(x: unknown): unknown {
  if (Array.isArray(x)) return x.filter((e) => !(e && typeof e === 'object' && typeof (e as { field?: unknown }).field === 'string' && COSTLY_FIELD.test((e as { field: string }).field))).map(strip);
  if (!x || typeof x !== 'object' || Buffer.isBuffer(x)) return x;
  const o = x as Record<string, unknown>;
  // a change to a cost or the policy: what it was and is are costs and markups
  if (typeof o.action === 'string' && 'who' in o && /^(cost|policy)\./.test(o.action)) return { ...o, before: null, after: null, hidden: 'costs' };
  return Object.fromEntries(Object.entries(o).filter(([k]) => !COSTLY.has(k)).map(([k, v]) => [k, strip(v)]));
}
function hideCosts(p: string, body: unknown): unknown {
  const b = body as Record<string, unknown>;
  if (/^\/api\/versions\/[^/]+$/.test(p) && b?.diff) {
    const d = b.diff as { rates: Record<string, unknown>[]; policy: Record<string, unknown>[] };
    // a rule's tier and a finish rule are not costs: they stay
    b.diff = { rates: d.rates.map(({ before: _b, after: _a, ...r }) => r), policy: d.policy.map((x) => (['rule', 'offer', 'discount'].includes(String(x.layer)) ? x : (({ before: _b, after: _a, ...r }) => r)(x))), hidden: 'costs' };
  }
  if (/^\/api\/agents\/runs\/\d+$/.test(p)) b.steps = (b.steps as Record<string, unknown>[]).map(({ input: _i, output: _o, ...x }) => x);
  return strip(b);
}

/** What the engine builds, said in numbers an agent (or a person) can hold against a drawing. */
function modelSummary(v: VersionFull, params: Record<string, ParamValue>) {
  const ir = buildGeometry(v, params);
  if (!ir) return { built: false, why: 'no generated model: a bought piece with no generator' };
  const parts = ir.parts.filter((p) => !p.context && !p.hidden);
  const fronts = new Map<string, number[][]>();
  for (const p of parts) if (p.of && p.cut && ['front', 'glass', 'profile'].includes(p.cut.group)) { const e = partExtent(p); fronts.set(p.of, [...(fronts.get(p.of) ?? []), [e.min[0], e.min[1], e.max[0], e.max[1]]]); }
  const by: Record<string, number> = {};
  for (const p of parts) { const g = p.cut?.group ?? (p.slot ? `${p.slot} part` : 'prop'); by[g] = (by[g] ?? 0) + 1; }
  const r = (n: number) => Math.round(n);
  return {
    built: true, size_mm: { w: r(ir.bounds.w), h: r(ir.bounds.h), d: r(ir.bounds.d) },
    fronts: [...fronts].map(([name, es]) => { const x0 = Math.min(...es.map((e) => e[0])), y0 = Math.min(...es.map((e) => e[1])), x1 = Math.max(...es.map((e) => e[2])), y1 = Math.max(...es.map((e) => e[3])); return { name, w: r(x1 - x0), h: r(y1 - y0), from_left: r(x0), from_floor: r(y0) }; }),
    parts_by_kind: by,
  };
}

// a vendor's shade card: the files it could be (under the source folders), and one read into its sheets (6 Nov 2026)
const CARD_FILE = /\.(xlsx|csv|pdf)$/i, CARD_NAME = /finish|colou?r|shade|cmf|laminate|membrane|acryl|prelam|glass|veneer|card|swatch/i;
function cardFiles() {
  const out: { path: string; name: string; where: string; bytes: number; at: string }[] = [];
  const walk = (dir: string, root: string, depth: number) => {
    if (depth > 9 || out.length > 400) return;
    let names: fs.Dirent[] = [];
    try { names = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const d of names) {
      if (d.name.startsWith('.') || /^_?to_delete$|discontinued|archive|do not refer/i.test(d.name)) continue;
      const f = path.join(dir, d.name);
      if (d.isDirectory()) walk(f, root, depth + 1);
      else if (CARD_FILE.test(d.name) && (root === INBOX || CARD_NAME.test(f.slice(root.length)))) { const st = fs.statSync(f); out.push({ path: f, name: d.name, where: path.relative(root, path.dirname(f)) || '.', bytes: st.size, at: st.mtime.toISOString() }); }
    }
  };
  for (const r of SOURCE_ROOTS) if (fs.existsSync(r)) walk(r, r, 0);
  return out.sort((a, b) => Number(b.path.startsWith(INBOX)) - Number(a.path.startsWith(INBOX)) || a.path.localeCompare(b.path));
}
async function readCard(p: string, finishes: { code: string; name: string }[]) {
  const file = sourcePath(p), name = path.basename(file);
  if (/\.pdf$/i.test(file)) return { kind: 'pdf' as const, file: name, pages: await pdfPages(file), sheets: [] };
  const book = /\.csv$/i.test(file) ? { [name.replace(/\.csv$/i, '')]: readCsv(file) } : readXlsx(file);
  return { kind: 'sheet' as const, file: name, pages: 0, sheets: cardSheets(book, finishes) };
}

export function screensApi(store: Store, o: ApiOptions = {}) {
  const serial = o.serial ?? (<T,>(f: () => Promise<T>) => f());
  // the built-in roles, PD as Admin and the agents, on a store from before roles
  const ready = serial(() => ensureAccess(store));
  // the 3D platform's routes; its Claude route reads an item as GET /api/items/:sku shows it to the person, and its photos
  const m3 = o.models3d ? models3dRoutes(store, o.models3d, {
    item: async (sku, a) => ((await get(`/api/items/${encodeURIComponent(sku)}`, new URLSearchParams(), a)).body as { item: never }).item,
    photo: async (sku, n) => (await cataloguePhoto(await listing(), sku, n))?.body ?? null,
    ...(o.claudePort ? { port: o.claudePort } : {}),
  }) : null;
  let twinsFor: { snap: string | null; body: unknown } | null = null;
  let platFor: { l: Listing; body: unknown } | null = null;
  // the items list priced on Latest, kept while Latest's snapshot is the same
  /** an item's family, as the catalogue groups them: a module is its own, a store item its store family's */
  const familyOf = (it: StoredItem): { family: string; family_name: string } => {
    const st = (it.version.geometry as { store?: { family?: string | number; family_name?: string } } | null)?.store;
    if (/^HLS-/.test(it.code) && st?.family != null) return { family: `s:${st.family}`, family_name: st.family_name ?? it.name };
    return { family: `${it.version.generator_key === 'nucleus.module@1' || it.version.generator_key ? 'm' : 'i'}:${it.sku_id}`, family_name: it.name };
  };
  let listed: (Listing & { ctx: string; byKey: Map<string, ListedRow> }) | null = null;
  /** Every live item priced on Latest at its own setting: the Items list, the Module Platform and Analytics all read it.
   *  Worked out again when Latest's snapshot moves, for the items that moved only, unless Latest itself, its card's shape
   *  or the vocabulary did (7 Nov 2026: every item priced again for each one published, 32,600 of them). */
  const listing = async (): Promise<Listing> => {
    const latest = await latestOrThrow();
    const rec = await store.record(latest);
    if (listed?.snap === rec.snapshot && listed.version === latest) return listed;
    const v = await store.version(latest), cat = await catalogue(store);
    const ctx = sha256({ version: latest, card: await store.cardShape(), vocab: await store.vocab() });
    const kept = listed && listed.ctx === ctx ? listed.byKey : null;
    const open = new Map((await proposals(store, { states: ['draft', 'checked', 'approved'], lean: true })).map((x) => [x.sku_id, x.set_id ? `set #${x.set_id}` : x.state]));
    const rows: ListedRow[] = [], byKey = new Map<string, ListedRow>();
    for (const it of cat.live) {
      const key = `${it.sku_id}|${it.version_id}`;
      let row = kept?.get(key);
      if (!row) {
        let c: Configured | null = null;
        try { c = await configure(it, {}, cat.ctx(v)); } catch { /* shown as no price */ }
        const pr = c ? priced(c, v.policy.gst_pct) : null;
        // its slots and settings, so a change over many items offers only what they have
        const defs = it.version.parameters.length ? it.version.parameters : getGenerator(it.version.generator_key ?? '')?.params ?? [];
        row = { sku_id: it.sku_id, version_id: it.version_id, code: it.code, name: it.name, category: it.category_code, version_no: it.version.version_no, kind: it.version.generator_key ?? null,
          slots: (it.version.slots ?? []).map((x) => ({ key: x.slot_key, label: x.label || x.slot_key, finishes: [...new Set(x.options.map((o) => o.finish_code))] })), params: defs.filter((x) => x.type === 'number').map((x) => ({ key: x.key, label: x.label })),
          price: pr?.price ?? null, cost: pr?.cost ?? null, margin_pct: pr?.margin_pct ?? null, basis: pr?.basis ?? null, class: pr?.class ?? null, missing: pr?.missing.length ?? 0, proposal: null,
          closed: it.version.closed ?? null, ...familyOf(it) };
      }
      byKey.set(key, row);
      const proposal = open.get(it.sku_id) ?? null;
      rows.push(row.proposal === proposal ? row : { ...row, proposal });
    }
    listed = { snap: rec.snapshot!, version: latest, at: store.now(), rows, items: cat.live, policy: v.policy, ctx, byKey };
    return listed;
  };

  const latestOrThrow = async () => { const l = await store.latestId(); if (!l) throw new Error('no Latest'); return l; };
  /** New, made from Latest if none is open: where every cost, policy and rule change goes */
  const openNew = async (by: string, reason: string) => {
    const open = await store.newId();
    if (open) return open;
    const id = await store.nextNewId();
    await store.newFromLatest(id, { by, reason });
    return id;
  };
  const shadeHex = async () => new Map((await masters(store, 'shade')).map((m) => [m.code, m.data.hex ?? null]));
  const colorFor = (slots: MaterialSlot[], hex: Map<string, string | null>, front?: string) => (p: Part) => {
    if (!p.slot) return p.color ?? '#c8ccd1';
    const shade = front && /shutter|front|door/.test(p.slot) ? front : slots.find((s) => s.slot_key === p.slot)?.default_shade_code;
    return (shade && hex.get(shade)) || '#d8d2c8';
  };
  const liveItem = async (sku: string) => {
    const pub = (await store.db.query<{ version_id: string }>(`select version_id from publication where sku_id = $1`, [sku])).rows[0];
    const items = await store.itemsHeld(), versions: StoredItem[] = [];
    for (const x of items.values()) if (x.sku_id === sku) versions.push(x);
    if (!versions.length) throw new Error(`no item ${sku}`);
    return { live: pub ? items.get(`${sku}|${pub.version_id}`)! : null, versions };
  };

  /** The approval policy on a piece of work just checked or asked: what it did, if a rule that is on covers it. Its own
   *  failure never undoes the person's step; it is said instead. */
  const policyOn = async (t: PolicyTarget) => {
    try {
      const r = await applyPolicy(store, t);
      if (r?.done && t.kind === 'proposal') {
        // an item the policy published gets code's SAP mapping, as one a person publishes does
        const p = await proposal(store, t.id);
        await erpAfterPublish(p.sku_id, p.version_id);
      }
      return r;
    } catch (e) { return { rule: null, why: (e as Error).message, done: null, error: true }; }
  };
  /** code's SAP mapping for an item just published, and the policy on it */
  const erpAfterPublish = async (sku: string, version: string) => {
    const id = await proposeErp(store, sku, version, {}, { by: 'code (on publish)' }).catch(() => null);
    if (id != null) await applyPolicy(store, { kind: 'erp', id }).catch(() => null);
  };

  /** A read by a member: refused if it needs a capability their role lacks; costs taken out unless they see them. */
  async function get(p: string, q: URLSearchParams, a: Actor): Promise<ApiReply> {
    await ready;
    for (const [re, cap] of SEE_NEEDS) if (re.test(p)) need(a, cap, `see ${CAPS[cap].label.toLowerCase()}`);
    const r = await read(p, q, a);
    if (!a.caps.has('see.costs') && (r.status ?? 200) < 400 && !r.type) { r.body = hideCosts(p, r.body); if (r.cache) r.cache += '|no-costs'; }
    return r;
  }

  async function read(p: string, q: URLSearchParams, a: Actor): Promise<ApiReply> {
    if (m3 && p.startsWith('/api/models/')) { const r = await m3.get(p, q); if (r) return r; }
    if (p === '/api/me') return { body: { me: { id: a.id, name: a.by, kind: a.kind, role: a.role, role_name: a.role_name, caps: [...a.caps], scope: a.scope, passcode: a.id ? (await person(store, a.id))?.passcode ?? false : false }, ask: { ready: hasKey() } } };
    if (p === '/api/admin/access') {
      if (!a.caps.has('roles.manage')) need(a, 'people.manage', 'see people and roles');
      const [rs, ps, live] = await Promise.all([roles(store), people(store), store.live()]);
      const items = await store.items(), cats = new Map<string, number>();
      for (const l of live) { const c = items.get(`${l.sku_id}|${l.version_id}`)?.category_code; if (c) { const top = c.split('.')[0]; cats.set(top, (cats.get(top) ?? 0) + 1); } }
      return { body: {
        caps: Object.entries(CAPS).map(([key, d]) => ({ key, ...d })),
        roles: rs.map((r) => ({ ...r, holders: ps.filter((x) => x.role === r.key && x.state === 'active').map((x) => x.name) })),
        people: ps, categories: [...cats].sort((x, y) => y[1] - x[1]).map(([key, n]) => ({ key, items: n })),
      } };
    }
    // the standard discount schedule (10 Nov 2026): a version's value bands by class and what it has against Latest
    if (p === '/api/discount/schedule') {
      if (!['discount.manage', 'discount.approve', 'prices.edit', 'see.costs'].some((c) => a.caps.has(c as Cap))) need(a, 'discount.manage', 'see the discount schedule');
      return { body: { ...(await scheduleOf(store, q.get('version') ?? undefined)), may_edit: a.caps.has('discount.manage') } };
    }
    // the authority ladder and the quota rule (step 3), and the quota ledger
    if (p === '/api/discount/authority') {
      if (!['discount.manage', 'discount.approve', 'prices.edit', 'see.costs'].some((c) => a.caps.has(c as Cap))) need(a, 'discount.manage', 'see the discount authority');
      return { body: { ...(await authorityOf(store, q.get('version') ?? undefined)), may_edit: a.caps.has('discount.manage') } };
    }
    if (p === '/api/discount/quota') {
      // the master sees every quota; a manager sees their own and their team's
      const all = a.caps.has('discount.manage');
      if (!all) need(a, 'discount.approve', 'see quotas');
      const mine = all ? null : (await orgMembers(store)).find((m) => m.person_id && m.person_id === a.id) ?? null;
      if (!all && !mine) return { body: { rule: await quotaRule(store), rows: [], me: null } };
      const only = all ? undefined : new Set([mine!.id, ...(await subtreeOf(store, mine!.id))]);
      return { body: { rule: await quotaRule(store), rows: await quotaBoard(store, only), me: mine?.id ?? null, may_transfer: all || !!mine } };
    }
    if (p === '/api/discount/quota/entries') {
      const id = q.get('member') ?? '';
      if (!a.caps.has('discount.manage')) {
        need(a, 'discount.approve', 'see quota entries');
        const mine = (await orgMembers(store)).find((m) => m.person_id && m.person_id === a.id);
        if (!mine || (mine.id !== id && !(await subtreeOf(store, mine.id)).has(id))) throw Object.assign(new Error('that quota is not on your team'), { status: 403 });
      }
      return { body: await quotaEntries(store, id) };
    }
    // the discount requests (step 4): the master and the scripts see every one; a manager their own and their team's
    if (p === '/api/discount/requests' || p === '/api/discount/grants' || p === '/api/discount/ledger' || /^\/api\/discount\/requests\/\d+$/.test(p)) {
      const all = a.caps.has('discount.manage') || a.kind === 'system';
      if (!all) need(a, 'discount.approve', 'see discount requests');
      const mine = all ? null : (await orgMembers(store)).find((m) => m.person_id && m.person_id === a.id) ?? null;
      const among = all ? undefined : new Set(mine ? [mine.id, ...(await subtreeOf(store, mine.id))] : []);
      const one = p.match(/^\/api\/discount\/requests\/(\d+)$/);
      const flow = await flowOf(store);
      if (one) {
        const r = await requestOf(store, Number(one[1]));
        if (among && !among.has(r.requester) && !(r.approver && among.has(r.approver))) throw Object.assign(new Error('that request is not on your team'), { status: 403 });
        return { body: { request: r, events: await eventsOf(store, r.id), grants: await grantsFor(store, { request: r.id }) } };
      }
      if (p === '/api/discount/grants') return { body: { grants: await grantsFor(store, { quote: q.get('quote') ?? undefined, state: q.get('state') ? q.get('state')!.split(',') as never : undefined, member: q.get('member') ?? undefined }).then((g) => (among ? g.filter((x) => among.has(x.member_id)) : g)), flow: flow.flow } };
      if (p === '/api/discount/ledger') return { body: { events: await discountLedger(store, { among, kind: q.get('kind') ?? undefined }) } };
      const states = q.get('state') ? q.get('state')!.split(',') : undefined;
      return { body: { requests: await requestsList(store, { state: states as never, quote: q.get('quote') ?? undefined, among, approver: q.get('approver') === 'me' ? mine?.id ?? '-' : q.get('approver') ?? undefined }), flow: flow.flow, flow_published: flow.published, me: mine?.id ?? null, may_decide: !!mine } };
    }
    if (p === '/api/admin/org') {
      if (!a.caps.has('discount.manage')) need(a, 'people.manage', 'see the sales organisation');
      const [members, check, ps] = await Promise.all([orgMembers(store), orgCheck(store), people(store)]);
      return { body: { levels: Object.entries(LEVELS).map(([level, d]) => ({ level: Number(level), ...d })), members, check, people: ps.filter((x) => x.kind === 'person').map((x) => ({ id: x.id, name: x.name, role: x.role, state: x.state })) } };
    }
    if (p === '/api/create') {
      // the Create screen: whether Claude can be asked, and what Create has drafted, with where each stands
      const rows = (await store.db.query<Record<string, any>>(`select p.id, p.code, p.sku_id, p.version_id, p.state, p.made_at, p.reason, p.risk, p.checked_in_by, p.sent_back_by, p.refused_why, i.name from proposal p join item i using (sku_id, version_id) where p.made_by = 'agent:create' order by p.id desc limit 30`)).rows;
      return { body: { ready: hasKey(), may: a.caps.has('items.draft') && a.caps.has('agents.run'), drafts: rows.map((x) => ({ id: x.id, code: x.code, name: x.name, sku_id: x.sku_id, version_id: x.version_id, made_at: x.made_at, reason: x.reason, risk: x.risk,
        stands: x.state === 'published' ? 'live' : x.sent_back_by ? 'sent back' : x.state === 'refused' ? 'withdrawn' : x.state === 'approved' ? 'approved' : x.checked_in_by ? 'checked in, waiting for an approver' : 'waiting for check-in', why: x.refused_why })) } };
    }
    if (p === '/api/checkin') {
      // the core design team's queue: every new module waiting for its check-in, those checked in and waiting for an
      // approver, and those sent back; each with what a check-in reads (its check, its grade, the source of every value)
      const rows = (await store.db.query<Record<string, any>>(`select p.*, i.name, i.category_code from proposal p join item i using (sku_id, version_id) where p.kind = 'item' and p.set_id is null and (p.state in ('draft', 'checked') or p.sent_back_by is not null) order by p.id desc limit 200`)).rows;
      const out = [];
      for (const x of rows) {
        if (!x.sent_back_by && !(await needsCheckin(store, x as never))) continue;
        const ck = x.check_result as { ok: boolean; stops: string[]; prices: { price: number | null }[]; settings: number; priced: number; finishes: number } | null;
        out.push({
          id: x.id, code: x.code, name: x.name, category: x.category_code, sku_id: x.sku_id, version_id: x.version_id, from_code: x.from_code, made_by: x.made_by, made_at: x.made_at, reason: x.reason, run: x.run_id ?? null,
          state: x.sent_back_by ? 'sent back' : x.checked_in_at ? 'checked in' : x.state === 'checked' ? 'waiting' : 'not checked yet',
          checked_in: x.checked_in_at ? { by: x.checked_in_by, at: x.checked_in_at } : null, sent_back: x.sent_back_by ? { by: x.sent_back_by, why: x.refused_why } : null,
          risk: x.risk ?? null, findings: x.findings ?? [], evidence: x.evidence ?? [],
          check: ck ? { ok: ck.ok, stops: ck.stops.slice(0, 6), price: ck.prices?.[0]?.price ?? null, settings: ck.settings, finishes: ck.finishes, priced: ck.priced } : null,
          yours: x.made_by === a.by,
          may_checkin: x.state === 'checked' && !x.checked_in_at && !x.sent_back_by && !!ck?.ok && a.caps.has('items.checkin') && inScope(a, x.category_code) && (x.made_by !== a.by || a.caps.has('approve.own')),
          may_send_back: ['draft', 'checked'].includes(x.state) && !x.sent_back_by && a.caps.has('items.checkin') && inScope(a, x.category_code),
        });
      }
      return { body: { items: out, may: a.caps.has('items.checkin') } };
    }
    if (p === '/api/approvals') {
      // what waits for an approver, said for this member: what they may decide, and what is theirs
      const [props, open, maps, reqs, decided] = await Promise.all([proposals(store, { open: true }), store.newId(), erpMappings(store, { state: 'proposed' }), masterRequests(store, 'open'), masterRequests(store)]);
      const held = await store.itemsHeld(), cats = { get: (k: string) => held.get(k)?.category_code };
      const own = a.caps.has('approve.own');
      const items = await Promise.all(props.filter((x) => ['draft', 'checked', 'approved'].includes(x.state) && !x.set_id).map(async (x) => {
        const category = cats.get(`${x.sku_id}|${x.version_id}`) ?? null, yours = x.made_by === a.by;
        // a new module waits for the core design team's check-in before an approver can pass it
        const checkin = x.state === 'approved' ? null : (await needsCheckin(store, x)) ? (x.checked_in_at ? { by: x.checked_in_by, at: x.checked_in_at } : 'waiting') : null;
        return { id: x.id, code: x.code, sku_id: x.sku_id, version_id: x.version_id, state: x.state, made_by: x.made_by, made_at: x.made_at, reason: x.reason, risk: (x as { risk?: string | null }).risk ?? null, check_ok: x.check_result?.ok ?? null, no_worse: !!x.check_result?.no_worse?.ok, category, yours, checkin,
          may_approve: x.state === 'checked' && checkin !== 'waiting' && goesLive(x.check_result) && a.caps.has('items.approve') && inScope(a, category) && (!yours || own),
          may_publish: x.state === 'approved' && a.caps.has('items.publish') && inScope(a, category) };
      }));
      let prices = null;
      if (open) {
        const cs = (await store.changes({ version: open, limit: 5000 })).filter((c) => !c.undone_by && !c.undoes && !['version.new', 'version.check'].includes(c.action));
        const ck = await lastCheck(store, open), content = await store.content(open), makers = [...new Set(cs.map((c) => c.who))];
        prices = { id: open, changes: cs.length, makers, check: ck && { ok: ck.ok, fresh: ck.content === content, changed: ck.summary.changed },
          yours: makers.includes(a.by), may_publish: a.caps.has('prices.publish') && (!makers.includes(a.by) || own) };
      }
      // change sets: one row each, however many items they hold
      const sets = (await changeSets(store, 'open')).map((x) => {
        const yours = x.made_by === a.by, retire = x.kind === 'retire', shades = addsMasters(x.kind);
        const cats = [...new Set(x.spec.plan.map((i) => i.category))], reach = shades || cats.every((c) => inScope(a, c));
        if (shades) return { id: x.id, kind: x.kind, title: x.title, state: x.state, items: x.spec.add?.length ?? 0, made_by: x.made_by, made_at: x.made_at, reason: x.reason, check: x.check_result, yours,
          may_check: ['draft', 'checked'].includes(x.state) && (a.caps.has('checks.run') || (yours && a.caps.has('masters.edit'))),
          may_approve: x.state === 'checked' && !!x.check_result?.pass && a.caps.has('masters.approve') && (!yours || own),
          may_publish: x.state === 'approved' && a.caps.has('masters.approve'),
          may_refuse: yours ? a.caps.has('masters.edit') : a.caps.has('masters.approve') };
        return { id: x.id, kind: x.kind, title: x.title, state: x.state, items: x.items, made_by: x.made_by, made_at: x.made_at, reason: x.reason, check: x.check_result, yours,
          may_check: ['draft', 'checked'].includes(x.state) && (a.caps.has('checks.run') || (yours && a.caps.has('items.draft'))),
          // a retire goes whole: every item passing
          may_approve: x.state === 'checked' && !!(x.check_result?.pass || x.check_result?.no_worse) && (!retire || x.check_result!.fail.every((f) => f.no_worse)) && a.caps.has('items.approve') && (!retire || a.caps.has('masters.approve')) && reach && (!yours || own),
          may_publish: x.state === 'approved' && a.caps.has('items.publish') && (!retire || a.caps.has('masters.approve')) && reach,
          may_refuse: yours ? a.caps.has('items.draft') : a.caps.has('items.approve') && reach };
      });
      return { body: {
        items, prices, sets,
        masters: reqs.map((r) => ({ ...r, yours: r.made_by === a.by, may_decide: a.caps.has('masters.approve') && (r.made_by !== a.by || own) })),
        decided: decided.filter((r) => r.state !== 'open').slice(0, 20),
        erp: { waiting: maps.length, ready: maps.filter((m) => Object.values(m.fields).every((f) => f.value != null && f.value !== '')).length, may_approve: a.caps.has('erp.approve'),
          rows: maps.slice(0, 40).map((m) => ({ id: m.id, code: m.code, sku_id: m.sku_id, made_by: m.made_by, made_at: m.made_at, empty: Object.entries(m.fields).filter(([, f]) => f.value == null || f.value === '').map(([k]) => k) })) },
        may: { items: a.caps.has('items.approve'), masters: a.caps.has('masters.approve'), prices: a.caps.has('prices.publish'), erp: a.caps.has('erp.approve'), own },
      } };
    }
    if (p === '/api/offers') {
      // the rules of a version (New if open, else Latest), each with what it reaches and adds, against Latest's
      const latest = await latestOrThrow(), id = q.get('version') ?? (await store.newId()) ?? latest;
      const [now, was, known] = await Promise.all([store.version(id), store.version(latest), offerKnown(store)]);
      const offers = now.policy.offers ?? {}, before = was.policy.offers ?? {};
      const reach = await offerImpact(store, offers, {}, { version: id, price: false, limit: 0 });
      const vs = id === latest ? null : await offerImpact(store, offers, before, { version: id, price: false, limit: 300 });
      return { body: {
        version: await store.record(id), latest,
        rules: Object.entries(offers).map(([rid, r]) => ({ id: rid, ...r, reach: reach.rules[rid], latest: before[rid] ?? null })),
        removed: Object.keys(before).filter((k) => !offers[k]).map((k) => ({ id: k, ...before[k] })),
        against_latest: vs && { items: vs.items, added: vs.added, withheld: vs.withheld, changed: vs.changed },
        known: { slots: known.slots, categories: known.categories, finishes: known.finishList },
        chat: { ready: hasKey() },
      } };
    }
    if (p === '/api/offers/suggest') {
      const s = await suggestOffers(store);
      const held = (await store.version((await store.newId()) ?? (await latestOrThrow()))).policy.offers ?? {};
      const im = await offerImpact(store, Object.fromEntries(s.map((x) => [x.id, x.rule])), {}, { price: false, limit: 0 });
      return { body: s.map((x) => ({ ...x, held: !!held[x.id], reach: im.rules[x.id] })) };
    }
    if (p === '/api/masters/requests') return { body: await masterRequests(store, (q.get('state') as never) ?? undefined) };
    if (p === '/api/overview') {
      const [latest, open, live, props] = await Promise.all([store.latestId(), store.newId(), store.live(), proposals(store, { open: true, lean: true })]);
      const n = (await store.db.query<{ kind: string; n: number }>(`select kind, count(*)::int as n from master_current group by kind`)).rows;
      return { body: {
        latest: latest ? await store.record(latest) : null,
        new: open ? await (async () => {
          const ck = await lastCheck(store, open), content = await store.content(open);
          const changes = (await store.changes({ version: open, limit: 1000 })).filter((c) => !c.undone_by && !c.undoes && c.action !== 'version.new').length;
          return { ...(await store.record(open)), changes, check: ck && { ok: ck.ok, at: ck.at, fresh: ck.content === content } };
        })() : null,
        items: live.length, masters: Object.fromEntries(n.map((x) => [x.kind, x.n])), rules: register().length,
        proposals: props.filter((x) => ['draft', 'checked', 'approved'].includes(x.state) && !x.set_id).length,
        sets: (await changeSets(store, 'open')).length,
      } };
    }
    if (p === '/api/versions') {
      const vs = await store.versions();
      return { body: await Promise.all(vs.reverse().map(async (v) => ({ ...v, check: await lastCheck(store, v.id).then((c) => c && { ok: c.ok, at: c.at, changed: c.summary.changed, median_pct: c.summary.median_pct }) }))) };
    }
    const vm = p.match(/^\/api\/versions\/([^/]+)$/);
    if (vm) {
      const id = decodeURIComponent(vm[1]);
      const rec = await store.record(id);
      const check = await lastCheck(store, id);
      let diff = null;
      if (rec.parent) {
        const d = await rowsDiff(store, rec.parent, id);
        const rows = new Map((await store.db.query<{ id: number; value: number; unit: string; label: string | null }>(`select id, value, unit, label from cost_rate where id = any($1)`, [d.rates.flatMap((r) => [r.before, r.after]).filter(Boolean)])).rows.map((r) => [r.id, r]));
        const pol = new Map((await store.db.query<{ id: number; value: unknown }>(`select id, value from policy_row where id = any($1)`, [d.policy.flatMap((r) => [r.before, r.after]).filter(Boolean)])).rows.map((r) => [r.id, r.value]));
        diff = {
          // an item's own rows that joined after it went live are not this version's change
          rates: d.rates.filter((r) => !(r.before == null && r.key.startsWith('item.'))).map((r) => ({ key: r.key, city: r.city, unit: rows.get((r.after ?? r.before)!)?.unit, label: rows.get((r.after ?? r.before)!)?.label ?? null, before: r.before ? rows.get(r.before)?.value ?? null : null, after: r.after ? rows.get(r.after)?.value ?? null : null })),
          policy: d.policy.filter((r) => r.layer !== 'nucleus').map((r) => ({ layer: r.layer, key: r.key, before: r.before ? pol.get(r.before) ?? null : null, after: r.after ? pol.get(r.after) ?? null : null })),
          // Nucleus's pricing rows by what they are (thousands of markups): counted, not listed
          nucleus: nucleusDiff(d.policy.filter((r) => r.layer === 'nucleus')),
        };
      }
      const content = await store.content(id);
      return { body: { record: rec, content, check, fresh: check ? check.content === content : false, diff } };
    }
    if (p === '/api/costs') {
      const id = q.get('version') ?? (await latestOrThrow());
      const latest = await latestOrThrow();
      const rows = await store.costRows(id);
      const base = id === latest ? null : new Map((await store.costRows(latest)).map((r) => [`${r.key}|${r.city}`, r.value]));
      return { body: { version: await store.record(id), rows: rows.map((r) => ({ ...r, latest: base ? base.get(`${r.key}|${r.city}`) ?? null : undefined })), removed: base ? [...base.keys()].filter((k) => !rows.some((r) => `${r.key}|${r.city}` === k)) : [] } };
    }
    if (p === '/api/policy') {
      const id = q.get('version') ?? (await latestOrThrow());
      const latest = await latestOrThrow();
      const lean = (x: Policy) => { const { nucleus, ...rest } = x; return nucleus ? { ...rest, nucleus: { city: nucleus.city, source: nucleus.source, markups: Object.keys(nucleus.markups).length, products: Object.keys(nucleus.products).length } } : rest; };
      const rows = await store.policyRows(id);
      return { body: { version: await store.record(id), rows: rows.filter((r) => r.layer !== 'nucleus'), nucleus_rows: rows.filter((r) => r.layer === 'nucleus').length, policy: lean((await store.version(id)).policy), latest: id === latest ? null : lean((await store.version(latest)).policy) } };
    }
    if (p === '/api/rules') {
      const id = q.get('version') ?? (await latestOrThrow());
      const latest = await latestOrThrow();
      const tiers = (await store.version(id)).policy.rules ?? {}, was = (await store.version(latest)).policy.rules ?? {};
      const vp = (await store.version(id)).policy.rule_params ?? {}, lp = (await store.version(latest)).policy.rule_params ?? {};
      return { body: {
        version: await store.record(id), rules: register().map((r) => ({ ...r, version_tier: tiers[r.id]?.tier ?? null, latest_tier: was[r.id]?.tier ?? null })),
        params: Object.entries(RULE_PARAMS).map(([key, p]) => ({ key, ...p, default: p.value, version_value: vp[key] ?? null, latest_value: lp[key] ?? null })),
      } };
    }
    if (p === '/api/masters') {
      const kind = q.get('kind') as MasterKind | null;
      const ms = await masters(store, kind ?? undefined);
      // how many live items use each, in one pass
      const uses = new Map<string, number>();
      const r = await store.db.query<{ slots: { default_shade_code?: string | null; substrate_code?: string | null; options?: { finish_code?: string; shade_code?: string | null }[] }[] | null }>(
        `select i.data->'slots' as slots from publication p join item i on i.sku_id = p.sku_id and i.version_id = p.version_id`);
      for (const x of r.rows) {
        const seen = new Set<string>();
        for (const s of x.slots ?? []) {
          if (s.default_shade_code) seen.add(`shade ${s.default_shade_code}`);
          if (s.substrate_code) seen.add(`material ${s.substrate_code}`);
          for (const o of s.options ?? []) { if (o.finish_code) seen.add(`finish ${o.finish_code}`); if (o.shade_code) seen.add(`shade ${o.shade_code}`); }
        }
        for (const k of seen) uses.set(k, (uses.get(k) ?? 0) + 1);
      }
      return { body: ms.map((m) => ({ ...m, uses: uses.get(`${m.kind} ${m.code}`) ?? 0 })) };
    }
    const mm = p.match(/^\/api\/masters\/([a-z]+)\/(.+)$/);
    if (mm) {
      const kind = mm[1] as MasterKind, code = decodeURIComponent(mm[2]);
      const m = await master(store, kind, code);
      const changes = (await store.changes({ action: 'master', limit: 500 })).filter((c) => c.subject === `${kind} ${code}`).slice(0, 40);
      const waiting = (await masterRequests(store, 'open')).filter((r) => r.kind === kind && r.code === code);
      return { body: { master: m && { ...m, uses: (await usesOfMaster(store, kind, code)).length }, history: await masterHistory(store, kind, code), waiting,
        changes: a.caps.has('see.activity') ? changes.map((c) => ({ ...c, why_not: whyNot(c) })) : [] } };
    }
    if (p === '/api/items') { const l = await listing(); return { body: { version: l.version, rows: l.rows }, cache: `items|${l.snap}|${l.at}` }; }
    // the Module Platform (PD, 7 Nov 2026): every live item for anyone at HomeLane, its price and what it offers; no
    // cost or margin, nothing closed to new designs
    if (p === '/api/platform') {
      const l = await listing();
      if (platFor?.l !== l) platFor = { l, body: await platformOf(store, l) };
      return { body: platFor.body, cache: `platform|${l.snap}|${l.at}` };
    }
    // the catalogue (PD, 8 Nov 2026: "like how Amazon catalogues"): departments, groups, families and items from the
    // same rows, with filters and their counts; no cost or margin, nothing closed (catalogue.ts)
    if (p === '/api/catalogue' || p.startsWith('/api/catalogue/')) {
      const l = await listing();
      if (platFor?.l !== l) platFor = { l, body: await platformOf(store, l) };
      return catalogueRoute(store, l, platFor.body as PlatformBody, p, q);
    }
    // the live items with no picture at all, for the Category team to source (a CSV opens in a sheet)
    if (p === '/api/pictures/missing.csv') {
      const rows = missingPictures(await listing()), q2 = (x: string | null) => `"${String(x ?? '').replace(/"/g, '""')}"`;
      return { type: 'text/csv; charset=utf-8', filename: 'v2-items-with-no-picture.csv', body: ['code,name,category,brand,family,store_page', ...rows.map((r) => [r.code, r.name, r.category, r.brand, r.family, r.store_page].map(q2).join(','))].join('\n') + '\n' };
    }
    const ph = p.match(/^\/api\/platform\/([^/]+)\.jpg$/);
    if (ph) {
      const out = await platformPhoto(await listing(), decodeURIComponent(ph[1]));
      return out ? { type: out.type, body: out.body } : { status: 404, body: { error: 'no photo' } };
    }
    const pp = p.match(/^\/api\/platform\/([^/]+)\.(svg|glb)$/);
    if (pp) {
      const sku = decodeURIComponent(pp[1]), l = await listing();
      const out = pp[2] === 'svg' ? await platformPicture(store, l, sku) : await platformModel(store, l, sku);
      if (!out) return { status: 404, body: { error: `${sku} has no model to draw` } };
      return pp[2] === 'svg' ? { type: 'image/svg+xml', body: out } : { type: 'model/gltf-binary', body: out };
    }
    // projects' profit and the gross margin across them, with what cancellations do to it (PD, 7 Nov 2026)
    if (p === '/api/projects') { const rows = await projects(store), model = await cancelModel(store); return { body: { rows, model, aggregate: aggregate(rows, model) } }; }
    const pj = p.match(/^\/api\/projects\/([^/]+)$/);
    if (pj) return { body: await project(store, decodeURIComponent(pj[1])) };
    // accessories across the live items (PD, 8 Nov 2026): each part, drawer system and hardware line, its make, how many
    // items have it, and the items with one; changed in bulk as a change set (BulkSpec edit.accessories, where.has)
    // the Checker's latest review of a new module (POST starts one), as the run recorded it
    const rv = p.match(/^\/api\/proposals\/(\d+)\/review$/);
    if (rv) {
      const id = Number(rv[1]);
      const run = (await agentRuns(store, { agent: 'checker', limit: 200 })).find((r) => Number(r.input?.proposal) === id) ?? null;
      return { body: { review: run ? { run: run.id, state: run.state, by: String(run.input?.asked_by ?? run.by), at: run.ended_at ?? run.started_at, cost_usd: +run.cost_usd.toFixed(4), result: run.result, error: run.error } : null } };
    }
    // cities and brands (PD, 9 Nov 2026): every brand's price list in every city, in Latest and in New, and Nucleus's cities
    // design trials: models drawing the same sofa from the same brief, every fabric (9 Nov 2026)
    if (p.startsWith('/api/trials')) { const t = await trialRoute(p, q); if (t) return t; }
    if (p === '/api/pricebook') { const latest = await latestOrThrow(), nid = await store.newId(); return { body: pricebookOf(await store.version(latest), nid ? await store.version(nid) : null) }; }
    // items priced by the engine for a brand in a city, at their own setting (the Items list and the sheet read it)
    if (p === '/api/prices') {
      const latest = await latestOrThrow(), nid = q.get('on') === 'new' ? await store.newId() : null;
      const skus = (q.get('skus') ?? '').split(',').map((x) => x.trim()).filter(Boolean);
      return { body: await pricesAt(store, await store.version(nid ?? latest), skus, { brand: q.get('brand') || undefined, city: q.get('city') || undefined }, a.caps.has('see.costs')) };
    }
    if (p === '/api/accessories') return { body: await accessoryList(store) };
    if (p === '/api/accessories/items') return { body: { key: q.get('key'), items: await itemsWith(store, q.get('key') ?? '') } };
    if (p === '/api/analytics') return { body: await analyticsOf(store, await listing(), { costs: a.caps.has('see.costs'), agents: a.caps.has('see.agents'), fresh: q.get('fresh') === '1' }) };
    // the Configurator: a live item at a setting, every option V2 holds for it, and why where the dump can't
    // a configuration, as the Configurator and the Drawings read it: on Latest; on New when asked, or when only New holds
    // Nucleus's layer (before it is published); its sizes, picks, product, drawer system and city
    const configuredOn = async () => {
      const latest = await latestOrThrow(), nid = await store.newId();
      const lv = await store.version(latest), nv = nid ? await store.version(nid) : null;
      const want = q.get('on');
      const onNew = !!nv && (want === 'new' || (want !== 'latest' && !lv.policy.nucleus && !!nv.policy.nucleus));
      const json = <T,>(k: string) => (q.get(k) ? JSON.parse(q.get(k)!) as T : undefined);
      const n = (k: string) => (q.get(k) != null && q.get(k) !== '' ? Number(q.get(k)) : undefined);
      return { latest, nid, lv, nv, onNew, v: onNew ? nv! : lv,
        setting: { params: json<Record<string, ParamValue>>('params'), picks: json<Record<string, string>>('picks'), steps: json<Record<string, number>>('steps'), product: n('product'), city: q.get('city') || undefined, brand: q.get('brand') || undefined, list: q.get('list') || undefined, drawer: n('drawer') } };
    };
    const dm = p.match(/^\/api\/items\/([^/]+)\/drawings(\.glb|\/inspect\.glb|\/cutlist\.csv|\/bom\.csv|\/panels\.dxf|\/homag\.zip|\/biesse\.zip|\/pack\.html)?$/);
    if (dm) {
      const sku = decodeURIComponent(dm[1]);
      const { live: own, versions } = await liveItem(sku);
      // a live item, or a version of it named (a new module's draft, for its check-in)
      const live = q.get('version') ? versions.find((y) => y.version_id === q.get('version')) : own;
      if (!live) throw new Error(q.get('version') ? `no version ${q.get('version')} of ${sku}` : `${sku} is not live: only a live item is drawn`);
      const { v, onNew, setting } = await configuredOn();
      const cat = await catalogue(store, { live: [live] });
      const x = await drawingsOf({ item: withSteps(live, setting.steps).item, version: v, ctx: cat.ctx(v), shades: await masters(store, 'shade'), finishes: await masters(store, 'finish'), setting, factory: a.caps.has('see.factory') });
      const file = (name: string) => `${x.item.code}${x.size ? `-${x.size.w}x${x.size.d}x${x.size.h}` : ''}-${name}`;
      const none = (what: string) => ({ status: 404, body: { error: `${x.item.code} has no ${what}: ${x.model ? 'nothing to cut at this setting' : 'a bought piece'}` } });
      switch (dm[1] && dm[2]) {
        case '.glb': {
          const ir = q.get('holes') === '0' ? x.files.ir : holesModel(x);
          if (!ir) return none('model');
          return { type: 'model/gltf-binary', body: Buffer.from(await irToGlb(ir, x.files.colorFor, x.item.code, { originAtBottom: true })) };
        }
        case '/inspect.glb': {
          // the canvas's model (PD, 8 Nov 2026: "used for visual inspection"): the internals too, each part named, its holes
          // tied to their boards, so it can be taken apart and laid out
          const ir = q.get('holes') === '1' ? holesModel(x) : x.files.ir;
          if (!ir) return none('model');
          return { type: 'model/gltf-binary', body: Buffer.from(await irToGlb(ir, x.files.colorFor, x.item.code, { originAtBottom: true, inspect: true })) };
        }
        case '/cutlist.csv': { const f = cutListFile(x); return f ? { type: 'text/csv; charset=utf-8', body: f, filename: file('cutlist.csv') } : none('cut list'); }
        case '/bom.csv': { const f = bomFile(x); return f ? { type: 'text/csv; charset=utf-8', body: f, filename: file('bom.csv') } : none('bill of materials'); }
        case '/panels.dxf': { const f = panelsDxf(x); return f ? { type: 'application/dxf', body: f, filename: file('panels.dxf') } : none('drilled panels'); }
        // each drilled panel as a program for the panel machine (woodWOP .mpr, bSolid .cix; KDT reads both), zipped with a README
        case '/homag.zip': case '/biesse.zip': {
          const m = dm[2] === '/homag.zip' ? 'homag' : 'biesse', f = machineZip(x, m);
          return f ? { type: 'application/zip', body: f, filename: file(`${m}.zip`) } : none('drilled panels');
        }
        case '/pack.html': {
          const st = [...Object.entries(setting.params ?? {}).map(([k, val]) => `${k} ${val}`), ...Object.entries(setting.picks ?? {}).map(([k, val]) => `${k} ${val}`), setting.drawer != null ? `drawer system ${setting.drawer}` : '', setting.product != null ? `product ${setting.product}` : ''].filter(Boolean).join(', ');
          return { type: 'text/html; charset=utf-8', body: drawingsPack(x, { setting: st, generated: new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) }) };
        }
      }
      const { files: _f, ...rest } = x;
      return { body: { ...rest, on: onNew ? 'new' : 'latest', version: v.id } };
    }
    // the rulebook's findings on a live item as it is built (the module agent reads them; 9 Nov 2026)
    const rm = p.match(/^\/api\/items\/([^/]+)\/rules$/);
    if (rm) {
      const { live } = await liveItem(decodeURIComponent(rm[1]));
      if (!live) throw new Error(`${decodeURIComponent(rm[1])} is not live`);
      const v = await store.version(await latestOrThrow());
      return { body: { code: live.code, rules: v.id, issues: rulesOn(live, (v.policy.rules ?? {}) as Tiers, v.policy.rule_params).all.map(({ level, code, message }) => ({ level, code, message })) } };
    }
    const cm = p.match(/^\/api\/items\/([^/]+)\/configure$/);
    if (cm) {
      const sku = decodeURIComponent(cm[1]);
      const { live } = await liveItem(sku);
      if (!live) throw new Error(`${sku} is not live: only a live item is configured`);
      const { latest, nid, lv, nv, onNew, v, setting } = await configuredOn();
      const cat = await catalogue(store, { live: [live] });
      const view = await configureView({
        item: live, version: v, ctx: cat.ctx(v), shades: await masters(store, 'shade'), finishes: await masters(store, 'finish'),
        offers: v.policy.offers, live: v.policy.offers ? await offerLive(store) : {},
        setting,
      });
      const { configured: c, ...rest } = view;
      const it = live.version as VersionFull;
      return { body: {
        item: { sku_id: live.sku_id, version_id: live.version_id, code: live.code, name: live.name, category: live.category_code, version_no: it.version_no, generator: it.generator_key ?? null,
          model: !!buildGeometry(it), closed: it.closed ?? null, evidence: (it.evidence ?? []).length },
        on: onNew ? 'new' : 'latest', version: v.id, latest, new: nid, nucleus_on: { latest: !!lv.policy.nucleus, new: !!nv?.policy.nucleus },
        // a setting it isn't made at has no price: the reasons say why
        ...rest, price: rest.blocked.length ? null : priced(c, v.policy.gst_pct), gaps: c.gaps,
      } };
    }
    const fm = p.match(/^\/api\/items\/([^/]+)\/factory\.(json|dxf|csv|homag\.zip|biesse\.zip)$/);
    if (fm) {
      const f = await factoryOf(store, decodeURIComponent(fm[1]), { version: q.get('version') ?? undefined, params: q.get('params') ? JSON.parse(q.get('params')!) : undefined });
      if (fm[2] === 'json') { const { csv: _c, dxf: _d, drilled: _m, ...rest } = f; return { body: rest }; }
      if (!f.made) return { status: 404, body: { error: `${f.code} has no cut list: a bought piece` } };
      if (fm[2].endsWith('.zip')) {
        const m = fm[2] === 'homag.zip' ? 'homag' : 'biesse';
        if (!f.drilled?.panels.some((x) => x.ops.length)) return { status: 404, body: { error: `${f.code} has no drilled panels` } };
        const set = machinePrograms(f.drilled, m, f.title);
        return { type: 'application/zip', filename: `${f.code}-${m}.zip`, body: zip([{ name: 'README.txt', text: set.readme }, ...set.programs.map((x) => ({ name: x.name, text: x.text }))]) };
      }
      return fm[2] === 'dxf' ? { type: 'application/dxf', body: f.dxf } : { type: 'text/csv; charset=utf-8', body: f.csv };
    }
    const im = p.match(/^\/api\/items\/([^/]+)(\/model\.glb|\/model\.json|\/price|\/icon\.svg|\/version)?$/);
    if (im) {
      const sku = decodeURIComponent(im[1]);
      const { live, versions } = await liveItem(sku);
      const vid = q.get('version');
      const it0: StoredItem = vid ? versions.find((x) => x.version_id === vid) ?? (() => { throw new Error(`no version ${vid}`); })() : live ?? versions[0];
      // a size's steps tried on the Configurator: drawn and priced on them, as the Configurator shows it
      const it = q.get('steps') && im[2] !== '/version' ? withSteps(it0, JSON.parse(q.get('steps')!) as Record<string, number>).item : it0;
      // the whole version, as an import clones it (its pricing only for a role that sees costs)
      if (im[2] === '/version') { const { pricing: _p, ...rest } = it.version as VersionFull; return { body: { code: it.code, name: it.name, category_code: it.category_code, version: a.caps.has('see.costs') ? it.version : rest } }; }
      const latest = await latestOrThrow();
      // priced on Latest, or on New with ?on=new (what a version in the making would make of it)
      const on = q.get('on') === 'new' ? (await store.newId()) ?? latest : latest;
      const v = await store.version(on), cat = await catalogue(store, { live: [it] });
      const params = q.get('params') ? JSON.parse(q.get('params')!) as Record<string, ParamValue> : {};
      const picks = q.get('picks') ? JSON.parse(q.get('picks')!) as Record<string, string> : undefined;
      // a Nucleus module is drawn as Nucleus's bill cuts it at this setting: by the version's Nucleus layer, or New's
      // while only New holds it (as the Configurator prices it)
      const drawn = async () => {
        const ver = it.version as VersionFull;
        if (ver.generator_key !== 'nucleus.module@1') return ver;
        const nid = q.get('on') === 'latest' ? null : await store.newId();
        const nv = !v.policy.nucleus && nid ? await store.version(nid) : null;
        const lay = v.policy.nucleus ?? nv?.policy.nucleus;
        return lay ? nucleusDrawn(ver, { params, picks, ...(q.get('product') ? { product: Number(q.get('product')) } : {}), ...(q.get('drawer') ? { drawer: Number(q.get('drawer')) } : {}) }, cat.ctx(nv ?? v).vocab, lay) : ver;
      };
      if (im[2] === '/model.json') return { body: { code: it.code, version_id: it.version_id, ...modelSummary(await drawn(), params) } };
      if (im[2] === '/model.glb' || im[2] === '/icon.svg') {
        // the item's own model, as the 3D platform keeps it (asked for when it has none yet): any setting, shade or other
        // version asked for is drawn now, as before
        if (im[2] === '/model.glb' && o.models3d && ![...q.keys()].length && live?.version_id === it.version_id) {
          const f = await o.models3d.keptOrAsk(it, a.by);
          if (f) return { type: 'model/gltf-binary', body: fs.readFileSync(f) };
        }
        const ir = buildGeometry(await drawn(), params);
        if (!ir) return { status: 404, body: { error: `${it.code} has no generated model` } };
        const hex = await shadeHex(), front = q.get('shade') ?? undefined;
        if (im[2] === '/icon.svg') return { type: 'image/svg+xml', body: elevationSvg(ir, { colorFor: colorFor(it.version.slots, hex, front), showDims: true }) };
        return { type: 'model/gltf-binary', body: Buffer.from(await irToGlb(ir, colorFor(it.version.slots, hex, front), it.code, { originAtBottom: true })) };
      }
      const liveOffers = v.policy.offers ? await offerLive(store) : {};
      const c = await configure(it, { params, picks, city: q.get('city') ?? undefined, ...(q.get('product') ? { product: Number(q.get('product')) } : {}) }, cat.ctx(v));
      const defs = it.version.parameters.length ? it.version.parameters : getGenerator(it.version.generator_key ?? '')?.params ?? [];
      // a size it isn't made at (outside its range, or off its steps): said, with the size it is priced, costed and drawn
      // at (settingAt: a Nucleus module's as asked, held to its range; any other's on its steps)
      if (im[2] === '/price') {
        const off = offSizeOf(defs, params), at = off.length ? settingAt(it.version as VersionFull, params) : null;
        return { body: { ...priced(c, v.policy.gst_pct), ...(off.length ? { off_size: off, ...(at ? { at: Object.fromEntries(SIZE_KEYS.filter((k) => typeof at[k] === 'number').map((k) => [k, at[k]])) } : {}) } : {}) } };
      }
      const props = await proposals(store, { sku });
      return { body: {
        item: { sku_id: it.sku_id, version_id: it.version_id, code: it.code, name: it.name, category: it.category_code, version_no: it.version.version_no, generator: it.version.generator_key ?? null,
          ...((it.version.geometry as { module?: unknown } | null)?.module ? { module: (it.version.geometry as { module: unknown }).module } : {}),
          ...(it.version.width_mm || it.version.depth_mm || it.version.height_mm ? { size: { width_mm: it.version.width_mm ?? null, depth_mm: it.version.depth_mm ?? null, height_mm: it.version.height_mm ?? null } } : {}),
          ...((it.version.pricing as { buy?: number; mrp?: number; inputs?: unknown[] } | null)?.buy || (it.version.pricing as { inputs?: unknown[] } | null)?.inputs?.length ? { pricing: it.version.pricing } : {}),
          live: live?.version_id === it.version_id, closed: it.version.closed ?? null, parameters: defs, slots: it.version.slots, hardware: it.version.hardware, evidence: (it.version.evidence ?? []).slice(0, 30), model: !!buildGeometry(it.version as VersionFull) },
        versions: versions.map((x) => ({ version_id: x.version_id, version_no: x.version.version_no, live: live?.version_id === x.version_id, created_at: x.version.created_at, created_by: x.version.created_by ?? null })).sort((a, b) => b.version_no - a.version_no),
        price: priced(c, v.policy.gst_pct), latest,
        // its finishes as Latest's rules leave them: what each rule adds or takes away, by slot
        offered: v.policy.offers ? (() => { const o = offeredSlots(it, v.policy.offers, liveOffers); return o.changed ? { slots: o.slots, by: o.by, names: Object.fromEntries(Object.entries(v.policy.offers as Offers).map(([k, r]) => [k, r.name])) } : null; })() : null,
        proposals: props,
        changes: a.caps.has('see.activity') ? (await store.changes({ limit: 300 })).filter((c2) => c2.subject === it.code).slice(0, 30).map((c2) => ({ ...c2, why_not: whyNot(c2) })) : [],
      } };
    }
    if (p === '/api/agents') {
      return { body: {
        // what V2's key has really spent, on any store (the ledger), with the caps; this store's runs alongside
        key: hasKey(), key_file: KEY_FILE, sources: SOURCE_ROOTS, spend: { ...spent(), runs: (await spend(store)).runs, caps: (await spend(store)).caps }, this_store: await spend(store),
        // the Librarian's shade-card job starts from Masters, not from this list
        agents: Object.entries(AGENTS).filter(([k]) => k !== 'shadecard').map(([, a]) => ({ name: a.name, model: a.model, effort: a.effort, max_turns: a.maxTurns })),
      } };
    }
    if (p === '/api/agents/runs') return { body: await agentRuns(store, { limit: Number(q.get('limit') ?? 50), agent: q.get('agent') ?? undefined }) };
    const ar = p.match(/^\/api\/agents\/runs\/(\d+)$/);
    if (ar) {
      const run = await agentRun(store, Number(ar[1]));
      const made = await proposals(store, { run: run.id });
      return { body: { run, steps: await agentSteps(store, run.id), proposals: made } };
    }
    if (p === '/api/erp') return { body: await erpMappings(store, { sku_id: q.get('sku') ?? undefined, state: q.get('state') ?? undefined }) };
    if (p === '/api/erp/hsn') return { body: await hsnTable(store) };
    if (p === '/api/erp/nucleus') return { body: nucleusLookup(q.get('q') ?? '') };
    if (p === '/api/erp/from-item') {
      const sku = q.get('sku')!;
      const vid = q.get('version') ?? (await store.db.query<{ version_id: string }>(`select version_id from publication where sku_id = $1`, [sku])).rows[0]?.version_id;
      if (!vid) throw new Error(`${sku} is not live: say which version`);
      return { body: { sku_id: sku, version_id: vid, ...(await erpFromItem(store, sku, vid)) } };
    }
    if (p === '/api/checker/sweeps') return { body: await sweeps(store) };
    // twins, worked out once per Latest snapshot (3 s over 33,000 items)
    if (p === '/api/families/twins') {
      const snap = (await store.record(await latestOrThrow())).snapshot;
      if (twinsFor?.snap !== snap) twinsFor = { snap, body: await findTwins(store) };
      return { body: twinsFor.body };
    }
    if (p === '/api/families/aliases') return { body: await aliases(store) };
    const sw = p.match(/^\/api\/checker\/sweeps\/(\d+)$/);
    if (sw) return { body: await sweepFindings(store, Number(sw[1])) };
    if (p === '/api/sets') return { body: await changeSets(store, (q.get('state') as never) ?? undefined) };
    if (p === '/api/shades/sources') return { body: { inbox: INBOX, files: cardFiles() } };
    if (p === '/api/approval-policy') return { body: { rules: await approvalRules(store), waiting: await waitingUnderPolicy(store), may: a.caps.has('policy.manage') } };
    const sg = p.match(/^\/api\/sets\/(\d+)$/);
    if (sg) {
      const x = await changeSet(store, Number(sg[1]));
      if (addsMasters(x.kind)) {
        // a set of new masters has no item versions: its new masters stand in for them
        const fail = new Map((x.check_result?.fail ?? []).map((f) => [f.code, f.stops]));
        return { body: { ...x, members: x.spec.plan.map((i, n) => ({ ...i, id: n, sku_id: i.code, state: x.state, ok: x.check_result ? !fail.has(i.code) : null, no_worse: null, stops: fail.get(i.code) ?? [], refused_why: null })) } };
      }
      const members = await setMembers(store, x.id);
      const plan = new Map(x.spec.plan.map((i) => [i.sku_id, i]));
      return { body: { ...x, members: members.map((m) => ({ id: m.id, sku_id: m.sku_id, code: m.code, state: m.state, ok: m.check_result?.ok ?? null, no_worse: m.check_result?.no_worse ?? null, stops: m.check_result?.stops.slice(0, 3) ?? [], refused_why: m.refused_why, ...(plan.get(m.sku_id) ?? {}) })) } };
    }
    // the newest 500 (30,000 after the store's import, 37 MB), ?limit= more; ?state= one state; ?open=1 those waiting on a
    // person, not in a change set
    if (p === '/api/proposals') return { body: await proposals(store, q.get('open') ? { open: true } : { ...(q.get('state') ? { state: q.get('state') as never } : {}), limit: Number(q.get('limit') ?? 500) }) };
    if (p.startsWith('/api/proposals/')) return { body: await proposal(store, Number(p.split('/')[3])).catch(() => null) };
    if (p === '/api/activity') {
      const cs = await store.changes({ limit: Number(q.get('limit') ?? 100), before: q.get('before') ? Number(q.get('before')) : undefined, action: q.get('action') ?? undefined });
      return { body: cs.map((c) => ({ ...c, why_not: whyNot(c) })) };
    }
    return { status: 404, body: { error: 'not found' } };
  }

  /** an item's category, for a role held to some */
  const catOf = async (sku: string, version?: string) =>
    (await store.db.query<{ category_code: string }>(`select category_code from item where sku_id = $1 ${version ? 'and version_id = $2' : ''} limit 1`, version ? [sku, version] : [sku])).rows[0]?.category_code ?? null;
  const liveSku = async (code: string) => (await store.live()).find((l) => l.code === code)?.sku_id ?? null;

  async function post(p: string, b: Body, a: Actor): Promise<ApiReply | null> {
    await ready;
    const by = a.by;
    if (m3 && p.startsWith('/api/models/')) return m3.post(p, b, a);
    const reason = str(b, 'reason', false);
    // the person signed in: their own passcode
    if (p === '/api/me/passcode') {
      if (a.kind !== 'person' || !a.id) throw new Error('only a person signed in sets a passcode');
      if (!(await passcodeOk(store, a.id, str(b, 'old', false)))) throw Object.assign(new Error('your passcode now is not that'), { status: 403 });
      const code = str(b, 'passcode', false) ?? null;
      await setPasscode(store, a.id, code, { by, reason: code ? 'set by its person' : 'cleared by its person' });
      return { body: { passcode: !!code } };
    }
    // admin: roles and people
    if (p === '/api/admin/roles') { need(a, 'roles.manage'); return { body: await saveRole(store, { key: str(b, 'key', false), name: str(b, 'name')!, about: str(b, 'about', false), caps: b.caps, scope: b.scope }, { by, reason }) }; }
    if (p === '/api/admin/roles/remove') { need(a, 'roles.manage'); return { body: { change: await removeRole(store, str(b, 'key')!, { by, reason }) } }; }
    if (p === '/api/admin/people') {
      need(a, 'people.manage');
      const give = b.role == null ? null : await role(store, String(b.role));
      // nobody gives a role that does more than their own
      const more = give ? give.caps.filter((c) => !a.caps.has(c)) : [];
      if (more.length) throw Object.assign(new Error(`${give!.name} does more than your role (${more.map((c) => CAPS[c].label.toLowerCase()).join(', ')}): someone who holds that gives it`), { status: 403 });
      const id = str(b, 'id', false);
      if (id && id === a.id && b.state === 'off') throw new Error('you can\'t switch yourself off');
      return { body: await savePerson(store, { id, name: str(b, 'name', false), role: str(b, 'role', false), state: b.state as 'active' | 'off' | undefined }, { by, reason }) };
    }
    if (p === '/api/admin/org') {
      // the tree (who, level, who they report to, scope) is people.manage's; a manager's own cap is the discount master's
      // (discount.manage), and nobody changes their own cap (PD, 10 Nov 2026)
      if (!a.caps.has('people.manage') && !a.caps.has('discount.manage')) need(a, 'people.manage', 'change the sales organisation');
      const changes = Array.isArray(b.changes) ? b.changes as OrgInput[] : [b as OrgInput];
      const done = [];
      for (const c of changes) {
        const cur = c.id ? (await orgMembers(store)).find((m) => m.id === c.id) : null;
        const capTouched = (c.cap_pct !== undefined && Number(c.cap_pct ?? NaN) !== Number(cur?.cap_pct ?? NaN) && !(c.cap_pct == null && cur?.cap_pct == null)) || (c.cap_rs !== undefined && Number(c.cap_rs ?? NaN) !== Number(cur?.cap_rs ?? NaN) && !(c.cap_rs == null && cur?.cap_rs == null));
        const structure = !cur || (c.name !== undefined && c.name !== cur.name) || (c.level !== undefined && Number(c.level) !== cur.level) || (c.reports_to !== undefined && (c.reports_to || null) !== cur.reports_to) || (c.person_id !== undefined && (c.person_id || null) !== cur.person_id) || (c.state !== undefined && c.state !== cur.state);
        if (structure) need(a, 'people.manage', 'change who is in the sales organisation');
        if (capTouched) {
          need(a, 'discount.manage', "change a manager's cap");
          if (cur?.person_id && cur.person_id === a.id) throw Object.assign(new Error('you can\'t change your own cap: someone who holds the discount master does'), { status: 403 });
        }
        done.push(await saveOrgMember(store, c, { by, reason }));
      }
      return { body: { done, check: await orgCheck(store) } };
    }
    if (p === '/api/admin/people/passcode') {
      need(a, 'people.manage');
      const x = await person(store, str(b, 'id')!);
      if (!x || x.kind !== 'person') throw new Error('no such person');
      await setPasscode(store, x.id, null, { by, reason: reason ?? `cleared by ${by}` });
      return { body: { cleared: x.id } };
    }
    if (p === '/api/versions/new') { need(a, 'prices.edit', 'open New'); const id = await openNew(by, str(b, 'reason')!); return { body: { version: id } }; }
    const vm = p.match(/^\/api\/versions\/([^/]+)\/(check|publish|drop|cities)$/);
    if (vm) {
      const id = decodeURIComponent(vm[1]);
      if (vm[2] === 'check') { need(a, 'checks.run', 'check a version'); return { body: await checkVersion(store, id) }; }
      if (vm[2] === 'publish') {
        need(a, 'prices.publish', 'publish a price version');
        if (!a.caps.has('approve.own')) {
          const mine = (await store.changes({ version: id, limit: 5000 })).filter((c) => c.who === by && !c.undone_by && !c.undoes && !['version.new', 'version.check'].includes(c.action));
          if (mine.length) throw Object.assign(new Error(`${by} made ${mine.length} of ${id}'s changes: someone else publishes it (your role doesn't approve its own work)`), { status: 403 });
        }
        const r = await publishVersion(store, id, { by, reason: str(b, 'reason')!, note: str(b, 'note', false) });
        return { event: true, body: { version: id, snapshot: r.snapshot.id, changed: r.check.summary.changed } };
      }
      if (vm[2] === 'drop') { need(a, 'prices.publish', 'drop New'); await store.dropNew(id, { by, reason }); return { body: { dropped: id } }; }
      need(a, 'prices.edit', "change New's cities");
      await store.setCities(id, (b.cities as string[]) ?? [], { by, reason }); return { body: { version: id } };
    }
    if (p === '/api/costs') {
      need(a, 'prices.edit', 'change a cost');
      const id = await openNew(by, reason ?? 'a cost changed on the Costs screen');
      const value = Number(b.value);
      if (!(value >= 0)) throw new Error('a cost is a number, 0 or more');
      await store.setCost(id, { key: str(b, 'key')!, city: str(b, 'city', false) ?? '*', value, unit: str(b, 'unit', false), from: str(b, 'from', false) ?? store.now().slice(0, 10), source: str(b, 'source')!, label: str(b, 'label', false) }, { by, reason });
      return { body: { version: id } };
    }
    if (p === '/api/costs/bulk') {
      // many costs into New as one change, undone as one (an import's rates)
      need(a, 'prices.edit', 'change costs');
      const rows = (b.rows ?? []) as { key: string; value: number; city?: string; unit: string; from?: string; source: string; label?: string }[];
      if (!Array.isArray(rows) || !rows.length) throw new Error('give the rows');
      for (const r of rows) if (!r.key || !r.unit || !r.source) throw new Error('each row needs its key, unit and source');
      const id = await openNew(by, reason ?? `${rows.length} costs from ${rows[0].source}`);
      const r = await store.setCosts(id, rows.map((x) => ({ ...x, value: Number(x.value), from: x.from ?? store.now().slice(0, 10) })), { by, reason, subject: str(b, 'subject', false) ?? undefined, evidence: str(b, 'evidence', false) ?? undefined });
      return { body: { version: id, ...r } };
    }
    if (p === '/api/costs/remove') {
      need(a, 'prices.edit', 'take a cost out');
      const id = await openNew(by, reason ?? 'a cost taken out on the Costs screen');
      await store.removeCost(id, str(b, 'key')!, str(b, 'city', false) ?? '*', { by, reason });
      return { body: { version: id } };
    }
    if (p === '/api/pricebook/nucleus') {
      // Nucleus's factors for its other cities (N7, worked out 6 Nov 2026, not live) as a brand's price lists, into New:
      // checked for every price they move and published by an approver, as any cost is; a city goes live when it is
      need(a, 'prices.edit', 'put city price lists into New');
      const brand = str(b, 'brand')!;
      if (!BRAND_NAMES[brand]) throw new Error(`no brand ${brand}: ${Object.keys(BRAND_NAMES).join(' or ')}`);
      const only = Array.isArray(b.cities) ? (b.cities as string[]) : undefined;
      const made = nucleusLists(brand, (await store.liveItems()).live, only);
      const ids = Object.keys(made.lists);
      if (!ids.length) throw new Error('no Nucleus city to bring in');
      for (const [id, l] of Object.entries(made.lists)) { const bad = listProblems(id, l); if (bad.length) throw new Error(bad.join('; ')); }
      const id = await openNew(by, reason ?? `${BRAND_NAMES[brand]}'s city price lists from Nucleus's markups`);
      for (const [key, l] of Object.entries(made.lists)) await store.setPolicy(id, 'list', key, l, { by, reason: reason ?? `${l.name}: from Nucleus's markups`, source: `Nucleus ${made.stage} (N7 city factors)` });
      return { body: { version: id, lists: ids.length, exceptions: made.exceptions, unmatched: made.unmatched, not_sold: made.not_sold } };
    }
    if (p === '/api/policy') {
      need(a, 'prices.edit', 'change the policy');
      const layer = str(b, 'layer')! as Layer;
      if (!['general', 'class', 'channel', 'brand', 'order', 'list', 'hds'].includes(layer)) throw new Error(`no policy layer ${layer}`);
      // an HDS line (8 Nov 2026): its discount and margins as fractions, and the margin on order value its discount gives
      if (layer === 'hds') {
        const h = b.value as Record<string, unknown> | null, fr = (k: string, lo: number) => typeof h?.[k] === 'number' && (h[k] as number) >= lo && (h[k] as number) < 1;
        if (!h || !fr('disc', 0) || !fr('margin_mrp', -1) || !fr('margin_ov', -10)) throw new Error('an HDS line needs its discount, margin on MRP and margin on order value, each as a fraction under 1');
        const back = 1 - (1 - (h.margin_mrp as number)) / (1 - (h.disc as number));
        if (Math.abs(back - (h.margin_ov as number)) > 0.03) throw new Error(`these don't agree: at a ${Math.round((h.disc as number) * 100)}% discount, a ${Math.round((h.margin_mrp as number) * 100)}% margin on MRP is ${Math.round(back * 100)}% on order value, not ${Math.round((h.margin_ov as number) * 100)}%`);
      }
      // a price list (7 Nov 2026): a multiplier on the base for a city or brand, by category or SKU; null takes it out
      if (layer === 'list' && b.value !== null) {
        const l = b.value as PriceList, bad = listProblems(str(b, 'key')!, l);
        // Bengaluru is the standard (PD, 9 Nov 2026: "maintain a standard Bangalore price"): moved only by the levels for every city
        if (l.city === BASE.city) bad.push(`${BASE.city} is the standard price: change it for every city (its brand's, or every brand's), not as a city list`);
        if (bad.length) throw new Error(bad.join('; '));
      }
      if (layer === 'list' && b.value === null) {
        const id = await openNew(by, reason ?? 'a price list taken out on the Policy screen');
        await store.removePolicy(id, 'list', str(b, 'key')!, { by, reason, source: str(b, 'source', false) ?? 'the Policy screen' });
        return { body: { version: id } };
      }
      const id = await openNew(by, reason ?? 'the policy changed on the Policy screen');
      await store.setPolicy(id, layer, str(b, 'key')!, b.value, { by, reason, source: str(b, 'source')! });
      return { body: { version: id } };
    }
    if (p === '/api/policy/bulk') {
      // many policy rows of one layer into New as one change, undone as one (Nucleus's pricing, N9)
      need(a, 'prices.edit', 'change the policy');
      const layer = str(b, 'layer')! as Layer;
      if (layer !== 'nucleus') throw new Error(`policy rows in bulk are for the nucleus layer, not ${layer}`);
      const rows = (b.rows ?? []) as { key: string; value: unknown; source: string }[];
      if (!Array.isArray(rows) || !rows.length) throw new Error('give the rows');
      for (const r of rows) if (!r.key || !/^[a-z]+:/.test(r.key) || r.value === undefined || !r.source) throw new Error('each row needs its key (<map>:<id>), value and source');
      const id = await openNew(by, reason ?? `${rows.length} ${layer} rows from ${rows[0].source}`);
      const r = await store.setPolicies(id, layer, rows, { by, reason, subject: str(b, 'subject', false) ?? undefined, evidence: str(b, 'evidence', false) ?? undefined, replace: b.replace === true });
      return { body: { version: id, ...r } };
    }
    // a design's lines priced as quoted and costed as V2 costs them, kept as the project's profit
    if (p === '/api/projects/profit') { need(a, 'see.costs', "work out a project's profit"); return { body: await projectProfit(store, { ...(b as unknown as ProjectIn), source: str(b, 'source', false) ?? 'the API' }, { by }) }; }
    const ps = p.match(/^\/api\/projects\/([^/]+)\/stage$/);
    if (ps) { need(a, 'prices.edit', "set where a project is"); await setProjectStage(store, decodeURIComponent(ps[1]), str(b, 'stage')! as Stage, b.cancelled === true, { by, reason }); return { body: { project: decodeURIComponent(ps[1]) } }; }
    if (p === '/api/cancel-model') {
      need(a, 'prices.edit', 'change the cancellation model');
      const n = (k: string) => (b[k] == null ? undefined : Number(b[k]));
      return { body: await setCancelStage(store, str(b, 'stage')!, { cancelled: n('cancelled'), paid: n('paid'), refunded: n('refunded'), cost_spent: n('cost_spent'), basis: str(b, 'basis', false) ?? undefined }, { by, reason, source: str(b, 'source')! }) };
    }
    if (p === '/api/rules/param') {
      need(a, 'prices.edit', "change a rule's number");
      const key = str(b, 'key')!, def = RULE_PARAMS[key];
      if (!def) throw new Error(`no rule number ${key}`);
      const value = Number(b.value);
      if (!Number.isFinite(value) || value < 0) throw new Error('a rule\'s number is 0 or more');
      const id = await openNew(by, reason ?? `${def.label} changed on the Rules screen`);
      const held = (await store.policyRows(id)).find((x) => x.layer === 'rule' && x.key === `param:${key}`);
      if (value === def.value) { if (held) await store.pointPolicy(id, 'rule', `param:${key}`, null, { by, reason }); else throw new Error('nothing changed'); }
      else await store.setPolicy(id, 'rule', `param:${key}`, value, { by, reason, source: str(b, 'source')! });
      return { body: { version: id } };
    }
    if (p === '/api/rules') {
      need(a, 'prices.edit', "change a rule's tier");
      const rule = register().find((r) => r.id === b.id);
      if (!rule) throw new Error(`no rule ${String(b.id)}`);
      if (!rule.changeable) throw new Error(`${rule.id} works a value out: it has no tier`);
      const tier = str(b, 'tier')!;
      if (!['must', 'good', 'off'].includes(tier)) throw new Error('a tier is must, good or off');
      const id = await openNew(by, reason ?? 'a rule changed on the Rules screen');
      const held = (await store.policyRows(id)).find((x) => x.layer === 'rule' && x.key === rule.id);
      // back to the rulebook's own tier: the row goes, so the version says nothing of it
      if (tier === rule.tier) { if (held) await store.pointPolicy(id, 'rule', rule.id, null, { by, reason }); else throw new Error('nothing changed'); }
      else await store.setPolicy(id, 'rule', rule.id, { tier }, { by, reason, source: str(b, 'source')! });
      return { body: { version: id } };
    }
    if (p === '/api/masters') {
      const kind = str(b, 'kind')! as MasterKind, code = str(b, 'code')!;
      const data = (b.data as Record<string, unknown>) ?? undefined, state = (b.state as MasterState) ?? undefined;
      const cur = await master(store, kind, code);
      if (!cur || (data && Object.keys(data).length)) need(a, 'masters.edit', cur ? 'change a master' : 'add a master');
      if (cur && state && state !== cur.state) need(a, 'masters.retire', state === 'live' ? 'put a master back' : 'close or discontinue a master');
      // a role that approves its own work changes a master at once; anyone else asks an approver
      if (a.caps.has('masters.approve') && a.caps.has('approve.own')) return { event: true, body: await setMaster(store, kind, code, { data, state }, { by, reason, source: str(b, 'source')! }) };
      const request = await requestMaster(store, kind, code, { data, state }, { by, reason, source: str(b, 'source')! });
      const policy = await policyOn({ kind: 'request', id: request });
      return { status: policy?.done ? 200 : 202, event: !!policy?.done, body: { request, waiting: !policy?.done, policy } };
    }
    const mr = p.match(/^\/api\/masters\/requests\/(\d+)\/(approve|refuse|withdraw)$/);
    if (mr) {
      const id = Number(mr[1]), r = await masterRequest(store, id);
      if (mr[2] !== 'withdraw') need(a, 'masters.approve', `${mr[2]} a master request`);
      if (mr[2] === 'approve') notOwn(a, r.made_by, `request #${id}`);
      const res = await decideMaster(store, id, mr[2] as 'approve' | 'refuse' | 'withdraw', { by, reason, why: str(b, 'why', mr[2] === 'refuse') });
      return { event: mr[2] === 'approve', body: res };
    }
    if (p === '/api/offers/preview') {
      // what a set of rule changes would do, written nowhere: against the rules held now (New's, else Latest's)
      const id = (await store.newId()) ?? (await latestOrThrow());
      const held = (await store.version(id)).policy.offers ?? {};
      const next = { ...held } as Offers;
      const known = await offerKnown(store);
      const { cleanOffer } = await import('@v2/engine');
      for (const c of (b.changes ?? []) as OfferChange[]) { if (c.rule == null) delete next[c.id]; else next[c.id] = cleanOffer(c.rule, { finishes: known.finishes, shades: known.shades, slots: known.slotKeys }); }
      const im = await offerImpact(store, next, held, { version: id, limit: 300 });
      const reach = await offerImpact(store, next, {}, { version: id, price: false, limit: 0 });
      return { body: { ...im, rules: reach.rules } };
    }
    const rvp = p.match(/^\/api\/proposals\/(\d+)\/review$/);
    if (rvp) {
      // the Checker's review of a new module (PD, 8 Nov 2026: "an agent ... that can help do the evaluation of created
      // modules"): Claude reads the canvas's pictures and the module's numbers as the person who asked, and recommends;
      // whoever runs the checks may ask for it, and it spends from V2's key under the same caps
      need(a, 'checks.run', 'ask the Checker for a review');
      const model = o.model?.() ?? null;
      if (!model) throw Object.assign(new Error(`the review runs on Claude, and V2's key is not here yet: put ANTHROPIC_API_KEY=... in ${KEY_FILE}`), { status: 503 });
      const id = Number(rvp[1]);
      const x = (await store.db.query<{ code: string }>(`select code from proposal where id = $1 and kind = 'item'`, [id])).rows[0];
      if (!x) throw new Error(`no item proposal ${id}`);
      const pictures = ((b.pictures ?? []) as Picture[]).filter((pp) => typeof pp?.png === 'string' && /^data:image\/png;base64,/.test(pp.png)).slice(0, 8);
      if (!pictures.length) throw new Error('the review reads pictures of the module from the canvas: none came');
      const reader: Api = {
        get: async (path, q2) => { const r = await get(path, new URLSearchParams(q2 ?? {}), a); if ((r.status ?? 200) >= 400) throw new Error((r.body as { error?: string }).error ?? `${r.status}`); return r.body; },
        post: async () => { throw new Error('the review only reads'); },
      };
      const run = await reviewTurn(store, { proposal: id, code: x.code, pictures, by, model, api: reader });
      return { body: { review: { run: run.id, state: run.state, by: String(run.input?.asked_by ?? run.by), at: run.ended_at ?? run.started_at, cost_usd: +run.cost_usd.toFixed(4), result: run.result, error: run.error } } };
    }
    const ma = p.match(/^\/api\/items\/([^/]+)\/agent$/);
    if (ma) {
      // the module agent (PD, 9 Nov 2026: "an agent available here on this page for a particular module to check its
      // construction principle alignment ... something that talks to people and gets changes done"): Claude reads the
      // module at the setting on screen as the person asking, and proposes changes as cards only that person makes
      need(a, 'agents.run', 'talk to the module agent');
      const model = o.model?.() ?? null;
      if (!model) throw Object.assign(new Error(`the module agent runs on Claude, and V2's key is not here yet: put ANTHROPIC_API_KEY=... in ${KEY_FILE}`), { status: 503 });
      const sku = decodeURIComponent(ma[1]);
      const { live } = await liveItem(sku);
      if (!live) throw new Error(`${sku} is not live`);
      const setting = Object.fromEntries(Object.entries((b.setting ?? {}) as Record<string, unknown>).filter(([k, v]) => ['on', 'product', 'drawer', 'city', 'brand', 'params', 'picks', 'steps'].includes(k) && v != null && v !== '').map(([k, v]) => [k, String(v)]));
      const pictures = ((b.pictures ?? []) as Picture[]).filter((pp) => typeof pp?.png === 'string' && /^data:image\/png;base64,/.test(pp.png)).slice(0, 6);
      const own = `/api/items/${encodeURIComponent(sku)}/steps/preview`;
      const reader: Api = {
        get: async (path, q2) => { const r = await get(path, new URLSearchParams(q2 ?? {}), a); if ((r.status ?? 200) >= 400) throw new Error((r.body as { error?: string }).error ?? `${r.status}`); return r.body; },
        // only previews (they write nothing), as the person: a steps change, or an edit of this one module tried on a copy;
        // their role decides what they may change
        post: async (path, body) => {
          const mine = path === '/api/sets/preview' && body.kind === 'bulk' && JSON.stringify((body.spec as { skus?: string[] } | undefined)?.skus) === JSON.stringify([sku]) && !(body.spec as { where?: unknown }).where;
          if (path !== own && !mine) throw new Error('the module agent only reads; the person makes a change');
          const r = await post(path, body, a); if (!r) throw new Error(`no ${path}`); if ((r.status ?? 200) >= 400) throw new Error((r.body as { error?: string }).error ?? `${r.status}`); return r.body;
        },
      };
      const run = await moduleTurn(store, { sku, code: live.code, setting, message: str(b, 'message')!, history: (b.history ?? []) as { who: 'person' | 'claude'; text: string }[], pictures, by, model, api: reader });
      const res = (run.result ?? {}) as { summary?: string; findings?: unknown[]; questions?: string[]; cards?: unknown[] };
      return { body: { run: run.id, state: run.state, cost_usd: +run.cost_usd.toFixed(4), reply: res.summary ?? run.error ?? 'no answer', findings: res.findings ?? [], questions: res.questions ?? [], cards: res.cards ?? [] } };
    }
    if (p === '/api/ask') {
      // Ask V2 (PD, 8 Nov 2026: "users want to query"): any member asks about the catalogue in plain words. The agent reads
      // as the person asking, through get(), so a role that sees no cost is sent none; it writes nothing but its run
      const model = o.model?.() ?? null;
      if (!model) throw Object.assign(new Error(`Ask runs on Claude, and V2's key is not here yet: put ANTHROPIC_API_KEY=... in ${KEY_FILE}`), { status: 503 });
      // a person who may draft items may be proposed a change set: previewed as them, made only by their own press
      const maker = a.caps.has('items.draft');
      const asker: Api = {
        get: async (path, q2) => { const r = await get(path, new URLSearchParams(q2 ?? {}), a); if ((r.status ?? 200) >= 400) throw new Error((r.body as { error?: string }).error ?? `${r.status}`); return r.body; },
        post: async (path, body) => {
          if (!maker || path !== '/api/sets/preview') throw new Error('Ask only reads');
          const r = await post(path, body, a); if (!r) throw new Error(`no ${path}`); if ((r.status ?? 200) >= 400) throw new Error((r.body as { error?: string }).error ?? `${r.status}`); return r.body;
        },
      };
      const screen = str(b, 'screen', false) ?? undefined;
      const run = await askTurn(store, { message: str(b, 'message')!, history: (b.history ?? []) as { who: 'person' | 'claude'; text: string }[], by, screen, maker, model, api: asker });
      const res = (run.result ?? {}) as { summary?: string; items?: string[]; proposal?: unknown };
      const rows = (await listing()).rows as { code: string; sku_id: string; name: string }[];
      const items = (res.items ?? []).map((c) => rows.find((r) => r.code.toLowerCase() === String(c).toLowerCase())).filter((r): r is { code: string; sku_id: string; name: string } => !!r).map((r) => ({ code: r.code, sku_id: r.sku_id, name: r.name }));
      return { body: { run: run.id, state: run.state, cost_usd: +run.cost_usd.toFixed(4), reply: res.summary ?? run.error ?? 'no answer', items, proposal: res.proposal ?? null } };
    }
    if (p === '/api/offers/chat') {
      // the conversation: the agent reads, previews and proposes; nothing is written until the person puts it in New
      need(a, 'prices.edit', 'change the finishes offered');
      need(a, 'agents.run', 'talk to the Offers agent');
      const model = o.model?.() ?? null;
      if (!model) throw Object.assign(new Error(`the conversation runs on Claude, and V2's key is not here yet: put ANTHROPIC_API_KEY=... in ${KEY_FILE}`), { status: 503 });
      const agentApi: Api = {
        get: async (path, q2) => { const r = await get(path, new URLSearchParams(q2 ?? {}), await actorOf(store, 'agent:offers')); if ((r.status ?? 200) >= 400) throw new Error((r.body as { error?: string }).error ?? `${r.status}`); return r.body; },
        // only previews: a preview writes nothing, so it does not wait in the write queue
        post: async (path, body, who) => { if (path !== '/api/offers/preview') throw new Error('the Offers agent only previews'); const r = await post(path, body, await actorOf(store, who)); if (!r) throw new Error(`no ${path}`); return r.body; },
      };
      const run = await offersTurn(store, { message: str(b, 'message')!, history: (b.history ?? []) as { who: 'person' | 'claude'; text: string }[], by, model, api: agentApi });
      const res = (run.result ?? {}) as { summary?: string; changes?: unknown[]; preview?: unknown };
      return { body: { run: run.id, state: run.state, cost_usd: +run.cost_usd.toFixed(4), reply: res.summary ?? run.error ?? 'no answer', proposal: res.changes ? { changes: res.changes, preview: res.preview } : null } };
    }
    if (p === '/api/discount/schedule') {
      // the master of the discount system sets the schedule, in New, like any policy row
      need(a, 'discount.manage', 'set the discount schedule');
      const id = await openNew(by, reason ?? 'the standard discount schedule changed on Discounts');
      return { body: await saveSchedule(store, id, b.schedule, { by, reason, source: str(b, 'source', false) ?? `on Discounts, by ${by}` }) };
    }
    if (p === '/api/discount/authority') {
      need(a, 'discount.manage', 'set the discount authority');
      const id = await openNew(by, reason ?? 'the discount authority changed on Discounts');
      return { body: await saveAuthority(store, id, { ladder: b.ladder, quota: b.quota, flow: b.flow }, { by, reason, source: str(b, 'source', false) ?? `on Discounts, by ${by}` }) };
    }
    if (p === '/api/discount/quota/transfer') {
      // a top-up moves part of a manager's own pool to someone below them; the master may move it for any manager, a
      // manager only from their own (PD, 10 Nov 2026: a top-up is a recorded transfer, never an edit)
      const from = str(b, 'from')!, to = str(b, 'to')!;
      if (!a.caps.has('discount.manage')) {
        need(a, 'discount.approve', 'top up a quota');
        const mine = await orgMemberOf(store, from);
        if (!mine || !a.id || mine.person_id !== a.id) throw Object.assign(new Error('a top-up comes from your own pool'), { status: 403 });
      }
      return { body: await transferQuota(store, { from, to, amount: Number(b.amount) }, { by, reason }) };
    }
    // the request flow (step 4). An ask comes from Homebook for a champ, under the write token (a champ never signs in);
    // a decision is the approver's own sign-in, never a script
    if (p === '/api/discount/requests') {
      if (a.kind !== 'system') throw Object.assign(new Error('a request is made in Homebook, for a sales champ, by a script under the write token'), { status: 403 });
      const lines = (b.lines ?? []) as { code?: string; qty?: number; class?: string; mrp?: number }[];
      if (!Array.isArray(lines) || !lines.length || lines.length > 200) throw new Error('give from 1 to 200 lines');
      const r = await askRequest(store, { quote: str(b, 'quote')!, requester: str(b, 'requester')!, lines, rs: b.rs == null ? undefined : Number(b.rs), pct: b.pct == null ? undefined : Number(b.pct), reason_code: str(b, 'reason_code')!, reason_text: str(b, 'reason_text', false) }, { by, reason });
      return { body: r, event: true };
    }
    {
      const m = p.match(/^\/api\/discount\/requests\/(\d+)\/(decide|escalate|cancel)$/);
      if (m) {
        const id = Number(m[1]);
        if (m[2] === 'cancel') {
          if (a.kind !== 'system') need(a, 'discount.manage', 'cancel a request');
          return { body: { request: await cancelRequest(store, id, { by, reason }) }, event: true };
        }
        if (a.kind !== 'person' || !a.id) throw Object.assign(new Error('an approver decides with their own sign-in'), { status: 403 });
        need(a, 'discount.approve', 'decide a discount request');
        const me = (await orgMembers(store)).find((x) => x.person_id === a.id && x.state === 'active');
        if (!me) throw Object.assign(new Error('you are not in the sales organisation as a manager: the master links you to your place in it'), { status: 403 });
        if (m[2] === 'escalate') return { body: { request: await escalateRequest(store, id, { by, member: me }) }, event: true };
        const action = str(b, 'action')!;
        const d = action === 'approve' ? { action: 'approve' as const } : action === 'counter' ? { action: 'counter' as const, amount: Number(b.amount) } : action === 'decline' ? { action: 'decline' as const, reason: String(b.decline_reason ?? '') } : null;
        if (!d) throw new Error('decide with approve, counter or decline');
        return { body: await decideRequest(store, id, me, d, { by, reason }), event: true };
      }
      const g = p.match(/^\/api\/discount\/grants\/(\d+)\/void$/);
      if (g) { need(a, 'discount.manage', 'end a grant'); return { body: { grant: await voidGrant(store, Number(g[1]), { by, reason }) }, event: true }; }
    }
    // step 5: Homebook and SpaceCraft ask what a champ may give on a quote, and use a grant on it (scripts only; a champ never signs in)
    if (p === '/api/discount/entitlement') {
      if (a.kind !== 'system') throw Object.assign(new Error('the entitlement is asked by Homebook or SpaceCraft, under the write token'), { status: 403 });
      const lines = (b.lines ?? []) as { code?: string; qty?: number; class?: string; mrp?: number }[];
      if (!Array.isArray(lines) || !lines.length || lines.length > 200) throw new Error('give from 1 to 200 lines');
      return { body: await entitlementFor(store, str(b, 'member')!, lines, { quote: str(b, 'quote', false) }) };
    }
    {
      const ap = p.match(/^\/api\/discount\/grants\/(\d+)\/apply$/);
      if (ap) {
        if (a.kind !== 'system') throw Object.assign(new Error('a grant is used by Homebook or SpaceCraft, under the write token'), { status: 403 });
        return { body: await applyGrant(store, Number(ap[1]), { quote: str(b, 'quote')!, value: Number(b.value), ref: str(b, 'ref')! }, { by, reason }), event: true };
      }
      const ck = p.match(/^\/api\/discount\/grants\/(\d+)\/check$/);
      if (ck) {
        if (a.kind !== 'system') throw Object.assign(new Error('asked by Homebook or SpaceCraft, under the write token'), { status: 403 });
        return { body: await checkGrant(store, Number(ck[1]), Number(b.value)) };
      }
    }
    if (p === '/api/discount/sweep') {
      need(a, 'discount.manage', 'run the discount sweep');
      return { body: { sla: await runSla(store), expired: await expireGrants(store) }, event: true };
    }
    if (p === '/api/discount/simulate') {
      // a sample quote: the standard discount it gets, line by line; the headroom behind a cap is shown only to who sees costs
      if (!['discount.manage', 'discount.approve', 'prices.edit', 'see.costs'].some((c) => a.caps.has(c as Cap))) need(a, 'discount.manage', 'try the discount schedule');
      const lines = (b.lines ?? []) as { code?: string; qty?: number; class?: string; mrp?: number }[];
      if (!Array.isArray(lines) || lines.length > 200) throw new Error('give from 1 to 200 lines');
      const sim = await simulate(store, lines, { version: str(b, 'version', false) });
      const costs = a.caps.has('see.costs');
      return { body: costs ? sim : { ...sim, lines: sim.lines.map(({ headroom: _h, ...l }) => l) } };
    }
    if (p === '/api/offers') {
      need(a, 'prices.edit', 'change the finishes offered');
      const changes = (b.changes ?? []) as OfferChange[];
      const id = await openNew(by, reason ?? 'finishes offered, changed on Offers');
      return { body: await saveOffers(store, id, changes, { by, reason, source: str(b, 'source', false) ?? `on Offers, by ${by}`, evidence: str(b, 'evidence', false) }) };
    }
    if (p === '/api/create/check') {
      // the form's Check, and Claude's: whether it can be made from the dump as filled in, writing nothing
      need(a, 'items.draft', 'check a module');
      try { return { body: { ok: true, ...(await checkCreate(store, b.spec as CreateSpec)) } }; } catch (e) { return { body: { ok: false, error: (e as Error).message } }; }
    }
    if (p === '/api/create/draft') {
      // a new module from the dump only: the server decides what may be made (create.ts)
      need(a, 'items.draft', 'draft a module');
      const spec = b.spec as CreateSpec;
      needScope(a, spec?.from_sku ? await catOf(spec.from_sku) : null, spec?.code ?? 'the draft');
      const made = await createDraft(store, spec, { by, run: b.run == null ? undefined : Number(b.run) });
      return { status: 201, body: made };
    }
    if (p === '/api/create/chat') {
      // the conversation: Claude reads the dump as V2 holds it and answers with a live module at a setting, or drafts one
      need(a, 'items.draft', 'create a module');
      need(a, 'agents.run', 'ask Claude to create a module');
      const model = o.model?.() ?? null;
      if (!model) throw Object.assign(new Error(`Create runs on Claude, and V2's key is not here yet: put ANTHROPIC_API_KEY=... in ${KEY_FILE}`), { status: 503 });
      const agentApi: Api = {
        get: async (path, q2) => { const r = await get(path, new URLSearchParams(q2 ?? {}), await actorOf(store, 'agent:create')); if ((r.status ?? 200) >= 400) throw new Error((r.body as { error?: string }).error ?? `${r.status}`); return r.body; },
        // it fills the form and checks it as the form does (PD, 8 Nov 2026: one flow); the person drafts, never Claude
        post: async (path, body, who) => {
          if (path !== '/api/create/check') throw new Error('Create fills the form; the person drafts it');
          // the conversation runs outside the write queue; its draft joins it
          const r = await serial(async () => post(path, body, await actorOf(store, who)));
          if (!r) throw new Error(`no ${path}`);
          if ((r.status ?? 200) >= 400) throw new Error((r.body as { error?: string }).error ?? `${r.status}`);
          o.onEvent?.();
          return r.body;
        },
      };
      const run = await createTurn(store, { message: str(b, 'message')!, history: (b.history ?? []) as { who: 'person' | 'claude'; text: string }[], by, model, api: agentApi });
      const res = (run.result ?? {}) as { summary?: string; card?: { kind: 'live' | 'draft'; proposal?: number } & Record<string, unknown>; form?: Record<string, unknown>; why?: Record<string, string>; evidence?: unknown[] };
      let card = res.card ?? null;
      if (card?.kind === 'draft' && card.proposal) {
        const x = await proposal(store, card!.proposal).catch(() => undefined);
        if (x) card = { ...card, code: x.code, sku_id: x.sku_id, version_id: x.version_id, state: x.state, risk: (x as { risk?: string | null }).risk ?? null, check_ok: x.check_result?.ok ?? null, stops: x.check_result?.stops.slice(0, 4) ?? [], price: x.check_result?.prices[0]?.price ?? null };
      }
      return { body: { run: run.id, state: run.state, cost_usd: +run.cost_usd.toFixed(4), reply: res.summary ?? run.error ?? 'no answer', card, form: res.form ?? null, why: res.why ?? null, evidence: res.evidence ?? null } };
    }
    if (p === '/api/items/draft') {
      need(a, 'items.draft', 'draft an item');
      const d = b.draft as Draft;
      needScope(a, d?.category_code ?? (d?.from_sku ? await catOf(d.from_sku) : null), `${d?.code ?? 'the draft'}`);
      const run = b.run == null ? undefined : Number(b.run);
      const made = await draftItem(store, d, { by, run });
      const policy = await policyOn({ kind: 'proposal', id: made.proposal });
      return { status: 201, event: !!policy?.done, body: { ...made, policy } };
    }
    if (p === '/api/erp/propose') {
      need(a, 'erp.propose', 'propose a SAP mapping');
      const mapping = await proposeErp(store, str(b, 'sku_id')!, str(b, 'version_id')!, (b.fields ?? {}) as never, { by, run: b.run == null ? undefined : Number(b.run) });
      return { status: 201, body: { mapping, policy: await policyOn({ kind: 'erp', id: mapping }) } };
    }
    const ea = p.match(/^\/api\/erp\/(\d+)\/approve$/);
    if (ea) {
      need(a, 'erp.approve', 'approve a SAP mapping');
      const m = (await erpMappings(store)).find((x) => x.id === Number(ea[1]));
      notOwn(a, m?.made_by, `SAP mapping #${ea[1]}`);
      await approveErp(store, Number(ea[1]), { by }); return { body: { approved: Number(ea[1]) } };
    }
    if (p === '/api/erp/hsn') {
      need(a, 'erp.approve', 'keep the HSN table');
      const t = await hsnTable(store), prefix = str(b, 'category')!;
      if (b.hsn == null || b.hsn === '') delete t[prefix]; else t[prefix] = { hsn: String(b.hsn), source: str(b, 'source')! };
      await store.put('erp_hsn', t);
      await store.log(store.db, { who: by, action: 'erp.hsn', subject: prefix, after: t[prefix] ?? null });
      return { body: t };
    }
    if (p === '/api/families/fold') {
      need(a, 'items.publish', 'fold a twin');
      const sku = await liveSku(str(b, 'code')!);
      needScope(a, sku ? await catOf(sku) : null, String(b.code));
      await foldItem(store, str(b, 'code')!, str(b, 'into')!, { by, reason }); return { event: true, body: { folded: b.code, into: b.into } };
    }
    if (p === '/api/checker/sweep') { need(a, 'checks.run', 'sweep the catalogue'); return { body: await sweepCatalogue(store, by.startsWith('agent:') ? by : `agent:checker (asked by ${by})`) }; }
    if (p === '/api/agents/run') {
      need(a, 'agents.run');
      const agent = str(b, 'agent')! as AgentName;
      if (!AGENTS[agent]) throw new Error(`no agent ${agent}: ${Object.keys(AGENTS).join(', ')}`);
      const model = o.model?.() ?? null;
      if (!model) throw new Error(`no Claude key for V2's agents: put ANTHROPIC_API_KEY=... in ${KEY_FILE}`);
      // the agent's own writes join the server's queue; its run does not hold it. It acts as its own member, under its role
      const agentApi: Api = {
        get: async (path, q2) => { const r = await get(path, new URLSearchParams(q2 ?? {}), await actorOf(store, `agent:${agent}`)); if ((r.status ?? 200) >= 400) throw new Error((r.body as { error?: string }).error ?? `${r.status}`); return r.body; },
        post: async (path, body, who) => { const r = await serial(async () => post(path, body, await actorOf(store, who))); if (!r) throw new Error(`no ${path}`); if (r.event) o.onEvent?.(); return r.body; },
      };
      let started!: (n: number) => void, failed!: (e: Error) => void;
      const ready2 = new Promise<number>((ok, bad) => { started = ok; failed = bad; });
      // the ERP mapper's source is the item itself
      let source = b.source as Source, ask = str(b, 'ask', agent !== 'erp');
      if (agent === 'erp') {
        const sku = str(b, 'sku_id')!;
        const it = (await read(`/api/items/${encodeURIComponent(sku)}`, new URLSearchParams(), a)).body as { item: { code: string; name: string; category: string; version_id: string } };
        source = { text: `The item to map: ${it.item.code}, ${it.item.name}, in ${it.item.category} (sku_id ${sku}, version_id ${it.item.version_id}).`, title: it.item.code };
        ask = ask ?? `Map ${it.item.code} for SAP.`;
      }
      void runOn(store, { agent, source, ask: ask!, trigger: `${by}: ${ask}`, model, api: agentApi, started })
        .then(async () => { if (agent === 'buyer') { const n = await store.newId(); if (n) await serial(() => checkNew(store, n)); o.onEvent?.(); } })
        .catch(failed);
      return { status: 202, body: { run: await ready2 } };
    }
    // change sets: one change over many items, or a shade or finish retired with its replacement (6 Nov 2026)
    // the approval policy: a rule switched or its numbers set; what waits now taken by the rules that are on
    if (p === '/api/approval-policy/rule') {
      need(a, 'policy.manage');
      await setApprovalRule(store, str(b, 'key')!, { on: b.on == null ? undefined : !!b.on, values: b.values as Record<string, number> | undefined }, { by, reason });
      return { body: await approvalRules(store) };
    }
    if (p === '/api/approval-policy/apply') {
      need(a, 'policy.manage');
      const take = (await waitingUnderPolicy(store)).filter((w) => w.rule);
      // a dry run unless the count previewed is given back: what is taken is what the person saw
      if (b.expect == null) return { body: { would: take.length, take } };
      if (Number(b.expect) !== take.length) throw new Error(`${take.length} would go now, not ${b.expect}: preview again`);
      const done = [];
      for (const w of take) done.push({ label: w.label, ...(await policyOn(w.target)) });
      return { event: true, body: { done } };
    }
    // a vendor's shade card: read into its sheets (a workbook in code; a PDF is the Librarian's, through /api/agents/run)
    if (p === '/api/shades/read') {
      need(a, 'masters.edit', 'read a shade card');
      const fins = (await masters(store, 'finish')).filter((f) => f.state === 'live').map((f) => ({ code: f.code, name: f.data.name }));
      return { body: await readCard(str(b, 'path')!, fins) };
    }
    if (p === '/api/inbox') {
      need(a, 'masters.edit', 'put a file in the inbox');
      const name = path.basename(str(b, 'name')!).replace(/[^\w .()-]+/g, '_');
      if (!CARD_FILE.test(name)) throw new Error('a shade card is a workbook (.xlsx), a CSV or a PDF');
      const data = Buffer.from(str(b, 'data')!, 'base64');
      if (data.length > 40e6) throw new Error('a card is at most 40 MB');
      fs.mkdirSync(INBOX, { recursive: true });
      const f = path.join(INBOX, name);
      fs.writeFileSync(f, data);
      return { status: 201, body: { path: f, name, bytes: data.length } };
    }
    // a step kept from the Configurator (PD, 8 Nov 2026: "a field to change the step jump"): for the item, or for every
    // live item in its category, as one change set, checked item by item and approved as any other; /preview says what
    const km = p.match(/^\/api\/items\/([^/]+)\/steps(\/preview)?$/);
    if (km) {
      need(a, 'items.draft', "change an item's steps");
      const sku = decodeURIComponent(km[1]);
      const axis = str(b, 'axis')!;
      if (!/^(width|height|depth)_mm$/.test(axis)) throw new Error('a step is kept for a width, a height or a depth');
      const step = Number(b.step);
      if (!(step > 0 && step <= 10000)) throw new Error('a step is a number of millimetres over 0');
      const scope = str(b, 'scope', false) === 'category' ? 'category' : 'item';
      const { live } = await liveItem(sku);
      if (!live) throw new Error(`${sku} is not live: a step is kept on a live item`);
      needScope(a, live.category_code, `${live.code}'s category`);
      const among = scope === 'item' ? [live] : (await store.liveItems()).live.filter((x) => x.category_code === live.category_code && !/^HLS-/.test(x.code));
      const plan = stepsPlan(among, axis as 'width_mm', step, { finerStays: scope === 'category' });
      const word = axis.replace('_mm', '');
      if (km[2]) return { body: { scope, category: live.category_code, axis, step, items: among.length, moved: plan.moved.length, examples: plan.moved.slice(0, 8), stays: plan.stays } };
      if (!plan.moved.length) throw new Error(`no item's ${word} moves onto ${step} mm steps: ${Object.entries(plan.stays).map(([w, n]) => `${n} ${w}`).join(', ')}`);
      const title = `${word[0].toUpperCase()}${word.slice(1)} in ${step} mm steps${scope === 'category' ? ` across ${live.category_code}` : ` on ${live.code}`}`;
      return { status: 201, body: await proposeSet(store, 'bulk', { skus: Object.keys(plan.edits), edit: {}, edits: plan.edits, title } as BulkSpec, { by, reason: reason ?? title, evidence: `The Configurator, from ${live.code}` }) };
    }
    if (p === '/api/sets/preview' || p === '/api/sets') {
      const kind = str(b, 'kind')! as SetKind;
      if (!['bulk', 'retire', 'shades', 'masters', 'items', 'withdraw', 'close'].includes(kind)) throw new Error('a change set is bulk, retire, shades, masters, items, withdraw or close');
      if (addsMasters(kind)) {
        // a shade card's new shades, or an import's new masters: no item's category is reached
        need(a, 'masters.edit', kind === 'shades' ? 'add shades' : 'add masters');
        const spec = (b.spec ?? {}) as ShadesSpec;
        if (p === '/api/sets/preview') return { body: await previewSet(store, kind, spec, { by }) };
        return { status: 201, body: await proposeSet(store, kind, spec, { by, reason, evidence: str(b, 'evidence', false) }) };
      }
      need(a, 'items.draft', kind === 'bulk' ? 'change items' : kind === 'items' ? 'add items' : kind === 'withdraw' ? 'withdraw items' : kind === 'close' ? 'close items to new designs' : 'retire a master');
      if (kind === 'retire') need(a, 'masters.retire', 'retire a master');
      const spec = (b.spec ?? {}) as BulkSpec | RetireSpec | ItemsSpec | WithdrawSpec;
      if (p === '/api/sets/preview') return { body: await previewSet(store, kind, spec, { by }) };
      // a role held to some categories proposes only over items in them
      if (a.scope.length) { const pv = await previewSet(store, kind, spec, { by }); for (const c of new Set(pv.items.map((i) => i.category))) needScope(a, c, `${pv.items.find((i) => i.category === c)!.code}'s category`); }
      return { status: 201, body: await proposeSet(store, kind, spec, { by, reason, evidence: str(b, 'evidence', false) }) };
    }
    const sm = p.match(/^\/api\/sets\/(\d+)\/(check|approve|refuse|publish)$/);
    if (sm) {
      const id = Number(sm[1]), x = await changeSet(store, id), retire = x.kind === 'retire';
      if (addsMasters(x.kind)) {
        // new masters: decided by whoever approves master requests, four eyes as for one
        if (sm[2] === 'check') { if (!a.caps.has('checks.run')) need(a, 'masters.edit', 'check a change set'); const res = await checkSet(store, id, { by }); const policy = await policyOn({ kind: 'set', id }); return { event: !!policy?.done, body: { ...res, policy } }; }
        if (sm[2] === 'refuse') { if (x.made_by === by) need(a, 'masters.edit', 'withdraw a change set'); else need(a, 'masters.approve', 'refuse a change set'); await refuseSet(store, id, { by, why: str(b, 'why')! }); return { body: await changeSet(store, id) }; }
        need(a, 'masters.approve', `${sm[2]} new ${x.kind === 'shades' ? 'shades' : 'masters'}`);
        if (sm[2] === 'approve') { notOwn(a, x.made_by, `change set #${id}`); return { body: await approveSet(store, id, { by, reason }) }; }
        return { event: true, body: await publishSet(store, id, { by, reason }) };
      }
      const reach = () => { for (const c of new Set(x.spec.plan.map((i) => i.category))) needScope(a, c, `change set #${id}`); };
      if (sm[2] === 'check') {
        if (!a.caps.has('checks.run')) { need(a, 'items.draft', 'check a change set'); if (x.made_by !== by) need(a, 'checks.run', "check someone else's change set"); }
        const res = await checkSet(store, id, { by });
        const policy = await policyOn({ kind: 'set', id });
        if (policy?.done) for (const m of await setMembers(store, id)) if (m.state === 'published') await erpAfterPublish(m.sku_id, m.version_id);
        return { event: !!policy?.done, body: { ...res, policy } };
      }
      if (sm[2] === 'approve') {
        need(a, 'items.approve', 'approve a change set'); if (retire) need(a, 'masters.approve', 'approve a retire');
        reach(); notOwn(a, x.made_by, `change set #${id}`);
        return { body: await approveSet(store, id, { by, reason }) };
      }
      if (sm[2] === 'refuse') {
        if (x.made_by === by) need(a, 'items.draft', 'withdraw a change set'); else { need(a, 'items.approve', 'refuse a change set'); reach(); }
        await refuseSet(store, id, { by, why: str(b, 'why')! }); return { body: await changeSet(store, id) };
      }
      need(a, 'items.publish', 'publish a change set'); if (retire) need(a, 'masters.approve', 'publish a retire');
      reach();
      const r = await publishSet(store, id, { by, reason });
      // every item published gets code's ERP mapping, as one item's publish does
      for (const m of await setMembers(store, id)) if (m.state === 'published') await erpAfterPublish(m.sku_id, m.version_id);
      return { event: true, body: r };
    }
    const ie = p.match(/^\/api\/items\/([^/]+)\/edit$/);
    if (ie) {
      const sku = decodeURIComponent(ie[1]);
      need(a, 'items.draft', 'edit an item');
      needScope(a, await catOf(sku), sku);
      return { status: 201, body: { proposal: await editItem(store, sku, (b.edit ?? {}) as ItemEdit, { by, reason }) } };
    }
    const um = p.match(/^\/api\/changes\/(\d+)\/undo$/);
    if (um) {
      const c = await store.change(Number(um[1]));
      if (c.action.startsWith('role.')) need(a, 'roles.manage', 'undo a change to a role');
      else if (c.action.startsWith('person.')) need(a, 'people.manage', 'undo a change to a person');
      else if (c.who !== by || !a.caps.has('undo.own')) need(a, 'undo.any', c.who === by ? 'undo a change' : `undo ${c.who}'s change`);
      return { event: true, body: await undo(store, c.id, { by, reason }) };
    }
    // proposals: the item path phase 3 opened, now on the screens too
    if (p === '/api/items') {
      const it = b.item as { sku_id: string; version_id: string; code: string; name: string; category_code: string; version: VersionFull };
      need(a, 'items.draft', 'propose an item');
      needScope(a, it?.category_code, it?.code ?? 'the item');
      return { status: 201, body: { proposal: await proposeItem(store, it, { by, reason, evidence: str(b, 'evidence', false), from: str(b, 'from', false) }) } };
    }
    const pm = p.match(/^\/api\/proposals\/(\d+)\/(check|approve|refuse|publish|checkin|send-back)$/);
    if (pm) {
      const id = Number(pm[1]);
      const x = await proposal(store, id).catch(() => undefined);
      if (!x) throw new Error(`no proposal ${id}`);
      const cat = await catOf(x.sku_id, x.version_id);
      if (pm[2] === 'check') {
        if (!a.caps.has('checks.run')) need(a, 'items.draft', 'check a proposal');
        const res = await checkProposal(store, id, { by });
        const policy = await policyOn({ kind: 'proposal', id });
        return { event: !!policy?.done, body: { ...res, policy } };
      }
      // the core design team: a new module checked in, or sent back with a reason
      if (pm[2] === 'checkin') { need(a, 'items.checkin', 'check in a module'); needScope(a, cat, x.code); notOwn(a, x.made_by, `proposal ${id}`); await checkInProposal(store, id, { by, reason }); const policy = await policyOn({ kind: 'proposal', id }); return { event: !!policy?.done, body: { ...(await proposal(store, id)), policy } }; }
      if (pm[2] === 'send-back') { need(a, 'items.checkin', 'send a module back'); needScope(a, cat, x.code); await sendBackProposal(store, id, { by, why: str(b, 'why')! }); return { body: (await proposal(store, id)) }; }
      if (pm[2] === 'approve') { need(a, 'items.approve', 'approve an item'); needScope(a, cat, x.code); notOwn(a, x.made_by, `proposal ${id}`); await approveProposal(store, id, { by, reason }); return { body: (await proposal(store, id)) }; }
      if (pm[2] === 'refuse') {
        // its maker withdraws their own; anyone else refusing it is an approver
        if (x.made_by === by) need(a, 'items.draft', 'withdraw a proposal'); else { need(a, 'items.approve', 'refuse an item'); needScope(a, cat, x.code); }
        await refuseProposal(store, id, { by, why: str(b, 'why')! }); return { body: (await proposal(store, id)) };
      }
      need(a, 'items.publish', 'publish an item');
      needScope(a, cat, x.code);
      const r = await publishProposal(store, id, { by, reason });
      // every item published gets code's ERP mapping at once; the ERP mapper fills its gaps when asked
      await erpAfterPublish(r.event.sku_id, r.event.version_id!);
      return { event: true, body: { event: { id: r.event.id, code: r.event.code, snapshot: r.event.snapshot } } };
    }
    return null;
  }

  /** what the first screens read worked out ahead (a server just started takes 3 s for the Items list at 33,000 items) */
  const warm = async () => {
    await ready;
    const l = await listing();
    if (platFor?.l !== l) platFor = { l, body: await platformOf(store, l) };
    const snap = (await store.record(await latestOrThrow())).snapshot;
    if (twinsFor?.snap !== snap) twinsFor = { snap, body: await findTwins(store) };
  };
  return { get, post, ready, warm };
}
