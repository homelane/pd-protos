// The ERP mapping of each item (docs/v2-architecture.md, "The data model": erp_mapping; the ERP mapper agent): the SAP
// fields a new item needs before it can be bought or made. Code fills what follows from the item itself (made here or
// bought; its unit; GST from the policy; an HSN code only from the table people keep by category); the ERP mapper agent
// proposes the rest from its sources, with evidence; a person approves. A field nothing gives stays empty, said so.
import type { Store, Who } from './store.ts';
import { notAgent } from './agents.ts';
import { catalogue } from './check.ts';
import { configure } from '@v2/engine';

export interface ErpField { value: string | number | null; basis: string; source?: string; quote?: string; assumed?: boolean }
export type ErpFields = Record<'material_type' | 'procurement' | 'uom' | 'gst_pct' | 'hsn' | 'sourcing' | 'valuation_class', ErpField>;
export interface ErpMapping { id: number; sku_id: string; version_id: string; code: string; fields: ErpFields; state: 'proposed' | 'approved' | 'replaced'; made_by: string; made_at: string; approved_by: string | null; approved_at: string | null; run_id: number | null }


/** The HSN codes people keep, by category prefix (longest wins): none until someone sets them. */
export async function hsnTable(store: Store): Promise<Record<string, { hsn: string; source: string }>> { return (await store.get('erp_hsn')) ?? {}; }

/** What code alone says of an item's SAP fields. */
export async function erpFromItem(store: Store, sku_id: string, version_id: string): Promise<{ code: string; fields: ErpFields }> {
  const it = (await store.items()).get(`${sku_id}|${version_id}`);
  if (!it) throw new Error(`no item ${sku_id} version ${version_id}`);
  const latest = (await store.latestId())!;
  const v = await store.version(latest);
  const cat = await catalogue(store, { live: [it] });
  const c = await configure(it, {}, cat.ctx(v));
  const made = c.basis === 'made' || c.basis === 'parts' || c.basis === 'recipe';
  const hsn = await hsnTable(store);
  const key = Object.keys(hsn).filter((k) => it.category_code.startsWith(k)).sort((a, b) => b.length - a.length)[0];
  const none = (why: string): ErpField => ({ value: null, basis: why });
  return {
    code: it.code,
    fields: {
      material_type: { value: made ? 'FERT' : 'HAWA', basis: made ? 'made in HomeLane\'s factory from its cut list: a finished product' : 'bought and resold: trading goods' },
      procurement: { value: made ? 'E' : 'F', basis: made ? 'in-house production' : 'external procurement' },
      uom: { value: 'EA', basis: 'priced and sold by the piece' },
      gst_pct: { value: v.policy.gst_pct, basis: `the price version's GST (${latest})` },
      hsn: key ? { value: hsn[key].hsn, basis: `the HSN table for ${key}`, source: hsn[key].source } : none(`no HSN code kept for ${it.category_code}: the ERP mapper proposes one, a person approves`),
      sourcing: made ? { value: 'HomeLane factory', basis: 'made in-house' } : none('the supplier is not in the item: the ERP mapper proposes it from its source'),
      valuation_class: { value: made ? 'finished goods' : 'trading goods', basis: made ? 'made here' : 'bought in' },
    },
  };
}

export async function erpMappings(store: Store, o: { sku_id?: string; state?: string } = {}): Promise<ErpMapping[]> {
  const w: string[] = [], a: unknown[] = [];
  if (o.sku_id) { a.push(o.sku_id); w.push(`sku_id = $${a.length}`); }
  if (o.state) { a.push(o.state); w.push(`state = $${a.length}`); }
  return (await store.db.query<ErpMapping>(`select * from erp_mapping ${w.length ? `where ${w.join(' and ')}` : ''} order by id desc limit 500`, a)).rows;
}

/** A mapping proposed: code's fields, with what an agent or a person adds over them (each with its evidence). */
export async function proposeErp(store: Store, sku_id: string, version_id: string, add: Partial<ErpFields>, who: Who & { run?: number }) {
  const base = await erpFromItem(store, sku_id, version_id);
  const fields = { ...base.fields } as ErpFields;
  for (const [k, f] of Object.entries(add)) {
    if (!(k in fields)) throw new Error(`no SAP field ${k}: ${Object.keys(fields).join(', ')}`);
    if (!f?.basis && !f?.source) throw new Error(`${k}: say where it comes from`);
    fields[k as keyof ErpFields] = { ...f!, value: f!.value ?? null } as ErpField;
  }
  return store.db.transaction(async (tx) => {
    await tx.query(`update erp_mapping set state = 'replaced' where sku_id = $1 and version_id = $2 and state = 'proposed'`, [sku_id, version_id]);
    const r = await tx.query<{ id: number }>(`insert into erp_mapping (sku_id, version_id, code, fields, state, made_by, made_at, run_id) values ($1,$2,$3,$4::jsonb,'proposed',$5,$6,$7) returning id`,
      [sku_id, version_id, base.code, JSON.stringify(fields), who.by, store.now(), who.run ?? null]);
    await store.log(tx, { who: who.by, action: 'erp.propose', subject: base.code, after: { mapping: r.rows[0].id, empty: Object.entries(fields).filter(([, f]) => f.value == null).map(([k]) => k) }, reason: who.reason });
    return r.rows[0].id;
  });
}

export async function approveErp(store: Store, id: number, who: Who) {
  notAgent(who, 'approve an ERP mapping');
  const m = (await store.db.query<ErpMapping>(`select * from erp_mapping where id = $1`, [id])).rows[0];
  if (!m) throw new Error(`no ERP mapping ${id}`);
  if (m.state !== 'proposed') throw new Error(`mapping ${id} is ${m.state}`);
  const empty = Object.entries(m.fields).filter(([, f]) => f.value == null).map(([k]) => k);
  if (empty.length) throw new Error(`${empty.join(', ')} ${empty.length > 1 ? 'are' : 'is'} empty: an item goes to SAP whole`);
  await store.db.transaction(async (tx) => {
    await tx.query(`update erp_mapping set state = 'replaced' where sku_id = $1 and state = 'approved'`, [m.sku_id]);
    await tx.query(`update erp_mapping set state = 'approved', approved_by = $2, approved_at = $3 where id = $1`, [id, who.by, store.now()]);
    await store.log(tx, { who: who.by, action: 'erp.approve', subject: m.code, after: { mapping: id } });
  });
}
