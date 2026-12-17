// Drilling drawn for people: hinges on the front elevation, and one shop
// drawing per panel with its holes dimensioned from the panel's origin. The
// machine files (DXF, CSV) and these drawings come from the same Drilling, so
// what a reviewer signs off is exactly what goes to the machine.

import { DRILL_RULES, type DrilledPanel, type DrillIssue, type DrillOp, type DrillPurpose, type Drilling } from './drilling.js';

export const DRILL_COLOUR: Record<DrillPurpose, string> = {
  'joint cam': '#E71C24', 'joint bolt': '#284180', dowel: '#3777B6', 'hinge cup': '#E06A00',
  'hinge plate': '#E06A00', 'shelf pin': '#8A8A8A', runner: '#2E9C8F', handle: '#000000',
};
/** Holes a reviewer checks one by one; the rest follow standard rows and are counted, not dimensioned. */
export const DIMENSIONED: DrillPurpose[] = ['hinge cup', 'hinge plate', 'handle', 'runner'];

const INK = '#1f2a44', DIM = '#646363', BAD = '#E71C24', WARN = '#B85C00';
const FONT = 'font-family="Lato, Arial, sans-serif"';
const r1 = (x: number) => Math.round(x * 10) / 10;
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

// ------------------------------------------------------------- elevation --

/**
 * Hinges over a front elevation (SVG user units = mm, y flipped as in svg.ts):
 * the door's swing lines meet at its hinge edge, each cup is drawn as a hidden
 * (dashed) circle, labelled with its height from the bottom of the door, and
 * any review issue is ringed in red.
 */
export function hingeOverlay(d: Drilling, fs: number): string {
  const out: string[] = [];
  const f = Math.max(fs * 0.62, 14);
  for (const door of d.doors) {
    const hingeX = door.edge === 'left' ? door.x0 : door.x1;
    const freeX = door.edge === 'left' ? door.x1 : door.x0;
    const mid = -(door.y0 + door.y1) / 2;
    out.push(`<polyline points="${freeX},${-door.y1} ${hingeX},${mid} ${freeX},${-door.y0}" fill="none" stroke="${DIM}" stroke-width="0.8" stroke-dasharray="10 6" vector-effect="non-scaling-stroke"/>`);
  }
  for (const m of d.hinge_marks) {
    const [x, y] = [m.at[0], -m.at[1]];
    const inward = m.edge === 'left' ? 1 : -1;
    // true cup size, but never smaller than the label can point at
    const r = Math.max(DRILL_RULES.hinge.cupDia / 2, f * 0.4);
    out.push(
      `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" fill-opacity="0.7" stroke="${DRILL_COLOUR['hinge cup']}" stroke-width="1.4" stroke-dasharray="4 2" vector-effect="non-scaling-stroke"/>`,
      `<path d="M${x - r * 0.6} ${y}h${r * 1.2}M${x} ${y - r * 0.6}v${r * 1.2}" stroke="${DRILL_COLOUR['hinge cup']}" stroke-width="0.8" vector-effect="non-scaling-stroke"/>`,
      `<text x="${x + inward * (r + f * 0.3)}" y="${y}" font-size="${f}" fill="${DRILL_COLOUR['hinge cup']}" ${FONT} text-anchor="${inward > 0 ? 'start' : 'end'}" dominant-baseline="middle">${m.from_bottom}</text>`,
    );
  }
  out.push(...issueRings(d.issues, (i) => [i.at[0], -i.at[1]], f));
  return `<g class="drill-overlay">${out.join('')}</g>`;
}

function issueRings(issues: DrillIssue[], pos: (i: DrillIssue) => [number, number], f: number): string[] {
  return issues.map((i, n) => {
    const [x, y] = pos(i);
    const c = i.level === 'error' ? BAD : WARN;
    return `<circle cx="${x}" cy="${y}" r="${f * 1.4}" fill="none" stroke="${c}" stroke-width="2.2" vector-effect="non-scaling-stroke"/>`
      + `<text x="${x + f * 1.5}" y="${y - f * 1.5}" font-size="${f}" font-weight="700" fill="${c}" ${FONT}>${n + 1}</text>`;
  });
}

// ------------------------------------------------------------ panel sheet --

export interface PanelSheetOptions {
  /** purposes to draw; all when omitted */
  show?: DrillPurpose[];
  /** purposes to dimension; DIMENSIONED when omitted */
  dims?: DrillPurpose[];
  /** this panel's review issues, numbered as in the full list */
  issues?: { n: number; issue: DrillIssue }[];
}

/**
 * One panel, seen from face A, origin at its lower left corner (X along its
 * length, Y along its width, as in the DXF and CSV). Holes from face B are
 * dashed; edge holes are drawn to depth. Hinge, handle and runner holes carry
 * ordinate dimensions from the origin: X under the panel, Y to its left.
 */
export function panelSheetSvg(p: DrilledPanel, o: PanelSheetOptions = {}): string {
  const show = new Set(o.show ?? (Object.keys(DRILL_COLOUR) as DrillPurpose[]));
  const dimSet = new Set(o.dims ?? DIMENSIONED);
  const L = p.length, W = p.width;
  const f = Math.min(Math.max(Math.max(L, W) * 0.02, 11), 36);
  const ops = p.ops.filter((x) => show.has(x.purpose));
  const dimmed = ops.filter((x) => dimSet.has(x.purpose) && (x.side === 'A' || x.side === 'B'));
  const uniq = (xs: number[]) => [...new Set(xs.map((v) => r1(v)))].sort((a, b) => a - b);
  const xs = uniq(dimmed.map((x) => x.x)), ys = uniq(dimmed.map((x) => x.y));
  const mL = (ys.length ? f * 4.5 : f * 1.5), mB = (xs.length ? f * 4.8 : f * 1.5), mT = f * 1.8, mR = f * 1.5;
  const Y = (y: number) => W - y; // panel Y up, SVG y down
  const parts: string[] = [];

  parts.push(`<rect x="0" y="0" width="${L}" height="${W}" fill="#FAF9F5" stroke="${INK}" stroke-width="1.6" vector-effect="non-scaling-stroke"/>`);
  // origin and axes
  parts.push(`<g stroke="${INK}" stroke-width="1" vector-effect="non-scaling-stroke" fill="${INK}">`
    + `<circle cx="0" cy="${W}" r="${f * 0.25}"/>`
    + `<line x1="0" y1="${W}" x2="${f * 3}" y2="${W}" vector-effect="non-scaling-stroke"/><line x1="0" y1="${W}" x2="0" y2="${W - f * 3}" vector-effect="non-scaling-stroke"/></g>`
    + `<text x="${f * 3.2}" y="${W - f * 0.3}" font-size="${f * 0.75}" fill="${INK}" ${FONT}>X</text>`
    + `<text x="${f * 0.3}" y="${W - f * 3.1}" font-size="${f * 0.75}" fill="${INK}" ${FONT}>Y</text>`);

  // extension lines for dimensioned holes
  for (const h of dimmed) {
    parts.push(`<line x1="${h.x}" y1="${Y(h.y)}" x2="${h.x}" y2="${W + f * 0.6}" stroke="${DIM}" stroke-width="0.5" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>`);
    parts.push(`<line x1="${h.x}" y1="${Y(h.y)}" x2="${-f * 0.6}" y2="${Y(h.y)}" stroke="${DIM}" stroke-width="0.5" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>`);
  }
  // holes
  for (const h of ops) parts.push(holeSvg(h, L, W, Y));
  // ordinate dimensions
  for (const x of xs) {
    parts.push(`<text x="${x}" y="${W + f * 0.9}" font-size="${f * 0.8}" fill="${DIM}" ${FONT} text-anchor="end" dominant-baseline="middle" transform="rotate(-90 ${x} ${W + f * 0.9})">${x}</text>`);
  }
  for (const y of ys) {
    parts.push(`<text x="${-f * 0.9}" y="${Y(y)}" font-size="${f * 0.8}" fill="${DIM}" ${FONT} text-anchor="end" dominant-baseline="middle">${y}</text>`);
  }
  // overall size
  parts.push(`<text x="${L / 2}" y="${-f * 0.6}" font-size="${f * 0.85}" fill="${INK}" ${FONT} text-anchor="middle">${L} x ${W} x ${p.thickness} mm · seen from face A (${esc(p.face_a)})</text>`);
  // issues
  parts.push(...(o.issues ?? []).map(({ n, issue }) => {
    const c = issue.level === 'error' ? BAD : WARN;
    return `<circle cx="${issue.x}" cy="${Y(issue.y)}" r="${f * 1.1}" fill="none" stroke="${c}" stroke-width="2.2" vector-effect="non-scaling-stroke"/>`
      + `<text x="${issue.x + f * 1.2}" y="${Y(issue.y) - f * 1.2}" font-size="${f}" font-weight="700" fill="${c}" ${FONT}>${n}</text>`;
  }));
  const vb = [-mL, -mT, L + mL + mR, W + mT + mB];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(' ')}" preserveAspectRatio="xMidYMid meet">${parts.join('')}</svg>`;
}

function holeSvg(h: DrillOp, L: number, W: number, Y: (y: number) => number): string {
  const c = DRILL_COLOUR[h.purpose];
  if (h.side === 'A' || h.side === 'B') {
    const r = Math.max(h.dia / 2, 2.5);
    return `<circle cx="${h.x}" cy="${Y(h.y)}" r="${r}" fill="${h.side === 'A' ? c : '#fff'}" fill-opacity="${h.side === 'A' ? 0.85 : 1}" stroke="${c}" stroke-width="1.2" ${h.side === 'B' ? 'stroke-dasharray="3 2"' : ''} vector-effect="non-scaling-stroke"/>`;
  }
  const [x1, y1, x2, y2] = h.side === 'X0' ? [0, h.y, h.depth, h.y] : h.side === 'XL' ? [L, h.y, L - h.depth, h.y]
    : h.side === 'Y0' ? [h.x, 0, h.x, h.depth] : [h.x, W, h.x, W - h.depth];
  return `<line x1="${x1}" y1="${Y(y1)}" x2="${x2}" y2="${Y(y2)}" stroke="${c}" stroke-width="3" vector-effect="non-scaling-stroke"/>`;
}

// ------------------------------------------------------------ review pack --

export interface ReviewPackInput {
  title: string;
  drilling: Drilling;
  /** front elevation with hingeOverlay already applied */
  elevationSvg: string;
  /** "width_mm 900, drawer_count 3", or "" for the SKU's defaults */
  configuration: string;
  generated: string;
}

/** A printable HTML pack for a review meeting: elevation with hinges, the hinge schedule, issues, then one sheet per panel. */
export function drillingReviewHtml(i: ReviewPackInput): string {
  const d = i.drilling;
  const numbered = d.issues.map((issue, k) => ({ n: k + 1, issue }));
  const S = DRILL_RULES.system32, H = DRILL_RULES.hinge;
  const row = (cells: (string | number)[], th = false) => `<tr>${cells.map((c) => `<${th ? 'th' : 'td'}>${esc(String(c))}</${th ? 'th' : 'td'}>`).join('')}</tr>`;
  const panelsFirst = [...d.panels].sort((a, b) => Number(b.ops.some((o) => o.purpose.startsWith('hinge'))) - Number(a.ops.some((o) => o.purpose.startsWith('hinge'))));
  const sheets = panelsFirst.map((p) => {
    const mine = numbered.filter((x) => x.issue.panel === p.ref);
    const dimmed = p.ops.filter((o) => DIMENSIONED.includes(o.purpose));
    const counts = Object.entries(p.ops.reduce<Record<string, number>>((a, o) => ({ ...a, [o.purpose]: (a[o.purpose] ?? 0) + 1 }), {}));
    return `<section class="sheet">
      <h2>${esc(p.ref)} <span>${p.length} x ${p.width} x ${p.thickness} mm · ${p.ops.length} holes</span></h2>
      <div class="fig">${panelSheetSvg(p, { issues: mine })}</div>
      <p class="small">Seen from face A (${esc(p.face_a)}). Solid: drilled from face A. Dashed: from face B (${esc(p.face_b)}). Lines at an edge: horizontal bores, drawn to depth. Origin at the lower left; X along the length, Y along the width, as in the DXF.</p>
      <p class="small">${counts.map(([k, v]) => `${esc(k)} ${v}`).join(' · ')}</p>
      ${dimmed.length ? `<table>${row(['Purpose', 'Face', 'X', 'Y', 'Ø x depth'], true)}${dimmed.map((o) => row([o.purpose, `${o.side} ${o.side_label}`, o.x, o.y, `${o.dia} x ${o.depth}`])).join('')}</table>` : ''}
      ${mine.length ? `<ol class="issues" start="${mine[0].n}">${mine.map((x) => `<li class="${x.issue.level}">${esc(x.issue.message)}</li>`).join('')}</ol>` : ''}
    </section>`;
  }).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(i.title)} drilling review</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: Lato, Arial, sans-serif; color: #1f2a44; background: #fff; margin: 24px; }
  h1 { font-size: 20px; margin: 0 0 4px; } h2 { font-size: 16px; margin: 0 0 8px; } h2 span { font-weight: 400; color: #646363; font-size: 13px; }
  .small { font-size: 12px; color: #646363; margin: 6px 0; }
  .fig svg { width: 100%; max-height: 62vh; }
  table { border-collapse: collapse; font-size: 12px; margin: 8px 0; } td, th { border: 1px solid #ddd; padding: 3px 8px; text-align: left; } th { background: #f4f4f4; }
  .issues li { font-size: 13px; margin: 3px 0; } .issues .error { color: #E71C24; } .issues .warning { color: #B85C00; }
  .ok { color: #284180; font-weight: 700; }
  .sheet { break-before: page; page-break-before: always; padding-top: 8px; }
  .legend span { display: inline-block; margin-right: 12px; font-size: 12px; } .legend i { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 4px; vertical-align: -1px; }
</style></head><body>
<h1>${esc(i.title)}: drilling review</h1>
<p class="small">${i.configuration ? `Configuration: ${esc(i.configuration)}. ` : 'Default configuration. '}Generated ${esc(i.generated)}. Same data as the DXF and CSV files.</p>
<p class="small">Rules: typical System 32 and cam-and-dowel conventions, not a CID or hardware template. Hinge cups Ø${H.cupDia} x ${H.cupDepth}, centred ${H.cupFromEdge} mm from the hinge edge; plates ${H.plate.spacing} mm hole centres, ${H.plate.fromFront} mm from the front; line holes Ø${S.dia} on a ${S.pitch} mm pitch, ${S.fromFront} mm from front and back. Check before machining.</p>
<div class="legend">${(Object.entries(DRILL_COLOUR) as [DrillPurpose, string][]).map(([k, c]) => `<span><i style="background:${c}"></i>${esc(k)}</span>`).join('')}</div>
<h2>Front elevation with hinges</h2>
<p class="small">Dashed lines meet at each door's hinge edge. Numbers: hinge centre height from the bottom of the door, mm. Red rings: review issues.</p>
<div class="fig">${i.elevationSvg}</div>
<h2>Hinge schedule</h2>
${d.hinge_marks.length ? `<table>${row(['Door', 'Hinge edge', 'Hinge', 'From door bottom (mm)', 'Plate on'], true)}${d.hinge_marks.map((m) => row([m.door, m.edge, m.index, m.from_bottom, m.plate_on ?? 'no panel behind'])).join('')}</table>` : '<p class="small">No hinged doors.</p>'}
<h2>Review issues</h2>
${numbered.length ? `<ol class="issues">${numbered.map((x) => `<li class="${x.issue.level}">${esc(x.issue.message)}</li>`).join('')}</ol>` : '<p class="ok">No clashes found by the review rules.</p>'}
<h2>Holes</h2>
<table>${row(['Purpose', 'Count'], true)}${d.summary.map((x) => row([x.purpose, x.count])).join('')}</table>
<ul class="small">${d.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
${sheets}
</body></html>`;
}
