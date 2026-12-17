// Policy: how a cost becomes a price. Each class's discount band and margins (its markup is worked out so the floor
// holds at the deepest discount), a layer for each channel and brand, the order's offer and design fee, GST and
// rounding. Like a cost, a change goes into New and reaches prices only when New is published.
import { useState, type ReactNode } from 'react';
import { get, post, type Overview, type VersionRecord } from '../api';
import { brief, Chip, ErrorLine, Field, inr, PageHead, useAct, useData, useMe, VersionTag } from '../ui';

type Cls = { discount?: { min: number; max: number }; margin?: { floor: number; target: number; ceiling: number }; markup?: number; decided?: string };
interface PriceList { name: string; city?: string; brand?: string; from?: string; all?: number; categories?: Record<string, number>; items?: Record<string, number>; decided?: string }
interface Policy { gst_pct: number; round_to: number; classes: Record<string, Cls>; channels: Record<string, number>; brands?: Record<string, number>; order?: { offer?: { min_order: number; below: number; decided?: string }; design_fee?: { pct?: number; cap?: number; on?: string; discount?: number; decided?: string } }; lists?: Record<string, PriceList>; hds?: Record<string, Hds> }
/** an HDS line (8 Nov 2026): what it earned over the period, as fractions; amounts in ₹ crore */
interface Hds { mrp_cr: number; disc: number; ov_cr: number; cost_cr: number; margin_mrp: number; margin_ov: number; kind: 'total' | 'category' | 'line'; period?: string; source?: string }
const P = (x: number | undefined) => (x == null ? '' : String(+(x * 100).toFixed(2)));
const F = (s: string) => Number(s) / 100;
const today = () => new Date().toISOString().slice(0, 10);

/** A row's editor: its fields, a source, and Put in New. */
function Edit({ fields, onSave, onDone }: { fields: { k: string; label: string; v: string; hint?: string }[]; onSave: (v: Record<string, string>, source: string) => Promise<unknown>; onDone: () => void }) {
  const { act, busy } = useAct();
  const [v, setV] = useState(Object.fromEntries(fields.map((f) => [f.k, f.v])));
  const [source, setSource] = useState('');
  return (
    <form className="row gap wrap editbox" onSubmit={(e) => { e.preventDefault(); act(() => onSave(v, source), 'Put in New').then((r) => r && onDone()); }}>
      {fields.map((f) => <Field key={f.k} label={f.label} hint={f.hint}><input type="number" step="any" value={v[f.k]} onChange={(e) => setV({ ...v, [f.k]: e.target.value })} data-testid={`policy-${f.k}`} /></Field>)}
      <Field label="Source"><input value={source} onChange={(e) => setSource(e.target.value)} placeholder="who decided, from what" data-testid="policy-source" /></Field>
      <button type="submit" className="primary" disabled={busy || !source.trim()} data-testid="policy-save">Put in New</button>
      <button type="button" className="ghost" onClick={onDone}>Cancel</button>
    </form>
  );
}

// 'decor.wallpapers 1.2, decor 1.1' <-> { 'decor.wallpapers': 1.2, decor: 1.1 }
const pairs = (x?: Record<string, number>) => Object.entries(x ?? {}).map(([k, v]) => `${k} ${v}`).join(', ');
const unpair = (s: string) => Object.fromEntries(s.split(',').map((x) => x.trim()).filter(Boolean).map((x) => { const m = x.match(/^(\S+)\s+([\d.]+)$/); if (!m) throw new Error(`"${x}": a code and its multiplier, as decor.wallpapers 1.2`); return [m[1], Number(m[2])]; }));

/** A price list's editor: what it is for, its multipliers, a source; or take it out. */
function ListEdit({ id, l, onSave, onRemove, onDone }: { id?: string; l?: PriceList; onSave: (id: string, l: PriceList, source: string) => Promise<unknown>; onRemove?: (source: string) => Promise<unknown>; onDone: () => void }) {
  const { act, busy } = useAct();
  const [v, setV] = useState({ id: id ?? '', name: l?.name ?? '', city: l?.city ?? '', brand: l?.brand ?? '', from: l?.from ?? '', all: l?.all != null ? String(l.all) : '', cats: pairs(l?.categories), items: pairs(l?.items) });
  const [source, setSource] = useState('');
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });
  const value = (): PriceList => ({ name: v.name.trim(), ...(v.city.trim() ? { city: v.city.trim() } : {}), ...(v.brand.trim() ? { brand: v.brand.trim() } : {}), ...(v.from ? { from: v.from } : {}),
    ...(v.all ? { all: Number(v.all) } : {}), ...(v.cats.trim() ? { categories: unpair(v.cats) } : {}), ...(v.items.trim() ? { items: unpair(v.items) } : {}) });
  return (
    <form className="row gap wrap editbox" onSubmit={(e) => { e.preventDefault(); act(() => onSave(v.id.trim(), value(), source), 'Put in New').then((r) => r && onDone()); }}>
      {!id && <Field label="Id" hint="hyderabad, designcafe-blr"><input value={v.id} onChange={set('id')} data-testid="list-id" /></Field>}
      <Field label="Name"><input value={v.name} onChange={set('name')} data-testid="list-name" /></Field>
      <Field label="City" hint="none: every city"><input value={v.city} onChange={set('city')} data-testid="list-city" /></Field>
      <Field label="Brand" hint="none: every brand"><input value={v.brand} onChange={set('brand')} data-testid="list-brand" /></Field>
      <Field label="From" hint="none: always"><input type="date" value={v.from} onChange={set('from')} /></Field>
      <Field label="Everything ×" hint="1.05: 5% over the base"><input type="number" step="any" value={v.all} onChange={set('all')} data-testid="list-all" /></Field>
      <Field label="Categories ×" hint="decor.wallpapers 1.2, decor 1.1"><input value={v.cats} onChange={set('cats')} data-testid="list-cats" /></Field>
      <Field label="SKUs ×" hint="B2S 1.02"><input value={v.items} onChange={set('items')} data-testid="list-items" /></Field>
      <Field label="Source"><input value={source} onChange={(e) => setSource(e.target.value)} placeholder="who decided, from what" data-testid="list-source" /></Field>
      <button type="submit" className="primary" disabled={busy || !source.trim() || !v.name.trim() || !v.id.trim()} data-testid="list-save">Put in New</button>
      {onRemove && <button type="button" className="secondary" disabled={busy || !source.trim()} onClick={() => act(() => onRemove(source), 'Taken out in New').then((r) => r && onDone())}>Take it out</button>}
      <button type="button" className="ghost" onClick={onDone}>Cancel</button>
    </form>
  );
}

function Line({ label, value, was, children, open, onOpen, id }: { label: ReactNode; value: ReactNode; was?: ReactNode; children?: ReactNode; open: boolean; onOpen: () => void; id: string }) {
  const { can } = useMe();
  return (
    <div className={`pline ${was != null ? 'moved' : ''}`} data-policy={id}>
      <div className="pline-label">{label}</div>
      <div className="pline-value">{value}{was != null && <span className="was">Latest: {was}</span>}</div>
      {can('prices.edit') ? <button className="secondary sm" onClick={onOpen} data-testid={`change-${id}`}>{open ? 'Close' : 'Change'}</button> : <span />}
      {open && can('prices.edit') && <div className="pline-edit">{children}</div>}
    </div>
  );
}

export default function PolicyPage({ overview }: { overview: Overview | null }) {
  const open = overview?.new?.id, latest = overview?.latest?.id;
  const v = open ?? latest;
  const { data, error } = useData(() => (v ? get<{ version: VersionRecord; policy: Policy; latest: Policy | null }>('/policy', { version: v }) : Promise.resolve(null)), [v]);
  const [editing, setEditing] = useState<string | null>(null);
  const { me } = useMe();
  if (!data) return <><PageHead title="Policy" /><ErrorLine error={error} /></>;
  const p = data.policy, l = data.latest;
  const differ = (a: unknown, b: unknown) => l != null && JSON.stringify(a) !== JSON.stringify(b);
  const save = (layer: string, key: string, value: unknown, source: string) => post('/policy', { layer, key, value, source, reason: `${layer} ${key} changed on Policy` });
  const toggle = (id: string) => setEditing(editing === id ? null : id);
  const decided = () => `${me?.name ?? ''}, ${today()}`;
  return (
    <>
      <PageHead title="Policy" line="How a cost becomes a price. Each class's markup is worked out from its margins and its deepest discount, so the floor margin holds whatever the discount. A change goes into New." />
      <div className="row gap meta"><VersionTag id={data.version.id} state={data.version.state} />{data.version.state === 'latest' && <span className="muted">A change opens New from Latest.</span>}</div>
      <section className="block">
        <h3>Classes</h3>
        {Object.entries(p.classes).map(([k, c]) => (
          <Line key={k} id={`class-${k}`} label={<><b>{k}</b>{c.decided && <div className="muted small">{c.decided}</div>}</>} open={editing === `class-${k}`} onOpen={() => toggle(`class-${k}`)}
            value={'markup' in c && c.markup != null ? `markup ${c.markup}` : <span className="nums"><span>discount <b>{P(c.discount?.min)} to {P(c.discount?.max)}%</b></span><span>margin floor <b>{P(c.margin?.floor)}%</b></span><span>target <b>{P(c.margin?.target)}%</b></span><span>ceiling <b>{P(c.margin?.ceiling)}%</b></span></span>}
            was={differ(c, l?.classes[k]) ? brief(l?.classes[k]) : undefined}>
            <Edit fields={[
              { k: 'dmin', label: 'Least discount %', v: P(c.discount?.min) }, { k: 'dmax', label: 'Deepest discount %', v: P(c.discount?.max), hint: 'the floor holds here' },
              { k: 'floor', label: 'Floor margin %', v: P(c.margin?.floor) }, { k: 'target', label: 'Target %', v: P(c.margin?.target) }, { k: 'ceiling', label: 'Ceiling %', v: P(c.margin?.ceiling) },
            ]} onDone={() => setEditing(null)} onSave={(x, s) => save('class', k, { discount: { min: F(x.dmin), max: F(x.dmax) }, margin: { floor: F(x.floor), target: F(x.target), ceiling: F(x.ceiling) }, decided: decided() }, s)} />
          </Line>
        ))}
      </section>
      <section className="block">
        <h3>Layers <span className="muted small">a multiplier on the class markup</span></h3>
        {Object.entries(p.channels).map(([k, x]) => (
          <Line key={k} id={`channel-${k}`} label={<>Channel <b>{k}</b></>} value={<b>× {x}</b>} was={differ(x, l?.channels[k]) ? `× ${l?.channels[k]}` : undefined} open={editing === `channel-${k}`} onOpen={() => toggle(`channel-${k}`)}>
            <Edit fields={[{ k: 'x', label: 'Multiplier', v: String(x) }]} onDone={() => setEditing(null)} onSave={(v2, s) => save('channel', k, Number(v2.x), s)} />
          </Line>
        ))}
        {Object.entries(p.brands ?? {}).map(([k, x]) => (
          <Line key={k} id={`brand-${k}`} label={<>Brand <b>{k}</b></>} value={<b>× {x}</b>} was={differ(x, l?.brands?.[k]) ? `× ${l?.brands?.[k]}` : undefined} open={editing === `brand-${k}`} onOpen={() => toggle(`brand-${k}`)}>
            <Edit fields={[{ k: 'x', label: 'Multiplier', v: String(x) }]} onDone={() => setEditing(null)} onSave={(v2, s) => save('brand', k, Number(v2.x), s)} />
          </Line>
        ))}
      </section>
      <section className="block">
        <h3>Price lists <span className="muted small">every other price as a multiplier on this one: for a city, a brand or both, by category or SKU</span></h3>
        {Object.entries(p.lists ?? {}).map(([k, x]) => (
          <Line key={k} id={`list-${k}`} label={<><b>{x.name}</b><div className="muted small">{[x.city ?? 'every city', x.brand ?? 'every brand', x.from ? `from ${x.from}` : null, x.decided].filter(Boolean).join(' · ')}</div></>}
            value={<span className="nums"><span>everything <b>× {x.all ?? 1}</b></span>{x.categories && <span><b>{Object.keys(x.categories).length}</b> categories</span>}{x.items && <span><b>{Object.keys(x.items).length}</b> SKUs</span>}</span>}
            was={differ(x, l?.lists?.[k]) ? (l?.lists?.[k] ? brief(l.lists[k]) : 'none') : undefined} open={editing === `list-${k}`} onOpen={() => toggle(`list-${k}`)}>
            <ListEdit id={k} l={x} onDone={() => setEditing(null)} onSave={(_id, v2, s) => save('list', k, { ...v2, decided: decided() }, s)}
              onRemove={(s) => post('/policy', { layer: 'list', key: k, value: null, source: s, reason: `price list ${k} taken out on Policy` })} />
          </Line>
        ))}
        {!Object.keys(p.lists ?? {}).length && <p className="muted small">None yet: every price is this version's own (Bangalore's).</p>}
        <Line id="list-new" label={<b>A new list</b>} value={<span className="muted">a city or brand's prices as a multiplier on these</span>} open={editing === 'list-new'} onOpen={() => toggle('list-new')}>
          <ListEdit onDone={() => setEditing(null)} onSave={(id, v2, s) => save('list', id, { ...v2, decided: decided() }, s)} />
        </Line>
      </section>
      <section className="block">
        <h3>The order</h3>
        {p.order?.offer && (
          <Line id="order-offer" label={<><b>Offer</b>{p.order.offer.decided && <div className="muted small">{p.order.offer.decided}</div>}</>} open={editing === 'offer'} onOpen={() => toggle('offer')}
            value={<span className="nums"><span>full default discount from <b>{inr(p.order.offer.min_order)}</b></span><span>under it, <b>{P(p.order.offer.below)}%</b> of each band</span></span>}
            was={differ(p.order.offer, l?.order?.offer) ? brief(l?.order?.offer) : undefined}>
            <Edit fields={[{ k: 'min', label: 'Order of at least, ₹', v: String(p.order.offer.min_order) }, { k: 'below', label: 'Share of the band under it, %', v: P(p.order.offer.below) }]}
              onDone={() => setEditing(null)} onSave={(x, s) => save('order', 'offer', { min_order: Number(x.min), below: F(x.below), decided: decided() }, s)} />
          </Line>
        )}
        {p.order?.design_fee && (
          <Line id="order-fee" label={<><b>Design fee</b>{p.order.design_fee.decided && <div className="muted small">{p.order.design_fee.decided}</div>}</>} open={editing === 'fee'} onOpen={() => toggle('fee')}
            value={<span className="nums"><span><b>{P(p.order.design_fee.pct)}%</b> of the order's MRP</span><span>at most <b>{inr(p.order.design_fee.cap)}</b></span></span>}
            was={differ(p.order.design_fee, l?.order?.design_fee) ? brief(l?.order?.design_fee) : undefined}>
            <Edit fields={[{ k: 'pct', label: 'Share of the MRP, %', v: P(p.order.design_fee.pct) }, { k: 'cap', label: 'At most, ₹', v: String(p.order.design_fee.cap ?? '') }]}
              onDone={() => setEditing(null)} onSave={(x, s) => save('order', 'design_fee', { ...p.order!.design_fee, pct: F(x.pct), cap: Number(x.cap), decided: decided() }, s)} />
          </Line>
        )}
      </section>
      {p.hds && (
        <section className="block">
          <h3>HDS lines <span className="muted small">what each line earned over {Object.values(p.hds)[0]?.period ?? 'the period'}: a store item's or a service's assumed cost is its list price times its line's cost to MRP</span></h3>
          {Object.entries(p.hds).filter(([, x]) => x.kind !== 'total').map(([k, x]) => (
            <Line key={k} id={`hds-${k}`} label={<>{x.kind === 'category' ? <b>{k}</b> : k}</>} open={editing === `hds-${k}`} onOpen={() => toggle(`hds-${k}`)}
              value={<span className="nums"><span>discount <b>{P(x.disc)}%</b></span><span>margin on MRP <b>{P(x.margin_mrp)}%</b></span><span>on order value <b>{P(x.margin_ov)}%</b></span><span>cost to MRP <b>{P(+(1 - x.margin_mrp).toFixed(4))}%</b></span></span>}
              was={differ(x, l?.hds?.[k]) ? (l?.hds?.[k] ? `${P(l.hds[k].margin_mrp)}% on MRP` : 'none') : undefined}>
              <Edit fields={[{ k: 'disc', label: 'Discount %', v: P(x.disc) }, { k: 'mrp', label: 'Margin on MRP %', v: P(x.margin_mrp), hint: 'sets the cost to MRP' }, { k: 'ov', label: 'Margin on order value %', v: P(x.margin_ov) }]}
                onDone={() => setEditing(null)} onSave={(v2, s) => save('hds', k, { ...x, disc: F(v2.disc), margin_mrp: F(v2.mrp), margin_ov: F(v2.ov) }, s)} />
            </Line>
          ))}
        </section>
      )}
      <section className="block">
        <h3>General</h3>
        <Line id="gst" label={<b>GST</b>} value={<b>{p.gst_pct}%</b>} was={differ(p.gst_pct, l?.gst_pct) ? `${l?.gst_pct}%` : undefined} open={editing === 'gst'} onOpen={() => toggle('gst')}>
          <Edit fields={[{ k: 'x', label: 'GST %', v: String(p.gst_pct) }]} onDone={() => setEditing(null)} onSave={(x, s) => save('general', 'gst_pct', Number(x.x), s)} />
        </Line>
        <Line id="round" label={<b>List prices rounded to</b>} value={<b>{inr(p.round_to)}</b>} was={differ(p.round_to, l?.round_to) ? inr(l?.round_to) : undefined} open={editing === 'round'} onOpen={() => toggle('round')}>
          <Edit fields={[{ k: 'x', label: '₹', v: String(p.round_to) }]} onDone={() => setEditing(null)} onSave={(x, s) => save('general', 'round_to', Number(x.x), s)} />
        </Line>
      </section>
      {data.version.state === 'new' && <p className="muted small"><Chip tone="new">New</Chip> Rows that differ from Latest show what Latest has.</p>}
    </>
  );
}
