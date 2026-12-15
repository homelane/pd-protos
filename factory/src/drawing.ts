// Each shared sheet drawn to scale, every part coloured by its project, so a person can look the nest over before it is
// cut (PD, 12 Nov 2026). One drawing serves both: a printable page kept with the batch's files (sheets.html per machine)
// and the Batches screen, which reads the same page. The sheet is seen from above with the machine's origin at the lower
// left, as the programs place it; face A holes drilled on the nest are drawn where they land.
import type { Sheet } from './nesting.ts';
import { onSheet } from './nesting.ts';
import { stripsOf } from './saw.ts';

/** Fills that tell ten projects apart, in a batch's project order, with a darker stroke of each. */
const FILLS = ['#f4a6a6', '#a8c8f0', '#b5e0b0', '#f7d08a', '#d2b4ec', '#9fe0dc', '#f5b8d8', '#c9d48a', '#f0bf9b', '#b8bfd0'];
const STROKES = ['#b03030', '#2a5d9e', '#2f7a3a', '#9c6b00', '#6b3d99', '#1e7f78', '#a83c78', '#66731f', '#a65a24', '#4a5470'];

export type Colours = Map<string, { fill: string; stroke: string }>;
export function projectColours(projects: string[]): Colours {
  return new Map(projects.map((p, i) => [p, { fill: FILLS[i % FILLS.length], stroke: STROKES[i % STROKES.length] }]));
}

const esc = (s: unknown) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const tail = (id: string) => id.replace(/^.*-/, '').slice(-4);

/** One sheet as SVG, in millimetres (its own size: 2440 x 1220 or 2440 x 1800), Y up from the lower left. */
export function sheetSvg(s: Sheet, colours: Colours, saw = false): string {
  const L = s.length, W = s.width, t = s.trim;
  const Y = (y: number) => W - y; // the sheet's Y runs up; SVG's runs down
  const parts = s.placed.map((p) => {
    const c = colours.get(p.part.project) ?? { fill: '#ddd', stroke: '#666' };
    const holes = p.part.ops.filter((o) => o.side === 'A').map((o) => { const [hx, hy] = onSheet(p, o.x, o.y); return `<circle cx="${hx}" cy="${Y(hy)}" r="${Math.max(o.dia / 2, 3)}"/>`; }).join('');
    const label = `${tail(p.part.project)} ${p.part.name}`, size = `${p.part.length} x ${p.part.width}`;
    // a label only where it can be read; the tooltip always says it all
    const fs = Math.min(56, p.h * 0.3, (p.w * 0.92) / (Math.max(label.length, size.length) * 0.56));
    const cx = p.x + p.w / 2, cy = Y(p.y + p.h / 2);
    const text = fs >= 22 ? `<text x="${cx}" y="${cy - fs * 0.15}" font-size="${fs.toFixed(0)}">${esc(label)}</text><text class="sz" x="${cx}" y="${cy + fs * 0.95}" font-size="${(fs * 0.8).toFixed(0)}">${esc(size)}${p.turned ? ' ⟲' : ''}</text>` : '';
    const tip = `${p.part.project} · ${p.part.room} · ${p.part.module}\n${p.part.name}, ${p.part.length} x ${p.part.width} x ${p.part.thickness} mm${p.turned ? ', turned' : ''}\n${p.part.id} at X ${p.x}, Y ${p.y}; ${p.part.ops.filter((o) => o.side === 'A').length} holes on the nest`;
    return `<g class="part" data-project="${esc(p.part.project)}"><title>${esc(tip)}</title><rect x="${p.x}" y="${Y(p.y + p.h)}" width="${p.w}" height="${p.h}" fill="${c.fill}" stroke="${c.stroke}" stroke-width="4"/><g class="holes" fill="${c.stroke}">${holes}</g>${text}</g>`;
  }).join('');
  // on a saw: where the blade goes, rips across the sheet and crosscuts down each strip
  const half = s.kerf / 2;
  const line = (x1: number, y1: number, x2: number, y2: number) => `<line x1="${x1}" y1="${Y(y1)}" x2="${x2}" y2="${Y(y2)}"/>`;
  const cutsDrawn = saw ? stripsOf(s).map((t) => {
    // the rip below each strip's far edge, a crosscut after each piece, a recut after each row, a fourth-phase cut after
    // each part in a row
    const edge = t.y + t.width + half, hx = s.head;
    // beside a head cut, a rip runs only the length of its own part
    const [r0, r1] = hx == null ? [0, L] : t.head ? [hx, L] : [0, hx - s.kerf];
    return line(r0, edge, r1, edge) + t.pieces.map((pc) => line(pc.x + pc.len + half, t.y, pc.x + pc.len + half, t.y + t.width)
      + pc.rows.map((rw) => line(pc.x, rw.y + rw.h + half, pc.x + pc.len, rw.y + rw.h + half)
        + (rw.parts.length > 1 || rw.parts.some((p) => p.w !== pc.len) ? rw.parts.map((p) => line(p.x + p.w + half, rw.y, p.x + p.w + half, rw.y + rw.h)).join('') : '')).join('')).join('');
  }).join('') + (s.head != null ? `<line x1="${s.head - half}" y1="${Y(0)}" x2="${s.head - half}" y2="${Y(W)}" stroke-width="7" stroke-dasharray="none"/>` : '') : '';
  return `<svg class="sheet-svg" viewBox="-40 -40 ${L + 80} ${W + 110}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Sheet ${esc(s.id)}">
<style>.part text{text-anchor:middle;fill:#1f2a44;font-family:system-ui,sans-serif;font-weight:600}.part text.sz{font-weight:400;fill:#3d4660}.dim{font:28px system-ui,sans-serif;fill:#646363}</style>
<rect x="0" y="0" width="${L}" height="${W}" fill="#fbf7ef" stroke="#1f2a44" stroke-width="6"/>
<rect x="${t}" y="${t}" width="${L - 2 * t}" height="${W - 2 * t}" fill="none" stroke="#b9b4a8" stroke-width="3" stroke-dasharray="14 10"/>
${parts}
${saw ? `<g stroke="#E71C24" stroke-width="3" stroke-dasharray="18 10" opacity=".8">${cutsDrawn}</g>` : ''}
<circle cx="0" cy="${W}" r="14" fill="#E71C24"/><text class="dim" x="22" y="${W + 46}">0,0</text>
<text class="dim" x="${L}" y="${W + 46}" text-anchor="end">${s.turned ? `board turned before ripping: ${W} x ${L} as stocked, ${L} x ${W} as cut` : `${L} x ${W} mm`}, ${t} mm trim, ${s.kerf} mm blade${s.turned ? '' : `, grain along the ${L}`}${s.head != null ? `; head cut across at ${s.head - s.kerf} (solid), each part ripped on its own` : ''}</text>
</svg>`;
}

export interface SheetsPage { batch: string; date: string; factory: string; machine: string; format: string; ext: string; sheets: Sheet[]; colours: Colours; sawFile?: string | null }

/** A machine's sheets on one printable page: a legend of its projects, then each sheet with its board, yield and program. */
export function sheetsHtml(o: SheetsPage): string {
  const projects = [...new Set(o.sheets.flatMap((s) => s.placed.map((p) => p.part.project)))];
  const legend = projects.map((p) => {
    const c = o.colours.get(p)!, n = o.sheets.reduce((a, s) => a + s.placed.filter((x) => x.part.project === p).length, 0);
    const on = o.sheets.filter((s) => s.placed.some((x) => x.part.project === p)).length;
    return `<span class="key" data-project="${esc(p)}"><i style="background:${c.fill};border-color:${c.stroke}"></i>${esc(p)} <small>${n} parts on ${on} sheets</small></span>`;
  }).join('');
  const sheets = o.sheets.map((s) => {
    const ps = [...new Set(s.placed.map((p) => p.part.project))];
    return `<figure class="sheet" id="${esc(s.id)}" data-projects="${esc(ps.join(' '))}"><figcaption><b>${esc(s.id)}</b> ${esc(s.material)} ${s.thickness} mm, ${esc(s.finish)} · ${s.placed.length} parts · yield ${s.yieldPct}% · ${ps.map((p) => `<i class="dot" style="background:${o.colours.get(p)!.fill};border-color:${o.colours.get(p)!.stroke}"></i>${esc(p)}`).join(' ')} · <code>${o.sawFile ? `${esc(o.sawFile)}, its pattern` : `sheets/${esc(s.id)}.${o.ext}`}</code></figcaption>${sheetSvg(s, o.colours, !!o.sawFile)}</figure>`;
  }).join('\n');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(o.batch)} sheets</title>
<style>
body{margin:16px;font:13px/1.4 system-ui,-apple-system,sans-serif;color:#1f2a44;background:#fff}
h1{font-size:18px;margin:0 0 4px}.note{color:#646363;font-size:12px;margin:0 0 10px}
.legend{display:flex;flex-wrap:wrap;gap:6px 16px;margin:8px 0 14px}.key{display:inline-flex;align-items:center;gap:6px}.key small{color:#646363}
.key i,.dot{display:inline-block;width:14px;height:14px;border:2px solid;border-radius:3px;vertical-align:-3px}.dot{width:10px;height:10px;margin-right:3px}
.sheet{margin:0 0 18px;break-inside:avoid}.sheet figcaption{font-size:12px;margin-bottom:4px}.sheet svg{width:100%;height:auto;display:block}
code{font-size:11px;color:#646363}@media print{body{margin:8mm}.sheet{page-break-inside:avoid}}
</style></head><body>
<h1>${esc(o.batch)} · ${esc(o.factory)}, ${esc(o.machine)}</h1>
<p class="note">${o.date} · ${o.sheets.length} sheets (${o.format.toUpperCase()}). Each sheet seen from above, origin at the lower left (red dot) as the programs place it. Parts are coloured by project; ${o.sawFile ? 'red dashed lines are the saw cuts: a rip across the sheet below each strip, a crosscut after each piece, a recut after each row in a piece, and a fourth-phase cut after each part in a row. Dots are the holes, drilled later on the drilling centre' : 'dots are the holes drilled on the nest'}; ⟲ marks a part nested turned. A check sheet for people, not a program.</p>
<div class="legend">${legend}</div>
${sheets}
</body></html>
`;
}
