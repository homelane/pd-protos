import {
  marbleBallpark, ROOM_ROLES, STYLE_DOORS, STYLE_HANDLES, STYLE_MOODS, STYLE_PATTERNS, STYLE_ROOMS, styleShade,
  type KitchenStyle, type Shade, type StyleRole, type StyleRoom,
} from '@sku/core';
import { LOOK } from '../lib/look';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../app';
import { api, type KitchenStyleRow, type KitchenStyles as Data } from '../lib/api';
import { useMeta } from '../lib/meta';
import { PageHead } from '../components/PageHead';

const STATUS_LABEL: Record<string, string> = { proposed: 'Proposed', approved: 'Approved', retired: 'Retired' };
const ALL_FAMILIES = [...new Set(Object.values(ROOM_ROLES).flat().flatMap((r) => r.families))];

/** A front view of a kitchen painted in the style: lofts, wall units (an open shelf, a glass front), the backsplash,
 *  the counter, base units with their handles, and a tall unit. Gloss catches a highlight. */
function KitchenSketch({ s, shades }: { s: KitchenStyle; shades: Record<string, Shade | undefined> }) {
  const sh = (r: StyleRole) => { const c = styleShade(s, r); return c ? shades[c] : undefined; };
  const col = (r: StyleRole, fb = '#d9d4cc') => sh(r)?.preview_hex ?? fb;
  const gloss = (r: StyleRole) => ['high-gloss', 'acrylic'].includes(sh(r)?.finish_code ?? '');
  const shine = (x: number, y: number, w: number, h: number, on: boolean) => on
    ? <polygon points={`${x + w * 0.55},${y} ${x + w * 0.7},${y} ${x + w * 0.4},${y + h} ${x + w * 0.25},${y + h}`} fill="#fff" opacity={0.13} /> : null;
  const splash = /black marble/i.test(s.backsplash ?? '') ? '#2b2827' : /pattern|hexagon|brick/i.test(s.backsplash ?? '') ? '#e4ded3' : '#efece6';
  const cells = (x0: number, x1: number, n: number) => Array.from({ length: n }, (_, i) => [x0 + ((x1 - x0) * i) / n, (x1 - x0) / n] as const);
  const wallCells = cells(10, 186, 6), baseCells = cells(10, 186, 5);
  return (
    <svg viewBox="0 0 240 150" className="ks-sketch" role="img" aria-label={`${s.name}: kitchen front view`}>
      <rect x="0" y="0" width="240" height="150" fill="#f7f5f1" />
      <rect x="10" y="68" width="176" height="24" fill={splash} />
      {/pattern/i.test(s.backsplash ?? '') && Array.from({ length: 22 }, (_, i) => <circle key={i} cx={16 + (i % 11) * 16} cy={i < 11 ? 75 : 85} r="2.2" fill="#9aa7b5" opacity="0.55" />)}
      <rect x="10" y="10" width="176" height="18" fill={col('loft')} stroke="#0002" />
      {cells(10, 186, 4).map(([x, w], i) => <g key={`l${i}`}><rect x={x} y="10" width={w} height="18" fill="none" stroke="#0003" />{shine(x, 10, w, 18, gloss('loft'))}</g>)}
      {wallCells.map(([x, w], i) => {
        const open = s.open_shelves && i === 4, glass = s.glass_shelves && i === 1;
        return (
          <g key={`w${i}`}>
            <rect x={x} y="30" width={w} height="36" fill={open ? col('accent', col('wall')) : glass ? '#cfe1e6' : col('wall')} stroke="#0003" />
            {open && <><rect x={x + 3} y="33" width={w - 6} height="30" fill="#00000014" /><line x1={x + 3} x2={x + w - 3} y1="48" y2="48" stroke={col('accent', col('wall'))} strokeWidth="2" /></>}
            {glass && <rect x={x + 3} y="33" width={w - 6} height="30" fill="none" stroke={col('wall')} strokeWidth="3" />}
            {!open && !glass && s.handles === 'handles' && <rect x={x + w - 6} y="58" width="1.6" height="6" fill="#8a8d91" />}
            {!open && shine(x, 30, w, 36, gloss('wall'))}
          </g>
        );
      })}
      <rect x="8" y="92" width="180" height="5" fill={col('counter', '#2a2a2c')} />
      {baseCells.map(([x, w], i) => {
        const accent = !s.open_shelves && s.accent_shade && i === 3;
        const c = accent ? col('accent') : col('base');
        return (
          <g key={`b${i}`}>
            <rect x={x} y="97" width={w} height="37" fill={c} stroke="#0003" />
            {(accent || i === 0) && [110, 122].map((y) => <line key={y} x1={x} x2={x + w} y1={y} y2={y} stroke="#0003" />)}
            {s.handles === 'handles' && <rect x={x + w / 2 - 5} y="101" width="10" height="1.6" fill="#8a8d91" />}
            {s.handles === 'profile' && <line x1={x + 3} x2={x + w - 3} y1="100" y2="100" stroke="#8a8d91" strokeWidth="1.4" />}
            {shine(x, 97, w, 37, gloss(accent ? 'accent' : 'base'))}
          </g>
        );
      })}
      <rect x="10" y="134" width="176" height="6" fill="#55585c" />
      <rect x="190" y="10" width="40" height="130" fill={col('tall')} stroke="#0002" />
      <line x1="190" x2="230" y1="75" y2="75" stroke="#0003" />
      {shine(190, 10, 40, 130, gloss('tall'))}
      <line x1="0" x2="240" y1="140" y2="140" stroke="#9b958b" />
    </svg>
  );
}

/** A front view of a wardrobe painted in the style: the loft, the doors with the second colour laid out by its
 *  pattern (outer doors, a band, top and bottom, blocks, a frame), an insert panel (mirror, glass), an open bay or a
 *  walk-in's open bays and drawers, and the profile. Mirror and glass catch a reflection. */
function WardrobeSketch({ s, shades }: { s: KitchenStyle; shades: Record<string, Shade | undefined> }) {
  const sh = (r: StyleRole) => { const c = styleShade(s, r); return c ? shades[c] : undefined; };
  const col = (r: StyleRole, fb = '#d9d4cc') => sh(r)?.preview_hex ?? fb;
  const fam = (r: StyleRole) => sh(r)?.finish_code ?? '';
  const pattern = s.pattern ?? 'plain', walkIn = s.doors === 'open';
  const doors = walkIn ? 3 : s.doors === 'hinged' ? 4 : 3, X0 = 20, X1 = 220, W = (X1 - X0) / doors, Y0 = 36, Y1 = 138;
  const profile = s.profile_shade ? col('profile') : '#0003';
  const shine = (x: number, y: number, w: number, h: number, r: StyleRole) => {
    const f = fam(r);
    if (f === 'mirror') return <g opacity="0.5"><line x1={x + w * 0.2} y1={y + h} x2={x + w * 0.75} y2={y} stroke="#fff" strokeWidth="5" /><line x1={x + w * 0.45} y1={y + h} x2={x + w} y2={y + h * 0.15} stroke="#fff" strokeWidth="2" /></g>;
    if (['high-gloss', 'acrylic', 'glass'].includes(f)) return <polygon points={`${x + w * 0.55},${y} ${x + w * 0.7},${y} ${x + w * 0.4},${y + h} ${x + w * 0.25},${y + h}`} fill="#fff" opacity={0.13} />;
    return null;
  };
  const fillOf = (r: StyleRole) => fam(r) === 'mirror' ? '#c9d6dc' : col(r);
  const panel = (key: string, x: number, y: number, w: number, h: number, r: StyleRole) => (
    <g key={key}><rect x={x} y={y} width={w} height={h} fill={fillOf(r)} opacity={fam(r) === 'glass' ? 0.88 : 1} />{shine(x, y, w, h, r)}</g>
  );
  const second: StyleRole = s.wall_shade ? 'second' : 'shutter';
  const door = (i: number) => {
    const x = X0 + i * W, h = Y1 - Y0, mid = i === Math.floor(doors / 2), parts: JSX.Element[] = [];
    if (walkIn || (s.open_shelves && mid && !s.insert_shade)) {
      parts.push(<rect key="bay" x={x} y={Y0} width={W} height={h} fill="#efebe5" />);
      if (walkIn && i === 1) [0, 1, 2, 3].forEach((k) => parts.push(panel(`d${k}`, x + 4, Y0 + h * 0.45 + k * (h * 0.55 / 4), W - 8, h * 0.55 / 4 - 2, 'accent')));
      else {
        parts.push(<line key="rail" x1={x + 4} x2={x + W - 4} y1={Y0 + 10} y2={Y0 + 10} stroke="#9a9187" strokeWidth="1.5" />);
        [0.45, 0.65, 0.85].forEach((t, k) => parts.push(<rect key={`s${k}`} x={x + 3} y={Y0 + h * t} width={W - 6} height="3" fill={col('accent', '#d8d2c8')} />));
      }
      return parts;
    }
    if (mid && s.insert_shade && pattern !== 'band' && pattern !== 'split' && pattern !== 'blocks') { parts.push(panel('ins', x, Y0, W, h, 'insert')); return parts; }
    if (pattern === 'outer') parts.push(panel('p', x, Y0, W, h, i === 0 || i === doors - 1 ? second : 'shutter'));
    else if (pattern === 'band') { parts.push(panel('t', x, Y0, W, h, 'shutter')); parts.push(panel('b', x, Y0 + h * 0.36, W, h * 0.24, second)); }
    else if (pattern === 'split') {
      parts.push(panel('t', x, Y0, W, h * 0.48, 'shutter')); parts.push(panel('b', x, Y0 + h * 0.48, W, h * 0.52, second));
      if (s.insert_shade) parts.push(panel('i', x, Y0 + h * 0.45, W, h * 0.07, 'insert'));
    } else if (pattern === 'blocks') {
      const order: StyleRole[] = (i % 2 ? [second, 'shutter', s.insert_shade ? 'insert' : second] : ['shutter', s.insert_shade && i === 0 ? 'insert' : second, 'shutter']);
      order.forEach((r, k) => parts.push(panel(`k${k}`, x, Y0 + (k * h) / 3, W, h / 3, r)));
    } else if (pattern === 'frame') { parts.push(panel('f', x, Y0, W, h, second)); parts.push(panel('in', x + 5, Y0 + 5, W - 10, h - 10, 'shutter')); }
    else parts.push(panel('p', x, Y0, W, h, 'shutter'));
    if (s.handles === 'handles' && s.doors === 'hinged') parts.push(<rect key="h" x={i % 2 ? x + 4 : x + W - 6} y={Y0 + h * 0.45} width="1.8" height="12" fill="#8a8d91" />);
    return parts;
  };
  return (
    <svg viewBox="0 0 240 150" className="ks-sketch" role="img" aria-label={`${s.name}: wardrobe front view`}>
      <rect x="0" y="0" width="240" height="150" fill="#f7f5f1" />
      {!walkIn && Array.from({ length: doors }, (_, i) => panel(`l${i}`, X0 + i * W, 10, W, 24, 'loft'))}
      {!walkIn && Array.from({ length: doors }, (_, i) => <rect key={`lo${i}`} x={X0 + i * W} y="10" width={W} height="24" fill="none" stroke={profile} />)}
      {walkIn && <rect x={X0} y="10" width={X1 - X0} height="24" fill={col('shutter')} />}
      <rect x={X0} y={Y0} width={X1 - X0} height={Y1 - Y0} fill={col('shutter')} />
      {Array.from({ length: doors }, (_, i) => <g key={`d${i}`}>{door(i)}</g>)}
      {Array.from({ length: doors }, (_, i) => <rect key={`do${i}`} x={X0 + i * W} y={Y0} width={W} height={Y1 - Y0} fill="none" stroke={profile} strokeWidth={s.profile_shade ? 2 : 1} />)}
      <rect x={X0} y={Y1} width={X1 - X0} height="3" fill="#55585c" />
      <line x1="0" x2="240" y1="141" y2="141" stroke="#9b958b" />
    </svg>
  );
}

/** A front view of a TV unit painted in the style: the back panel behind the TV, an open shelf and a box, the console
 *  (its top in the accent colour), and a tall side unit, with a glass display in its profile when the style has one. */
function TvSketch({ s, shades }: { s: KitchenStyle; shades: Record<string, Shade | undefined> }) {
  const sh = (r: StyleRole) => { const c = styleShade(s, r); return c ? shades[c] : undefined; };
  const col = (r: StyleRole, fb = '#d9d4cc') => sh(r)?.preview_hex ?? fb;
  const shine = (x: number, y: number, w: number, h: number, r: StyleRole) => ['high-gloss', 'acrylic', 'glass'].includes(sh(r)?.finish_code ?? '')
    ? <polygon points={`${x + w * 0.55},${y} ${x + w * 0.7},${y} ${x + w * 0.4},${y + h} ${x + w * 0.25},${y + h}`} fill="#fff" opacity={0.14} /> : null;
  const accent = s.accent_shade ? col('accent') : col('base');
  const side = !!(s.tall_shade || s.insert_shade);
  return (
    <svg viewBox="0 0 240 150" className="ks-sketch" role="img" aria-label={`${s.name}: TV unit front view`}>
      <rect x="0" y="0" width="240" height="150" fill="#f1ede6" />
      {s.wall_shade && <><rect x="34" y="18" width="150" height="98" fill={col('wall')} />{shine(34, 18, 150, 98, 'wall')}
        {[42, 66, 90].map((y) => <line key={y} x1="34" x2="184" y1={y} y2={y} stroke="#0002" />)}</>}
      <rect x="44" y="30" width="110" height="4" fill={accent} />
      <rect x="160" y="44" width="22" height="22" fill="none" stroke={accent} strokeWidth="3" />
      <rect x="64" y="46" width="88" height="50" rx="1.5" fill="#1d1f22" />
      <rect x="20" y="114" width="176" height="4" fill={accent} />
      {[0, 1, 2, 3].map((i) => {
        const x = 20 + i * 44;
        return <g key={i}><rect x={x} y="118" width="44" height="18" fill={col('base')} stroke="#0003" />{shine(x, 118, 44, 18, 'base')}
          {s.handles === 'handles' && <rect x={x + 17} y="122" width="10" height="1.6" fill="#8a8d91" />}</g>;
      })}
      {side && <>
        <rect x="200" y="14" width="30" height="122" fill={col('tall')} stroke="#0002" />{shine(200, 14, 30, 122, 'tall')}
        {s.insert_shade && <><rect x="203" y="18" width="24" height="76" fill={col('insert', '#cfe1e6')} opacity="0.8" stroke={s.profile_shade ? col('profile') : '#0003'} strokeWidth="2" />
          {[40, 62].map((y) => <line key={y} x1="203" x2="227" y1={y} y2={y} stroke="#0003" />)}{shine(203, 18, 24, 76, 'insert')}</>}
      </>}
      <line x1="0" x2="240" y1="141" y2="141" stroke="#9b958b" />
    </svg>
  );
}

const FINISH_LABEL: Record<string, string> = {
  laminate: 'Laminate', 'high-gloss': 'High-gloss laminate', acrylic: 'Acrylic', pu: 'PU', membrane: 'Membrane', veneer: 'Veneer', stone: 'Stone',
  glass: 'Glass', mirror: 'Mirror', metal: 'Metal',
};

function StyleCard({ s, data, shades, checking, onChange }: {
  s: KitchenStyleRow; data: Data; shades: Shade[]; checking: boolean; onChange: (s?: KitchenStyleRow) => void;
}) {
  const { notify } = useApp();
  const [edit, setEdit] = useState<Partial<KitchenStyle> | null>(null);
  const [busy, setBusy] = useState(false);
  const view = { ...s, ...(edit ?? {}) } as KitchenStyle;
  const byCode = useMemo(() => ({ ...data.shades, ...Object.fromEntries(shades.map((x) => [x.code, x])) }), [data.shades, shades]);
  const run = async (fn: () => Promise<KitchenStyleRow | undefined | void>, done: string) => {
    setBusy(true);
    try { const r = await fn(); notify(done); setEdit(null); onChange(r ?? undefined); } catch (e) { notify((e as Error).message, 'error'); }
    setBusy(false);
  };
  const room = view.room ?? 'kitchen', roles = ROOM_ROLES[room];
  const pending = roles.some((r) => { const c = styleShade(view, r.role); return c && byCode[c]?.source; });
  const roleLabel = (role: StyleRole) => roles.find((y) => y.role === role)!.label.toLowerCase();
  return (
    <div className={`card ks-card ks-${s.status}`}>
      {room === 'wardrobe' ? <WardrobeSketch s={view} shades={byCode} /> : room === 'tv' ? <TvSketch s={view} shades={byCode} /> : <KitchenSketch s={view} shades={byCode} />}
      <div className="ks-body">
        <div className="ks-head">
          <h3>{s.name}</h3>
          <span className={`badge ks-status-${s.status}`}>{STATUS_LABEL[s.status ?? 'proposed']}</span>
        </div>
        <p className="small muted" style={{ margin: '2px 0 8px' }}>{s.description}</p>
        <table className="ks-places">
          <tbody>
            {roles.map((r) => {
              const own = (view[r.column] as string | null | undefined) ?? null, code = styleShade(view, r.role), x = code ? byCode[code] : undefined;
              // a place that just follows another (lofts as the wall units) is said once, under the table
              if (!edit && (!code || (!own && r.falls_back_to))) return null;
              const fams = r.families;
              return (
                <tr key={r.role}>
                  <td className="ks-role">{r.label}</td>
                  <td>
                    {edit ? (
                      <select value={own ?? ''} onChange={(e) => setEdit({ ...edit, [r.column]: e.target.value || null })}>
                        {!r.required && <option value="">{r.falls_back_to ? `As the ${roleLabel(r.falls_back_to)}` : 'None'}</option>}
                        {shades.filter((y) => fams.includes(y.finish_code)).map((y) => <option key={y.code} value={y.code}>{FINISH_LABEL[y.finish_code] ?? y.finish_code}: {y.name}{y.source ? ' (code pending)' : ''}</option>)}
                      </select>
                    ) : (
                      <span className="ks-shade">
                        <i style={{ background: x?.preview_hex ?? '#ccc' }} />{x?.name ?? code}
                        <span className="muted"> · {FINISH_LABEL[x?.finish_code ?? ''] ?? x?.finish_code}</span>
                        {x?.source && <span className="ks-pending" title={x.source}>code pending</span>}
                        {r.role === 'counter' && x && /marble/i.test(`${x.code} ${x.name}`) && (() => {
                          const b = marbleBallpark(/black|nero/i.test(`${x.code} ${x.name}`) ? 'black' : 'white'), inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;
                          return <span className="ks-ballpark" title={`${b.basis}\n${b.sources.join('\n')}`}>
                            ballpark {inr(b.counter_per_rft.typical)} a running ft as the counter ({inr(b.counter_per_rft.low)}-{inr(b.counter_per_rft.high)}); {inr(b.wall_per_sqft.typical)}/sq ft on a wall
                          </span>;
                        })()}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!edit && (() => {
          const follow = roles.filter((r) => r.falls_back_to && !view[r.column]).map((r) => `${r.label.toLowerCase()} as the ${roleLabel(r.falls_back_to!)}`);
          return follow.length ? <div className="small muted">{follow.join('; ').replace(/^./, (c) => c.toUpperCase())}</div> : null;
        })()}
        {room === 'wardrobe' && (
          <div className="small" style={{ marginTop: 6 }}>
            {edit ? (
              <select value={view.pattern ?? 'plain'} onChange={(e) => setEdit({ ...edit, pattern: e.target.value as KitchenStyle['pattern'] })}>
                {STYLE_PATTERNS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
            ) : STYLE_PATTERNS.find((p) => p.value === (s.pattern ?? 'plain'))?.label}
          </div>
        )}
        <div className="small" style={{ marginTop: 6 }}>
          <span title="Only what the photo shows: handles or Gola, hinged or sliding doors, are the units', chosen from the customer's preferences">In the photo: </span>
          {room === 'wardrobe' && (edit ? (
            <select value={view.doors ?? ''} onChange={(e) => setEdit({ ...edit, doors: (e.target.value || null) as KitchenStyle['doors'] })}>
              <option value="">doors not shown</option>
              {STYLE_DOORS.map((d) => <option key={d.value} value={d.value}>{d.label.toLowerCase()}</option>)}
            </select>
          ) : <>{STYLE_DOORS.find((d) => d.value === s.doors)?.label.toLowerCase() ?? 'doors not shown'} · </>)}
          {edit ? (
            <select value={view.handles} onChange={(e) => setEdit({ ...edit, handles: e.target.value as KitchenStyle['handles'] })}>
              {STYLE_HANDLES.map((h) => <option key={h.value} value={h.value}>{h.label.toLowerCase()}</option>)}
            </select>
          ) : STYLE_HANDLES.find((h) => h.value === s.handles)?.label.toLowerCase()}
          {s.backsplash ? ` · ${s.backsplash} backsplash` : ''}{s.open_shelves ? ' · open shelves' : ''}{s.glass_shelves ? ' · glass fronts' : ''}
        </div>
        <div className="ks-moods">
          {(edit ? STYLE_MOODS : view.moods).map((m) => {
            const on = view.moods.includes(m);
            return edit
              ? <button key={m} className={`chip small ${on ? 'on' : ''}`} onClick={() => setEdit({ ...edit, moods: on ? view.moods.filter((x) => x !== m) : [...view.moods, m] })}>{m}</button>
              : <span key={m} className="chip small static">{m}</span>;
          })}
        </div>
        <div className="small ks-source">
          From <a href={s.source_url} target="_blank" rel="noreferrer">{s.source_title}</a>{s.source_ref ? ` (${s.source_ref})` : ''} on homelane.com
          {pending && <span className="muted">; colours read off its photo, codes pending until the Core Finish Sheet is digitised</span>}
        </div>
        {s.not_offered.length > 0 && <p className="small warn-text">{({ kitchen: 'Kitchen units', wardrobe: 'Wardrobes', tv: 'TV units' } as const)[room]} don't offer {s.not_offered.map((f) => FINISH_LABEL[f] ?? f).join(' or ')} on their shutters yet (they take {(data.unit_finishes?.[room] ?? data.kitchen_finishes).map((f) => FINISH_LABEL[f] ?? f).join(', ')}).</p>}
        {s.problems.length > 0 && <p className="small error-text">{s.problems.join('; ')}</p>}
        {s.status === 'approved' && s.approved_by && <p className="small muted" style={{ margin: '4px 0 0' }}>Approved by {s.approved_by}</p>}
        <div className="ks-actions">
          {edit ? (
            <>
              <button className="btn small primary" disabled={busy} onClick={() => run(() => api.editStyle(s.code, edit), s.status === 'approved' ? 'Saved: it needs approving again' : 'Saved')}>Save</button>
              <button className="btn small ghost" disabled={busy} onClick={() => setEdit(null)}>Cancel</button>
            </>
          ) : (
            <>
              {!LOOK && s.status !== 'retired' && <button className="btn small ghost" onClick={() => setEdit({})}>Edit</button>}
              {checking && s.status === 'proposed' && <button className="btn small primary" disabled={busy || s.problems.length > 0} onClick={() => run(async () => {
                const r = (await api.approveStyles([s.code])).results[0];
                if (!r.ok) throw new Error(r.message);
              }, 'Approved: it goes to SpaceCraft with the next release')}>Approve</button>}
              {checking && s.status !== 'retired' && <button className="btn small ghost" disabled={busy} onClick={() => run(() => api.retireStyle(s.code), 'Retired: it leaves SpaceCraft at the next release')}>Retire</button>}
              {checking && s.status === 'retired' && <button className="btn small ghost" disabled={busy} onClick={() => run(() => api.reinstateStyle(s.code), 'Reinstated as proposed')}>Reinstate</button>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Styles: which shade goes where in a kitchen or a wardrobe, each from a HomeLane design. SpaceCraft paints by the
 *  approved ones; a customer's brief picks one by its moods (customers never pick a finish by name). */
export function KitchenStyles() {
  const meta = useMeta();
  const { mode, isChecker, actor, notify } = useApp();
  const [data, setData] = useState<Data | null>(null);
  const [status, setStatus] = useState<'' | 'proposed' | 'approved' | 'retired'>('');
  const [mood, setMood] = useState('');
  const [room, setRoom] = useState<StyleRoom>(() => { try { const r = localStorage.getItem('sku-creator.style-room'); return r === 'wardrobe' || r === 'tv' ? r : 'kitchen'; } catch { return 'kitchen'; } });
  const pickRoom = (r: StyleRoom) => { setRoom(r); setMood(''); try { localStorage.setItem('sku-creator.style-room', r); } catch { /* private mode */ } };
  const [error, setError] = useState<string | null>(null);
  const load = () => api.kitchenStyles().then(setData).catch((e) => setError(e.message));
  useEffect(() => { void load(); }, []);
  const checking = mode === 'checker' && isChecker(actor);
  const shades = meta.shades.filter((s) => ALL_FAMILIES.includes(s.finish_code));
  const everything = data?.styles ?? [];
  const all = everything.filter((s) => (s.room ?? 'kitchen') === room);
  const shown = all.filter((s) => (!status || s.status === status) && (!mood || s.moods.includes(mood)));
  const proposed = all.filter((s) => s.status === 'proposed' && !s.problems.length);
  const moods = [...new Set(all.flatMap((s) => s.moods))].sort();

  return (
    <div className="page wide">
      <PageHead title="Styles" lede="Which shade goes where in a kitchen, a wardrobe or a TV unit, each taken from a HomeLane design. SpaceCraft paints by the approved ones."
        about={<>Which shade goes where in a kitchen (base, wall, loft and tall units, open shelves, the counter), a wardrobe (shutters, a second colour laid out as a band, outer doors, top and bottom, blocks or a frame, mirror and glass inserts, the loft, the profile) or a TV unit (the console, the back panel, tall and wall cabinets, open shelves and boxes, glass display fronts), each taken from a HomeLane design.
            Approved styles go to SpaceCraft with the catalogue, which paints by them; a customer's brief picks one by its moods.
            Colours marked <span className="ks-pending">code pending</span> were read off homelane.com design photos: their display colours are approximate, and their codes come with the Core Finish Sheet.
            A style sets colours only: handles or Gola, hinged or sliding doors, stay with the units, chosen from the customer's preferences. Marble counters carry a ballpark price from market sources (hover it for how it is worked out).</>}>
        {checking && proposed.length > 0 && (
          <button className="btn primary" onClick={async () => {
            try {
              const r = (await api.approveStyles(proposed.map((s) => s.code))).results;
              const bad = r.filter((x) => !x.ok);
              notify(bad.length ? `Approved ${r.length - bad.length}; not ${bad.length}: ${bad.map((x) => `${x.code} (${x.message})`).join(', ')}` : `Approved ${r.length}: they go to SpaceCraft with the next release`, bad.length ? 'error' : 'info');
            } catch (e) { notify((e as Error).message, 'error'); }
            void load();
          }}>Approve all proposed ({proposed.length})</button>
        )}
      </PageHead>
      {!checking && proposed.length > 0 && <p className="small muted">Switch to Checker in the top bar to approve them.</p>}
      <div className="filters">
        {STYLE_ROOMS.map((r) => (
          <button key={r.value} className={`chip ${room === r.value ? 'on' : ''}`} onClick={() => pickRoom(r.value)}>
            {r.label} <span className="muted">{everything.filter((s) => (s.room ?? 'kitchen') === r.value).length}</span>
          </button>
        ))}
        <span className="line-sep" />
        {(['', 'proposed', 'approved', 'retired'] as const).map((k) => (
          <button key={k || 'all'} className={`chip ${status === k ? 'on' : ''}`} onClick={() => setStatus(k)}>
            {k ? STATUS_LABEL[k] : 'All'} <span className="muted">{k ? all.filter((s) => s.status === k).length : all.length}</span>
          </button>
        ))}
        <span className="line-sep" />
        <select value={mood} onChange={(e) => setMood(e.target.value)} aria-label="Mood">
          <option value="">Any mood</option>
          {moods.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
      </div>
      {error && <p className="error-text">{error}</p>}
      {data && !all.length && <p className="muted">No {room} styles yet. Add some with <code>npm run add:styles -w server -- catalogues/{room}-styles-homelane-com-2026-10.json</code>.</p>}
      <div className="ks-grid">
        {data && shown.map((s) => <StyleCard key={s.code} s={s} data={data} shades={shades} checking={checking} onChange={() => { void load(); }} />)}
      </div>
    </div>
  );
}
