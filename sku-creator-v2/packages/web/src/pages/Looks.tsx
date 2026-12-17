// Looks: each shade as it looks in 3D, on any item's fronts: its colour, its surface (how glossy it reads) and its
// texture. A look is part of the shade's master row: a change is a new row, told to consumers, and undone like any.
import { useMemo, useState } from 'react';
import { get, post, type Master } from '../api';
import { Chip, Empty, ErrorLine, Field, PageHead, Panel, useAct, useData, useMe } from '../ui';
import { roughnessOf, Viewer } from '../viewer';
import { Swatch } from './Masters';

type ItemRow = { sku_id: string; code: string; name: string; category: string };

function LookPanel({ m, items, onClose }: { m: Master; items: ItemRow[]; onClose: () => void }) {
  const { can } = useMe();
  const { act, busy } = useAct();
  const [on, setOn] = useState('B2S');
  const [hex, setHex] = useState(m.data.hex ?? '#d8d2c8');
  const [surface, setSurface] = useState(m.data.surface ?? '');
  const [rough, setRough] = useState<number | null>(m.data.roughness ?? null);
  const [metal, setMetal] = useState<number | null>(m.data.metalness ?? null);
  const [source, setSource] = useState('');
  const item = items.find((x) => x.code === on) ?? items.find((x) => x.code === 'B2S') ?? items[0];
  const look = { hex, surface, roughness: rough, metalness: metal, texture: m.data.texture };
  const change: Record<string, unknown> = {};
  if (hex !== (m.data.hex ?? '#d8d2c8')) change.hex = hex;
  if (surface !== (m.data.surface ?? '')) change.surface = surface || null;
  if (rough !== (m.data.roughness ?? null)) change.roughness = rough;
  if (metal !== (m.data.metalness ?? null)) change.metalness = metal;
  return (
    <Panel wide title={m.data.name} sub={<><span className="mono">{m.code}</span> <Chip>{m.data.finish_code}</Chip>{m.data.vendor && <span className="muted"> {m.data.vendor}</span>}</>} onClose={onClose}>
      <div className="looks-split">
        <div>
          {item ? <Viewer src={`/api/items/${encodeURIComponent(item.sku_id)}/model.glb?shade=${encodeURIComponent(m.code)}`} match={m.data.hex ?? '#d8d2c8'} look={look} height={360} /> : <Empty>No item to show it on.</Empty>}
          <Field label="On">
            <input list="look-items" value={on} onChange={(e) => setOn(e.target.value.toUpperCase())} data-testid="look-on" />
            <datalist id="look-items">{items.slice(0, 400).map((x) => <option key={x.sku_id} value={x.code}>{x.name}</option>)}</datalist>
          </Field>
          <p className="small muted">The fronts take the shade; the carcass keeps the item's own. {m.data.texture ? 'Its texture is from the Core Finish board.' : 'No texture yet: colour only.'}</p>
        </div>
        <form className="formgrid" onSubmit={(e) => { e.preventDefault(); act(() => post<{ request?: number }>('/masters', { kind: 'shade', code: m.code, data: change, source, reason: 'its look changed on Looks' }), (r) => (r.request ? `Request #${r.request} sent: it waits for an approver on Approvals` : `${m.data.name}: look saved`)).then((r) => r && setSource('')); }}>
          <div className="row gap"><Swatch m={{ data: { ...m.data, hex } }} size={64} /><div className="small">{m.data.texture ? 'Texture' : 'Colour'} as consumers see it</div></div>
          <Field label="Colour"><span className="row gap"><input type="color" value={hex} onChange={(e) => setHex(e.target.value)} aria-label="Colour" /><input className="mono" value={hex} onChange={(e) => setHex(e.target.value)} data-testid="look-hex" /></span></Field>
          <Field label="Surface" hint="as the Core Finish Sheet names it"><input value={surface} onChange={(e) => setSurface(e.target.value)} placeholder="Silk Matte, Ultra Gloss" /></Field>
          <Field label={`How rough: ${roughnessOf(look).toFixed(2)}${rough == null ? ', from the surface' : ''}`}><input type="range" min="0" max="1" step="0.05" value={roughnessOf(look)} onChange={(e) => setRough(Number(e.target.value))} data-testid="look-rough" /></Field>
          <Field label={`How metallic: ${(metal ?? 0).toFixed(2)}`}><input type="range" min="0" max="1" step="0.05" value={metal ?? 0} onChange={(e) => setMetal(Number(e.target.value))} /></Field>
          {can('masters.edit') && <Field label="Source"><input value={source} onChange={(e) => setSource(e.target.value)} placeholder="a swatch photo, the vendor's sheet" data-testid="look-source" /></Field>}
          <div className="row gap">
            {can('masters.edit') && <button type="submit" className="primary" disabled={busy || !source.trim() || !Object.keys(change).length} data-testid="look-save">{can('masters.approve') && can('approve.own') ? 'Save the look' : 'Ask to change the look'}</button>}
            <a className="button secondary" href={`#/masters/shade/${encodeURIComponent(m.code)}`}>Its master and changes</a>
          </div>
        </form>
      </div>
    </Panel>
  );
}

export default function Looks({ code }: { code?: string }) {
  const { data, error } = useData(() => get<Master[]>('/masters', { kind: 'shade' }), []);
  const items = useData(() => get<{ rows: ItemRow[] }>('/items'), []);
  const [finish, setFinish] = useState('');
  const [q, setQ] = useState('');
  const shades = (data ?? []).filter((m) => m.state !== 'discontinued');
  const finishes = useMemo(() => [...new Set(shades.map((m) => m.data.finish_code ?? ''))].sort(), [data]);
  // the ones with a look first: a texture, then a colour, then neither
  const rank = (m: Master) => (m.data.texture ? 0 : m.data.hex ? 1 : 2);
  const shown = shades.filter((m) => (!finish || m.data.finish_code === finish) && (!q || `${m.data.name} ${m.code} ${m.data.vendor ?? ''}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => rank(a) - rank(b) || a.data.name.localeCompare(b.data.name));
  const sel = code ? (data ?? []).find((m) => m.code === code) : null;
  const go = (c: string | null) => { location.hash = `#/looks${c ? `/${encodeURIComponent(c)}` : ''}`; };
  return (
    <>
      <PageHead title="Looks" line={`Each shade as it looks on an item, in 3D. ${shades.filter((m) => m.data.texture).length} have a texture and ${shades.filter((m) => !m.data.texture && m.data.hex).length} a colour only; ${shades.filter((m) => !m.data.texture && !m.data.hex).length} have neither yet.`} />
      <div className="filters">
        <select value={finish} onChange={(e) => setFinish(e.target.value)} aria-label="Finish"><option value="">Every finish</option>{finishes.map((f) => <option key={f} value={f}>{f}</option>)}</select>
        <input className="search" placeholder="Find a shade" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="muted">{shown.length} shades</span>
      </div>
      <ErrorLine error={error} />
      <div className="swatches" data-testid="swatches">
        {shown.slice(0, 600).map((m) => (
          <button key={m.code} className="swatch-card" onClick={() => go(m.code)} data-shade={m.code}>
            <Swatch m={m} size={84} />
            <span className="swatch-name" title={m.data.name}>{m.data.name}</span>
            <span className="muted small">{m.data.finish_code}{m.data.surface ? `, ${m.data.surface}` : ''}</span>
          </button>
        ))}
      </div>
      {sel && <LookPanel m={sel} items={items.data?.rows ?? []} onClose={() => go(null)} key={sel.id} />}
    </>
  );
}
