import { PickBox } from '../catalogue/BulkBar';
import { LOOK } from '../lib/look';
import { useCatalogue } from '../catalogue/context';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../app';
import { api, type BoardShade, type ShadeBoard } from '../lib/api';

/** the board's groups: the sheet's finishes, and the woodwork colours that are not on it yet (codes pending) */
const GROUPS: { key: string; label: string; finishes: string[] }[] = [
  { key: 'laminate', label: 'Laminate', finishes: ['laminate'] },
  { key: 'high-gloss', label: 'High-gloss laminate', finishes: ['high-gloss'] },
  { key: 'thermo-laminate', label: 'Thermo laminate', finishes: ['thermo-laminate'] },
  { key: 'acrylic', label: 'Acrylic', finishes: ['acrylic'] },
  { key: 'membrane', label: 'Membrane', finishes: ['membrane'] },
  { key: 'pu', label: 'PU', finishes: ['pu'] },
  { key: 'prelam', label: 'Prelam board', finishes: ['prelam'] },
  { key: 'glass', label: 'Glass and mirror', finishes: ['glass', 'mirror'] },
];
const WOODWORK = GROUPS.flatMap((g) => g.finishes).concat(['veneer', 'suede', 'saint-gobain-lg', 'ral', 'e3-fluted']);
const USE_LABEL: Record<string, string> = { shutter: 'Shutters', carcass: 'Carcass', board: 'Boards', glass: 'Glass fronts' };
const AVAIL_LABEL: Record<string, string> = { all_cities: 'All cities', select_cities: 'Select cities', ending: 'To be discontinued soon' };
const COLOUR_LABEL: Record<string, string> = { image: "HomeLane's finish image", ral: 'its RAL code', 'ral-design': 'its RAL Design code' };

// CIE Lab of a hex colour (D65), for "nearest shade on the sheet"
function lab(hex: string): [number, number, number] {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((u) => (u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4));
  const xyz = [(0.4124 * c[0] + 0.3576 * c[1] + 0.1805 * c[2]) / 0.95047, 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], (0.0193 * c[0] + 0.1192 * c[1] + 0.9505 * c[2]) / 1.08883];
  const f = xyz.map((t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116));
  return [116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])];
}
const deltaE = (a: string, b: string) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };

function Swatch({ s, big }: { s: BoardShade; big?: boolean }) {
  if (s.texture_url) return <div className={`cf-swatch ${big ? 'big' : ''}`} style={{ backgroundImage: `url(${s.texture_url})`, backgroundColor: s.preview_hex ?? undefined }} role="img" aria-label={`${s.name} finish image`} />;
  if (s.preview_hex) return <div className={`cf-swatch ${big ? 'big' : ''}`} style={{ background: s.preview_hex }} role="img" aria-label={`${s.name} colour`} />;
  return <div className={`cf-swatch none ${big ? 'big' : ''}`}><span>No swatch yet</span></div>;
}

function Detail({ s, all, onClose, onChanged }: { s: BoardShade; all: BoardShade[]; onClose: () => void; onChanged: () => void }) {
  const { notify, isChecker, mode, actor } = useApp();
  const { open } = useCatalogue();
  const checking = mode === 'checker' && isChecker(actor);
  const coded = s.sheet_code ? all.find((x) => x.code === s.sheet_code) : null;
  const setCode = async (code: string | null) => {
    try { await api.setSheetCode(s.code, code); notify(code ? 'Done: styles using this colour go to SpaceCraft as that sheet shade with the next release' : 'Taken off: the colour is code pending again'); onChanged(); }
    catch (e) { notify((e as Error).message, 'error'); }
  };
  const sheet = s.sheet;
  // a colour that is not on the sheet: a sheet shade of the same name first, then the nearest in the same finish by colour
  // (suggestions: which sheet shade it is, is the Category team's call)
  const same = (x: BoardShade) => x.name.toLowerCase().replace(/\s*\(.*?\)/g, '').trim() === s.name.toLowerCase().replace(/\s*\(.*?\)|\s*lacquered glass/g, '').trim();
  const pool = !sheet ? all.filter((x) => x.sheet && x.status === 'current' && (x.finish_code === s.finish_code || (s.finish_code === 'glass' && x.finish_code === 'glass'))) : [];
  const nearest = [...pool.filter(same).map((x) => ({ x, d: s.preview_hex && x.preview_hex ? deltaE(s.preview_hex, x.preview_hex) : null, name: true })),
    ...(s.preview_hex ? pool.filter((x) => !same(x) && x.preview_hex).map((x) => ({ x, d: deltaE(s.preview_hex!, x.preview_hex!) as number | null, name: false })).sort((a, b) => (a.d ?? 0) - (b.d ?? 0)) : [])].slice(0, 5);
  const row = (label: string, v: unknown) => (v == null || v === '' || (Array.isArray(v) && !v.length) ? null : <tr><th>{label}</th><td>{Array.isArray(v) ? v.join(', ') : String(v)}</td></tr>);
  return (
    <aside className="cf-detail card" aria-label={`${s.name} details`}>
      <div className="cf-detail-head">
        <h2>{s.name}</h2>
        <button className="btn ghost small" onClick={onClose} aria-label="Close">Close</button>
      </div>
      <Swatch s={s} big />
      <p className="small muted" style={{ margin: '6px 0 10px' }}>
        {s.colour_source ? <>Swatch from {COLOUR_LABEL[s.colour_source]}{s.colour_source !== 'image' ? ', a screen approximation' : ''}: <span className="mono">{s.colour_ref}</span></>
          : sheet ? 'No swatch yet: HomeLane has no finish image of it and its code names no colour standard. The vendor\'s swatch for its shade number would give one.'
          : s.source ? `Colour read off ${s.source}; approximate.` : 'Display colour only.'}
      </p>
      <table className="cf-facts"><tbody>
        {row('Shade code here', s.code)}
        {row('HomeLane code', s.hl_code)}
        {sheet && row('Also coded', sheet.also_codes)}
        {row('ERP code', s.erp_code)}
        {row('Vendor and number', [s.vendor, s.shade_no].filter(Boolean).join(' '))}
        {row('Finish', s.finish_code)}
        {row('Family and surface', [s.family, s.surface].filter(Boolean).join(', '))}
        {row('Used on', s.use_on.map((u) => USE_LABEL[u] ?? u))}
        {row('Status', s.status !== 'current' ? 'Discontinued: never offered' : sheet ? AVAIL_LABEL[s.availability ?? 'all_cities'] : 'Current (not on the sheet)')}
        {sheet && row('Sheet says', sheet.status_text)}
        {sheet && row('Limited in', sheet.limited_in)}
        {sheet && row('Edge band', [sheet.eb_code, sheet.eb_match].filter(Boolean).join(', '))}
        {sheet && row('Designs', sheet.applications)}
        {sheet && row('Ranges', sheet.ranges)}
        {sheet && row('Thickness', sheet.thickness)}
        {sheet && row('Brands', sheet.customer_type)}
        {sheet && row('Remarks', sheet.remarks)}
        {row('In use', s.used_by_skus || s.used_by_styles ? `${s.used_by_skus} live SKU${s.used_by_skus === 1 ? '' : 's'} as the default, ${s.used_by_styles} style${s.used_by_styles === 1 ? '' : 's'}` : null)}
      </tbody></table>
      {sheet && <p className="small muted">Core Finish Sheet: {sheet.tabs.map((t) => `${t.tab} row ${t.row}`).join('; ')}.</p>}
      {!sheet && coded && (
        <div className="cf-near">
          <h3>On the sheet as</h3>
          <div className="cf-near-row"><Swatch s={coded} /><div><b>{coded.name}</b><div className="small muted">{coded.hl_code ?? coded.shade_no} · {coded.vendor}</div></div></div>
          <p className="small muted">Said by {s.sheet_code_by}{s.sheet_code_at ? ` on ${new Date(s.sheet_code_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : ''}. Styles using this colour go to SpaceCraft as {coded.name}{coded.texture_url ? ', with its finish image' : ''}.</p>
          {checking && <button className="btn small ghost" onClick={() => setCode(null)}>Not this shade</button>}
        </div>
      )}
      {!sheet && !coded && (s.source || s.used_by_styles > 0 || s.used_by_skus > 0) && (
        <div className="cf-near">
          <h3>Which sheet shade is it?</h3>
          <p className="small muted">A sheet shade of the same name, then the nearest in colour in the same finish. These are suggestions: which one it is, is the Category team's call{checking ? '' : ' (switch to Checker to choose)'}. Once chosen, styles using it go to SpaceCraft as that shade, with its finish image where HomeLane has one.</p>
          {nearest.length ? nearest.map(({ x, d, name }) => (
            <div key={x.code} className="cf-near-row"><Swatch s={x} /><div><b>{x.name}</b>
              <div className="small muted">{x.hl_code ?? x.shade_no} · {x.vendor} · {name ? 'same name' : d == null ? '' : d < 6 ? 'very close' : d < 12 ? 'close' : 'nearest there is'}{d != null ? ` (ΔE ${d.toFixed(0)})` : ''}{x.texture_url ? ' · has its image' : ''}</div>
              {checking && <button className="btn small" style={{ marginTop: 4 }} onClick={() => setCode(x.code)}>It is this one</button>}</div></div>
          )) : <p className="small muted">No sheet shade of this finish to suggest yet.</p>}
        </div>
      )}
      <div className="ks-actions">
        <button className="btn small solid" onClick={() => open(`shade:${s.code}`)} title="How much it is used, what it goes into, and closing it to new designs or discontinuing it">Use and switch</button>
        <button className="btn small" onClick={() => { void navigator.clipboard?.writeText(s.code).then(() => notify(`Copied ${s.code}`), () => notify(s.code)); }}>Copy shade code</button>
      </div>
    </aside>
  );
}

/** The Core Finish board: every shade on HomeLane's Core Finish Sheet with its codes, surface and status, its swatch from
 *  HomeLane's finish image or its RAL code, and the woodwork colours not on the sheet yet. A shade's code goes into a
 *  SKU's finish options, a style or a preset. */
export function Finishes({ embedded = false }: { embedded?: boolean } = {}) {
  const [data, setData] = useState<ShadeBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [group, setGroup] = useState<string>(() => { try { return localStorage.getItem('sku-creator.finish-group') ?? 'laminate'; } catch { return 'laminate'; } });
  const [q, setQ] = useState('');
  const [surface, setSurface] = useState('');
  const [use, setUse] = useState('');
  const [swatch, setSwatch] = useState<'' | 'yes' | 'no'>('');
  const [gone, setGone] = useState(false);
  const { hideGone } = useApp();   // Hide discontinued, across the app: never shown then
  const { pickAll } = useCatalogue();
  const showGone = gone && !hideGone;
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { api.shadeBoard().then(setData).catch((e) => setError(e.message)); }, []);
  const pick = (g: string) => { setGroup(g); setSurface(''); try { localStorage.setItem('sku-creator.finish-group', g); } catch { /* private mode */ } };

  const all = data?.shades ?? [];
  const sheet = all.filter((s) => s.sheet), current = sheet.filter((s) => s.status === 'current');
  const pending = all.filter((s) => !s.sheet && s.status === 'current' && WOODWORK.includes(s.finish_code));
  const inGroup = useMemo(() => group === 'pending' ? pending
    : sheet.filter((s) => GROUPS.find((g) => g.key === group)?.finishes.includes(s.finish_code)), [group, data]);
  const surfaces = [...new Set(inGroup.map((s) => s.surface).filter((x): x is string => !!x))].sort();
  const uses = [...new Set(inGroup.flatMap((s) => s.use_on))];
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = inGroup.filter((s) => (showGone || s.status === 'current') && (!surface || s.surface === surface) && (!use || s.use_on.includes(use))
    && (!swatch || (swatch === 'yes') === !!s.preview_hex)
    && words.every((w) => [s.name, s.hl_code, s.shade_no, s.vendor, s.family, s.surface, s.erp_code].some((x) => x?.toLowerCase().includes(w))))
    .sort((a, b) => Number(b.status === 'current') - Number(a.status === 'current') || Number(!!b.preview_hex) - Number(!!a.preview_hex)
      || (a.family ?? '').localeCompare(b.family ?? '') || a.name.localeCompare(b.name));
  const sel = all.find((s) => s.code === open) ?? null;
  const n = (f: (s: BoardShade) => boolean) => current.filter(f).length;

  return (
    <div className={embedded ? 'embedded' : 'page wide'}>
      <div className="page-head">
        <div>
          {embedded ? <h2>Core finish board</h2> : <h1>Core finish board</h1>}
          <p className="muted" style={{ maxWidth: 860 }}>
            Every shade on HomeLane's Core Finish Sheet, with its HomeLane code, the vendor's shade number, its surface, its edge band and where it is sold.
            The swatch is HomeLane's own finish image where there is one (it is also the shade's texture), or the colour its RAL code stands for.
            Shades with neither say so rather than guess. Discontinued shades are kept but never offered.
            A shade's code goes into any SKU's finish options, a style or a preset.
          </p>
          {data?.imported && <p className="small muted" style={{ margin: 0 }}>Read from {data.imported.file} on {new Date(data.imported.at!).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} by {data.imported.by}. Re-read it with <code>npm run add:core-finishes -w server -- --send</code>.</p>}
        </div>
      </div>
      {error && <p className="error-text">{error}</p>}
      {data && !sheet.length && <p className="muted">The sheet hasn't been read in yet. Run <code>npm run add:core-finishes -w server -- --send</code>.</p>}
      {sheet.length > 0 && (
        <div className="cf-stats">
          <div><b>{current.length}</b><span>current shades</span></div>
          <div><b>{n((s) => s.colour_source === 'image')}</b><span>with HomeLane's image</span></div>
          <div><b>{n((s) => !!s.colour_source && s.colour_source !== 'image')}</b><span>colour from a RAL code</span></div>
          <div><b>{n((s) => !s.preview_hex)}</b><span>need a swatch</span></div>
          <div><b>{n((s) => s.availability === 'select_cities')}</b><span>select cities only</span></div>
          <div><b>{n((s) => s.availability === 'ending')}</b><span>ending soon</span></div>
          <div><b>{pending.length}</b><span>colours not on the sheet</span></div>
        </div>
      )}
      <div className="filters">
        {GROUPS.map((g) => (
          <button key={g.key} className={`chip ${group === g.key ? 'on' : ''}`} onClick={() => pick(g.key)}>
            {g.label} <span className="muted">{current.filter((s) => g.finishes.includes(s.finish_code)).length}</span>
          </button>
        ))}
        <span className="line-sep" />
        {!LOOK && <button className={`chip ${group === 'pending' ? 'on' : ''}`} onClick={() => pick('pending')} title="Woodwork colours read off homelane.com designs: their codes are not on the sheet yet">
          Not on the sheet <span className="muted">{pending.length}</span>
        </button>}
      </div>
      <div className="filters">
        <input type="search" placeholder="Name, code, shade number, vendor" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search shades" style={{ minWidth: 260 }} />
        {surfaces.length > 1 && (
          <select value={surface} onChange={(e) => setSurface(e.target.value)} aria-label="Surface">
            <option value="">Any surface</option>
            {surfaces.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        )}
        {uses.length > 1 && (
          <select value={use} onChange={(e) => setUse(e.target.value)} aria-label="Used on">
            <option value="">Any use</option>
            {uses.map((x) => <option key={x} value={x}>{USE_LABEL[x] ?? x}</option>)}
          </select>
        )}
        <select value={swatch} onChange={(e) => setSwatch(e.target.value as typeof swatch)} aria-label="Swatch">
          <option value="">With or without a swatch</option>
          <option value="yes">With a swatch</option>
          <option value="no">Needs a swatch</option>
        </select>
        {group !== 'pending' && !hideGone && <label className="small"><input type="checkbox" checked={gone} onChange={(e) => setGone(e.target.checked)} /> Show discontinued</label>}
        <span className="small muted">{shown.length} shown</span>
        {!LOOK && group !== 'pending' && shown.length > 0 && <button className="link-btn small" onClick={() => pickAll(shown.map((x) => `shade:${x.code}`))} title="Pick every shade shown, to close, discontinue or put them back in one go">Pick all shown</button>}
      </div>
      <div className={`cf-layout ${sel ? 'with-detail' : ''}`}>
        <div className="cf-grid">
          {shown.map((s) => (
            <div key={s.code} className="cf-cell">
            {group !== 'pending' && <PickBox refId={`shade:${s.code}`} label={s.name} />}
            <button className={`cf-tile ${open === s.code ? 'on' : ''} ${s.status !== 'current' ? 'gone' : ''}`} onClick={() => setOpen(open === s.code ? null : s.code)}>
              <Swatch s={s} />
              <span className="cf-name">{s.name}</span>
              <span className="cf-code">{s.hl_code ?? s.shade_no ?? (s.source ? 'code pending' : s.code)}</span>
              <span className="cf-meta">{[s.vendor, s.surface].filter(Boolean).join(' · ')}</span>
              <span className="cf-tags">
                {s.status !== 'current' && <span className="cf-tag gone">Discontinued</span>}
                {s.availability === 'ending' && <span className="cf-tag warn">Ending soon</span>}
                {s.availability === 'select_cities' && <span className="cf-tag">Select cities</span>}
                {s.colour_source === 'ral' || s.colour_source === 'ral-design' ? <span className="cf-tag">RAL colour</span> : null}
                {s.used_by_skus + s.used_by_styles > 0 && <span className="cf-tag used">In use</span>}
                {s.sheet_code && <span className="cf-tag used" title="The Category team has said which sheet shade it is">Coded</span>}
              </span>
            </button>
            </div>
          ))}
          {data && !shown.length && <p className="muted">Nothing here with these filters.</p>}
        </div>
        {sel && <Detail s={sel} all={all} onClose={() => setOpen(null)} onChanged={() => { api.shadeBoard().then(setData).catch((e) => setError(e.message)); }} />}
      </div>
    </div>
  );
}
