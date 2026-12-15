// Line drawings of a module as Nucleus builds it: front, side and top, from its evaluated panels and fronts (npm run
// construct). x runs left to right, z up, y from the back (0) towards the front (negative); a panel spans x..x+w,
// y-d..y, z..z+h. Fronts sit on the front face. Plain SVG, no library.
window.drawModule = (c, opts = {}) => {
  const box = opts.box ?? 220, pad = 14;
  const P = c.panels.map(([name, type, t, w, h, d, x, y, z]) => ({ name, type, t, w, h, d, x, y, z }));
  const F = c.fronts.map(([name, type, w, h, x, z]) => ({ name, type, w, h, x, z }));
  const { W, H, D } = c.size;
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const tint = (p) => (/back/i.test(p.type) ? 'var(--d-back)' : /shelf|drawer/i.test(p.type) ? 'var(--d-in)' : 'var(--d-carcass)');
  // one view: rects in mm, a frame of fw x fh mm; flipped so z (or depth) runs up
  function view(title, fw, fh, rects) {
    const s = (box - pad * 2) / Math.max(fw, fh, 1);
    const vw = fw * s + pad * 2, vh = fh * s + pad * 2 + 16;
    const r = rects.map((q) => `<rect x="${(pad + q.u * s).toFixed(1)}" y="${(pad + 16 + (fh - q.v - q.h) * s).toFixed(1)}" width="${Math.max(q.w * s, 0.8).toFixed(1)}" height="${Math.max(q.h * s, 0.8).toFixed(1)}" fill="${q.fill}" fill-opacity="${q.op ?? 0.35}" stroke="${q.stroke ?? 'var(--d-line)'}" stroke-width="${q.sw ?? 0.8}"><title>${esc(q.title)}</title></rect>`).join('');
    return `<figure class="dv"><svg viewBox="0 0 ${vw.toFixed(0)} ${vh.toFixed(0)}" width="${vw.toFixed(0)}" height="${vh.toFixed(0)}" role="img" aria-label="${esc(title)}"><text x="${pad}" y="12" class="dvt">${esc(title)}</text>${r}</svg></figure>`;
  }
  const size = (p) => `${p.name}: ${Math.round(p.w)} x ${Math.round(p.h)} x ${Math.round(p.d)} mm, ${p.t} mm board`;
  // the frame each view needs: the module's size, grown to take any part outside it
  const xs = [0, W, ...P.flatMap((p) => [p.x, p.x + p.w]), ...F.flatMap((f) => [f.x, f.x + f.w])];
  const zs = [0, H, ...P.flatMap((p) => [p.z, p.z + p.h]), ...F.flatMap((f) => [f.z, f.z + f.h])];
  const us = [0, D, ...P.flatMap((p) => [-p.y, -p.y + p.d])];
  const x0 = Math.min(...xs), z0 = Math.min(...zs), u0 = Math.min(...us);
  const fw = Math.max(...xs) - x0, fh = Math.max(...zs) - z0, fd = Math.max(...us) - u0 + 20;
  const front = view(`Front ${W} x ${H}`, fw, fh, [
    ...P.map((p) => ({ u: p.x - x0, v: p.z - z0, w: p.w, h: p.h, fill: tint(p), op: 0.18, title: size(p) })),
    ...F.map((f) => ({ u: f.x - x0, v: f.z - z0, w: f.w, h: f.h, fill: 'var(--d-front)', op: 0.55, stroke: 'var(--d-front-line)', sw: 1.2, title: `${f.name} (${f.type}): ${Math.round(f.w)} x ${Math.round(f.h)} mm` })),
  ]);
  if (opts.only === 'front') return front;
  const side = view(`Side, depth ${D}`, fd, fh, [
    ...P.map((p) => ({ u: -p.y - u0, v: p.z - z0, w: p.d, h: p.h, fill: tint(p), op: 0.25, title: size(p) })),
    ...F.map((f) => ({ u: D - u0, v: f.z - z0, w: 18, h: f.h, fill: 'var(--d-front)', op: 0.55, stroke: 'var(--d-front-line)', title: `${f.name}` })),
  ]);
  const top = view('Top', fw, fd, [
    ...P.map((p) => ({ u: p.x - x0, v: fd - (-p.y - u0) - p.d, w: p.w, h: p.d, fill: tint(p), op: 0.18, title: size(p) })),
    ...F.map((f) => ({ u: f.x - x0, v: fd - (D - u0) - 18, w: f.w, h: 18, fill: 'var(--d-front)', op: 0.55, stroke: 'var(--d-front-line)', title: `${f.name}` })),
  ]);
  return `<div class="dviews">${front}${side}${top}</div>`;
};
