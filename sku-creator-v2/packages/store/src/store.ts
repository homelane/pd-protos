// v2's store: cost and policy rows, price versions made of them, items and their publication, and the change log.
// One process at a time (as v1's database): a store on disk takes a lock file beside its folder. Tests use one in memory.
import { PGlite } from '@electric-sql/pglite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { ENGINE_VERSION, nucleusFromRows, type ClassPolicy, type ItemRef, type Policy, type PriceVersion, type RateRow, type Vocab } from '@v2/engine';
import type { RateCard, VersionFull } from '@v2/geometry';
import { SCHEMA } from './schema.ts';
import { isPostgres, pgliteDb, postgresDb, type Db, type Tx } from './db.ts';

type Q = Db | Tx;
export type Layer = 'general' | 'class' | 'channel' | 'brand' | 'order' | 'rule' | 'offer' | 'nucleus' | 'list' | 'hds' | 'discount';
export interface Who { by: string; reason?: string; evidence?: string; /** the change this one takes back */ undoes?: number }
export interface CostRow extends RateRow { id: number; made_by: string; made_at: string; replaces: number | null }
export interface PolicyRow { id: number; layer: Layer; key: string; value: unknown; source: string; made_by: string; made_at: string; replaces: number | null }
export interface VersionRecord {
  id: string; state: PriceVersion['state']; parent: string | null; cities: string[]; engine: string; reason: string;
  made_by: string; made_at: string; published_by: string | null; published_at: string | null; publish_note: string | null; snapshot: string | null;
}
export interface StoredItem extends ItemRef { sku_id: string; version_id: string; hash: string }
export interface Change {
  id: number; at: string; who: string; action: string; version_id: string | null; subject: string; before: unknown; after: unknown;
  evidence: string | null; reason: string | null; undoes: number | null; undone_by: number | null;
}

/** The vocabulary items are configured with, from masters: every one not discontinued (live, or closed to new designs). */
export function vocabOf(rows: { kind: string; code: string; data: { name: string; finish_code?: string }; state: string }[]): Vocab {
  const of = (k: string) => rows.filter((x) => x.kind === k && x.state !== 'discontinued').sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
  return {
    materials: of('material').map((x) => ({ code: x.code, name: x.data.name })),
    // a shade closed to new designs says so: a design that has it keeps it, a new one is not offered it (7 Nov 2026)
    shades: of('shade').map((x) => ({ code: x.code, name: x.data.name, finish_code: x.data.finish_code ?? '', ...(x.state === 'closed' ? { closed: true } : {}) })),
    finishes: of('finish').map((x) => ({ code: x.code, name: x.data.name })),
    hardware: of('hardware').map((x) => ({ code: x.code, name: x.data.name })),
  };
}

/** JSON with every object's keys in order, so the same content always hashes the same. */
export const canonical = (x: unknown): string => JSON.stringify(x, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v));
export const sha256 = (x: unknown) => crypto.createHash('sha256').update(typeof x === 'string' ? x : canonical(x)).digest('hex');

export class Store {
  private constructor(readonly db: Db, private readonly lock: string | null, private readonly clock: () => string, private readonly url: string | null = null) {}
  /** where the store is (a folder, a Postgres server, or memory) */
  get where() { return this.url ? this.url.replace(/\/\/[^@/]*@/, '//') : this.lock ? this.lock.replace(/\.lock$/, '') : 'memory'; }

  /** A store in a folder (made if new), on a Postgres server (a postgres:// URL: more than one process may hold it), or
   *  in memory with no folder. */
  static async open(dir?: string, o: { clock?: () => string; /** a Postgres database that is a throwaway copy: dropped on close */ dropOnClose?: boolean } = {}): Promise<Store> {
    // tests on Postgres (V2_TEST_DATABASE_URL): a store in memory is a database of its own there, dropped on close
    let scratch: { admin: string; name: string } | null = null;
    if (!dir && process.env.V2_TEST_DATABASE_URL) {
      const admin = process.env.V2_TEST_DATABASE_URL, name = `v2t_${crypto.randomBytes(6).toString('hex')}`;
      const a = await postgresDb(admin); await a.query(`create database ${name}`); await a.close();
      const u = new URL(admin); u.pathname = `/${name}`; dir = u.toString(); scratch = { admin, name };
    }
    if (isPostgres(dir) && o.dropOnClose && !scratch) { const u = new URL(dir!), name = u.pathname.slice(1); u.pathname = '/postgres'; if (!/^v2[a-z]?_[0-9a-f]+$/.test(name)) throw new Error(`only a throwaway copy (v2c_...) is dropped on close, not ${name}`); scratch = { admin: u.toString(), name }; }
    if (isPostgres(dir)) {
      const db = await postgresDb(dir!);
      await db.exec(SCHEMA);
      const st = new Store(db, null, o.clock ?? (() => new Date().toISOString()), dir!);
      st.scratch = scratch;
      return st;
    }
    let lock: string | null = null;
    if (dir) {
      lock = `${dir.replace(/\/$/, '')}.lock`;
      if (fs.existsSync(lock)) {
        const pid = Number(fs.readFileSync(lock, 'utf8'));
        let alive = false;
        try { process.kill(pid, 0); alive = pid !== process.pid; } catch { /* gone */ }
        if (alive) throw new Error(`the store at ${dir} is open in process ${pid}: one process at a time`);
      }
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(lock, String(process.pid));
    }
    const db = pgliteDb(await PGlite.create(dir));
    await db.exec(SCHEMA);
    return new Store(db, lock, o.clock ?? (() => new Date().toISOString()));
  }

  private scratch: { admin: string; name: string } | null = null;
  async close() {
    await this.db.close();
    if (this.scratch) { const a = await postgresDb(this.scratch.admin); await a.query(`drop database if exists ${this.scratch.name}`); await a.close(); }
    if (this.lock && fs.existsSync(this.lock)) fs.rmSync(this.lock);
  }

  now() { return this.clock(); }

  async log(q: Q, c: { who: string; action: string; version?: string | null; subject: string; before?: unknown; after?: unknown; evidence?: string; reason?: string; undoes?: number }) {
    const r = await q.query<{ id: number }>(`insert into change (at, who, action, version_id, subject, before, after, evidence, reason, undoes) values ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8,$9,$10) returning id`,
      [this.now(), c.who, c.action, c.version ?? null, c.subject, c.before === undefined ? null : JSON.stringify(c.before), c.after === undefined ? null : JSON.stringify(c.after), c.evidence ?? null, c.reason ?? null, c.undoes ?? null]);
    return r.rows[0].id;
  }

  /** The change log, newest first, each with the change that took it back (if one has). */
  async changes(o: { version?: string; limit?: number; before?: number; action?: string } = {}): Promise<Change[]> {
    const where: string[] = [], args: unknown[] = [];
    if (o.version) { args.push(o.version); where.push(`c.version_id = $${args.length}`); }
    if (o.before) { args.push(o.before); where.push(`c.id < $${args.length}`); }
    if (o.action) { args.push(`${o.action}%`); where.push(`c.action like $${args.length}`); }
    const r = await this.db.query<Change>(
      `select c.*, (select min(u.id) from change u where u.undoes = c.id) as undone_by from change c ${where.length ? `where ${where.join(' and ')}` : ''} order by c.id desc limit ${o.limit ?? 200}`, args);
    return r.rows;
  }
  async change(id: number): Promise<Change> {
    const r = await this.db.query<Change>(`select c.*, (select min(u.id) from change u where u.undoes = c.id) as undone_by from change c where c.id = $1`, [id]);
    if (!r.rows[0]) throw new Error(`no change ${id}`);
    return r.rows[0];
  }

  // --- key and value: the card's shape, the vocabulary
  async put(key: string, value: unknown) {
    await this.db.query(`insert into kv (key, value, at) values ($1, $2::jsonb, $3) on conflict (key) do update set value = excluded.value, at = excluded.at`, [key, JSON.stringify(value), this.now()]);
  }
  async get<T>(key: string): Promise<T | null> {
    const r = await this.db.query<{ value: T }>(`select value from kv where key = $1`, [key]);
    return r.rows[0]?.value ?? null;
  }
  /** The card's shape (every value 1): which lines a made unit has. Rules move out of it in phase 6. */
  async cardShape() { const c = await this.get<RateCard>('card_shape'); if (!c) throw new Error('no card shape in the store: seed it first'); return c; }
  /** The vocabulary items are configured with: the masters that are not discontinued (live, or closed to new designs),
   *  once they are rows (phase 4); before that, the copy the seed kept. */
  async vocab(): Promise<Vocab> {
    const m = await this.db.query<{ kind: string; code: string; data: { name: string; finish_code?: string }; state: string }>(
      `select r.kind, r.code, r.data, r.state from master_current c join master_row r on r.id = c.row_id`);
    if (m.rows.length) return vocabOf(m.rows);
    const v = await this.get<Vocab>('vocab'); if (!v) throw new Error('no vocabulary in the store: seed it first'); return v;
  }

  // --- rows
  private async addCost(q: Q, r: Omit<RateRow, 'city'> & { city?: string }, who: string, replaces: number | null = null): Promise<number> {
    const x = await q.query<{ id: number }>(
      `insert into cost_rate (key, unit, city, value, from_date, source, label, assumed, made_by, made_at, replaces) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
      [r.key, r.unit, r.city ?? '*', r.value, r.from, r.source, r.label ?? null, !!r.assumed, who, this.now(), replaces]);
    return x.rows[0].id;
  }
  private async addPolicy(q: Q, layer: Layer, key: string, value: unknown, source: string, who: string, replaces: number | null = null): Promise<number> {
    const x = await q.query<{ id: number }>(
      `insert into policy_row (layer, key, value, source, made_by, made_at, replaces) values ($1,$2,$3::jsonb,$4,$5,$6,$7) returning id`,
      [layer, key, JSON.stringify(value), source, who, this.now(), replaces]);
    return x.rows[0].id;
  }

  async costRows(version: string): Promise<CostRow[]> {
    const r = await this.db.query<{ id: number; key: string; unit: string; city: string; value: number; from_date: string; source: string; label: string | null; assumed: boolean; made_by: string; made_at: string; replaces: number | null }>(
      `select c.* from cost_rate c join version_cost v on v.rate_id = c.id where v.version_id = $1 order by c.key, c.city`, [version]);
    return r.rows.map((x) => ({ id: x.id, key: x.key, unit: x.unit, city: x.city, value: x.value, from: x.from_date, source: x.source, ...(x.label ? { label: x.label } : {}), ...(x.assumed ? { assumed: true } : {}), made_by: x.made_by, made_at: x.made_at, replaces: x.replaces }));
  }
  async policyRows(version: string): Promise<PolicyRow[]> {
    const r = await this.db.query<PolicyRow>(`select p.* from policy_row p join version_policy v on v.row_id = p.id where v.version_id = $1 order by p.layer, p.key`, [version]);
    return r.rows;
  }

  // --- versions
  async record(id: string): Promise<VersionRecord> {
    const r = await this.db.query<VersionRecord>(`select * from price_version where id = $1`, [id]);
    if (!r.rows[0]) throw new Error(`no price version ${id}`);
    return r.rows[0];
  }
  async versions(): Promise<VersionRecord[]> {
    return (await this.db.query<VersionRecord>(`select * from price_version order by made_at, id`)).rows;
  }
  async latestId(): Promise<string | null> {
    return (await this.db.query<{ id: string }>(`select id from price_version where state = 'latest'`)).rows[0]?.id ?? null;
  }
  async newId(): Promise<string | null> {
    return (await this.db.query<{ id: string }>(`select id from price_version where state = 'new'`)).rows[0]?.id ?? null;
  }

  /** A version as the engine prices with it: its cost rows and its policy, put together from its policy rows. */
  /** A version is its record, its cost rows and its policy rows: kept once read until one of them changes (a published
   *  one changes only by an item's own cost rows joining Latest; New by every change made in it), the same object each
   *  time, so what the engine works out from it (its rates by key) is worked out once (7 Nov 2026: with the store's
   *  33,000 rates, reading a version for every item checked or configured was 0.1 to 0.5 s). Treat it as read only. */
  private versionsRead = new Map<string, { v: PriceVersion; rev: string }>();
  async version(id: string): Promise<PriceVersion> {
    const [head, cost, pol] = await Promise.all([this.record(id), this.rev('version_cost'), this.rev('version_policy')]);
    const { state, ...rest } = head, rev = `${cost}|${pol}|${JSON.stringify(rest)}`;
    const kept = this.versionsRead.get(id);
    if (kept && kept.rev === rev) { kept.v.state = state; return kept.v; }
    const v = await this.versionFresh(id);
    this.versionsRead.set(id, { v, rev });
    return v;
  }
  private async versionFresh(id: string): Promise<PriceVersion> {
    const [rec, rows, pol] = await Promise.all([this.record(id), this.costRows(id), this.policyRows(id)]);
    const g = (k: string) => pol.find((p) => p.layer === 'general' && p.key === k)?.value as number | undefined;
    const of = <T>(layer: Layer) => Object.fromEntries(pol.filter((p) => p.layer === layer).map((p) => [p.key, p.value as T]));
    const order = of<Record<string, unknown>>('order');
    const policy: Policy = {
      gst_pct: g('gst_pct') ?? NaN, round_to: g('round_to') ?? 10, ...(g('round_parts') ? { round_parts: g('round_parts') } : {}),
      classes: of<ClassPolicy>('class'), channels: of<number>('channel'), brands: of<number>('brand'),
      ...(Object.keys(order).length ? { order: order as Policy['order'] } : {}),
      ...(pol.some((p) => p.layer === 'rule' && !p.key.startsWith('param:')) ? { rules: Object.fromEntries(pol.filter((p) => p.layer === 'rule' && !p.key.startsWith('param:')).map((p) => [p.key, p.value as { tier: 'must' | 'good' | 'off' }])) } : {}),
      ...(pol.some((p) => p.layer === 'rule' && p.key.startsWith('param:')) ? { rule_params: Object.fromEntries(pol.filter((p) => p.layer === 'rule' && p.key.startsWith('param:')).map((p) => [p.key.slice(6), Number(p.value)])) } : {}),
      ...(pol.some((p) => p.layer === 'offer') ? { offers: of<NonNullable<Policy['offers']>[string]>('offer') } : {}),
      ...(pol.some((p) => p.layer === 'nucleus') ? { nucleus: nucleusFromRows(pol.filter((p) => p.layer === 'nucleus')) } : {}),
      ...(pol.some((p) => p.layer === 'list') ? { lists: of<NonNullable<Policy['lists']>[string]>('list') } : {}),
      ...(pol.some((p) => p.layer === 'discount') ? { discount: of<unknown>('discount') as NonNullable<Policy['discount']> } : {}),
      ...(pol.some((p) => p.layer === 'hds') ? { hds: of<NonNullable<Policy['hds']>[string]>('hds') } : {}),
    };
    return {
      id: rec.id, state: rec.state, cities: rec.cities, created: rec.made_at, engine: rec.engine, policy, source: rec.reason,
      rates: rows.map(({ id: _id, made_by: _b, made_at: _a, replaces: _r, ...r }) => r),
    };
  }

  /** What a version prices by, as content: its rows' keys, cities, values and units, its policy and its cities. Two
   *  versions with the same content price every item the same. */
  async content(id: string): Promise<string> {
    const [rec, rows, pol] = await Promise.all([this.record(id), this.costRows(id), this.policyRows(id)]);
    return sha256({ cities: rec.cities, rates: rows.map((r) => [r.key, r.city, r.unit, r.value]), policy: pol.map((p) => [p.layer, p.key, p.value]) });
  }

  /** The first version: every row given, made as New (publish it to make it Latest). */
  async createVersion(v: { id: string; reason: string; cities?: string[]; rates: RateRow[]; policy: { layer: Layer; key: string; value: unknown; source: string }[] }, who: Who) {
    await this.db.transaction(async (tx) => {
      await tx.query(`insert into price_version (id, state, parent, cities, engine, reason, made_by, made_at) values ($1,'new',null,$2::jsonb,$3,$4,$5,$6)`,
        [v.id, JSON.stringify(v.cities ?? ['*']), ENGINE_VERSION, v.reason, who.by, this.now()]);
      for (const r of v.rates) await tx.query(`insert into version_cost values ($1, $2)`, [v.id, await this.addCost(tx, r, who.by)]);
      for (const p of v.policy) await tx.query(`insert into version_policy values ($1, $2)`, [v.id, await this.addPolicy(tx, p.layer, p.key, p.value, p.source, who.by)]);
      await this.log(tx, { who: who.by, action: 'version.create', version: v.id, subject: v.id, after: { rates: v.rates.length, policy: v.policy.length }, reason: v.reason, evidence: who.evidence });
    });
  }

  /** Rows an item brings with it (its buying price, its cost inputs), added to New without replacing anything: an item
   *  joining with its own costs is additive. */
  async addItemCosts(version: string, rows: RateRow[], who: Who) {
    await this.db.transaction(async (tx) => {
      for (const r of rows) await tx.query(`insert into version_cost values ($1, $2)`, [version, await this.addCost(tx, r, who.by)]);
      await this.log(tx, { who: who.by, action: 'cost.add', version, subject: `${rows.length} item cost rows`, reason: who.reason, evidence: who.evidence });
    });
  }

  /** New, made from Latest: the same rows, ready to change. One New at a time. */
  async newFromLatest(id: string, who: Who & { reason: string }) {
    const latest = await this.latestId();
    if (!latest) throw new Error('no Latest to make New from');
    const open = await this.newId();
    if (open) throw new Error(`${open} is already New: change it, publish it or drop it first`);
    const rec = await this.record(latest);
    await this.db.transaction(async (tx) => {
      await tx.query(`insert into price_version (id, state, parent, cities, engine, reason, made_by, made_at) values ($1,'new',$2,$3::jsonb,$4,$5,$6,$7)`,
        [id, latest, JSON.stringify(rec.cities), ENGINE_VERSION, who.reason, who.by, this.now()]);
      await tx.query(`insert into version_cost select $1, rate_id from version_cost where version_id = $2`, [id, latest]);
      await tx.query(`insert into version_policy select $1, row_id from version_policy where version_id = $2`, [id, latest]);
      await this.log(tx, { who: who.by, action: 'version.new', version: id, subject: id, before: { from: latest }, reason: who.reason, undoes: who.undoes });
    });
  }

  /** A cost changed in New: a new row replaces the one New holds for the key and city (or joins it, for a new key or
   *  city). Latest and Old never change. */
  async setCost(version: string, r: { key: string; value: number; city?: string; unit?: string; from: string; source: string; label?: string }, who: Who) {
    const city = r.city ?? '*';
    await this.db.transaction(async (tx) => {
      const cur = (await tx.query<{ id: number; unit: string; value: number; label: string | null }>(
        `select c.id, c.unit, c.value, c.label from cost_rate c join version_cost v on v.rate_id = c.id where v.version_id = $1 and c.key = $2 and c.city = $3`, [version, r.key, city])).rows[0];
      // a new city's row is by the same unit as the key's other rows
      const unit = r.unit ?? cur?.unit ?? (await tx.query<{ unit: string }>(
        `select c.unit from cost_rate c join version_cost v on v.rate_id = c.id where v.version_id = $1 and c.key = $2 limit 1`, [version, r.key])).rows[0]?.unit;
      if (!unit) throw new Error(`${r.key} is new to ${version}: give its unit`);
      if (cur && unit !== cur.unit) throw new Error(`${r.key} is priced by the ${cur.unit}, not the ${unit}`);
      const id = await this.addCost(tx, { key: r.key, unit, city, value: r.value, from: r.from, source: r.source, label: r.label ?? cur?.label ?? undefined }, who.by, cur?.id ?? null);
      if (cur) await tx.query(`delete from version_cost where version_id = $1 and rate_id = $2`, [version, cur.id]);
      await tx.query(`insert into version_cost values ($1, $2)`, [version, id]);
      await this.log(tx, { who: who.by, action: 'cost.set', version, subject: `${r.key}${city === '*' ? '' : ` in ${city}`}`, before: cur ? { value: cur.value, row: cur.id } : null, after: { value: r.value, row: id }, evidence: who.evidence ?? r.source, reason: who.reason, undoes: who.undoes });
    });
  }

  /** Many costs into New as one change (an import's rates, 6 Nov 2026): each row as setCost writes it, in one
   *  transaction, logged once and undone as one. */
  async setCosts(version: string, rows: { key: string; value: number; city?: string; unit: string; from: string; source: string; label?: string }[], who: Who & { subject?: string }) {
    if (!rows.length) throw new Error('no costs to set');
    const seen = new Set<string>();
    for (const r of rows) {
      const k = `${r.key}|${r.city ?? '*'}`;
      if (seen.has(k)) throw new Error(`${r.key}${r.city && r.city !== '*' ? ` in ${r.city}` : ''} is in the rows twice`);
      seen.add(k);
      if (!(r.value >= 0)) throw new Error(`${r.key}: a cost is a number, 0 or more`);
    }
    return this.db.transaction(async (tx) => {
      const done: { key: string; city: string; row: number; before: number | null; value: number; was: number | null }[] = [];
      for (const r of rows) {
        const city = r.city ?? '*';
        const cur = (await tx.query<{ id: number; unit: string; value: number; label: string | null }>(
          `select c.id, c.unit, c.value, c.label from cost_rate c join version_cost v on v.rate_id = c.id where v.version_id = $1 and c.key = $2 and c.city = $3`, [version, r.key, city])).rows[0];
        if (cur && r.unit !== cur.unit) throw new Error(`${r.key} is priced by the ${cur.unit}, not the ${r.unit}`);
        if (cur && cur.value === r.value) continue;
        const id = await this.addCost(tx, { key: r.key, unit: r.unit, city, value: r.value, from: r.from, source: r.source, label: r.label ?? cur?.label ?? undefined }, who.by, cur?.id ?? null);
        if (cur) await tx.query(`delete from version_cost where version_id = $1 and rate_id = $2`, [version, cur.id]);
        await tx.query(`insert into version_cost values ($1, $2)`, [version, id]);
        done.push({ key: r.key, city, row: id, before: cur?.id ?? null, value: r.value, was: cur?.value ?? null });
      }
      if (done.length) await this.log(tx, { who: who.by, action: 'cost.bulk', version, subject: who.subject ?? `${done.length} costs`, before: { rows: done.filter((d) => d.before).length },
        after: { rows: done }, evidence: who.evidence ?? rows[0].source, reason: who.reason, undoes: who.undoes });
      return { set: done.length, same: rows.length - done.length };
    });
  }

  /** Many costs pointed back at once (the undo of a bulk set): each to its row, or out of the version. */
  async pointCosts(version: string, rows: { key: string; city: string; row: number | null }[], who: Who & { subject?: string }) {
    await this.db.transaction(async (tx) => {
      for (const r of rows) {
        const cur = (await tx.query<{ id: number }>(`select c.id from cost_rate c join version_cost v on v.rate_id = c.id where v.version_id = $1 and c.key = $2 and c.city = $3`, [version, r.key, r.city])).rows[0];
        if (cur) await tx.query(`delete from version_cost where version_id = $1 and rate_id = $2`, [version, cur.id]);
        if (r.row != null) await tx.query(`insert into version_cost values ($1, $2)`, [version, r.row]);
      }
      await this.log(tx, { who: who.by, action: 'cost.bulk', version, subject: who.subject ?? `${rows.length} costs put back`, before: null, after: { rows: rows.map((r) => ({ ...r, pointed: true })) }, reason: who.reason, undoes: who.undoes });
    });
  }

  /** A cost taken out of New (a master no longer bought): the row stays, New stops holding it. The check then stops the
   *  publish if a live item needed it; nothing is filled in from elsewhere. */
  async removeCost(version: string, key: string, city: string, who: Who) {
    await this.db.transaction(async (tx) => {
      const cur = (await tx.query<{ id: number; value: number }>(
        `select c.id, c.value from cost_rate c join version_cost v on v.rate_id = c.id where v.version_id = $1 and c.key = $2 and c.city = $3`, [version, key, city])).rows[0];
      if (!cur) throw new Error(`${version} holds no ${key}${city === '*' ? '' : ` in ${city}`}`);
      await tx.query(`delete from version_cost where version_id = $1 and rate_id = $2`, [version, cur.id]);
      await this.log(tx, { who: who.by, action: 'cost.remove', version, subject: `${key}${city === '*' ? '' : ` in ${city}`}`, before: { value: cur.value, row: cur.id }, after: null, reason: who.reason, undoes: who.undoes });
    });
  }

  /** The cities New prices in ('*' is all-India). */
  async setCities(version: string, cities: string[], who: Who) {
    const rec = await this.record(version);
    if (rec.state !== 'new') throw new Error(`${version} is ${rec.state}: only New changes`);
    await this.db.transaction(async (tx) => {
      await tx.query(`update price_version set cities = $2::jsonb where id = $1`, [version, JSON.stringify(cities)]);
      await this.log(tx, { who: who.by, action: 'version.cities', version, subject: version, before: rec.cities, after: cities, reason: who.reason, undoes: who.undoes });
    });
  }

  /** A policy row changed in New (a class's band, a channel or brand layer, the offer): a new row replaces the old. */
  async setPolicy(version: string, layer: Layer, key: string, value: unknown, who: Who & { source: string }) {
    await this.db.transaction(async (tx) => {
      const cur = (await tx.query<{ id: number; value: unknown }>(
        `select p.id, p.value from policy_row p join version_policy v on v.row_id = p.id where v.version_id = $1 and p.layer = $2 and p.key = $3`, [version, layer, key])).rows[0];
      const id = await this.addPolicy(tx, layer, key, value, who.source, who.by, cur?.id ?? null);
      if (cur) await tx.query(`delete from version_policy where version_id = $1 and row_id = $2`, [version, cur.id]);
      await tx.query(`insert into version_policy values ($1, $2)`, [version, id]);
      await this.log(tx, { who: who.by, action: layer === 'rule' ? 'rule.set' : layer === 'offer' ? 'offer.set' : 'policy.set', version, subject: `${layer} ${key}`,
        before: cur ? { value: cur.value, row: cur.id, layer, key } : { value: null, row: null, layer, key }, after: { value, row: id, layer, key },
        evidence: who.evidence ?? who.source, reason: who.reason, undoes: who.undoes });
    });
  }

  /** A policy row taken out of New (a price list no longer wanted): its row stays, New stops holding it. */
  async removePolicy(version: string, layer: Layer, key: string, who: Who & { source: string }) {
    const rec = await this.record(version);
    if (rec.state !== 'new') throw new Error(`${version} is ${rec.state}: only New changes`);
    await this.db.transaction(async (tx) => {
      const cur = (await tx.query<{ id: number; value: unknown }>(
        `select p.id, p.value from policy_row p join version_policy v on v.row_id = p.id where v.version_id = $1 and p.layer = $2 and p.key = $3`, [version, layer, key])).rows[0];
      if (!cur) throw new Error(`${version} holds no ${layer} ${key}`);
      await tx.query(`delete from version_policy where version_id = $1 and row_id = $2`, [version, cur.id]);
      await this.log(tx, { who: who.by, action: 'policy.remove', version, subject: `${layer} ${key}`, before: { value: cur.value, row: cur.id, layer, key }, after: { value: null, row: null, layer, key }, evidence: who.evidence ?? who.source, reason: who.reason, undoes: who.undoes });
    });
  }

  /** Many policy rows of one layer set in New as one change (Nucleus's markups and rules, N9): a row whose value is the
   *  same is left; with `replace`, the layer's rows not given are taken out of New. */
  async setPolicies(version: string, layer: Layer, rows: { key: string; value: unknown; source: string }[], who: Who & { subject?: string; replace?: boolean }) {
    const rec = await this.record(version);
    if (rec.state !== 'new') throw new Error(`${version} is ${rec.state}: only New changes`);
    const seen = new Set<string>();
    for (const r of rows) { if (seen.has(r.key)) throw new Error(`${layer} ${r.key} is in the rows twice`); seen.add(r.key); }
    return this.db.transaction(async (tx) => {
      const held = new Map((await tx.query<{ id: number; key: string; value: unknown }>(
        `select p.id, p.key, p.value from policy_row p join version_policy v on v.row_id = p.id where v.version_id = $1 and p.layer = $2`, [version, layer])).rows.map((r) => [r.key, r]));
      const done: { key: string; row: number | null; before: number | null }[] = [];
      for (const r of rows) {
        const cur = held.get(r.key);
        if (cur && canonical(cur.value) === canonical(r.value)) continue;
        const id = await this.addPolicy(tx, layer, r.key, r.value, r.source, who.by, cur?.id ?? null);
        if (cur) await tx.query(`delete from version_policy where version_id = $1 and row_id = $2`, [version, cur.id]);
        await tx.query(`insert into version_policy values ($1, $2)`, [version, id]);
        done.push({ key: r.key, row: id, before: cur?.id ?? null });
      }
      if (who.replace) for (const [key, cur] of held) if (!seen.has(key)) {
        await tx.query(`delete from version_policy where version_id = $1 and row_id = $2`, [version, cur.id]);
        done.push({ key, row: null, before: cur.id });
      }
      if (done.length) await this.log(tx, { who: who.by, action: 'policy.bulk', version, subject: who.subject ?? `${done.length} ${layer} rows`, before: { rows: done.filter((d) => d.before).length },
        after: { layer, rows: done }, evidence: who.evidence ?? rows[0]?.source, reason: who.reason, undoes: who.undoes });
      return { set: done.filter((d) => d.row != null).length, removed: done.filter((d) => d.row == null).length, same: rows.length - done.filter((d) => d.row != null).length };
    });
  }
  /** Many policy rows of one layer pointed back at once (the undo of a bulk set): each to its row, or out of New. */
  async pointPolicies(version: string, layer: Layer, rows: { key: string; row: number | null }[], who: Who & { subject?: string }) {
    await this.db.transaction(async (tx) => {
      const held = new Map((await tx.query<{ id: number; key: string }>(
        `select p.id, p.key from policy_row p join version_policy v on v.row_id = p.id where v.version_id = $1 and p.layer = $2`, [version, layer])).rows.map((r) => [r.key, r.id]));
      for (const r of rows) {
        const cur = held.get(r.key);
        if (cur != null) await tx.query(`delete from version_policy where version_id = $1 and row_id = $2`, [version, cur]);
        if (r.row != null) await tx.query(`insert into version_policy values ($1, $2)`, [version, r.row]);
      }
      await this.log(tx, { who: who.by, action: 'policy.bulk', version, subject: who.subject ?? `${rows.length} ${layer} rows put back`, before: null, after: { layer, rows: rows.map((r) => ({ ...r, pointed: true })) }, reason: who.reason, undoes: who.undoes });
    });
  }

  /** Put an existing cost row back in New for its key and city (or take the key out, with null): an undo, which never
   *  writes a row of its own, so the row that was there before is the row there again. */
  async pointCost(version: string, key: string, city: string, rowId: number | null, who: Who) {
    await this.db.transaction(async (tx) => {
      const cur = (await tx.query<{ id: number; value: number }>(
        `select c.id, c.value from cost_rate c join version_cost v on v.rate_id = c.id where v.version_id = $1 and c.key = $2 and c.city = $3`, [version, key, city])).rows[0];
      const next = rowId == null ? null : (await tx.query<{ id: number; key: string; city: string; value: number }>(`select id, key, city, value from cost_rate where id = $1`, [rowId])).rows[0];
      if (next && (next.key !== key || next.city !== city)) throw new Error(`row ${rowId} is ${next.key} in ${next.city}, not ${key}`);
      if (cur) await tx.query(`delete from version_cost where version_id = $1 and rate_id = $2`, [version, cur.id]);
      if (next) await tx.query(`insert into version_cost values ($1, $2)`, [version, next.id]);
      await this.log(tx, { who: who.by, action: next ? 'cost.set' : 'cost.remove', version, subject: `${key}${city === '*' ? '' : ` in ${city}`}`,
        before: cur ? { value: cur.value, row: cur.id } : null, after: next ? { value: next.value, row: next.id } : null, reason: who.reason, undoes: who.undoes });
    });
  }
  /** The same for a policy row (a class, a layer, the order's terms, a rule's tier). */
  async pointPolicy(version: string, layer: Layer, key: string, rowId: number | null, who: Who) {
    await this.db.transaction(async (tx) => {
      const cur = (await tx.query<{ id: number; value: unknown }>(
        `select p.id, p.value from policy_row p join version_policy v on v.row_id = p.id where v.version_id = $1 and p.layer = $2 and p.key = $3`, [version, layer, key])).rows[0];
      const next = rowId == null ? null : (await tx.query<{ id: number; layer: string; key: string; value: unknown }>(`select id, layer, key, value from policy_row where id = $1`, [rowId])).rows[0];
      if (next && (next.layer !== layer || next.key !== key)) throw new Error(`row ${rowId} is ${next.layer} ${next.key}, not ${layer} ${key}`);
      if (cur) await tx.query(`delete from version_policy where version_id = $1 and row_id = $2`, [version, cur.id]);
      if (next) await tx.query(`insert into version_policy values ($1, $2)`, [version, next.id]);
      await this.log(tx, { who: who.by, action: layer === 'rule' ? 'rule.set' : layer === 'offer' ? 'offer.set' : 'policy.set', version, subject: `${layer} ${key}`,
        before: { value: cur?.value ?? null, row: cur?.id ?? null, layer, key }, after: { value: next?.value ?? null, row: next?.id ?? null, layer, key }, reason: who.reason, undoes: who.undoes });
    });
  }

  /** The next free id for a New made on a screen: pv-<date>-<n>. */
  async nextNewId(): Promise<string> {
    const day = this.now().slice(0, 10);
    const ids = new Set((await this.versions()).map((v) => v.id));
    let n = 1;
    while (ids.has(`pv-${day}-${n}`)) n++;
    return `pv-${day}-${n}`;
  }

  /** Drop New: its rows stay (rows are never removed), the version goes. */
  async dropNew(id: string, who: Who) {
    const rec = await this.record(id);
    if (rec.state !== 'new') throw new Error(`${id} is ${rec.state}: only New can be dropped`);
    await this.db.transaction(async (tx) => {
      // what it held, so the drop can be undone: the same rows, under the same id
      const rates = (await tx.query<{ rate_id: number }>(`select rate_id from version_cost where version_id = $1 order by rate_id`, [id])).rows.map((r) => r.rate_id);
      const policy = (await tx.query<{ row_id: number }>(`select row_id from version_policy where version_id = $1 order by row_id`, [id])).rows.map((r) => r.row_id);
      await tx.query(`delete from version_cost where version_id = $1`, [id]);
      await tx.query(`delete from version_policy where version_id = $1`, [id]);
      await tx.query(`delete from version_check where version_id = $1`, [id]);
      await tx.query(`delete from price_version where id = $1`, [id]);
      await this.log(tx, { who: who.by, action: 'version.drop', version: null, subject: id, before: { parent: rec.parent, cities: rec.cities, reason: rec.reason, made_by: rec.made_by, rates, policy }, reason: who.reason, undoes: who.undoes });
    });
  }

  // --- items
  async putItem(it: { sku_id: string; version_id: string; code: string; name: string; category_code: string; version: VersionFull }, source: string) {
    await this.db.query(
      `insert into item (sku_id, version_id, code, name, category_code, data, hash, source, at) values ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9) on conflict do nothing`,
      [it.sku_id, it.version_id, it.code, it.name, it.category_code, JSON.stringify(it.version), sha256(it.version), source, this.now()]);
  }
  /** How far a table kept in memory has moved (its store_rev count): one read says whether what is held is still so. */
  async rev(name: 'item' | 'publication' | 'version_cost' | 'version_policy'): Promise<number> {
    return Number((await this.db.query<{ n: number }>(`select n from store_rev where name = $1`, [name])).rows[0]?.n ?? 0);
  }
  /** Every item version. An item row is written once and never changed (an insert, never an update or a delete), so
   *  they are kept in memory and only rows newer than the last read are read again: a catalogue is not every version of
   *  every item parsed on every request (7 Nov 2026: that was 0.6 s a configure). Each caller gets its own map. */
  async items(): Promise<Map<string, StoredItem>> { return new Map(await this.itemsHeld()); }
  private itemsRead: { rev: number; n: number; at: string | null; map: Map<string, StoredItem> } | null = null;
  /** The items held in memory, not a copy: for what only reads them (the catalogue). */
  async itemsHeld(): Promise<ReadonlyMap<string, StoredItem>> {
    type Row = { sku_id: string; version_id: string; code: string; name: string; category_code: string; data: VersionFull; hash: string };
    const asItem = (x: Row): StoredItem => ({ sku_id: x.sku_id, version_id: x.version_id, code: x.code, name: x.name, category_code: x.category_code, version: x.data, hash: x.hash });
    const rev = await this.rev('item');
    if (this.itemsRead && this.itemsRead.rev === rev) return this.itemsRead.map;
    const head = (await this.db.query<{ n: number; at: string | null }>(`select count(*)::int as n, max(at) as at from item`)).rows[0];
    let read = this.itemsRead;
    if (!read || head.n < read.n) read = { rev, n: 0, at: null, map: new Map() };
    let map = read.map;
    if (head.n !== read.n) {
      // a new map, not the one handed out before: a caller holding it keeps what it read
      map = new Map(read.map);
      const r = await this.db.query<Row>(read.at == null ? `select * from item` : `select * from item where at >= $1`, read.at == null ? [] : [read.at]);
      for (const x of r.rows) if (!map.has(`${x.sku_id}|${x.version_id}`)) map.set(`${x.sku_id}|${x.version_id}`, asItem(x));
      // what was read must be all there is; else (a row older than the last read), every row again
      if (map.size !== head.n) map = new Map((await this.db.query<Row>(`select * from item`)).rows.map((x) => [`${x.sku_id}|${x.version_id}`, asItem(x)]));
    }
    this.itemsRead = { rev, n: head.n, at: head.at, map };
    return map;
  }
  /** The live items: each SKU's published version, by code. Kept until a publication changes. */
  private liveRead: { rev: number; rows: { sku_id: string; version_id: string; code: string; price_version: string }[] } | null = null;
  async live(): Promise<{ sku_id: string; version_id: string; code: string; price_version: string }[]> {
    const rev = await this.rev('publication');
    if (!this.liveRead || this.liveRead.rev !== rev)
      this.liveRead = { rev, rows: (await this.db.query<{ sku_id: string; version_id: string; code: string; price_version: string }>(`select sku_id, version_id, code, price_version from publication order by code`)).rows };
    return [...this.liveRead.rows];
  }
  /** What the catalogue is made from, kept while neither the items nor what is live changes: the live items in code order. */
  private heldCatalogue: { items: ReadonlyMap<string, StoredItem>; pub: number; live: StoredItem[]; at: Map<string, number> } | null = null;
  async liveItems(): Promise<{ items: ReadonlyMap<string, StoredItem>; live: StoredItem[]; at: Map<string, number> }> {
    const items = await this.itemsHeld(), pub = await this.rev('publication');
    const h = this.heldCatalogue;
    if (h && h.items === items && h.pub === pub) return h;
    const pubs = await this.live();
    const live = pubs.map((p) => items.get(`${p.sku_id}|${p.version_id}`)!).filter(Boolean).sort((a, b) => a.code.localeCompare(b.code));
    this.heldCatalogue = { items, pub, live, at: new Map(live.map((x, i) => [x.sku_id, i])) };
    return this.heldCatalogue;
  }
  /** An item version goes live from Latest: a publication row, not a new price version. */
  async publishItem(sku_id: string, version_id: string, who: Who) {
    const latest = await this.latestId();
    if (!latest) throw new Error('no Latest to publish into');
    await this.db.transaction(async (tx) => {
      const it = (await tx.query<{ code: string }>(`select code from item where sku_id = $1 and version_id = $2`, [sku_id, version_id])).rows[0];
      if (!it) throw new Error(`no item ${sku_id} version ${version_id}`);
      const before = (await tx.query<{ version_id: string }>(`select version_id from publication where sku_id = $1`, [sku_id])).rows[0];
      await tx.query(`insert into publication (sku_id, version_id, code, price_version, at, by) values ($1,$2,$3,$4,$5,$6)
        on conflict (sku_id) do update set version_id = excluded.version_id, price_version = excluded.price_version, at = excluded.at, by = excluded.by`,
        [sku_id, version_id, it.code, latest, this.now(), who.by]);
      await this.log(tx, { who: who.by, action: 'item.publish', version: latest, subject: it.code, before: before ?? null, after: { version_id }, reason: who.reason });
    });
  }
  /** Many at once (an import): one log line. */
  async publishItems(xs: { sku_id: string; version_id: string; code: string }[], version: string, who: Who) {
    await this.db.transaction(async (tx) => {
      for (const x of xs) await tx.query(`insert into publication (sku_id, version_id, code, price_version, at, by) values ($1,$2,$3,$4,$5,$6) on conflict (sku_id) do nothing`, [x.sku_id, x.version_id, x.code, version, this.now(), who.by]);
      await this.log(tx, { who: who.by, action: 'item.publish', version, subject: `${xs.length} items`, reason: who.reason, evidence: who.evidence });
    });
  }
}
