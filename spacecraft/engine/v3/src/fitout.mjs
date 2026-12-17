// SKU Creator V3: what goes in each drawer, worked out after the drawers are placed (src/rules/drawer-fitout.mjs).
// cfg.fitout is a list, the top drawer first: an insert's key (cutlery, plate, thali, cupsaucer), basket:<type>, or null.
// An insert sits on the drawer box's bottom; a basket takes the box's place on its own channels on the same grid line,
// so that drawer's runner holes become the channel's. Every drawer also gets the list of fit-outs it can take.
import { FITOUT, BASKETS, CHANNEL, INSERT_CLEAR, LOOSE, basketMakerFor, FITOUT_KEYS } from './rules/drawer-fitout.mjs';

const r1 = (x) => Math.round(x * 10) / 10;
const BOTTOM = 16; // the drawer box's bottom board (as drawn)

export function applyFitout({ cfg, drawers, side, sideHole, maker, W, H, D, t, run, dia, depth }) {
  const up = [...drawers].sort((a, b) => a.y0 - b.y0), top = [...up].reverse();
  const ceilOf = (d) => { const i = up.indexOf(d), next = up[i + 1]; return next ? (next.box?.y0 ?? next.y0) - 3 : H - t - 3; };
  const bm = basketMakerFor(maker), BM = BASKETS[bm];

  const work = (d, key) => {
    if (!key) return null;
    if (!d.fit || !d.box) return { key, fit: false, why: 'its drawer has no grid line' };
    const ceil = ceilOf(d), inW = d.box.w, len = d.box.length ?? run?.length ?? 470;
    if (key.startsWith('basket:')) {
      const type = key.slice(7), T = BM.types[type];
      if (!T) return { key, fit: false, why: `${BM.name} makes no ${type} basket` };
      const sz = T.sizes[W];
      if (!sz) return { key, fit: false, why: `${BM.name}'s ${T.label} is made for ${Object.keys(T.sizes).join(', ')} mm cabinets` };
      const [bw, bd, bh, article] = sz, y0 = r1(d.row - CHANNEL.above);
      const fit = y0 + bh <= ceil + 0.01 && D >= BM.minDepth;
      return { key, kind: 'basket', maker: bm, name: `${BM.name} ${T.label}`, article, material: BM.material, w: bw, l: bd, h: bh,
        x0: r1((W - bw) / 2), x1: r1((W + bw) / 2), y0, z1: D - 4, z0: D - 4 - bd, channel: d.row, fit,
        why: fit ? '' : y0 + bh > ceil ? `${bh} mm high, ${r1(ceil - y0)} mm of room` : `needs a ${BM.minDepth} mm deep cabinet` };
    }
    const F = FITOUT[key]; if (!F) return { key, fit: false, why: 'not a fit-out' };
    const floor = d.box.y0 + BOTTOM, opening = ceil - d.box.y0;
    if (key === 'cutlery') {
      const w = r1(inW - 4), band = F.bands.find(([lo, hi]) => w <= hi && w >= lo) ?? F.bands.find(([, hi]) => hi >= w);
      const dband = (F.depths.find(([L]) => L === len) ?? F.depths.filter(([L]) => L <= len).pop())?.[1];
      const l = dband ? Math.min(dband[1], len - 10) : null, article = F.articles.find((a) => w >= a.w[0] && w <= a.w[1] && l >= a.d[0] && l <= a.d[1])?.article ?? null;
      const fit = !!band && !!dband && w >= F.bands[0][0] && d.box.h >= F.minSide && floor + F.h <= ceil + 0.01;
      const n = Math.max(3, Math.floor(w / F.bay)), x0 = r1((W - w) / 2), z1 = D - 4 - 8, z0 = l ? z1 - l : z1;
      const slots = Array.from({ length: n }, (_, i) => r1(x0 + (i * w) / n));
      return { key, kind: 'insert', maker: 'hettich', name: F.name, article, material: F.material, w, l, h: F.h, band, x0, x1: r1(x0 + w), y0: floor, z0, z1,
        compartments: n + 1, dividers: slots.slice(1), knife: F.knifeTray, fit,
        why: fit ? '' : !dband ? `no tray for a ${len} mm runner` : d.box.h < F.minSide ? `the box's ${d.box.h} mm sides are under its ${F.minSide}` : !band ? `${w} mm is outside its widths` : 'no room above the box' };
    }
    const sizes = Object.entries(F.sizes).filter(([, [w]]) => w <= inW - INSERT_CLEAR).sort((a, b) => b[1][0] - a[1][0]);
    if (!sizes.length) return { key, fit: false, why: `the box is ${inW} mm inside; ${F.name} is made for ${Object.keys(F.sizes).join(', ')} mm cabinets` };
    const [cab, [w, l, h]] = sizes[0], spare = r1((inW - w) / 2);
    const fit = floor + h <= ceil + 0.01 && l <= len, short = opening < F.minOpening - 0.01;
    return { key, kind: 'insert', maker: 'hettich', name: F.name, article: F.article, material: F.material, cabinet: Number(cab), holds: F.holds[cab] ?? null,
      w, l, h, x0: r1((W - w) / 2), x1: r1((W + w) / 2), y0: floor, z1: D - 4 - 8, z0: D - 4 - 8 - l, spare, loose: spare > LOOSE, opening: r1(opening), short, minOpening: F.minOpening, fit,
      why: fit ? '' : l > len ? `${l} mm deep, on a ${len} mm runner` : `${h} mm high, ${r1(ceil - floor)} mm of room` };
  };

  const asked = Array.isArray(cfg.fitout) ? cfg.fitout : [];
  const fitout = top.map((d, i) => {
    d.fitOptions = FITOUT_KEYS.filter((k) => work(d, k)?.fit);
    const f = work(d, asked[i] ?? null);
    d.fitout = f;
    if (f?.kind === 'basket' && f.fit) {
      // the basket's channels in place of the drawer's runners, on the same line
      for (const s of ['L', 'R']) side[s].holes = side[s].holes.filter((h) => !(h.purpose === 'runner' && Math.abs(h.v - d.row) < 0.05));
      for (const s of ['L', 'R']) for (const u of CHANNEL.holes) sideHole(s, 'basket runner', u, d.row, dia, depth);
    }
    return f ? { drawer: d.name, index: i, ...f } : null;
  });
  return fitout;
}
