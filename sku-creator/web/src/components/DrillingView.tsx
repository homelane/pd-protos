// Drilling for the configured unit, drawn for review: the issues the rules
// found, the hinge schedule, and every panel as a shop drawing with its hinge,
// handle and runner holes dimensioned. The DXF / CSV downloads and the
// printable review pack come from the same data.

import {
  DIMENSIONED, DRILL_COLOUR, drilling, drillingCsv, drillingDxf, drillingReviewHtml, elevationSvg, panelSheetSvg,
  type DrillPurpose, type GeometryIR, type Part,
} from '@sku/core';
import { useMemo, useState } from 'react';

function save(name: string, body: string, type: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([body], { type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

const HINGES: DrillPurpose[] = ['hinge cup', 'hinge plate'];

export function DrillingView({ ir, title, hingeRule, colorFor }: { ir: GeometryIR; title: string; hingeRule?: number | null; colorFor?: (p: Part) => string }) {
  const d = useMemo(() => drilling(ir), [ir]);
  const present = d.summary.map((s) => s.purpose);
  const [show, setShow] = useState<Set<DrillPurpose>>(() => new Set(present.some((p) => HINGES.includes(p)) ? HINGES : present));
  const [wide, setWide] = useState<string | null>(null);
  const file = title.replace(/[^\w-]+/g, '_');
  const total = d.summary.reduce((a, s) => a + s.count, 0);
  const numbered = d.issues.map((issue, i) => ({ n: i + 1, issue }));
  const errors = d.issues.filter((i) => i.level === 'error').length;
  const panels = d.panels.filter((p) => p.ops.some((o) => show.has(o.purpose)) || numbered.some((x) => x.issue.panel === p.ref));
  const toggle = (p: DrillPurpose) => setShow((s) => { const n = new Set(s); if (n.has(p)) n.delete(p); else n.add(p); return n; });

  const openPack = () => {
    const html = drillingReviewHtml({
      title, drilling: d, configuration: '', generated: new Date().toLocaleString('en-IN'),
      elevationSvg: elevationSvg(ir, { colorFor: colorFor ?? (() => '#EDEBE6'), drilling: d }),
    });
    const w = window.open(URL.createObjectURL(new Blob([html], { type: 'text/html' })), '_blank');
    if (!w) save(`${file}_drilling_review.html`, html, 'text/html');
  };

  return (
    <div>
      <div className="cut-summary">
        <span className="metric">{total} holes on {d.panels.length} panels</span>
        {d.hinges > 0 && <span className="metric">{d.hinges} hinges</span>}
        <span className={`metric ${errors ? 'bad' : d.issues.length ? 'warn' : 'good'}`}>{d.issues.length ? `${d.issues.length} to review` : 'No clashes found'}</span>
        <span className="spacer" />
        <button className="btn small solid" onClick={openPack} title="Elevation with hinges, hinge schedule, issues and one sheet per panel, ready to print">Review pack</button>
        <button className="btn small" onClick={() => save(`${file}_drilling.dxf`, drillingDxf(d, title), 'application/dxf')}>DXF</button>
        <button className="btn small ghost" onClick={() => save(`${file}_drilling.csv`, drillingCsv(d, title), 'text/csv;charset=utf-8')}>CSV</button>
      </div>

      {hingeRule != null && hingeRule !== d.hinges && (
        <p className="small" style={{ color: '#9A4D12', margin: '0 0 8px' }}>
          Drilling places {d.hinges} hinges by door height; the SKU's hardware rule counts {hingeRule}. Update the rule so the cut list and drilling agree.
        </p>
      )}
      {numbered.length > 0 && (
        <ol className="drill-issues">
          {numbered.map(({ n, issue }) => <li key={n} className={issue.level}><b>{n}</b> {issue.message}</li>)}
        </ol>
      )}

      <div className="drill-filter" role="group" aria-label="Holes to show">
        <span className="small muted">Show</span>
        {present.map((p) => (
          <button key={p} className={`chip ${show.has(p) ? 'on' : ''}`} aria-pressed={show.has(p)} onClick={() => toggle(p)}>
            <i style={{ background: DRILL_COLOUR[p] }} />{p} {d.summary.find((s) => s.purpose === p)?.count}
          </button>
        ))}
        <button className="link-btn small" onClick={() => setShow(new Set(present))}>All</button>
        {present.some((p) => HINGES.includes(p)) && <button className="link-btn small" onClick={() => setShow(new Set(HINGES))}>Hinges only</button>}
      </div>

      {d.hinge_marks.length > 0 && (
        <details className="hinge-schedule">
          <summary className="small"><b>Hinge schedule</b> · {d.hinge_marks.length} hinges on {d.doors.length} doors</summary>
          <table className="tbl cut-table">
            <thead><tr><th>Door</th><th>Hinge edge</th><th>Hinge</th><th>From door bottom</th><th>Plate on</th></tr></thead>
            <tbody>{d.hinge_marks.map((m, i) => <tr key={i}><td>{m.door}</td><td>{m.edge}</td><td>{m.index}</td><td>{m.from_bottom} mm</td><td>{m.plate_on ?? 'no panel behind'}</td></tr>)}</tbody>
          </table>
        </details>
      )}

      <div className="drill-legend small muted">
        Each panel seen from face A, origin lower left: X along its length, Y along its width, as in the DXF. Solid: drilled from face A. Dashed: from face B. {DIMENSIONED.join(', ')} holes are dimensioned from the origin. Click a panel to enlarge it.
      </div>
      <div className="drill-panels">
        {panels.map((p) => {
          const mine = numbered.filter((x) => x.issue.panel === p.ref);
          const shown = p.ops.filter((o) => show.has(o.purpose));
          return (
            <div key={p.ref} className={`drill-panel ${wide === p.ref ? 'wide' : ''} ${mine.length ? 'has-issue' : ''}`}>
              <button className="link-btn" onClick={() => setWide(wide === p.ref ? null : p.ref)} aria-expanded={wide === p.ref}>
                <b>{p.ref}</b> <span className="muted small">{p.length} x {p.width} x {p.thickness} · {shown.length} of {p.ops.length} holes shown · A = {p.face_a}</span>
                {mine.length > 0 && <span className="error-text"> · issue {mine.map((x) => x.n).join(', ')}</span>}
              </button>
              <div className="panel-sheet" onClick={() => setWide(wide === p.ref ? null : p.ref)}
                dangerouslySetInnerHTML={{ __html: panelSheetSvg(p, { show: [...show], issues: mine }) }} />
              {wide === p.ref && shown.length > 0 && (
                <table className="tbl cut-table" style={{ marginTop: 6 }}>
                  <thead><tr><th>Purpose</th><th>Face</th><th>X</th><th>Y</th><th>Ø x depth</th></tr></thead>
                  <tbody>
                    {shown.map((o, i) => <tr key={i}><td>{o.purpose}</td><td>{o.side} <span className="muted">{o.side_label}</span></td><td>{o.x}</td><td>{o.y}</td><td>{o.dia} x {o.depth}</td></tr>)}
                  </tbody>
                </table>
              )}
            </div>
          );
        })}
      </div>
      <ul className="cut-notes">{d.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
    </div>
  );
}
