// SKU Creator V3: copied from the Base Unit Lab (web/sheets.js, 10 Dec 2026), unchanged. V3 keeps its own copy.
// Base Unit Lab: the 2D drawings. A side panel's drill sheet (its inner face, as seen from inside the box, every hole in
// its purpose's colour, the groove and any notch, the heights of its rows), the plan section at the back corner (the 16 mm
// side, the groove, the 6 mm back in it, dimensioned), and a front layout's small elevation for the picker.
export const HOLE_COLOURS = { 'joint cam': '#d2452f', 'joint bolt': '#e8875f', dowel: '#2f6fd2', 'hinge cup': '#7b2fd2', 'hinge plate': '#b67be8', 'shelf pin': '#2f9a4a', runner: '#d28a2f', handle: '#333333', 'line bore': '#7d838b', 'pullout runner': '#c9662a', 'basket runner': '#a07a2a', 'corner fitting': '#2a8aa0', 'fold hinge': '#9a4fc0', carousel: '#1f7f6a', 'hanger screw': '#5a6b7d', 'lift mechanism': '#8a3f6a', 'lift arm': '#b0577f', 'seat screw': '#6b5a3a', 'push latch': '#2a6f8a' };
export const HOLE_WORDS = { 'joint bolt': 'cam-and-bolt (Minifix type) bolt', dowel: 'dowel', 'hinge plate': 'hinge mounting plate', runner: 'runner', 'shelf pin': 'shelf pin', 'line bore': '32 mm line boring', 'joint cam': 'cam housing', 'hinge cup': 'hinge cup', handle: 'handle', 'pullout runner': 'pull-out runner', 'basket runner': 'basket channel', 'corner fitting': 'corner fitting', 'fold hinge': 'fold hinge', carousel: 'carousel bearing', 'hanger screw': 'wall hanger screw', 'lift mechanism': 'lift-up mechanism', 'lift arm': 'lift-up arm', 'seat screw': 'screw down into the unit below', 'push latch': 'push-to-open latch' };
const ESC = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** a side panel's inner face, as seen from inside the box (the left side has its front edge on the left of the drawing) */
export function sideSheet(sd, { H, D, side, letter = '', px = 270, title = null, rows = true, from = 0 }) {
  // loop K5: a side run on to the floor starts below the box (from < 0)
  // the row heights go beside the back edge: on the right of a left side's drawing, on the left of a right side's
  const k = px / (H - from), pad = 16, lm = rows && side === 'R' ? pad + 26 : pad, rm = rows && side === 'L' ? pad + 26 : pad, w = lm + D * k + rm, h = (H - from) * k + pad * 2 + 14;
  const X = (u) => lm + (side === 'L' ? u : D - u) * k, Y = (v) => pad + 12 + (H - v) * k;
  // the outline, stepped where a notch is cut from the front edge
  const pts = [[D, from], [D, H], [0, H]];
  for (const n of [...(sd.notches ?? [])].sort((a, b) => b.v1 - a.v1)) pts.push([0, n.v1], [n.depth, n.v1], [n.depth, n.v0], [0, n.v0]);
  pts.push([0, from]);
  const path = `M${pts.map(([u, v]) => `${X(u).toFixed(1)},${Y(v).toFixed(1)}`).join(' L')} Z`;
  const gr = sd.groove ?? { none: true, u0: 0, u1: 0 }, gx0 = Math.min(X(gr.u0), X(gr.u1)), gw = Math.abs(X(gr.u1) - X(gr.u0)); // a side with no back has no groove
  const holes = sd.holes.map((o) => `<circle cx="${X(o.u).toFixed(1)}" cy="${Y(o.v).toFixed(1)}" r="${Math.max((o.dia / 2) * k, o.purpose === 'line bore' ? 0.9 : 1.5).toFixed(2)}" fill="${HOLE_COLOURS[o.purpose] ?? '#c00'}"><title>${ESC(HOLE_WORDS[o.purpose] ?? o.purpose)}: ${o.u} mm from the front, ${o.v} mm up, ${o.dia} mm, ${o.depth} deep</title></circle>`).join('');
  // the heights of the rows that differ from unit to unit: hinge plates, runners, a fixed shelf's joint
  const vs = [...new Set(sd.holes.filter((o) => ['hinge plate', 'runner', 'shelf pin'].includes(o.purpose) || (['pullout runner', 'basket runner', 'corner fitting'].includes(o.purpose) || (o.purpose === 'joint bolt' && o.v > 20 && o.v < H - 20))).map((o) => o.v))].sort((a, b) => a - b);
  const rx = side === 'L' ? X(D) + 4 : X(D) - 4, anchor = side === 'L' ? 'start' : 'end';
  const ticks = rows ? vs.map((v) => `<text x="${rx}" y="${(Y(v) + 3).toFixed(1)}" font-size="8.5" text-anchor="${anchor}" fill="#5d6570">${Math.round(v)}</text>`).join('') : '';
  const lb = sd.holes.filter((o) => o.purpose === 'line bore');
  const grid = rows && lb.length ? `<text x="${lm}" y="${h - 3}" font-size="8.5" fill="#5d6570">grid ${Math.min(...lb.map((o) => o.v))} to ${Math.max(...lb.map((o) => o.v))}, every 32</text>` : '';
  const fx = side === 'L' ? X(0) : X(0) - 40;
  return `<svg viewBox="0 0 ${w.toFixed(0)} ${h.toFixed(0)}" role="img" aria-label="${ESC(title ?? `${side === 'L' ? 'Left' : 'Right'} side panel`)} drilling">
    <text x="${lm}" y="11" font-size="10" font-weight="700" fill="#1d2126">${ESC(title ?? (side === 'L' ? 'Left side' : 'Right side'))}${letter ? ` · ${ESC(letter)}` : ''}</text>
    <text x="${fx.toFixed(1)}" y="${(Y(H) - 3).toFixed(1)}" font-size="8" fill="#b5532f">front edge</text>
    <path d="${path}" fill="#efe9df" stroke="#6b6459" stroke-width="1"/>
    ${gr.none ? '' : `<rect x="${gx0.toFixed(1)}" y="${Y(H).toFixed(1)}" width="${Math.max(gw, 1).toFixed(1)}" height="${((H - from) * k).toFixed(1)}" fill="#d8cdb9" stroke="#8b8172" stroke-width=".6" stroke-dasharray="2 1.5"><title>groove for the back: ${sd.groove.u1 - sd.groove.u0} mm wide, ${sd.groove.depth} deep</title></rect>`}
    ${holes}${ticks}${grid}</svg>`;
}

/** the plan section at the back corner: the side panel, its groove and the back in it, dimensioned */
export function sectionDetail({ t, tb, groove, skin = 0.3, px = 9 }) {
  // room above for the title and the side's dimension, on the right for the back's
  const ext = 44, depthZ = 40, k = px, pad = 30, top = 52, W = (t + ext + 6) * k + pad + 84, H = depthZ * k + top + pad + 10;
  const X = (x) => pad + (x + 6) * k, Y = (z) => top + (depthZ - z) * k;
  const gx0 = t - groove.depth, gz0 = groove.fromRear, gz1 = groove.fromRear + groove.width, bz0 = gz0 + (groove.width - tb) / 2, bz1 = bz0 + tb, bx0 = gx0 + 0.5;
  const rect = (x0, z0, x1, z1, fill, o = '') => `<rect x="${X(x0).toFixed(1)}" y="${Y(z1).toFixed(1)}" width="${((x1 - x0) * k).toFixed(1)}" height="${((z1 - z0) * k).toFixed(1)}" fill="${fill}" ${o}/>`;
  const dimH = (x0, x1, z, text, up = true) => `<line x1="${X(x0)}" y1="${Y(z)}" x2="${X(x1)}" y2="${Y(z)}" stroke="#b5532f" stroke-width="1" marker-start="url(#a)" marker-end="url(#a)"/><text x="${(X(x0) + X(x1)) / 2}" y="${Y(z) + (up ? -4 : 12)}" font-size="11" font-weight="700" text-anchor="middle" fill="#b5532f">${text}</text>`;
  const dimV = (z0, z1, x, text, left = true) => `<line x1="${X(x)}" y1="${Y(z0)}" x2="${X(x)}" y2="${Y(z1)}" stroke="#b5532f" stroke-width="1" marker-start="url(#a)" marker-end="url(#a)"/><text x="${X(x) + (left ? -4 : 4)}" y="${(Y(z0) + Y(z1)) / 2 + 4}" font-size="11" font-weight="700" text-anchor="${left ? 'end' : 'start'}" fill="#b5532f">${text}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Plan section at the back corner">
    <defs><pattern id="core" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#d9c09a"/><line x1="0" y1="0" x2="0" y2="6" stroke="#b89a6c" stroke-width="1.4"/></pattern>
      <pattern id="core2" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="5" height="5" fill="#e3d3b8"/><line x1="0" y1="0" x2="0" y2="5" stroke="#c3a985" stroke-width="1.2"/></pattern>
      <marker id="a" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L7,4 L0,7 Z" fill="#b5532f"/></marker></defs>
    <text x="${pad}" y="16" font-size="12" font-weight="700" fill="#1d2126">Plan section at the back corner, ${k} px to the mm</text>
    ${rect(0, 0, t, depthZ, 'url(#core)')}
    ${rect(0, 0, skin, depthZ, '#f4efe6')}${rect(t - skin, 0, t, gz0, '#f4efe6')}${rect(t - skin, gz1, t, depthZ, '#f4efe6')}
    ${rect(gx0, gz0, t + 0.05, gz1, '#ffffff')}
    ${rect(bx0, bz0, t + ext, bz1, 'url(#core2)')}${rect(bx0, bz0, t + ext, bz0 + skin, '#f7f4ee')}${rect(bx0, bz1 - skin, t + ext, bz1, '#f7f4ee')}
    <rect x="${X(0)}" y="${Y(depthZ)}" width="${t * k}" height="${depthZ * k}" fill="none" stroke="#3c3730" stroke-width="1.2"/>
    <rect x="${X(bx0)}" y="${Y(bz1)}" width="${(t + ext - bx0) * k}" height="${tb * k}" fill="none" stroke="#3c3730" stroke-width="1.2"/>
    ${dimH(0, t, depthZ + 2.2, `${t} mm side`)}
    ${dimV(bz0, bz1, t + ext + 2, `${tb} mm back`, false)}
    ${dimV(0, gz0, -2.5, `${gz0}`)}
    ${dimV(gz0, gz1, -2.5, `${groove.width}`)}
    ${dimH(gx0, t, gz1 + 3.2, `${groove.depth} deep`)}
    <text x="${X(t + 6)}" y="${Y(depthZ) + 16}" font-size="10.5" fill="#5d6570">inside the unit</text>
    <text x="${X(-5)}" y="${Y(0) + 16}" font-size="10.5" fill="#5d6570">the back edge, against the wall</text>
  </svg>`;
}

/** a front layout's small elevation, for the picker: its fronts as src/unit.mjs works them out (x0, w, y0, h, kind) */
export function layoutIcon(fronts, H, W) {
  // fronts run on to the floor (loop K5) start below 0: the icon spans from the lowest front to the counter
  const lo = Math.min(0, ...fronts.map((f) => f.y0)), w0 = 44, h0 = 53, kx = (w0 - 2) / W, ky = h0 / (H - lo);
  const fr = fronts.filter((f) => f.kind !== 'return').map((f) => {
    const x = 1 + f.x0 * kx, w = f.w * kx - 0.6, y = h0 - (f.y0 - lo + f.h) * ky, h = f.h * ky;
    const mark = f.kind === 'drawer' ? `<line x1="${x + w * 0.38}" y1="${y + 3}" x2="${x + w * 0.62}" y2="${y + 3}" stroke="#2a3138" stroke-width="1.2"/>` : '';
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="1"  fill="${f.kind === 'drawer' ? '#8fa0ae' : f.kind === 'panel' || f.kind === 'filler' ? '#d9d2c6' : '#a9b7c3'}" stroke="#55636f" stroke-width=".6"/>${mark}`;
  }).join('');
  return `<svg viewBox="0 0 ${w0} ${h0}" aria-hidden="true"><rect x=".5" y=".5" width="${w0 - 1}" height="${h0 - 1}" fill="#f3efe8" stroke="#9a9184"/>${fr}</svg>`;
}
