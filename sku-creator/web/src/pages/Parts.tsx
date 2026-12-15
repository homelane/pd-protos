import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useApp } from '../app';
import { Spark, StateChip, day, inr } from '../catalogue/bits';
import { PickBox } from '../catalogue/BulkBar';
import { useOverview } from '../catalogue/context';
import { api, type CtlHandle, type CtlInput, type LibImage } from '../lib/api';
import { FOCUS_OF_REF } from '../three/CloseUp';
import { Finishes } from './Finishes';
import { PageHead } from '../components/PageHead';
import { LOOK } from '../lib/look';

const TABS: [string, string, string][] = [
  ['hardware', 'Hardware', 'Hinges, runners, lift-ups, handles, knobs, legs and the fixings, by type, as each SKU\'s own parts list counts them.'],
  ['handle', 'Handles', "Hettich's ProDecor handles for India, model by model: its order number, centre to centre, size and finish as Hettich's own page states them. Hettich India states no price, so the units are still costed on the rate card's three handle lines (Hardware)."],
  ['board', 'Boards', 'The boards carcasses, shelves and fronts are cut from, by material and thickness.'],
  ['finish', 'Surface finishes', 'Laminate, acrylic, PU, high-gloss and the rest: what fronts are faced in, and the liner on every carcass.'],
  ['glass', 'Glass and mirror', 'Clear, fluted, frosted and lacquered glass, and mirror.'],
  ['profile', 'Profiles and frames', 'The handleless (Gola) channels and the aluminium frames of glass shutters.'],
  ['edge', 'Edge band', 'The PVC edge on every cut board.'],
  ['brand', 'Hardware brands', 'The makers stated for a SKU\'s hardware. Few are stated yet.'],
  ['shade', 'Shades (Core Finish Sheet)', ''],
  ['images', 'Pictures', "The image library: a real picture of each part and shade, for the material deck SpaceCraft shows a customer room by room. HomeLane's own picture first (its catalogue documents), else the maker's own site; each says how close it is to the part itself."],
];

/** the image library, by input (each part's picture) */
function useImages() {
  const [imgs, setImgs] = useState<Map<string, LibImage> | null>(null);
  useEffect(() => { api.images().then((r) => setImgs(new Map(r.images.map((x) => [x.ref, x])))).catch(() => setImgs(new Map())); }, []);
  return imgs;
}

/** Parts and finishes: what the catalogue is made of (the inputs), how much each is used through the SKUs built with it,
 *  and its state; any one opens in the item panel, its hardware in 3D. The shades are the Core Finish board. */
export function Parts() {
  const { ov, error, open, focus, setFocus, picked, pickAll } = useOverview();
  const { hideGone } = useApp();
  const inputs = (ov?.inputs ?? []).filter((i) => !hideGone || i.state !== 'discontinued');
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'hardware';
  const pick = (t: string) => { setFocus(null); const p = new URLSearchParams(params); p.set('tab', t); setParams(p, { replace: true }); };
  const rows = inputs.filter((i) => (focus ? focus.refs.has(i.ref) && i.cls !== 'shade' : i.cls === tab));
  const imgs = useImages();
  const n = (cls: string) => cls === 'images' ? imgs?.size ?? 0 : inputs.filter((i) => i.cls === cls && (cls !== 'shade' || i.own_status === 'current')).length;

  return (
    <div className="page wide">
      <PageHead title="Parts and finishes" lede={LOOK ? 'What the catalogue is made of: each part with the SKUs built with it or offering it.' : 'What the catalogue is made of: each part with the SKUs built with it, the projects it went into and what switching it off would take.'}
        about={LOOK ? <>Every part comes from the SKUs' own parts lists. Open one to see it in 3D on the unit that uses it most.</> : <>Every part comes from the SKUs' own parts lists (their cut lists and drilling at market rates). Open one to see it in 3D on the unit that uses it most.</>} />
      <div className="ct-tabs" role="tablist">
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={!focus && tab === k} className={`ct-tab ${!focus && tab === k ? 'on' : ''}`} onClick={() => pick(k)}>{l}{ov ? <span className="muted"> {n(k)}</span> : null}</button>)}
      </div>
      {focus && <div className="ct-only small">Showing: {focus.title} <button className="link-btn small" onClick={() => setFocus(null)}>Show all</button></div>}
      {error && <p className="error-text">{error}</p>}
      {!focus && tab === 'shade' ? <Finishes embedded /> : !focus && tab === 'images' ? <Pictures imgs={imgs} /> : (
        <>
          {!focus && <p className="small muted">{LOOK && tab === 'handle' ? "Hettich's ProDecor handles for India, model by model: its order number, centre to centre, size and finish as Hettich's own page states them." : TABS.find(([k]) => k === tab)?.[2]}</p>}
          {!LOOK && ov && rows.length > 0 && <button className="link-btn small" onClick={() => pickAll(rows.map((i) => i.ref))} title="Pick every part shown, to close, discontinue or put them back in one go">Pick all shown ({rows.length})</button>}
          {!ov ? <p className="muted">Working it out…</p> : !focus && tab === 'handle' ? <HandleTable rows={rows} imgs={imgs} /> : (
            <table className="ct-table">
              <thead><tr>{!LOOK && <th aria-label="Pick" />}<th>Part</th><th className="num">Built into</th><th className="num">Offered on</th>{!LOOK && <><th className="num">Projects</th><th>Six months</th><th className="num">In flight</th></>}<th>State</th></tr></thead>
              <tbody>{rows.map((i: CtlInput) => (
                <tr key={i.ref} onClick={() => open(i.ref, { tab: FOCUS_OF_REF[i.ref] ? '3d' : undefined })} className={`${i.state !== 'live' ? 'off' : ''} ${picked.has(i.ref) ? 'picked' : ''}`}>
                  {!LOOK && <td className="pick-cell"><PickBox refId={i.ref} label={i.label} /></td>}
                  <td><div className="ct-sku">{imgs?.get(i.ref) ? <img src={imgs.get(i.ref)!.url} alt="" title={imgs.get(i.ref)!.title} /> : <span className="ct-noimg" title="No picture yet" />}<div>
                    <b>{i.label.split(':').pop()!.trim()}</b>{FOCUS_OF_REF[i.ref] && <span className="cat-3d" title="See it in 3D">3D</span>}
                    <div className="small muted mono">{i.ref}{i.rate ? ` · ${inr(i.rate)} a ${i.unit}` : ''}{i.note ? ' · not costed' : ''}</div></div></div></td>
                  <td className="num">{i.built || ''}</td><td className="num">{i.offered || i.default_of || ''}</td>{!LOOK && <><td className="num">{i.usage.projects || ''}</td><td><Spark months={i.usage.months} /></td>
                  <td className="num">{i.usage.in_flight || ''}</td></>}
                  <td>{i.state !== 'live' ? <StateChip s={i.state} /> : !i.built && !i.offered && !i.default_of ? <span className="ct-flagchip not_used">No SKU uses it</span> : <span className="ct-state live">Live</span>}
                    {i.usage.last && i.state === 'live' ? <div className="small muted">last {day(i.usage.last)}</div> : null}</td>
                </tr>))}</tbody>
            </table>
          )}
        </>
      )}
    </div>
  );
}

const FITS: Record<string, string> = { bar: 'a bar handle', knob: 'a knob', long: 'the long bar' };
const TYPE: Record<CtlHandle['type'], string> = { bar: 'Handle', knob: 'Small handle', profile: 'Handle profile', insert: 'Insert profile' };
/** a finish's colour, for the drawing */
const metal = (f: string) => (/black/.test(f) ? '#2b2b2b' : /nickel/.test(f) ? '#bdb6a8' : /stainless/.test(f) ? '#b7bcc1' : /anodised/.test(f) ? '#cfd3d7' : '#c9ced4');

/** a handle drawn from its own sizes: a bar on its two posts at its centre to centre, a small square pull, or a profile */
export function HandleSketch({ h }: { h: CtlHandle }) {
  const fill = metal(h.finish), edge = '#6b7178', L = h.l_mm ?? 160;
  if (h.type === 'knob') return <svg className="handle-sketch" viewBox="0 0 64 30" aria-hidden="true"><rect x="22" y="5" width="20" height="20" rx="4" fill={fill} stroke={edge} /></svg>;
  if (h.type === 'profile' || h.type === 'insert') return (
    <svg className="handle-sketch" viewBox="0 0 64 30" aria-hidden="true">
      <rect x="2" y="9" width="60" height={h.type === 'insert' ? 9 : 5} rx="1" fill={fill} stroke={edge} />
      {h.type === 'insert' ? <line x1="3" y1="13.5" x2="61" y2="13.5" stroke={edge} strokeWidth="1.2" /> : <rect x="2" y="14" width="60" height="4" fill={fill} stroke={edge} opacity="0.7" />}
    </svg>);
  const w = Math.min(60, 60 * Math.min(1, L / 210)), x0 = 32 - w / 2, half = ((h.cc_mm ?? L * 0.8) / L) * (w / 2);
  return (
    <svg className="handle-sketch" viewBox="0 0 64 30" aria-hidden="true">
      <rect x={32 - half - 2} y="12" width="4" height="12" fill={fill} stroke={edge} />
      <rect x={32 + half - 2} y="12" width="4" height="12" fill={fill} stroke={edge} />
      <rect x={x0} y="7" width={w} height="6" rx="3" fill={fill} stroke={edge} />
    </svg>);
}

/** the handle range: each maker's model with its size and what it fits */
function HandleTable({ rows, imgs }: { rows: CtlInput[]; imgs: Map<string, LibImage> | null }) {
  const { open, picked } = useOverview();
  const mm = (n: number | null) => (n == null ? '' : `${n}`);
  if (!rows.length) return <p className="muted">No handle models yet.</p>;
  return (
    <table className="ct-table">
      <thead><tr>{!LOOK && <th aria-label="Pick" />}<th>Handle</th><th>Type</th><th className="num">Centre to centre</th><th className="num">L x W x H mm</th><th>Fits</th><th>State</th></tr></thead>
      <tbody>{rows.map((i) => { const h = i.handle!; return (
        <tr key={i.ref} onClick={() => open(i.ref)} className={`${i.state !== 'live' ? 'off' : ''} ${picked.has(i.ref) ? 'picked' : ''}`}>
          {!LOOK && <td className="pick-cell"><PickBox refId={i.ref} label={i.label} /></td>}
          <td><div className="ct-sku">{imgs?.get(i.ref) ? <img src={imgs.get(i.ref)!.url} alt="" title={imgs.get(i.ref)!.title} /> : <HandleSketch h={h} />}<div><b>{h.make_label} {h.model}</b><div className="small muted">{h.finish}{h.material ? `, ${h.material}` : ''} · <span className="mono">{h.order_no}</span></div></div></div></td>
          <td className="small">{TYPE[h.type]}{h.style ? <div className="muted">{h.style}</div> : null}</td>
          <td className="num">{h.cc_mm ? `${h.cc_mm} mm` : ''}</td>
          <td className="num small">{[h.l_mm, h.w_mm, h.h_mm].filter((x) => x != null).map(mm).join(' x ')}</td>
          <td className="small">{h.fits ? `${h.fits_units} unit${h.fits_units === 1 ? '' : 's'} offering ${FITS[h.fits]}` : <span className="muted">No unit offers a profile handle yet</span>}</td>
          <td>{i.state !== 'live' ? <StateChip s={i.state} /> : <span className="ct-state live">Live</span>}</td>
        </tr>); })}</tbody>
    </table>
  );
}

const SOURCE: Record<LibImage['source'], string> = { homelane: "HomeLane's own", maker: "Maker's site", vendor: "Maker's shade page", store: 'HomeLane Store', person: 'Given by a person', drawn: 'Drawn swatch' };
const MATCH: Record<LibImage['match'], string> = { exact: 'This part', 'same-range': 'Its range', representative: 'A typical one', 'name-only': 'By its name', placeholder: 'Until a real one is found' };
const KINDS: [string, string][] = [['handle', 'Handles'], ['model', 'Fittings by make and model'], ['hardware', 'Hardware'], ['accessory', 'Accessories'], ['profile', 'Profiles'],
  ['board', 'Boards'], ['edge', 'Edge band'], ['glass', 'Glass and mirror'], ['finish', 'Surface finishes'], ['shade', 'Shades']];
/** the image library: every picture, by kind, with whose it is and how close it is to the part */
function Pictures({ imgs }: { imgs: Map<string, LibImage> | null }) {
  if (!imgs) return <p className="muted">Loading the pictures…</p>;
  if (!imgs.size) return <p className="muted">No pictures yet. <span className="mono">npm run add:images -w server</span> fills the library from gathered pictures, and <span className="mono">npm run draw:swatches -w server</span> draws a swatch for each material still without one.</p>;
  const all = [...imgs.values()];
  return (
    <div>
      {KINDS.filter(([k]) => all.some((x) => x.ref.startsWith(`${k}:`))).map(([k, name]) => {
        const xs = all.filter((x) => x.ref.startsWith(`${k}:`)), drawn = xs.filter((x) => x.source === 'drawn').length;
        return (
          <section key={k} style={{ margin: '18px 0' }}>
            <h3 style={{ margin: '0 0 8px' }}>{name} <span className="muted small">{xs.length}{drawn ? `, ${drawn} of them drawn swatches until a real picture is found` : ''}</span></h3>
            <div className="pic-grid">{xs.map((x) => (
              <a key={x.ref} className="pic-card" href={x.page || undefined} target="_blank" rel="noreferrer" title={x.source_ref}>
                <img src={x.url} alt="" loading="lazy" />
                <b className="small">{x.title}</b>
                <span className="small muted mono">{x.ref.split(':')[1]}</span>
                <span className="small muted">{SOURCE[x.source]} · {MATCH[x.match]}</span>
              </a>))}</div>
          </section>);
      })}
    </div>
  );
}
