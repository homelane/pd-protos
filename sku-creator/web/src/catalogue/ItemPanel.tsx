// One item, wherever it is opened from (the catalogue, parts, insights, a SKU's editor, the chat): a SKU or an input,
// its use by project stage, what it is made of or goes into, its group and swaps, its hardware close up in 3D, its
// history, and switching it (closed to new designs, discontinued, live again) with the impact checked first.

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../app';
import { api, type CtlImpact, type CtlItem, type CtlState } from '../lib/api';
import { LOOK } from '../lib/look';
import { CloseUp, FOCUS_LABEL, type Focus } from '../three/CloseUp';
import { day, ImpactView, inr, num, Spark, Stages, STATE, StateChip, verdictOf } from './bits';
import { useCatalogue, type OpenOpts } from './context';

type Tab = 'overview' | 'made' | '3d' | 'group' | 'history';

export function ItemPanel({ refId, opts, onClose }: { refId: string; opts: OpenOpts; onClose: () => void }) {
  const { notify, isChecker, mode, hideGone } = useApp();
  const shown = (s: { state: CtlState }) => !hideGone || s.state !== 'discontinued';
  const { source, ov, open, ask, reload } = useCatalogue();
  const [it, setIt] = useState<CtlItem | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>((opts.tab as Tab) ?? 'overview');
  const [imp, setImp] = useState<CtlImpact | null>(null);
  const [checking, setChecking] = useState<CtlState | null>(null);
  const [all, setAll] = useState(false);
  const [focus, setFocus] = useState<Focus | null>(null);
  const canMake = isChecker() && mode === 'checker';
  const load = () => api.controlItem(refId, source).then((x) => { setIt(x); setErr(null); }).catch((e) => setErr(e.message));
  const check = async (to: CtlState) => { setTab('overview'); setChecking(to); try { setImp(await api.controlImpact(refId, to, source)); } catch (e) { notify((e as Error).message, 'error'); } setChecking(null); };
  useEffect(() => { void load(); if (opts.check) void check(opts.check); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);

  const go = async (to: CtlState) => {
    const reason = prompt(`${STATE[to]}: why? (the team sees this)`, '');
    if (reason === null) return;
    try {
      const r = await api.controlPropose(refId, to, reason || null, source);
      if (canMake) { await api.controlDecide(r.id, 'make', null, source); notify(`${it?.label}: ${STATE[to].toLowerCase()}. SpaceCraft picks it up with the next catalogue sync.`); }
      else notify('Proposed. It waits for someone on the Category team (Checker mode).');
      setImp(null); void load(); reload();
    } catch (e) { notify((e as Error).message, 'error'); }
  };
  const pending = ov?.switches.find((s) => s.ref === refId && s.status === 'proposed');
  const sku = it?.kind === 'sku' ? it : null, input = it?.kind === 'input' ? it : null;
  const users = input?.users.filter(shown) ?? [], siblings = sku?.group.siblings.filter(shown) ?? [];
  const focuses = (sku ? sku.sku.closeups : input?.closeup ? [input.closeup.focus] : []) as Focus[];
  const shownFocus: Focus | null = focus ?? (focuses[0] ?? null);
  const tabs: [Tab, string][] = [['overview', 'Overview'], ['made', sku ? `Made of${sku.bom ? ` (${sku.bom.length})` : ''}` : `Goes into${input ? ` (${users.length})` : ''}`],
    ...(focuses.length ? [['3d', 'In 3D'] as [Tab, string]] : []), ...(sku ? [['group', 'Group and swaps'] as [Tab, string]] : []), ...(LOOK ? [] : [['history', 'History'] as [Tab, string]])];

  return (
    <div className="ct-drawer-wrap" onClick={onClose}>
      <aside className="ct-drawer" onClick={(e) => e.stopPropagation()} aria-label="Item">
        <button className="ct-close" onClick={onClose} aria-label="Close">×</button>
        {err && <p className="error-text">{err}</p>}
        {!it && !err && <p className="muted">Loading…</p>}
        {it && (
          <>
            <div className="ct-d-head">
              {sku?.sku.thumbnail && <img src={sku.sku.thumbnail} alt="" />}
              {input && input.input.cls === 'shade' && <span className="ct-swatch big" style={{ background: input.input.texture_url ? `url(${input.input.texture_url}) center/cover` : input.input.hex ?? '#ddd' }} />}
              <div>
                <div className="small muted mono">{it.ref}</div>
                <h2>{it.label}</h2>
                <StateChip s={it.state} because={sku ? sku.because_label : null} />
                {sku && <span className="small muted"> {sku.sku.category} · {[sku.sku.width_mm, sku.sku.depth_mm, sku.sku.height_mm].filter(Boolean).join(' × ')} mm{sku.sku.price ? ` · ${inr(sku.sku.price)}` : ''}</span>}
                {input && <span className="small muted"> {ov?.classes[input.input.cls]}{input.input.rate ? ` · ${inr(input.input.rate)} a ${input.input.unit}` : ''}{input.input.hl_code ? ` · ${input.input.hl_code}` : ''}</span>}
                {input?.input.handle && (() => { const h = input.input.handle; return (
                  <p className="small" style={{ margin: '6px 0 0' }}>{h.make_label} order no. <span className="mono">{h.order_no}</span>{h.cc_mm ? ` · ${h.cc_mm} mm centre to centre` : ''} · {[h.l_mm, h.w_mm, h.h_mm].filter((x) => x != null).join(' x ')} mm · {h.finish}{h.material ? `, ${h.material}` : ''} · <a href={h.url} target="_blank" rel="noreferrer">{h.make_label}'s page</a>. No price stated by {h.make_label} India.</p>); })()}
                <div className="ct-d-links">
                  {sku && !LOOK && <Link className="btn small ghost" to={`/sku/${sku.sku.sku_id}`} onClick={onClose}>Open the SKU</Link>}
                  {sku && it.ref.startsWith('sku:') && <Link className="btn small ghost" to={`/shop?code=${encodeURIComponent(it.ref.slice(4))}`} onClick={onClose} title={LOOK ? 'Its card in the storefront: photo, 3D and offer price' : 'Its card in the storefront: photo, 3D, offer price and why it costs what it does'}>In the storefront</Link>}
                  {!LOOK && <button className="btn small ghost" onClick={() => { ask(`Tell me about [[${it.ref}]]: how it's used, what depends on it, and anything I should act on.`); onClose(); }}>Ask Claude about it</button>}
                </div>
              </div>
            </div>
            <div className="ct-d-tabs" role="tablist">
              {tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={`ct-tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}</button>)}
            </div>

            {tab === 'overview' && (
              <>
                {it.switched && it.switched.state !== 'live' && <p className="small ct-switched">{STATE[it.switched.state]}{it.switched.by ? ` by ${it.switched.by}` : ''}{it.switched.at ? `, ${new Date(it.switched.at).toLocaleDateString('en-IN')}` : ''}{it.switched.reason ? `: ${it.switched.reason}` : ''}{it.switched.via === 'agent' ? ' (proposed by Claude)' : ''}</p>}
                {sku?.because && <p className="small ct-switched">Closed with {sku.because_label}: it can't be made without it. <button className="link-btn small" onClick={() => open(sku.because!)}>Open it</button></p>}
                {input?.input.note && <p className="small muted">{input.input.note}</p>}
                {!LOOK && <section className="ct-d-sec first">
                  <h3>Switch it</h3>
                  {pending && <p className="small ct-warn">Waiting for a Category check: {STATE[pending.state]}, proposed by {pending.proposed_by}{pending.via === 'agent' ? ' (Claude)' : ''}.</p>}
                  <div className="ct-switch-row">
                    {it.state === 'live' && <button className="btn small" disabled={!!checking} onClick={() => void check('closed_new')}>Close to new designs…</button>}
                    {it.state !== 'discontinued' && <button className="btn small" disabled={!!checking} onClick={() => void check('discontinued')}>Discontinue…</button>}
                    {it.state !== 'live' && <button className="btn small" disabled={!!checking} onClick={() => void check('live')}>Put it back…</button>}
                  </div>
                  {checking && <p className="small muted">Checking what it touches…</p>}
                  {imp && (() => {
                    const v = verdictOf(imp);
                    return (
                      <>
                        <ImpactView imp={imp} />
                        <div className="ct-switch-row">
                          <button className={`btn small ${imp.to === 'discontinued' ? 'primary' : 'solid'}`} disabled={!v.ok || !!pending} onClick={() => void go(imp.to)} title={v.ok ? undefined : v.lines[0]}>
                            {canMake ? (imp.to === 'live' ? 'Put it back now' : `${STATE[imp.to]} now`) : `Propose: ${STATE[imp.to].toLowerCase()}`}</button>
                          {!v.ok && imp.to === 'discontinued' && it.state === 'live' && <button className="btn small solid" disabled={!!pending} onClick={() => void go('closed_new')}>{canMake ? 'Close it to new designs instead' : 'Propose closing it to new designs instead'}</button>}
                          <button className="btn small ghost" onClick={() => setImp(null)}>Cancel</button>
                        </div>
                        {!canMake && <p className="small muted">Someone on the Category team makes the switch (Checker mode).</p>}
                      </>
                    );
                  })()}
                </section>}
                {!LOOK && <section className="ct-d-sec">
                  <h3>Use in six months {it.simulated && <span className="ct-sim-tag">simulated book</span>}</h3>
                  <div className="ct-kpis">
                    <div><b>{it.usage.projects}</b><span>projects and designs</span></div>
                    <div><b>{it.usage.in_flight}</b><span>in flight</span></div>
                    <div><b>{num(it.usage.units)}</b><span>{sku ? 'units' : 'units made with it'}</span></div>
                    <div><b>{day(it.usage.last)}</b><span>last used</span></div>
                  </div>
                  {ov && <Stages u={it.usage} stages={ov.stages} />}
                  <div className="ct-months"><Spark months={it.usage.months} /><span className="small muted">month by month to {day(it.as_of)}</span></div>
                </section>}
                {focuses.length > 0 && shownFocus && (
                  <section className={`ct-d-sec ${LOOK ? 'first' : ''}`}>
                    <h3>In 3D <button className="link-btn small" onClick={() => setTab('3d')}>Larger</button></h3>
                    <CloseUp skuId={sku ? sku.sku.sku_id : input!.closeup!.sku_id} versionId={sku ? sku.sku.version_id : input!.closeup!.version_id} focus={shownFocus} height={250}
                      caption={input?.closeup ? `on ${input.closeup.code}` : undefined} />
                  </section>
                )}
              </>
            )}

            {tab === '3d' && shownFocus && (
              <section className="ct-d-sec first">
                <CloseUp skuId={sku ? sku.sku.sku_id : input!.closeup!.sku_id} versionId={sku ? sku.sku.version_id : input!.closeup!.version_id} focus={shownFocus} height={460}
                  caption={input?.closeup ? `on ${input.closeup.code}, the unit that uses it most` : undefined} onFocus={sku ? setFocus : undefined} />
                <p className="small muted">Drag to look round, scroll to come closer. {focuses.includes('hinge') ? 'The door swings on its hinges where the drilling puts them. ' : ''}{focuses.includes('runner') ? 'The drawer runs out on its runners. ' : ''}</p>
                {sku && sku.bom && <p className="small">{sku.bom.filter((l) => l.group === 'Hardware' || l.group === 'Profile').map((l) => `${l.item}: ${num(l.qty)} ${l.unit}`).join(' · ')}</p>}
              </section>
            )}

            {tab === 'made' && sku && (
              <section className="ct-d-sec first">
                {sku.bom ? (
                  <table className="ct-mini"><tbody>{sku.bom.map((l, i) => (
                    <tr key={i} className={l.state !== 'live' ? 'off' : ''}>
                      <td>{l.ref ? <button className="link-btn" onClick={() => open(l.ref!)}>{l.item}</button> : l.item}</td>
                      <td className="num">{num(l.qty)} {l.unit}</td>{!LOOK && <td className="num muted">{inr(l.amount)}</td>}<td>{l.state !== 'live' && <StateChip s={l.state} />}</td>
                    </tr>))}</tbody></table>
                ) : <p className="small muted">No parts list: {sku.sku.kind === 'fixed' ? 'a bought-in or made piece priced whole' : 'no cut list for this kind'}.</p>}
                {sku.offers.filter(shown).length > 0 && (
                  <>
                    <h3 style={{ marginTop: 12 }}>What it offers</h3>
                    <div className="ct-offers">
                      {sku.offers.filter(shown).map((o, i) => (
                        <button key={i} className={`ct-offer ${o.state}`} onClick={() => open(o.ref)} title={`${o.how}${o.component ? ` (${o.component})` : ''}`}>
                          {o.hex && <i style={{ background: o.hex }} />}{o.how === 'default' ? 'Default: ' : o.how === 'stated' ? 'States: ' : ''}{o.label.split(':')[0]}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </section>
            )}

            {tab === 'made' && input && (
              <section className="ct-d-sec first">
                {users.length ? (
                  <table className="ct-mini"><tbody>{users.slice(0, all ? users.length : 14).map((u) => (
                    <tr key={u.code} className={u.state !== 'live' ? 'off' : ''}>
                      <td><button className="link-btn" onClick={() => open(`sku:${u.code}`)}>{u.code}</button> <span className="small muted">{u.how.map((h) => (h === 'built' ? 'built with' : h === 'offered' ? 'offers' : h === 'default' ? 'default' : 'states')).join(', ')}</span></td>
                      <td className="num">{u.qty != null ? `${num(u.qty)} ${u.unit}` : ''}</td>{!LOOK && <td className="num">{u.projects} proj.</td>}<td>{u.state !== 'live' && <StateChip s={u.state} />}</td>
                    </tr>))}</tbody></table>
                ) : <p className="small muted">No live SKU uses it.</p>}
                {users.length > 14 && <button className="link-btn small" onClick={() => setAll(!all)}>{all ? 'Fewer' : `All ${users.length}`}</button>}
                {input.styles.length > 0 && <p className="small">In {input.styles.length} style{input.styles.length === 1 ? '' : 's'}: {input.styles.map((s) => `${s.name} (${s.room} ${s.role})`).join('; ')}</p>}
                {input.nearest.length > 0 && (
                  <div className="ct-nearest"><span className="small muted">Nearest live shades in the same finish:</span>
                    {input.nearest.map((n) => <button key={n.ref} className="ct-offer" onClick={() => open(n.ref)}><i style={{ background: n.hex ?? '#ddd' }} />{n.label} <span className="muted">ΔE {n.d}</span></button>)}</div>
                )}
              </section>
            )}

            {tab === 'group' && sku && (
              <section className="ct-d-sec first">
                <h3>{sku.group.label}</h3>
                <p className="small muted">{sku.group.rule}</p>
                {siblings.length ? (
                  <div className="cat-tiles">{siblings.map((s) => (
                    <button key={s.code} className={`cat-tile ${s.state}`} onClick={() => open(`sku:${s.code}`)}>
                      {s.thumbnail ? <img src={s.thumbnail} alt="" loading="lazy" /> : <span className="ct-noimg" />}
                      <span className="cat-tile-code">{s.code}</span><span className="cat-tile-name">{s.name.split(',')[0]}</span>
                      {!LOOK && <span className="cat-tile-use">{s.projects} projects{s.in_flight ? ` · ${s.in_flight} in flight` : ''}</span>}
                      {s.state !== 'live' && <StateChip s={s.state} />}
                    </button>))}</div>
                ) : <p className="small ct-warn">No same-group swap: if it goes, designs that have it need re-planning, not a swap.</p>}
                {sku.needs.length > 0 && <p className="small">Serves: {sku.needs.map((n) => `${n.label} (${n.room}, ${n.live} live)`).join('; ')}</p>}
              </section>
            )}

            {tab === 'history' && (
              <section className="ct-d-sec first">
                {it.history.length ? <ul className="small ct-history">{it.history.map((h) => <li key={h.id}>{STATE[h.state]}: {h.status} · proposed by {h.proposed_by}{h.via === 'agent' ? ' (Claude)' : ''} {new Date(h.proposed_at).toLocaleDateString('en-IN')}{h.decided_by ? ` · ${h.status} by ${h.decided_by}` : ''}{h.reason ? ` · ${h.reason}` : ''}</li>)}</ul>
                  : <p className="small muted">Never switched.</p>}
                {it.in_flight_projects.length > 0 && <>
                  <h3 style={{ marginTop: 12 }}>Projects in flight that have it</h3>
                  <table className="ct-mini"><tbody>{it.in_flight_projects.map((p) => <tr key={p.id}><td className="mono">{p.id}</td><td>{p.stage_label}</td><td>booked {day(p.date)}</td><td>install by {day(p.install_by)}</td></tr>)}</tbody></table>
                </>}
              </section>
            )}
          </>
        )}
      </aside>
    </div>
  );
}

export { FOCUS_LABEL };
