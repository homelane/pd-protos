// Cut list for the configured unit: panels grouped by board, other materials,
// sheet estimates with layouts, and a CSV download.

import { cutList, cutListContext, cutListCsv, SHEET, type CutList, type GeometryIR, type MaterialSlot, type Part, type SheetPlacement } from '@sku/core';
import { useMemo, useState } from 'react';
import { useMeta } from '../lib/meta';
import { CostingView } from './CostingView';
import { DrillingView } from './DrillingView';
import type { Bundle } from '../lib/api';

interface Props {
  ir: GeometryIR;
  slots: MaterialSlot[];
  picks: Record<string, string>;
  hardware: { hardware_code: string; component: string; qty_rule?: string | null; model?: string | null; part_no?: string | null }[];
  title: string;
  /** preview colours, for the elevation in the review pack */
  colorFor?: (p: Part) => string;
  /** for "Use as price" on the costing tab */
  bundle?: Bundle; editable?: boolean; onBundle?: (b: Bundle) => void; notify?: (m: string, k?: 'error' | 'info') => void;
}

const GROUP_LABEL: Record<string, string> = { carcass: 'Carcass', back: 'Back', shelf: 'Shelf', drawer: 'Drawer box', front: 'Front', plinth: 'Plinth' };

function band(l: number, s: number) {
  if (!l && !s) return 'none';
  return [l ? `${l} long` : '', s ? `${s} short` : ''].filter(Boolean).join(', ');
}

function SheetSvg({ placed, n }: { placed: SheetPlacement[]; n: number }) {
  const L = SHEET.length, W = SHEET.width, t = SHEET.trim;
  return (
    <figure className="sheet">
      <svg viewBox={`0 0 ${L} ${W}`} preserveAspectRatio="xMidYMid meet">
        <rect x={0} y={0} width={L} height={W} fill="#FAF9F5" stroke="#646363" strokeWidth={6} />
        {placed.map((p, i) => (
          <g key={i}>
            <rect x={t + p.x} y={t + p.y} width={p.w} height={p.h} fill="#EAF4FB" stroke="#284180" strokeWidth={5} />
            {p.w > 260 && p.h > 90 && (
              <text x={t + p.x + p.w / 2} y={t + p.y + p.h / 2} fontSize={Math.min(64, p.h / 3)} textAnchor="middle" dominantBaseline="middle" fill="#284180" fontFamily="Lato, Arial, sans-serif">
                {p.label}{p.rotated ? ' ↻' : ''}
              </text>
            )}
          </g>
        ))}
      </svg>
      <figcaption>Sheet {n}</figcaption>
    </figure>
  );
}

export function CutListView(props: Props) {
  const [mode, setMode] = useState<'panels' | 'drilling' | 'costing'>('panels');
  // a hinge rule like "3 per shutter" gives a count to check against the drilling
  const hingeLine = props.hardware.find((h) => /hinge/i.test(h.component));
  const per = /(\d+)\s*per\s*(shutter|door)/i.exec(hingeLine?.qty_rule ?? '');
  const hingeRule = per ? Number(per[1]) * (props.ir.metrics.shutters ?? 0) : null;
  return (
    <div className="cutlist">
      <div className="tabs" style={{ padding: '0 0 8px', borderBottom: 'none' }}>
        <button className={`tab ${mode === 'panels' ? 'on' : ''}`} onClick={() => setMode('panels')}>Panels</button>
        <button className={`tab ${mode === 'drilling' ? 'on' : ''}`} onClick={() => setMode('drilling')}>Drilling</button>
        <button className={`tab ${mode === 'costing' ? 'on' : ''}`} onClick={() => setMode('costing')}>Costing</button>
      </div>
      {mode === 'panels' ? <CutPanels {...props} />
        : mode === 'drilling' ? <DrillingView ir={props.ir} title={props.title} hingeRule={hingeRule} colorFor={props.colorFor} />
        : <CostingView ir={props.ir} slots={props.slots} picks={props.picks} hardware={props.hardware} bundle={props.bundle} editable={props.editable} onBundle={props.onBundle} notify={props.notify} />}
    </div>
  );
}

function CutPanels({ ir, slots, picks, hardware, title }: Props) {
  const meta = useMeta();
  const [showSheets, setShowSheets] = useState(false);
  const cl: CutList = useMemo(() => {
    return cutList(ir, cutListContext(meta, slots, picks, hardware));
  }, [ir, slots, picks, hardware, meta]);

  const download = () => {
    const blob = new Blob([cutListCsv(cl, title)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${title.replace(/[^\w-]+/g, '_')}_cutlist.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const byBoard = cl.boards.map((b) => ({ b, lines: cl.panels.filter((p) => p.material === b.material && p.thickness === b.thickness && p.finish === b.finish) }));

  return (
    <div>
      <div className="cut-summary">
        <span className="metric">{cl.totals.panels} panels</span>
        <span className="metric">{cl.totals.board_area_sqm} m² board ≈ {cl.totals.sheet_share} sheets</span>
        <span className="metric">{cl.totals.edge_band_m} m edge band</span>
        <span className="spacer" />
        <button className="btn small ghost" onClick={() => setShowSheets((s) => !s)}>{showSheets ? 'Hide sheets' : 'Sheet layouts'}</button>
        <button className="btn small" onClick={download}>Download CSV</button>
      </div>
      <table className="tbl cut-table">
        <thead><tr><th>Part</th><th>Qty</th><th>L x W x T mm</th><th>Edge band</th><th>Grain</th></tr></thead>
        <tbody>
          {byBoard.map(({ b, lines }) => [
            <tr key={`h-${b.material}-${b.thickness}-${b.finish}`} className="board-row">
              <td colSpan={5}>
                <b>{b.material} {b.thickness} mm</b> · {b.finish}
                <span className="muted"> · {b.area_sqm} m², {b.sheet_share} sheet{b.sheet_share === 1 ? '' : 's'} ({b.sheets} if cut alone, {b.utilisation}% used)</span>
              </td>
            </tr>,
            ...lines.map((p, i) => (
              <tr key={`${b.material}-${b.thickness}-${b.finish}-${i}`}>
                <td>{p.name} <span className="muted small">{GROUP_LABEL[p.group]}</span></td>
                <td>{p.qty}</td>
                <td className="mono">{p.length} x {p.width} x {p.thickness}</td>
                <td className="small">{band(p.band_long, p.band_short)}</td>
                <td className="small">{p.grain === 'none' ? '' : `along ${p.grain}`}</td>
              </tr>
            )),
            showSheets && (
              <tr key={`s-${b.material}-${b.thickness}-${b.finish}`}><td colSpan={5}>
                <div className="sheets">{b.layouts.slice(0, 6).map((pl, i) => <SheetSvg key={i} placed={pl} n={i + 1} />)}</div>
              </td></tr>
            ),
          ])}
        </tbody>
      </table>

      {(cl.worktops.length > 0 || cl.glass.length > 0 || cl.profiles.length > 0 || cl.hardware.length > 0 || cl.edge_band.length > 0) && (
        <table className="facts" style={{ marginTop: 12 }}>
          <tbody>
            {cl.worktops.map((w, i) => <tr key={`w${i}`}><th>Worktop</th><td>{w.qty} x {w.length} x {w.width} x {w.thickness} mm · {w.finish} <span className="muted">(fabricated by the worktop vendor)</span></td></tr>)}
            {cl.glass.map((g, i) => <tr key={`g${i}`}><th>Glass</th><td>{g.qty} x {g.name}, {g.length} x {g.width} mm</td></tr>)}
            {cl.profiles.map((p) => <tr key={p.name}><th>Profile</th><td>{p.name}: {p.metres} m in {p.pieces} piece{p.pieces === 1 ? '' : 's'} <span className="muted">({p.cuts.join(', ')} mm)</span></td></tr>)}
            {cl.hardware.map((h) => <tr key={h.name}><th>Hardware</th><td>{h.name}: {h.qty} {h.unit}{h.source === 'rule' ? <span className="muted"> (from the SKU's quantity rule)</span> : ''}</td></tr>)}
            {cl.edge_band.map((e) => <tr key={`${e.finish}-${e.thickness}`}><th>Edge band</th><td>{e.metres} m for {e.thickness} mm {e.finish}</td></tr>)}
          </tbody>
        </table>
      )}
      <ul className="cut-notes">{cl.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
    </div>
  );
}
