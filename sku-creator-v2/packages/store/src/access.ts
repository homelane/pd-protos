// Roles and people (PD, 5 Nov 2026: "an admin panel from where I can add different roles ... a creator role and an
// approver role, and people can add other roles as required ... different capabilities based on the role. Someone can be
// a viewer only"). Every person and every agent is a member with one role; a role is a set of capabilities, and may be
// held to some categories of items. The server checks the capability for every read of costs and every write, for people
// and agents alike; the store's own floor (an agent never approves, publishes or undoes) stays under it.
//   Four eyes: without "approve their own work", what a person made is approved by someone else.
//   Nobody is locked out: a change that would leave no active person able to manage people and roles is refused.
// Role and person changes are logged and undone like any change. A passcode is kept as a salted hash, never logged.
import crypto from 'node:crypto';
import { master, setMaster, usesOfMaster, type MasterKind, type MasterState } from './masters.ts';
import { canonical, type Store, type Who } from './store.ts';

type Q = Pick<Store['db'], 'query'>;

export type Cap =
  | 'see.costs' | 'see.activity' | 'see.agents' | 'see.factory'
  | 'items.draft' | 'masters.edit' | 'masters.retire' | 'prices.edit' | 'erp.propose' | 'checks.run' | 'agents.run'
  | 'items.checkin' | 'items.approve' | 'items.publish' | 'masters.approve' | 'prices.publish' | 'erp.approve' | 'approve.own'
  | 'undo.own' | 'undo.any'
  | 'people.manage' | 'roles.manage' | 'policy.manage' | 'discount.manage' | 'discount.approve';

export interface CapDef { group: 'See' | 'Make' | 'Approve' | 'Undo' | 'Admin'; label: string; what: string; /** an agent's role may hold it */ agent: boolean; /** held to the role's categories */ scoped?: boolean }

/** Every capability a role can hold. Seeing the catalogue (items, prices, masters, looks, rules, versions) is every member's. */
export const CAPS: Record<Cap, CapDef> = {
  'see.costs': { group: 'See', label: 'Costs and margins', what: 'what each unit costs us, markups, margins and buying prices: the Costs and Policy screens and every cost column', agent: true },
  'see.activity': { group: 'See', label: 'Activity', what: 'who changed what, with before and after', agent: true },
  'see.agents': { group: 'See', label: "Agents' runs and spend", what: 'each run, its steps and what it cost', agent: true },
  'see.factory': { group: 'See', label: 'Factory outputs', what: "an item's cut list, the DXF of its panels and its SAP lines", agent: true },
  'items.draft': { group: 'Make', label: 'Draft and edit items', what: 'new items and edits, each a proposal for an approver', agent: true, scoped: true },
  'masters.edit': { group: 'Make', label: 'Add and change masters', what: 'boards, finishes, shades, hardware and looks: a request for an approver unless the role approves its own', agent: true },
  'masters.retire': { group: 'Make', label: 'Close and discontinue masters', what: 'and put them back; nothing a live item uses can go', agent: true },
  'prices.edit': { group: 'Make', label: 'Change costs, policy and rules', what: 'in New, which an approver publishes', agent: true },
  'erp.propose': { group: 'Make', label: 'Fill SAP mappings', what: "an item's SAP fields, for an approver", agent: true },
  'checks.run': { group: 'Make', label: 'Run checks', what: "an item's check, New's check, a sweep of the catalogue", agent: true },
  'agents.run': { group: 'Make', label: 'Start an agent', what: "spends from V2's Claude key, under its caps", agent: false },
  'items.checkin': { group: 'Approve', label: 'Check in new modules', what: "the core design team's: a new module an agent or a person makes is checked in (its drawings, its price, the source of every value) or sent back with a reason, before an approver can pass it", agent: false, scoped: true },
  'items.approve': { group: 'Approve', label: 'Approve or refuse items', what: 'a checked proposal', agent: false, scoped: true },
  'items.publish': { group: 'Approve', label: 'Publish items', what: 'put an approved item live, fold a twin into its family', agent: false, scoped: true },
  'masters.approve': { group: 'Approve', label: 'Approve master requests', what: 'a new or changed board, finish, shade or hardware goes live', agent: false },
  'prices.publish': { group: 'Approve', label: 'Publish price versions', what: 'New becomes Latest, or New is dropped', agent: false },
  'erp.approve': { group: 'Approve', label: 'Approve SAP mappings', what: 'and keep the HSN table', agent: false },
  'approve.own': { group: 'Approve', label: 'Approve their own work', what: 'without it someone else approves what this person made (four eyes)', agent: false },
  'undo.own': { group: 'Undo', label: 'Undo their own changes', what: 'from Activity, as a change of its own', agent: false },
  'undo.any': { group: 'Undo', label: "Undo anyone's changes", what: 'from Activity, as a change of its own', agent: false },
  'people.manage': { group: 'Admin', label: 'Add people, set their roles', what: 'switch people on and off, clear a passcode', agent: false },
  'roles.manage': { group: 'Admin', label: 'Add and change roles', what: 'what each role may do, and on which categories', agent: false },
  'discount.manage': { group: 'Admin', label: 'Set discount rules and every manager\'s cap', what: "the master of the discount system: each manager's own cap, quota and routing, and the schedule and ladder, each change logged and undone from Activity; never your own cap", agent: false },
  'discount.approve': { group: 'Approve', label: 'Approve discount requests', what: "a sales champ's request for an additional discount, up to this person's own limit", agent: false },
  'policy.manage': { group: 'Admin', label: 'Set the approval policy', what: 'switch on the rules that let low-risk changes go live without a second person', agent: false },
};
export const ALL_CAPS = Object.keys(CAPS) as Cap[];
const SEE: Cap[] = ['see.costs', 'see.activity', 'see.agents', 'see.factory'];

export interface Role { key: string; name: string; about: string; caps: Cap[]; scope: string[]; built_in: boolean; state: 'live' | 'removed'; made_by: string; made_at: string; changed_by: string | null; changed_at: string | null }
export interface Person { id: string; name: string; kind: 'person' | 'agent'; role: string; state: 'active' | 'off'; passcode: boolean; epoch: number; made_by: string; made_at: string; last_seen: string | null }

/** The roles every store starts with. Admin holds everything and can't be narrowed; the others are defaults to change. */
export const BUILT_IN: Omit<Role, 'state' | 'made_by' | 'made_at' | 'changed_by' | 'changed_at' | 'built_in'>[] = [
  { key: 'admin', name: 'Admin', about: 'Everything, including people and roles, and approves their own work', caps: ALL_CAPS, scope: [] },
  { key: 'approver', name: 'Approver', about: 'Sees everything; approves and publishes what creators and agents make, never their own', caps: [...SEE, 'checks.run', 'items.approve', 'items.publish', 'masters.approve', 'prices.publish', 'erp.approve', 'undo.any'], scope: [] },
  { key: 'creator', name: 'Creator', about: 'Makes items, masters, costs, policy and rules, and runs agents; an approver passes each', caps: [...SEE, 'items.draft', 'masters.edit', 'masters.retire', 'prices.edit', 'erp.propose', 'checks.run', 'agents.run', 'undo.own'], scope: [] },
  { key: 'core-design', name: 'Core design', about: 'Checks in every new module an agent or a person makes, from its drawings, its price and the source of every value, or sends it back with a reason; an approver passes it after', caps: ['see.factory', 'see.activity', 'see.agents', 'checks.run', 'items.checkin'], scope: [] },
  // the teams that work on the catalogue (PD, 8 Nov 2026: "procurement ... category ... core design ... D2M ... the pricing
  // team ... a general viewer"): each sees its own work first; what each may change is these defaults, kept on Admin
  { key: 'procurement', name: 'Procurement', about: "Buys what the modules are made of: costs and buying prices, SAP's prices in, boards, hardware and accessories by make; a cost goes into New for pricing to publish", caps: ['see.costs', 'see.factory', 'prices.edit', 'masters.edit', 'erp.propose', 'checks.run', 'undo.own'], scope: [] },
  { key: 'category', name: 'Category', about: 'Owns what the catalogue offers: items, families and groups, the finishes each offers, accessories, what is closed or withdrawn; each change a change set an approver passes', caps: ['see.costs', 'items.draft', 'masters.edit', 'masters.retire', 'checks.run', 'agents.run', 'undo.own'], scope: [] },
  { key: 'd2m', name: 'D2M', about: 'Design to manufacturing: the parametric and traded catalogue as it is made and bought: sizes and steps, construction, drawings, cut lists, bills of materials, SAP codes and the factory each goes to', caps: ['see.factory', 'items.draft', 'erp.propose', 'checks.run', 'undo.own'], scope: [] },
  { key: 'pricing', name: 'Pricing', about: 'Sets what everything sells for: markups by class, discount bands, the offer, the design fee, HDS lines, cities and brands; each change goes into New, is checked for what it moves, and is published', caps: ['see.costs', 'see.activity', 'prices.edit', 'prices.publish', 'checks.run', 'undo.own'], scope: [] },
  // the discount approvers (PD, 10 Nov 2026): they sign in to approve what a sales champ asks for in Homebook; what they
  // approve is built in discount step 4. The Sales Champ is never a role: a champ never signs in to V2.
  { key: 'sales-manager', name: 'Sales or Business Manager', about: "Level 2 of the discount ladder: approves a sales champ's request up to their own limit, and gives their team its quota. Sees the catalogue; no costs", caps: ['discount.approve'], scope: [] },
  { key: 'bu-head', name: 'Business Unit Head', about: 'Level 3 of the discount ladder: approves what the managers below them pass up, up to their own limit. Sees the catalogue; no costs', caps: ['discount.approve'], scope: [] },
  { key: 'svp-business', name: 'SVP Business', about: 'Level 4, the top of the discount ladder: approves what the business unit heads pass up, up to their own limit. Sees the catalogue; no costs', caps: ['discount.approve'], scope: [] },
  { key: 'viewer', name: 'Viewer', about: 'Sees the catalogue: every live module and item by department, group and family, with its price. No costs, no changes', caps: [], scope: [] },
  { key: 'agent', name: 'Agent', about: 'What V2\'s agents may do: draft and propose, never approve, publish or undo', caps: ['see.costs', 'see.factory', 'items.draft', 'masters.edit', 'prices.edit', 'erp.propose', 'checks.run'], scope: [] },
];
/** V2's agents, each a member under its own name. */
export const AGENT_MEMBERS = ['engineer', 'librarian', 'buyer', 'erp', 'checker', 'offers', 'create'];


const ROLE_ROW = `key, name, about, caps, scope, built_in, state, made_by, made_at, changed_by, changed_at`;
const PERSON_ROW = `id, name, kind, role, state, passcode is not null as passcode, epoch, made_by, made_at, last_seen`;

/** The built-in roles, PD as Admin and the agents, once: a store from before roles gets them on its first open. */
export async function ensureAccess(store: Store) {
  const at = store.now();
  for (const r of BUILT_IN) {
    await store.db.query(`insert into role (key, name, about, caps, scope, built_in, made_by, made_at) values ($1,$2,$3,$4::jsonb,$5::jsonb,true,'setup',$6) on conflict (key) do nothing`,
      [r.key, r.name, r.about, JSON.stringify(r.caps), JSON.stringify(r.scope), at]);
  }
  // Admin always holds every capability there is, including ones added later
  await store.db.query(`update role set caps = $1::jsonb where key = 'admin'`, [JSON.stringify(ALL_CAPS)]);
  const n = (await store.db.query<{ n: number }>(`select count(*)::int as n from person where kind = 'person'`)).rows[0].n;
  if (!n) await store.db.query(`insert into person (id, name, kind, role, state, made_by, made_at) values ('pd', 'PD', 'person', 'admin', 'active', 'setup', $1)`, [at]);
  for (const a of AGENT_MEMBERS) {
    await store.db.query(`insert into person (id, name, kind, role, state, made_by, made_at) values ($1,$2,'agent','agent','active','setup',$3) on conflict (id) do nothing`, [`agent-${a}`, `agent:${a}`, at]);
  }
}

export async function roles(store: Store): Promise<Role[]> {
  return (await store.db.query<Role>(`select ${ROLE_ROW} from role order by built_in desc, array_position(array['admin','approver','core-design','creator','viewer','agent'], key), made_at, key`)).rows;
}
export async function role(store: Store, key: string): Promise<Role | null> {
  return (await store.db.query<Role>(`select ${ROLE_ROW} from role where key = $1`, [key])).rows[0] ?? null;
}
export async function people(store: Store): Promise<Person[]> {
  return (await store.db.query<Person>(`select ${PERSON_ROW} from person order by kind desc, made_at, name`)).rows;
}
export async function person(store: Store, id: string): Promise<Person | null> {
  return (await store.db.query<Person>(`select ${PERSON_ROW} from person where id = $1`, [id])).rows[0] ?? null;
}
export async function personNamed(store: Store, name: string): Promise<Person | null> {
  return (await store.db.query<Person>(`select ${PERSON_ROW} from person where name = $1`, [name])).rows[0] ?? null;
}

// --- who is acting, and what they may do
export interface Actor {
  /** the name every change keeps */
  by: string;
  kind: 'person' | 'agent' | 'system';
  id: string | null; role: string; role_name: string;
  caps: Set<Cap>;
  /** category prefixes the role's item work is held to; empty is every category */
  scope: string[];
}

/** A script with the write token: every capability, under the name it gives (an agent's name gets the agent's role). */
export async function systemActor(store: Store, by: string): Promise<Actor> {
  if (by.startsWith('agent:')) return actorOf(store, by);
  return { by, kind: 'system', id: null, role: 'system', role_name: 'Script (write token)', caps: new Set(ALL_CAPS), scope: [] };
}

/** The member acting under a name: a person signed in, or an agent. An agent not on the list acts as the Agent role. */
export async function actorOf(store: Store, name: string): Promise<Actor> {
  const p = await personNamed(store, name);
  const isAgent = name.startsWith('agent:');
  if (p && p.state !== 'active') throw new Error(`${name} is switched off`);
  const r = await role(store, p?.role ?? (isAgent ? 'agent' : ''));
  if (!r || r.state !== 'live') throw new Error(p ? `${name}'s role ${p.role} is removed` : `${name} is not a member of V2`);
  // the floor under every role: an agent never holds what only a person may do
  const caps = new Set(r.caps.filter((c) => CAPS[c] && (!isAgent || CAPS[c].agent)));
  return { by: name, kind: isAgent ? 'agent' : 'person', id: p?.id ?? null, role: r.key, role_name: r.name, caps, scope: r.scope };
}

export const can = (a: Actor, cap: Cap) => a.caps.has(cap);
/** Refused unless the actor's role holds it. */
export function need(a: Actor, cap: Cap, what?: string) {
  if (!a.caps.has(cap)) throw Object.assign(new Error(`${a.by} (${a.role_name}) may not ${what ?? CAPS[cap].label.toLowerCase()}: the role has no "${CAPS[cap].label}"`), { status: 403 });
}
/** Whether a role held to some categories reaches this item's category. */
export const inScope = (a: Actor, category: string | null | undefined) =>
  !a.scope.length || (!!category && a.scope.some((s) => category === s || category.startsWith(`${s}.`)));
export function needScope(a: Actor, category: string | null | undefined, what: string) {
  if (!inScope(a, category)) throw Object.assign(new Error(`${a.by} (${a.role_name}) works on ${a.scope.join(', ')} only: ${what} is in ${category ?? 'no category'}`), { status: 403 });
}
/** Four eyes: what you made is approved by someone else, unless your role approves its own. */
export function notOwn(a: Actor, madeBy: string | null | undefined, what: string) {
  if (madeBy === a.by && !a.caps.has('approve.own')) throw Object.assign(new Error(`${a.by} made ${what}: someone else approves it (your role doesn't approve its own work)`), { status: 403 });
}

// --- passcodes and sign-in
const hash = (code: string, salt = crypto.randomBytes(12).toString('hex')) => `${salt}:${crypto.scryptSync(code, salt, 32).toString('hex')}`;
export async function passcodeOk(store: Store, id: string, code: string | undefined): Promise<boolean> {
  const r = (await store.db.query<{ passcode: string | null }>(`select passcode from person where id = $1`, [id])).rows[0];
  if (!r) return false;
  if (!r.passcode) return true;
  const [salt, h] = r.passcode.split(':');
  return !!code && crypto.timingSafeEqual(Buffer.from(hash(code, salt).split(':')[1], 'hex'), Buffer.from(h, 'hex'));
}
/** A person sets (or clears) their own passcode: their sessions elsewhere end. */
export async function setPasscode(store: Store, id: string, code: string | null, who: Who) {
  if (code != null && !/^.{4,64}$/.test(code)) throw new Error('a passcode is 4 to 64 characters');
  await store.db.query(`update person set passcode = $2, epoch = epoch + 1 where id = $1`, [id, code == null ? null : hash(code)]);
  const p = (await person(store, id))!;
  await store.log(store.db, { who: who.by, action: 'person.passcode', subject: p.name, after: { passcode: code == null ? 'cleared' : 'set' }, reason: who.reason });
}
export async function seen(store: Store, id: string) { await store.db.query(`update person set last_seen = $2 where id = $1`, [id, store.now()]); }

// --- changes by an admin: each logged with what it was, so it can be undone
const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
const cleanCaps = (caps: unknown): Cap[] => {
  const xs = Array.isArray(caps) ? caps.map(String) : [];
  const bad = xs.filter((c) => !CAPS[c as Cap]);
  if (bad.length) throw new Error(`no capability ${bad.join(', ')}`);
  return ALL_CAPS.filter((c) => xs.includes(c));
};
const cleanScope = (scope: unknown): string[] => [...new Set((Array.isArray(scope) ? scope : []).map((s) => String(s).trim()).filter(Boolean))].sort();

/** Refused if no active person would be left who can manage people and roles. */
async function stillManaged(q: Q) {
  const r = await q.query<{ n: number }>(
    `select count(*)::int as n from person p join role r on r.key = p.role where p.kind = 'person' and p.state = 'active' and r.state = 'live' and r.caps ? 'people.manage' and r.caps ? 'roles.manage'`);
  if (!r.rows[0].n) throw new Error('that would leave nobody able to manage people and roles');
}

const roleSnap = (r: Role) => ({ name: r.name, about: r.about, caps: r.caps, scope: r.scope, state: r.state });

/** A role added, or one changed: its name, what it's for, its capabilities, its categories. */
export async function saveRole(store: Store, r: { key?: string; name: string; about?: string; caps: unknown; scope?: unknown }, who: Who) {
  const name = String(r.name ?? '').trim();
  if (!name) throw new Error('say the role\'s name');
  const key = r.key ? String(r.key) : slug(name);
  if (!key) throw new Error('a role needs a name with a letter or digit in it');
  if (/champ/.test(key) || /sales\s*champ/i.test(name)) throw new Error('a Sales Champ never signs in to V2: there is no role for one (they ask in Homebook)');
  const cur = await role(store, key);
  const caps = cleanCaps(r.caps), scope = cleanScope(r.scope);
  if (key === 'admin' && cur && JSON.stringify(caps) !== JSON.stringify(cur.caps)) throw new Error('Admin holds every capability: make another role for less');
  if (key === 'agent') { const bad = caps.filter((c) => !CAPS[c].agent); if (bad.length) throw new Error(`an agent never holds ${bad.map((c) => CAPS[c].label.toLowerCase()).join(', ')}`); }
  if (!r.key && cur) throw new Error(`there is a role ${cur.name} already`);
  const dup = (await roles(store)).find((x) => x.key !== key && x.name.toLowerCase() === name.toLowerCase() && x.state === 'live');
  if (dup) throw new Error(`there is a role ${dup.name} already`);
  const next = { name, about: String(r.about ?? cur?.about ?? '').trim(), caps, scope, state: 'live' as const };
  if (cur && JSON.stringify(roleSnap(cur)) === JSON.stringify(next)) throw new Error('nothing changed');
  return store.db.transaction(async (tx) => {
    if (cur) await tx.query(`update role set name = $2, about = $3, caps = $4::jsonb, scope = $5::jsonb, state = 'live', changed_by = $6, changed_at = $7 where key = $1`,
      [key, next.name, next.about, JSON.stringify(caps), JSON.stringify(scope), who.by, store.now()]);
    else await tx.query(`insert into role (key, name, about, caps, scope, made_by, made_at) values ($1,$2,$3,$4::jsonb,$5::jsonb,$6,$7)`,
      [key, next.name, next.about, JSON.stringify(caps), JSON.stringify(scope), who.by, store.now()]);
    await stillManaged(tx);
    const change = await store.log(tx, { who: who.by, action: cur ? 'role.set' : 'role.add', subject: `role ${key}`, before: cur ? roleSnap(cur) : null, after: next, reason: who.reason, undoes: who.undoes });
    return { key, change };
  });
}

/** A role no one holds, taken out (kept, so its changes still read). */
export async function removeRole(store: Store, key: string, who: Who) {
  const cur = await role(store, key);
  if (!cur || cur.state !== 'live') throw new Error(`no role ${key}`);
  if (cur.built_in) throw new Error(`${cur.name} is built in: change what it may do instead`);
  const held = (await people(store)).filter((p) => p.role === key);
  if (held.length) throw new Error(`${held.map((p) => p.name).join(', ')} hold${held.length === 1 ? 's' : ''} ${cur.name}: give them another role first`);
  await store.db.query(`update role set state = 'removed', changed_by = $2, changed_at = $3 where key = $1`, [key, who.by, store.now()]);
  return store.log(store.db, { who: who.by, action: 'role.remove', subject: `role ${key}`, before: roleSnap(cur), after: { ...roleSnap(cur), state: 'removed' }, reason: who.reason, undoes: who.undoes });
}

const personSnap = (p: Pick<Person, 'name' | 'role' | 'state'>) => ({ name: p.name, role: p.role, state: p.state });

/** A person added, or one changed: their name, role, on or off. Agents keep their names; only their role's reach changes. */
export async function savePerson(store: Store, p: { id?: string; name?: string; role?: string; state?: 'active' | 'off' }, who: Who) {
  const cur = p.id ? await person(store, p.id) : null;
  if (p.id && !cur) throw new Error(`no person ${p.id}`);
  const name = String(p.name ?? cur?.name ?? '').trim();
  if (!name) throw new Error('say their name');
  if (name.startsWith('agent:') && cur?.kind !== 'agent') throw new Error('agent: names are for V2\'s agents');
  if (cur?.kind === 'agent' && name !== cur.name) throw new Error('an agent keeps its name');
  const roleKey = String(p.role ?? cur?.role ?? '');
  const r = await role(store, roleKey);
  if (!r || r.state !== 'live') throw new Error(`no role ${roleKey}`);
  if (cur?.kind === 'agent' && roleKey !== 'agent') { const bad = r.caps.filter((c) => !CAPS[c].agent); if (bad.length) throw new Error(`an agent never holds ${bad.map((c) => CAPS[c].label.toLowerCase()).join(', ')}`); }
  const state = p.state ?? cur?.state ?? 'active';
  if (!['active', 'off'].includes(state)) throw new Error('a person is active or off');
  const other = await personNamed(store, name);
  if (other && other.id !== cur?.id) throw new Error(`${name} is already a member`);
  if ((await store.db.query(`select 1 from org_member where level = 1 and lower(name) = lower($1)`, [name])).rows.length) throw new Error(`${name} is a Sales Champ, and a champ never signs in to V2`);
  const next = { name, role: roleKey, state };
  if (cur && JSON.stringify(personSnap(cur)) === JSON.stringify(next)) throw new Error('nothing changed');
  const id = cur?.id ?? (slug(name) || 'person');
  return store.db.transaction(async (tx) => {
    let pid = id;
    if (cur) await tx.query(`update person set name = $2, role = $3, state = $4, epoch = epoch + case when $4 = 'off' then 1 else 0 end where id = $1`, [id, name, roleKey, state]);
    else {
      for (let n = 2; (await tx.query(`select 1 from person where id = $1`, [pid])).rows.length; n++) pid = `${id}-${n}`;
      await tx.query(`insert into person (id, name, kind, role, state, made_by, made_at) values ($1,$2,'person',$3,$4,$5,$6)`, [pid, name, roleKey, state, who.by, store.now()]);
    }
    await stillManaged(tx);
    const change = await store.log(tx, { who: who.by, action: cur ? 'person.set' : 'person.add', subject: `person ${pid}`, before: cur ? personSnap(cur) : null, after: next, reason: who.reason, undoes: who.undoes });
    return { id: pid, change };
  });
}

/** The undo of a role or person change: what it was, put back (a person added is switched off: their changes keep their name). */
export async function undoAccess(store: Store, c: { id: number; action: string; subject: string; before: unknown; after: unknown }, who: Who): Promise<string> {
  const [, key] = c.subject.split(' ');
  const before = c.before as Record<string, unknown> | null, after = c.after as Record<string, unknown> | null;
  if (c.action.startsWith('role.')) {
    const cur = await role(store, key);
    if (!cur || canonical(roleSnap(cur)) !== canonical(after)) throw new Error(`${c.subject} has changed since: undo the later change first`);
    if (c.action === 'role.add') { await removeRole(store, key, who); return `${cur.name} is taken out`; }
    if (c.action === 'role.remove') {
      await store.db.query(`update role set state = 'live', changed_by = $2, changed_at = $3 where key = $1`, [key, who.by, store.now()]);
      await store.log(store.db, { who: who.by, action: 'role.set', subject: c.subject, before: after, after: before, reason: who.reason, undoes: who.undoes });
      return `${cur.name} is back`;
    }
    const b = before as { name: string; about: string; caps: Cap[]; scope: string[] };
    await saveRole(store, { key, name: b.name, about: b.about, caps: b.caps, scope: b.scope }, who);
    return `${b.name} is back as it was`;
  }
  const cur = await person(store, key);
  if (!cur || canonical(personSnap(cur)) !== canonical(after)) throw new Error(`${c.subject} has changed since: undo the later change first`);
  if (c.action === 'person.add') { await savePerson(store, { id: key, state: 'off' }, who); return `${cur.name} is switched off`; }
  const b = before as { name: string; role: string; state: 'active' | 'off' };
  await savePerson(store, { id: key, ...b }, who);
  return `${b.name} is back as they were`;
}

// --- master requests: a change to a master that waits for an approver
export interface MasterRequest {
  id: number; kind: string; code: string; change: { data?: Record<string, unknown>; state?: string; is_new?: boolean; was?: Record<string, unknown> | null };
  state: 'open' | 'approved' | 'refused' | 'withdrawn'; made_by: string; made_at: string; reason: string | null; source: string;
  decided_by: string | null; decided_at: string | null; why: string | null; applied: number | null;
}
export async function masterRequests(store: Store, state?: MasterRequest['state']): Promise<MasterRequest[]> {
  return (await store.db.query<MasterRequest>(`select * from master_request ${state ? 'where state = $1' : ''} order by id desc limit 500`, state ? [state] : [])).rows;
}
export async function masterRequest(store: Store, id: number): Promise<MasterRequest> {
  const r = (await store.db.query<MasterRequest>(`select * from master_request where id = $1`, [id])).rows[0];
  if (!r) throw new Error(`no master request ${id}`);
  return r;
}

/** A change to a master asked for, checked as setMaster would check it, to wait for an approver. */
export async function requestMaster(store: Store, kind: MasterKind, code: string, change: { data?: Record<string, unknown>; state?: MasterState }, who: Who & { source: string }) {
  if (!['material', 'finish', 'shade', 'hardware'].includes(kind)) throw new Error(`no master kind ${kind}`);
  if (!/^[a-z0-9][a-z0-9._-]{0,79}$/.test(code)) throw new Error(`a master's code is lower case letters, digits, dots and dashes: ${code}`);
  if (!who.source?.trim()) throw new Error('say the source');
  const cur = await master(store, kind, code);
  const data = { ...(cur?.data ?? {}), ...(change.data ?? {}) } as Record<string, unknown>;
  if (!String(data.name ?? '').trim()) throw new Error(`${kind} ${code} needs a name`);
  if (kind === 'shade' && !data.finish_code) throw new Error(`shade ${code} needs its finish`);
  if (data.hex != null && !/^#[0-9a-f]{6}$/i.test(String(data.hex))) throw new Error(`a colour is #rrggbb, not ${data.hex}`);
  const state = change.state ?? cur?.state ?? 'live';
  if (cur && state !== 'live' && cur.state === 'live') {
    const used = await usesOfMaster(store, kind, code);
    if (used.length) throw new Error(`${used.length} live item${used.length > 1 ? 's use' : ' uses'} ${kind} ${code} (${used.slice(0, 5).join(', ')}${used.length > 5 ? ', ...' : ''}): change them first`);
  }
  const changed = cur ? Object.keys(data).filter((k) => JSON.stringify(data[k]) !== JSON.stringify(cur.data[k])) : Object.keys(data);
  if (cur && state === cur.state && !changed.length) throw new Error('nothing changed');
  const open = (await masterRequests(store, 'open')).find((r) => r.kind === kind && r.code === code);
  if (open) throw new Error(`request #${open.id} for ${kind} ${code} is waiting already: it is approved or refused first`);
  const ask = {
    ...(changed.length ? { data: Object.fromEntries(changed.map((k) => [k, data[k] ?? null])) } : {}), ...(state !== cur?.state ? { state } : {}),
    is_new: !cur, was: cur ? { row: cur.id, state: cur.state, ...Object.fromEntries(changed.map((k) => [k, cur.data[k] ?? null])) } : null,
  };
  return store.db.transaction(async (tx) => {
    const id = (await tx.query<{ id: number }>(`insert into master_request (kind, code, change, state, made_by, made_at, reason, source) values ($1,$2,$3::jsonb,'open',$4,$5,$6,$7) returning id`,
      [kind, code, JSON.stringify(ask), who.by, store.now(), who.reason ?? null, who.source])).rows[0].id;
    await store.log(tx, { who: who.by, action: 'master.request', subject: `${kind} ${code}`, before: ask.was, after: { request: id, ...(ask.data ?? {}), ...(ask.state ? { state: ask.state } : {}) }, evidence: who.source, reason: who.reason });
    return id;
  });
}

/** An approver passes a request (it is applied under its maker's name, the approval under theirs), refuses it, or its
 *  maker withdraws it. A request is refused if its master has changed since it was made. */
export async function decideMaster(store: Store, id: number, decision: 'approve' | 'refuse' | 'withdraw', who: Who & { why?: string }) {
  const r = await masterRequest(store, id);
  if (r.state !== 'open') throw new Error(`request #${id} is ${r.state}`);
  if (decision === 'withdraw' && r.made_by !== who.by) throw new Error(`only ${r.made_by} withdraws request #${id}: an approver refuses it`);
  if (decision === 'refuse' && !who.why?.trim()) throw new Error('say why it is refused');
  let applied: number | null = null;
  if (decision === 'approve') {
    const cur = await master(store, r.kind as MasterKind, r.code);
    if ((cur?.id ?? null) !== ((r.change.was as { row?: number } | null)?.row ?? null)) throw new Error(`${r.kind} ${r.code} has changed since request #${id}: refuse it, and ask again`);
    applied = (await setMaster(store, r.kind as MasterKind, r.code, { data: r.change.data, state: r.change.state as MasterState | undefined },
      { by: r.made_by, source: r.source, reason: `${r.reason ? `${r.reason}; ` : ''}approved by ${who.by} (request #${id})` })).change;
  }
  const state = decision === 'approve' ? 'approved' : decision === 'refuse' ? 'refused' : 'withdrawn';
  await store.db.transaction(async (tx) => {
    await tx.query(`update master_request set state = $2, decided_by = $3, decided_at = $4, why = $5, applied = $6 where id = $1`, [id, state, who.by, store.now(), who.why ?? null, applied]);
    await store.log(tx, { who: who.by, action: `master.${decision}`, subject: `${r.kind} ${r.code}`, after: { request: id, state, ...(applied ? { change: applied } : {}) }, reason: who.why ?? who.reason });
  });
  return { request: id, state, change: applied };
}
