// Drawings (PD, 7 Nov 2026: "every drawing a designer or a factory needs comes with every configuration"): one live item
// at the Configurator's setting. Its 3D with every drilled hole, the front and side elevations, a section and the plan;
// for a role that sees factory outputs, each panel's drill sheet, the cut list and the bill of materials side by side,
// and the files. A module priced by Nucleus's bill is cut as that bill cuts it, and the drawing is checked against it.
import { useMemo, useState } from 'react';
import { get, type Drawings as D } from '../api';
import { Chip, Empty, ErrorLine, num, PageHead, Panel, Stat, useData, useToast } from '../ui';
import { Canvas } from '../canvas';
import { hashOf, parse, Picker, settingQuery, type Pick } from './Configurator';

const VIEWS = [['front', 'Front elevation'], ['side', 'Side elevation'], ['section', 'Section A-A'], ['plan', 'Plan']] as const;
type ViewKey = (typeof VIEWS)[number][0];

/** A drawing the server made, on its own sheet. */
function Sheet({ svg, label, onOpen, big }: { svg: string; label: string; onOpen?: () => void; big?: boolean }) {
  return (
    <figure className={`drw-sheet ${big ? 'big' : ''} ${onOpen ? 'click' : ''}`} onClick={onOpen} data-view={label}>
      <figcaption>{label}</figcaption>
      <div className="drw-svg" dangerouslySetInnerHTML={{ __html: svg }} />
    </figure>
  );
}

const q = (o: Record<string, string | undefined>) => Object.entries(o).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).join('&');

function Drawn({ sku, st }: { sku: string; st: Pick }) {
  const query = settingQuery(st);
  const qs = q(query);
  const { data, error, loading } = useData(() => get<D>(`/items/${encodeURIComponent(sku)}/drawings`, query), [sku, qs]);
  const [open, setOpen] = useState<ViewKey | null>(null);
  const [panel, setPanel] = useState<string | null>(null);
  const [kind, setKind] = useState('');
  const say = useToast();
  if (error && !data) return <><a href="#/drawings">Every item</a><ErrorLine error={error} /></>;
  if (!data) return <Empty>Drawing</Empty>;
  const d = data, base = `/api/items/${encodeURIComponent(sku)}`;
  const file = (f: string) => `${base}/drawings/${f}${qs ? `?${qs}` : ''}`;
  const inspect = `${base}/drawings/inspect.glb?${qs}`;
  // a bought piece has a shape but nothing cut or drilled
  const dr = d.drilling && d.drilling.panels > 0 ? d.drilling : null, cl = d.cut_list, bom = d.bom;
  const sheet = dr?.sheets?.find((x) => x.ref === panel) ?? null;
  const copy = () => navigator.clipboard?.writeText(location.href).then(() => say('Link to these drawings copied'), () => say(location.href));
  const kinds = bom?.lines ? [...new Set(bom.lines.map((l) => l.kind))] : [];
  return (
    <>
      <div className="row gap wrap conf-head">
        <a href="#/drawings" className="small">Every item</a>
        <h2><span className="mono">{d.item.code}</span> {d.item.name}</h2>
        <Chip>{d.item.category}</Chip>
        {d.basis === 'nucleus' && (d.agree
          ? <Chip tone="info">Nucleus's bill{d.product ? `, ${d.product}` : ''}</Chip>
          : <Chip tone="warn" title={d.notes.find((n) => /can't be made/.test(n))}>no Nucleus bill at this setting</Chip>)}
        {d.item.closed && <Chip tone="old" title={d.item.closed.why}>closed to new designs</Chip>}
        {st.version && <Chip tone="new">a draft, not live</Chip>}
        {loading && <span className="small muted">drawing</span>}
        <span className="grow" />
        <button className="secondary sm" onClick={copy} data-testid="drw-link">Copy link</button>
        {st.version ? <a className="button ghost sm" href="#/checkin">Back to Check-in</a> : <a className="button ghost sm" href={hashOf(sku, st, 'configure')} data-testid="drw-configure">Back to the Configurator</a>}
      </div>
      <ErrorLine error={error} />
      <div className="small muted drw-setting">
        {d.size ? `${d.size.w} wide, ${d.size.d} deep, ${d.size.h} high, mm overall` : 'No model'}
        {d.front ? ` · fronts ${d.front}` : ''}{d.carcass ? ` · carcass ${d.carcass}` : ''} · on {d.version}{d.on === 'new' ? ' (New)' : ''}
      </div>
      {!d.model && <Empty>A bought piece: it is not made here, so it has no drawings.</Empty>}
      {d.model && !dr && !cl && <div className="notice" data-testid="drw-bought">Bought as it is{/^HLS-/.test(d.item.code) ? ', from the HomeLane Store' : ''}: drawn for its size and shape only. Nothing here is cut or drilled.</div>}
      {d.model && (
        <>
          {(dr || cl) && <div className="stats">
            <Stat label="Holes" value={num(dr?.holes ?? 0, 0)} sub={dr ? `${dr.panels} panels drilled, ${dr.hinges} hinges` : 'no drilling'} />
            {cl && <Stat label="Panels" value={num(cl.totals.panels, 0)} sub={cl.source === 'nucleus' ? "Nucleus's, as its bill cuts them" : "V2's model's"} />}
            {cl && <Stat label="Board" value={`${num(cl.totals.area_sqm)} m²`} sub={`${cl.totals.sheets} sheet${cl.totals.sheets === 1 ? '' : 's'} if cut alone`} />}
            {cl && <Stat label="Edge band" value={`${num(cl.totals.edge_band_m, 1)} m`} />}
            {bom && <Stat label="SAP codes" value={`${bom.coded} of ${bom.of}`} sub="bill of materials lines" tone={bom.coded < bom.of ? 'warn' : undefined} />}
            {dr && <Stat label="Review" value={dr.issues.length ? `${dr.issues.length} to look at` : 'clear'} tone={dr.issues.some((i) => i.level === 'error') ? 'error' : dr.issues.length ? 'warn' : 'live'} sub="holes that clash, hinges on a shelf" />}
          </div>}
          {d.agree && (
            <div className={`drw-agree ${d.agree.differs.length || d.agree.not_drawn.length ? 'warn' : ''}`} data-testid="drw-agree">
              <b>{d.agree.same} of {d.agree.of}</b> of Nucleus's panels drawn at their size and thickness.
              {d.agree.differs.length > 0 && <> Drawn otherwise, mm: {d.agree.differs.map((x) => `${x.part} (bill ${x.bill}, drawn ${x.drawn})`).join('; ')}.</>}
              {d.agree.not_drawn.length > 0 && <details><summary>{d.agree.not_drawn.length} not drawn as such{d.agree.drawn_only.length ? `; ${d.agree.drawn_only.length} drawn that the bill has not` : ''}</summary>
                <div className="small">On the bill, not in the model: {d.agree.not_drawn.join('; ')}.</div>
                {d.agree.drawn_only.length > 0 && <div className="small">In the model, not on the bill: {d.agree.drawn_only.join('; ')}.</div>}
              </details>}
            </div>
          )}
          <div className="drw-top">
            <div>
              <Canvas src={inspect} height={420} holes={!!dr && dr.holes > 0} sheets={dr?.sheets ?? null} />
              {dr && <div className="drw-legend small">{dr.summary.map((x) => <span key={x.purpose}><i className={`hole-${x.purpose.replace(/\s/g, '-')}`} />{x.purpose} {x.count}</span>)}</div>}
            </div>
            {d.views && <Sheet svg={d.views.front} label={`Front elevation${dr?.hinges ? ', with hinges' : ''} and the section line`} onOpen={() => setOpen('front')} big />}
          </div>
          {d.views && <div className="drw-views">{VIEWS.filter(([k]) => k !== 'front').map(([k, label]) => <Sheet key={k} svg={d.views![k]} label={label} onOpen={() => setOpen(k)} />)}</div>}

          {!d.factory && (dr || cl) && <div className="notice">The drill sheets, the cut list, the bill of materials and the files are factory outputs: your role doesn't see them.</div>}
          {d.factory && (
            <>
              <section className="block">
                <div className="row gap wrap"><h3>Files</h3>
                  <a className="button secondary sm" href={file('pack.html')} target="_blank" rel="noreferrer" data-testid="drw-pack">Every drawing, to print</a>
                  {dr && dr.panels > 0 && <a className="button secondary sm" href={file('panels.dxf')} download data-testid="drw-dxf">Panels with their holes (DXF)</a>}
                  {dr && dr.holes > 0 && <a className="button secondary sm" href={file('homag.zip')} download data-testid="drw-homag" title="woodWOP .mpr, one per panel face; KDT reads them too. Simulate on the machine before cutting.">Homag programs (MPR)</a>}
                  {dr && dr.holes > 0 && <a className="button secondary sm" href={file('biesse.zip')} download data-testid="drw-biesse" title="bSolid .cix, one per panel face; KDT reads them too. Simulate on the machine before cutting.">Biesse programs (CIX)</a>}
                  {cl && <a className="button secondary sm" href={file('cutlist.csv')} download>Cut list (CSV)</a>}
                  {bom && <a className="button secondary sm" href={file('bom.csv')} download>Bill of materials (CSV)</a>}
                </div>
              </section>
              {dr?.sheets && dr.sheets.length > 0 && (
                <section className="block">
                  <h3>Panels, drilled <span className="small muted">each a drill sheet: tap one</span></h3>
                  <div className="tablewrap"><table className="grid small" data-testid="drw-panels"><thead><tr><th>Panel</th><th className="num">L x W x T mm</th><th className="num">Holes</th><th>What for</th></tr></thead>
                    <tbody>{dr.sheets.map((s) => (
                      <tr key={s.ref} className="click" onClick={() => setPanel(s.ref)} data-panel={s.ref}>
                        <td>{s.ref}</td><td className="num">{s.length} x {s.width} x {s.thickness}</td><td className="num">{s.holes}</td>
                        <td>{Object.entries(s.by).map(([k, n]) => <Chip key={k}>{k} {n}</Chip>)}</td>
                      </tr>
                    ))}</tbody></table></div>
                  {dr.hinge_marks.length > 0 && (
                    <details className="small"><summary>Hinge schedule, {dr.hinge_marks.length} hinges</summary>
                      <table className="grid small"><thead><tr><th>Door</th><th>Edge</th><th>Hinge</th><th className="num">From door bottom, mm</th><th>Plate on</th></tr></thead>
                        <tbody>{dr.hinge_marks.map((m) => <tr key={`${m.door}-${m.index}`}><td>{m.door}</td><td>{m.edge}</td><td>{m.index}</td><td className="num">{m.from_bottom}</td><td>{m.plate_on ?? 'no panel behind'}</td></tr>)}</tbody></table>
                    </details>
                  )}
                  {dr.issues.length > 0 && <ol className="drw-issues">{dr.issues.map((i) => <li key={i.n} className={i.level}>{i.panel}: {i.message}</li>)}</ol>}
                </section>
              )}
              {cl?.panels && (
                <div className="drw-two">
                  <section className="block">
                    <h3>Cut list <span className="small muted">{cl.source === 'nucleus' ? "Nucleus's panels at this size" : "V2's model"}</span></h3>
                    <div className="tablewrap"><table className="grid small" data-testid="drw-cutlist"><thead><tr><th>Part</th><th className="num">L x W x T</th><th>Board</th><th>Finish</th><th>Band</th></tr></thead>
                      <tbody>{cl.panels.map((p) => (
                        <tr key={p.name} data-cut={p.name}>
                          <td>{p.name}{p.qty > 1 ? ` x${p.qty}` : ''}<div className="small muted">{p.group}</div></td>
                          <td className="num">{p.length} x {p.width} x {p.thickness ?? '?'}</td>
                          <td>{p.board}</td><td>{p.finish}{p.inside && <div className="small muted">inside: {p.inside}</div>}</td>
                          <td className="small">{p.band === 'none' ? <span className="muted">none</span> : `${num(p.band_m, 2)} m`}</td>
                        </tr>
                      ))}</tbody></table></div>
                    {cl.boards && <table className="grid small drw-boards"><thead><tr><th>Board</th><th>Colour</th><th className="num">Pieces</th><th className="num">m²</th><th className="num">Sheets</th></tr></thead>
                      <tbody>{cl.boards.map((b) => <tr key={`${b.board}-${b.colour}`}><td>{b.board}</td><td>{b.colour}</td><td className="num">{b.pieces}</td><td className="num">{num(b.area_sqm)}</td><td className="num">{b.sheets} <span className="muted">({b.utilisation}%)</span></td></tr>)}</tbody></table>}
                    {cl.notes?.map((n) => <p key={n} className="small muted">{n}</p>)}
                  </section>
                  {bom?.lines && (
                    <section className="block">
                      <h3>Bill of materials <span className="small muted">{bom.coded} of {bom.of} with a SAP code</span></h3>
                      <div className="filters">
                        <button className={`tab ${!kind ? 'on' : ''}`} onClick={() => setKind('')}>All</button>
                        {kinds.map((k) => <button key={k} className={`tab ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>{k}</button>)}
                      </div>
                      <div className="tablewrap"><table className="grid small" data-testid="drw-bom"><thead><tr><th>Material</th><th className="num">Qty</th><th>SAP</th><th>On</th></tr></thead>
                        <tbody>{bom.lines.filter((l) => !kind || l.kind === kind).map((l) => (
                          <tr key={`${l.kind}-${l.description}-${l.nucleus}`}>
                            <td>{l.description}<div className="small muted">{l.kind}{l.nucleus ? `, Nucleus ${l.nucleus}` : ''}</div></td>
                            <td className="num">{num(l.qty, 2)} {l.unit}</td>
                            <td title={l.basis}>{l.sap ? <span className="mono">{l.sap}</span> : <span className="muted small">{l.basis}</span>}</td>
                            <td className="small">{l.on.slice(0, 3).join('; ')}{l.on.length > 3 ? ` and ${l.on.length - 3} more` : ''}</td>
                          </tr>
                        ))}</tbody></table></div>
                    </section>
                  )}
                </div>
              )}
            </>
          )}
          {d.notes.map((n) => <p key={n} className="small muted">{n}</p>)}
          {dr?.notes.map((n) => <p key={n} className="small muted">{n}</p>)}
        </>
      )}
      {open && d.views && (
        <Panel title={VIEWS.find(([k]) => k === open)![1]} sub={<span className="small muted">{d.title}</span>} onClose={() => setOpen(null)} wide>
          <Sheet svg={d.views[open]} label={d.title} big />
        </Panel>
      )}
      {sheet && (
        <Panel title={sheet.ref} sub={<span className="small muted">{sheet.length} x {sheet.width} x {sheet.thickness} mm, {sheet.holes} holes, seen from face A ({sheet.face_a})</span>} onClose={() => setPanel(null)} wide>
          <Sheet svg={sheet.svg} label="Drill sheet: origin at the lower left, X along the length, Y along the width, as in the DXF" big />
          <p className="small muted">Solid: drilled from face A. Dashed: from face B ({sheet.face_b}). Lines at an edge: horizontal bores, drawn to depth.</p>
          {sheet.dimensioned.length > 0 && (
            <table className="grid small"><thead><tr><th>Purpose</th><th>Face</th><th className="num">X</th><th className="num">Y</th><th className="num">Ø x depth</th></tr></thead>
              <tbody>{sheet.dimensioned.map((o, i) => <tr key={i}><td>{o.purpose}</td><td>{o.side} {o.side_label}</td><td className="num">{o.x}</td><td className="num">{o.y}</td><td className="num">{o.dia} x {o.depth}</td></tr>)}</tbody></table>
          )}
        </Panel>
      )}
    </>
  );
}

export default function Drawings({ sku, state }: { sku?: string; state?: string }) {
  const st = useMemo(() => parse(state), [state]);
  return (
    <>
      <PageHead title="Drawings" line="Any live item at any setting the Configurator allows: its 3D with every hole, elevations, a section and the plan; for the factory, each panel's drill sheet, the cut list and the bill of materials, as Nucleus's bill cuts it." />
      {sku ? <Drawn sku={sku} st={st} key={sku} /> : <Picker page="drawings" />}
    </>
  );
}
