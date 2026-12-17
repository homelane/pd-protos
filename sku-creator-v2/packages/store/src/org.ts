// The sales organisation (discount system, step 1; PD, 10 Nov 2026). Who reports to whom, at which level, in which
// scope, and each manager's own cap. Levels: 1 Sales Champ, 2 Sales or Business Manager, 3 Business Unit Head, 4 SVP
// Business. A champ (level 1) is a record only: no role, no sign-in, no screen (PD, 10 Nov 2026: "Sales Champ role
// should never come on this platform"); they ask and see the answer in Homebook. A manager may be linked to the person
// who signs in as them, and that person's role must be the level's role. Each change is logged and undone from Activity.
import type { Store, Who } from './store.ts';
import { canonical } from './store.ts';
import { person } from './access.ts';

export type Level = 1 | 2 | 3 | 4;
export const LEVELS: Record<Level, { name: string; role: string | null }> = {
  1: { name: 'Sales Champ', role: null },
  2: { name: 'Sales or Business Manager', role: 'sales-manager' },
  3: { name: 'Business Unit Head', role: 'bu-head' },
  4: { name: 'SVP Business', role: 'svp-business' },
};

export interface OrgScope { cities?: string[]; units?: string[]; brands?: string[] }
export interface OrgMember {
  id: string; name: string; level: Level; reports_to: string | null; person_id: string | null; scope: OrgScope;
  /** this person's own cap on what they may approve on one quote (the lower of this and their layer's applies, from step 3) */
  cap_pct: number | null; cap_rs: number | null; external_ref: string | null; state: 'active' | 'off'; made_by: string; made_at: string;
}
const COLS = `id, name, level, reports_to, person_id, scope, cap_pct::float8 as cap_pct, cap_rs::float8 as cap_rs, external_ref, state, made_by, made_at`;
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);

export async function orgMembers(store: Store): Promise<OrgMember[]> {
  return (await store.db.query<OrgMember>(`select ${COLS} from org_member order by level desc, name`)).rows;
}
export async function orgMember(store: Store, id: string): Promise<OrgMember | null> {
  return (await store.db.query<OrgMember>(`select ${COLS} from org_member where id = $1`, [id])).rows[0] ?? null;
}

const snap = (m: Pick<OrgMember, 'name' | 'level' | 'reports_to' | 'person_id' | 'scope' | 'cap_pct' | 'cap_rs' | 'external_ref' | 'state'>) =>
  ({ name: m.name, level: m.level, reports_to: m.reports_to, person_id: m.person_id, scope: m.scope, cap_pct: m.cap_pct, cap_rs: m.cap_rs, external_ref: m.external_ref, state: m.state });

const cleanList = (v: unknown) => [...new Set((Array.isArray(v) ? v : v == null || v === '' ? [] : [v]).map((x) => String(x).trim()).filter(Boolean))].sort();
const cleanScope = (v: unknown): OrgScope => {
  const o = (v ?? {}) as Record<string, unknown>, out: OrgScope = {};
  for (const k of ['cities', 'units', 'brands'] as const) { const l = cleanList(o[k]); if (l.length) out[k] = l; }
  return out;
};
const num = (v: unknown, what: string, max?: number): number | null => {
  if (v == null || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || (max != null && n > max)) throw new Error(`${what} is ${max != null ? `from 0 to ${max}` : '0 or more'}`);
  return n;
};

export interface OrgInput { id?: string; name?: string; level?: number; reports_to?: string | null; person_id?: string | null; scope?: unknown; cap_pct?: unknown; cap_rs?: unknown; external_ref?: string | null; state?: 'active' | 'off' }

/** A member added, or one changed. A champ is never linked to a person who signs in; a manager reports to someone a level
 *  or more above them; a linked person holds the level's role. */
export async function saveOrgMember(store: Store, i: OrgInput, who: Who) {
  const cur = i.id ? await orgMember(store, i.id) : null;
  if (i.id && !cur) throw new Error(`no one in the organisation with id ${i.id}`);
  const name = String(i.name ?? cur?.name ?? '').trim();
  if (!name) throw new Error('say their name');
  const level = Number(i.level ?? cur?.level);
  if (![1, 2, 3, 4].includes(level)) throw new Error('a level is 1 (Sales Champ), 2 (Manager), 3 (Business Unit Head) or 4 (SVP Business)');
  const reports = i.reports_to === undefined ? cur?.reports_to ?? null : i.reports_to || null;
  const link = i.person_id === undefined ? cur?.person_id ?? null : i.person_id || null;
  const state = i.state ?? cur?.state ?? 'active';
  if (!['active', 'off'].includes(state)) throw new Error('a member is active or off');

  if (level === 1 && link) throw new Error('a Sales Champ never signs in to V2: they are a record only, and ask in Homebook');
  if (level === 1) {
    const named = (await store.db.query<{ id: string }>(`select id from person where lower(name) = lower($1)`, [name])).rows[0];
    if (named) throw new Error(`${name} already signs in to V2, and a Sales Champ never does`);
  }
  if (level === 4 && reports) throw new Error('the SVP Business is the top: they report to no one');
  if (level < 4 && !reports) throw new Error(`${LEVELS[level as Level].name} reports to someone: choose their manager`);
  if (reports) {
    if (cur && reports === cur.id) throw new Error('no one reports to themselves');
    const boss = await orgMember(store, reports);
    if (!boss) throw new Error(`no manager with id ${reports}`);
    if (boss.level <= level) throw new Error(`${name} (${LEVELS[level as Level].name}) reports to someone above their level: ${boss.name} is ${LEVELS[boss.level].name}`);
    if (boss.state === 'off' && state === 'active') throw new Error(`${boss.name} is switched off: choose an active manager`);
  }
  if (link) {
    const p = await person(store, link);
    if (!p || p.kind !== 'person') throw new Error(`no person ${link} to link`);
    const want = LEVELS[level as Level].role;
    if (p.role !== want) throw new Error(`${p.name} holds the role ${p.role}, and ${LEVELS[level as Level].name} is ${want}: change their role first`);
    const taken = (await store.db.query<{ id: string }>(`select id from org_member where person_id = $1 and id <> $2`, [link, cur?.id ?? ''])).rows[0];
    if (taken) throw new Error(`${p.name} is already linked to ${taken.id}`);
  }
  const next = {
    name, level: level as Level, reports_to: reports, person_id: link, scope: cleanScope(i.scope === undefined ? cur?.scope : i.scope),
    cap_pct: i.cap_pct === undefined ? cur?.cap_pct ?? null : num(i.cap_pct, 'a percent cap', 100),
    cap_rs: i.cap_rs === undefined ? cur?.cap_rs ?? null : num(i.cap_rs, 'a rupee cap'),
    external_ref: i.external_ref === undefined ? cur?.external_ref ?? null : (i.external_ref?.trim() || null), state,
  };
  if (level === 1 && (next.cap_pct != null || next.cap_rs != null)) throw new Error('a champ approves nothing, so has no cap: their quota is set in step 3');
  // a person's own cap is never above their layer's (PD, 10 Nov 2026): the ladder in New if one is open, else Latest's
  if (level >= 2 && state === 'active' && (next.cap_pct != null || next.cap_rs != null)) {
    const vid = (await store.newId()) ?? (await store.latestId());
    const row = vid ? (await store.version(vid)).policy.discount?.ladder?.levels[String(level)] : undefined;
    if (row && next.cap_pct != null && next.cap_pct / 100 > row.pct + 1e-9) throw new Error(`${name}'s cap of ${next.cap_pct}% is above the ${LEVELS[level as Level].name} layer's ${+(row.pct * 100).toFixed(2)}%: the lower of the two applies, and a person's is never above the layer's`);
    if (row && next.cap_rs != null && row.rs != null && next.cap_rs > row.rs) throw new Error(`${name}'s cap of ₹${next.cap_rs} is above the ${LEVELS[level as Level].name} layer's ₹${row.rs}`);
  }
  if (cur && canonical(snap(cur)) === canonical(next)) throw new Error('nothing changed');
  if (cur && state === 'off') {
    const under = (await store.db.query<{ name: string }>(`select name from org_member where reports_to = $1 and state = 'active'`, [cur.id])).rows;
    if (under.length) throw new Error(`${cur.name} still has ${under.length} active report${under.length === 1 ? '' : 's'} (${under.slice(0, 3).map((x) => x.name).join(', ')}): move them first`);
  }
  if (cur && next.level !== cur.level) {
    const under = (await store.db.query<{ name: string; level: number }>(`select name, level from org_member where reports_to = $1`, [cur.id])).rows.filter((x) => x.level >= next.level);
    if (under.length) throw new Error(`${under[0].name} reports to ${cur.name}: they would no longer be below them`);
  }
  const id = cur?.id ?? (slug(name) || 'member');
  return store.db.transaction(async (tx) => {
    let mid = id;
    if (cur) await tx.query(`update org_member set name=$2, level=$3, reports_to=$4, person_id=$5, scope=$6::jsonb, cap_pct=$7, cap_rs=$8, external_ref=$9, state=$10 where id=$1`,
      [id, next.name, next.level, next.reports_to, next.person_id, JSON.stringify(next.scope), next.cap_pct, next.cap_rs, next.external_ref, next.state]);
    else {
      for (let n = 2; (await tx.query(`select 1 from org_member where id = $1`, [mid])).rows.length; n++) mid = `${id}-${n}`;
      await tx.query(`insert into org_member (id, name, level, reports_to, person_id, scope, cap_pct, cap_rs, external_ref, state, made_by, made_at) values ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11,$12)`,
        [mid, next.name, next.level, next.reports_to, next.person_id, JSON.stringify(next.scope), next.cap_pct, next.cap_rs, next.external_ref, next.state, who.by, store.now()]);
    }
    const change = await store.log(tx, { who: who.by, action: cur ? 'org.set' : 'org.add', subject: `org ${mid}`, before: cur ? snap(cur) : null, after: next, reason: who.reason, undoes: who.undoes });
    return { id: mid, change };
  });
}

/** The undo of an org change: what it was, put back (a member added is switched off: their record keeps its name). */
export async function undoOrg(store: Store, c: { id: number; action: string; subject: string; before: unknown; after: unknown }, who: Who): Promise<string> {
  const id = c.subject.split(' ')[1];
  const cur = await orgMember(store, id);
  if (!cur || canonical(snap(cur)) !== canonical(c.after)) throw new Error(`${c.subject} has changed since: undo the later change first`);
  if (c.action === 'org.add') { await saveOrgMember(store, { id, state: 'off' }, who); return `${cur.name} is switched off`; }
  const b = c.before as ReturnType<typeof snap>;
  await saveOrgMember(store, { id, ...b }, who);
  return `${b.name} is back as they were`;
}

export interface OrgProblem { id: string | null; problem: string }

/** What is wrong with the tree as it stands: one SVP at the top, every other active member reporting to an active
 *  member above them, no champ who signs in, a linked person holding the level's role. */
export async function orgCheck(store: Store): Promise<{ ok: boolean; members: number; problems: OrgProblem[] }> {
  const all = await orgMembers(store), byId = new Map(all.map((m) => [m.id, m])), active = all.filter((m) => m.state === 'active');
  const problems: OrgProblem[] = [];
  const tops = active.filter((m) => !m.reports_to);
  if (active.length && tops.length !== 1) problems.push({ id: null, problem: tops.length ? `${tops.length} people have no manager (${tops.map((t) => t.name).join(', ')}): the tree has one top` : 'no one is at the top' });
  for (const m of active) {
    const boss = m.reports_to ? byId.get(m.reports_to) : null;
    if (m.reports_to && !boss) problems.push({ id: m.id, problem: `${m.name} reports to someone who is not in the organisation` });
    else if (boss && boss.state === 'off') problems.push({ id: m.id, problem: `${m.name} reports to ${boss.name}, who is switched off` });
    else if (boss && boss.level <= m.level) problems.push({ id: m.id, problem: `${m.name} reports to ${boss.name}, who is not above their level` });
    if (m.level === 4 && m.reports_to) problems.push({ id: m.id, problem: `${m.name} is the SVP Business and reports to someone` });
    if (m.level === 1 && m.person_id) problems.push({ id: m.id, problem: `${m.name} is a Sales Champ linked to a sign-in: a champ never signs in to V2` });
    if (m.level === 1 && (await store.db.query(`select 1 from person where lower(name) = lower($1)`, [m.name])).rows.length) problems.push({ id: m.id, problem: `${m.name} is a Sales Champ and a member who signs in` });
    if (m.person_id) {
      const p = await person(store, m.person_id);
      if (!p) problems.push({ id: m.id, problem: `${m.name} is linked to a person who no longer exists` });
      else if (p.role !== LEVELS[m.level].role) problems.push({ id: m.id, problem: `${m.name} is linked to ${p.name}, whose role ${p.role} is not ${LEVELS[m.level].role}` });
      else if (p.state === 'off') problems.push({ id: m.id, problem: `${m.name} is linked to ${p.name}, who is switched off` });
    }
  }
  // a champ or manager who must be reached has a way to be: a manager without a sign-in cannot approve
  return { ok: !problems.length, members: active.length, problems };
}
