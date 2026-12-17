// SKU Creator V3, loop L1: the sofa, one to three seats, built at any size from its rulebook (src/rules/sofa.mjs). One
// builder for the page, the checks, the GLB export and whatever places it (SpaceCraft): a configuration in, the parts out,
// every part a box in millimetres with how it is upholstered and how it swells (its `shape`: the puffiness the rulebook
// gives each kind). The 3D (web/sofa3d.js) turns each part into its soft shape; nothing here is drawn.
// Coordinates: x along the width from the left end, y up from the floor, z from the front back.
import { SOFA, FABRICS, ACCENTS, LEG_FINISHES, MODELS, CAPRIA, CONFIG_KEYS, RULES, L1_RULES_VERSION } from './rules/sofa.mjs';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r1 = (v) => Math.round(v * 10) / 10;
export { MODELS, CAPRIA };

// a configuration may tune its kinds' numbers (the sofa maker's passes do, src/sofa-maker.mjs): each number held within
// 0.4 to 2.5 times the rulebook's (0 to 60 where the rulebook's is 0), nested one level (crown, plateau, a pillow arm's top);
// labels, sources and kinds' flags are not tunable
const TUNABLE = ['arm', 'seat', 'back', 'legs'];
function tuneOf(kind, t, depth = 0) {
  const out = {};
  if (!t || typeof t !== 'object') return out;
  for (const [k, v] of Object.entries(t)) {
    const b = kind?.[k];
    if (typeof b === 'number' && Number.isFinite(+v)) out[k] = Math.round((b ? clamp(+v, Math.min(b * 0.4, b * 2.5), Math.max(b * 0.4, b * 2.5)) : clamp(+v, 0, 60)) * 10) / 10;
    else if (b && typeof b === 'object' && !Array.isArray(b) && depth < 1) { const x = tuneOf(b, v, depth + 1); if (Object.keys(x).length) out[k] = x; }
  }
  return out;
}
const merge = (a, b) => { const o = { ...a }; for (const [k, v] of Object.entries(b ?? {})) o[k] = v && typeof v === 'object' && !Array.isArray(v) && a?.[k] && typeof a[k] === 'object' ? merge(a[k], v) : v; return o; };
/** the kind a configuration uses, with its tuning */
const kindOf = (c, group) => merge(SOFA[group][c[group]], c.tune?.[group]);
export const isHex = (v) => /^#[0-9a-f]{6}$/i.test(String(v ?? ''));

/** a configuration with every choice filled from its model (the Capria when none is named), sizes as given */
export function normalise(c = {}) {
  const model = MODELS[c.model] ? c.model : c.seats && !c.model ? SOFA.size[clamp(Math.round(+c.seats), 1, 3)].model : 'capria';
  const m = MODELS[model], x = { model };
  for (const k of CONFIG_KEYS) if (k !== 'model') x[k] = c[k] ?? m[k];
  for (const k of ['seats', 'cushions', 'W', 'D', 'H', 'seatH']) x[k] = Number(x[k]);
  x.seats = clamp(Math.round(x.seats) || m.seats, 1, 3);
  x.cushions = clamp(Math.round(x.cushions) || x.seats, 1, x.seats);
  if (!SOFA.arm[x.arm]) x.arm = m.arm;
  if (!SOFA.seat[x.seat]) x.seat = m.seat;
  if (!SOFA.back[x.back]) x.back = m.back;
  if (!SOFA.legs[x.legs]) x.legs = m.legs;
  if (!FABRICS[x.fabric]) x.fabric = m.fabric;
  if (!FABRICS[x.fabric].shades[x.shade] && !isHex(x.shade)) x.shade = Object.keys(FABRICS[x.fabric].shades)[0];   // a custom shade is a colour
  if (!ACCENTS[x.accent]) x.accent = m.accent;
  if (!LEG_FINISHES[x.legFinish]) x.legFinish = m.legFinish;
  if (!SOFA.throws[x.throws]) x.throws = m.throws;
  const tune = Object.fromEntries(TUNABLE.map((g) => [g, tuneOf(SOFA[g][x[g]], c.tune?.[g])]).filter(([, v]) => Object.keys(v).length));
  if (Object.keys(tune).length) x.tune = tune;
  return x;
}
/** the model as sold, as a configuration */
export const modelConfig = (id) => normalise({ ...MODELS[id], model: id });
/** is this configuration its model exactly as the store sells it */
const asSold = (c) => { const m = MODELS[c.model]; return !c.tune && CONFIG_KEYS.every((k) => k === 'model' || String(c[k]) === String(m[k])); };

// a soft part's shape: how it swells, from its kind in the rulebook
const shapeOf = (k, extra = {}) => ({ radius: k.radius, crown: typeof k.crown === 'number' ? { x: k.crown * 0.4, y: k.crown, z: k.crown * 0.4 } : k.crown ?? { x: 0, y: 0, z: 0 },
  plateau: k.plateau ?? null, wrinkle: k.wrinkle ?? 0.8, creases: k.creases ?? 0, ...extra });

export function buildSofa(c0 = {}) {
  const c = normalise(c0), { W, D, H, seatH, seats } = c, parts = [];
  const A = kindOf(c, 'arm'), SE = kindOf(c, 'seat'), B = kindOf(c, 'back'), L = kindOf(c, 'legs'), AC = ACCENTS[c.accent];
  const aw = A.w, armTop = Math.min(A.h, H - 150);
  const seatTop = seatH, baseTop = seatTop - SE.thick, baseBot = Math.max(30, baseTop - SE.band), legH = baseBot;
  const seatW = W - 2 * aw;
  // the seat as deep as the sofa allows after its back, held to what sits well
  const seatDepth = clamp(D - B.depth, SOFA.seatDepth.min, 600), backD = D - seatDepth;
  const n = c.cushions, cw = seatW / n;
  const put = (p) => parts.push({ ...p, box: p.box.map(r1) });
  const piped = c.accent === 'piping';

  // the base under the seat: the Capria's band runs the full width under its arms; the others sit between their arms, the
  // Cassidy's a box a seat module
  const onBand = c.arm === 'block';
  if (SE.modules) for (let i = 0; i < n; i++) {
    const x0 = aw + i * cw, x1 = x0 + cw;
    put({ id: `base${i + 1}`, kind: 'softbox', mat: 'fabric', box: [x0 + 3, baseBot, 8, x1 - 3, baseTop + 4, D - 30], shape: shapeOf({ radius: 30, crown: { x: 4, y: 0, z: 10 }, plateau: SE.plateau, wrinkle: 1.5 }, SE.boxSeams ? { face: [{ face: 'front', axis: 'u', at: [0.12], depth: 2.5, width: 3 }] } : {}) });
  } else put({ id: 'base', kind: 'softbox', mat: 'fabric', box: onBand ? [4, baseBot, 10, W - 4, baseTop, D - 4] : [aw - 10, baseBot, 10, W - aw + 10, baseTop, D - 4], shape: shapeOf({ radius: 16, crown: 2 }), seams: ['top'] });
  if (AC.badge) { const b = AC.badge, bx = aw + seatW * b.at; put({ id: 'badge', kind: 'badge', mat: 'accent', box: [bx - b.w / 2, baseBot + (SE.band - b.h) / 2, 6, bx + b.w / 2, baseBot + (SE.band + b.h) / 2, 16] }); }

  // the arms
  for (const [s, x0] of [['L', 0], ['R', W - aw]]) {
    const out = s === 'L' ? -1 : 1;
    const armBot = onBand ? baseTop - 6 : baseBot;
    const flare = A.flare ? { dx: A.flare, out, y0: armBot, y1: armTop, inner: !!A.flareInner } : null;   // inner: only the inside face leans out
    if (c.arm === 'pillow') {
      // the body under the roll sits in from the sofa's side by the roll's overhang (the sheet's width is over the rolls)
      const T = A.top, bodyTop = armTop - T.thick * 0.55, bx0 = s === 'L' ? x0 + T.over : x0, bx1 = s === 'L' ? x0 + aw : x0 + aw - T.over;
      put({ id: `arm${s}`, kind: 'softbox', mat: 'fabric', box: [bx0, armBot, 0, bx1, bodyTop, D - 20], shape: shapeOf(A) });
      // the roll over it: out to the sofa's side and forward past the front, a fat bolster draping down the outside and the front
      const px0 = s === 'L' ? x0 : x0 + 6, px1 = s === 'L' ? x0 + aw - 6 : x0 + aw;
      // tipped outward (T.tilt degrees) as a quilt folded over the arm slides off it: its outer side lower than its inner (photo 1)
      put({ id: `armTop${s}`, kind: 'cushion', mat: 'fabric', box: [px0, armTop - T.thick, -T.fore, px1, armTop, D - 50], shape: shapeOf(T),
        ...(T.tilt ? { lean: { deg: 0, about: 'bottom-front' }, tilt: s === 'L' ? T.tilt : -T.tilt } : {}) });
      const fx0 = s === 'L' ? x0 + 2 : x0 + aw - 2 - T.dw, fx1 = fx0 + T.dw;
      put({ id: `armDrape${s}`, kind: 'cushion', mat: 'fabric', box: [fx0, armTop - T.thick * 0.5 - T.drape, -T.fore + 20, fx1, armTop - T.thick * 0.35, D - 110], shape: shapeOf({ radius: 30, crown: { x: 12, y: 4, z: 8 }, plateau: T.plateau, wrinkle: 6, creases: 7, wrinkleScale: T.wrinkleScale }) });
      if (T.front) put({ id: `armFold${s}`, kind: 'cushion', mat: 'fabric', box: [px0 + 8, armTop - T.thick - T.front, -T.fore - 8, px1 - 8, armTop - T.thick * 0.35, -T.fore + 75], shape: shapeOf({ radius: 40, crown: { x: 8, y: 8, z: 18 }, plateau: { m: 2.2, q: 1.2 }, wrinkle: 3, creases: 5, wrinkleScale: T.wrinkleScale }) });
    } else {
      put({ id: `arm${s}`, kind: 'softbox', mat: 'fabric', box: [x0, armBot, 0, x0 + aw, armTop, D], shape: shapeOf(A, { flare }), seams: ['front'], welt: !!(A.welt && piped) });
    }
    // what trims the arm
    if (AC.panel) {   // the Capria's leatherette panel on the arm's outer face, set into the arm's side, 10 mm proud
      const P = AC.panel, xs = s === 'L' ? [x0 - P.t * 0.4, x0 + P.t * 0.6] : [x0 + aw - P.t * 0.6, x0 + aw + P.t * 0.4];
      put({ id: `accent${s}`, kind: 'panel', mat: 'accent', side: s, box: [xs[0], baseBot - P.below, D * (1 - P.fromBack), xs[1], armTop - P.topDrop, D - P.backInset], radius: P.radius });
    }
    if (AC.kind === 'wood') {   // the Martha's walnut inlay down the arm's front, curved on it and widening as it rises (photo 2)
      const I = AC.inlay, xs = s === 'L' ? [x0 + I.outTop, x0 + I.outTop + I.wTop] : [x0 + aw - I.outTop - I.wTop, x0 + aw - I.outTop];
      put({ id: `inlay${s}`, kind: 'inlay', mat: 'accent', on: `arm${s}`, inlay: { ...I, out }, box: [xs[0], armBot + 2, -I.thick, xs[1], armTop - I.topDrop, 0] });
    }
    if (AC.kind === 'metal') {   // the Cassidy's dark steel strip down the arm's front at its outer corner, a lattice in its upper part
      const over = A.top?.over ?? 0, fx = s === 'L' ? x0 + over : x0 + aw - over - AC.frameW, yTop = A.top ? armTop - A.top.thick - (A.top.front ?? 0) + 15 : armTop - 60;
      put({ id: `band${s}`, kind: 'softbox', mat: 'metal', box: [fx, armBot - 12, -6, fx + AC.frameW, yTop, 14], shape: shapeOf({ radius: 6, crown: 0, wrinkle: 0 }) });
      const lx = fx + (AC.frameW - AC.w) / 2, ly1 = yTop - 30;
      put({ id: `lattice${s}`, kind: 'lattice', mat: 'accent', box: [lx, Math.max(armBot + 20, ly1 - AC.h), -9, lx + AC.w, ly1, 0] });
    }
  }

  // the back: a frame behind (the Capria's shows above its seat; the others' hide behind their cushions), then its cushions
  const nB = c.back === 'tight' ? 1 : n, over = B.overArm ?? 0, bx0 = aw - over, bW = seatW + 2 * over, bw = bW / nB;
  const cushD = B.cushionD ?? backD * (1 - B.frame), frameD = backD - cushD;
  if (c.back !== 'tight') {
    const frameTop = c.back === 'loose' ? Math.round(H * B.frameTop) : H - 140;
    put({ id: 'backFrame', kind: 'softbox', mat: 'fabric', box: [aw - 4, baseTop - 10, D - Math.max(120, frameD), W - aw + 4, frameTop, D], shape: shapeOf({ radius: 50, crown: 8 }), seams: ['top'] });
  }
  const tuck = c.back === 'loose' ? 14 : 22;
  for (let i = 0; i < nB; i++) {
    const x0 = bx0 + i * bw, x1 = x0 + bw, z0 = seatDepth, z1 = c.back === 'tight' ? D : z0 + cushD;
    const face = [];
    if (B.channels) face.push({ face: 'front', axis: 'u', at: B.channels.at, depth: B.channels.depth, width: B.channels.width });
    if (B.tufts) face.push(...B.tufts.map((t) => ({ face: 'front', tuft: t })));
    if (B.fold) face.push({ face: 'front', axis: 'v', at: [B.fold.v], depth: B.fold.depth, width: 22 });
    // a leatherette strap folds over each loose back's top, toward its inner side (the Capria's, photos 1, 3 and 5)
    const st = B.strap && c.accent === 'leatherette-brown' ? B.strap : null, sx = st && (i < nB / 2 ? x1 - 6 - (bw - 12) * st.fromInner : x0 + 6 + (bw - 12) * st.fromInner);
    const HR = B.headroll, top = HR ? H - HR.h * 0.8 : H;
    if (HR) put({ id: `head${i + 1}`, kind: 'cushion', mat: 'fabric', box: [x0 + 8, H - HR.h, z0 - HR.fore, x1 - 8, H, z1 - 30],
      shape: shapeOf(HR), seams: ['front'], lean: { deg: B.lean + 6, about: 'bottom-front' } });
    put({ id: `back${i + 1}`, kind: 'cushion', mat: 'fabric', box: [x0 + 4, seatTop - tuck, z0, x1 - 4, top, z1],
      shape: shapeOf(B, { face }), seams: ['front', 'back'], welt: !!(B.welt && piped), lean: { deg: B.lean, about: 'bottom-front' },
      strap: st ? { x: sx - (x0 + x1) / 2, w: st.w, drop: st.drop } : null, button: B.tufts && c.back === 'tight' ? B.tufts[0] : null });
  }
  // the seat cushions, tucked 40 under the back cushions
  for (let i = 0; i < n; i++) {
    const x0 = aw + i * cw, x1 = x0 + cw;
    put({ id: `seat${i + 1}`, kind: 'cushion', mat: 'fabric', box: [x0 + 3, baseTop - 4, 6, x1 - 3, seatTop, seatDepth + 40], shape: shapeOf(SE), seams: ['top', 'bottom'], welt: !!(SE.welt && piped) });
  }
  // the throw cushions: leaning on the back cushions, their foot on the seat, sizes as made (a cushion is a product; the
  // places across the seat follow its width)
  for (const [i, t] of SOFA.throws[c.throws].entries()) {
    const [w, h] = t.kind === 'lumbar' ? t.size : [t.size, t.size], cx = W / 2 + t.at * seatW, th = t.kind === 'lumbar' ? 120 : 150;
    const z1 = seatDepth - 20 + (t.kind === 'lumbar' ? -110 : 0), z0 = z1 - th;
    put({ id: `throw${i + 1}`, kind: 'pillow', mat: t.fabric === 'check' ? 'check' : 'fabric', box: [cx - w / 2, seatTop - 30, z0, cx + w / 2, seatTop - 30 + h, z1],
      lean: { deg: t.kind === 'lumbar' ? 10 : 16, about: 'bottom-back' }, tilt: t.tilt ?? 0, piping: t.piping === 'accent' && AC.kind === 'leather' ? 'accent' : t.piping ? 'self' : null, band: t.band === 'accent' && AC.kind === 'leather' ? 'accent' : null });
  }

  // the legs
  const leg = { mat: 'leg', finish: c.legFinish };
  if (c.legs === 'v-metal') {
    // a triangle across the width: box x from the outer bar to the inner bar's top, z its bar's thickness; out: the outer side
    for (const [s, xo] of [['L', L.inset], ['R', W - L.inset]]) for (const [e, z] of [['F', L.fromFront], ['B', D - L.fromBack - L.bar[1]]]) {
      const xi = s === 'L' ? xo + L.span : xo - L.span;
      put({ id: `legV${s}${e}`, kind: 'leg-v', ...leg, box: [Math.min(xo, xi), 0, z, Math.max(xo, xi), legH, z + L.bar[1]], bar: L.bar, out: s === 'L' ? -1 : 1 });
    }
  } else if (c.legs === 'block-feet') {
    const xs = [L.inset, W - L.inset - L.w];
    if (SE.modules) for (let i = 1; i < n; i++) xs.push(aw + i * cw - L.w - 50, aw + i * cw + 50);
    for (const x of xs) for (const z of [L.fromFront, D - L.fromFront - L.d]) put({ id: `foot${parts.length}`, kind: 'leg-block', ...leg, box: [x, 0, z, x + L.w, legH, z + L.d] });
  } else {
    const w = L.top, xs = [L.inset, W - L.inset - w], zs = [L.fromFront, D - L.fromFront - w];
    if (W > 2000) xs.push(W / 2 - w / 2);
    for (const x of xs) for (const z of zs) put({ id: `leg${parts.length}`, kind: c.legs === 'splayed-wood' ? 'leg-splay' : 'leg-taper', ...leg, box: [x, 0, z, x + w, legH, z + w], foot: L.foot,
      splay: L.splay ? { deg: L.splay, sx: x < W / 2 ? -1 : 1, sz: z < D / 2 ? -1 : 1 } : null });
  }

  const fab = FABRICS[c.fabric], m = MODELS[c.model];
  return {
    loop: 'L1', rulesVersion: L1_RULES_VERSION, config: c, W, D, H, seatH, seats, parts,
    derived: { armW: aw, armTop, seatW, seatPerPerson: Math.round(seatW / seats), seatDepth, cushions: n, cushionW: Math.round(cw), legH, baseTop, backAboveSeat: H - seatTop },
    looks: { fabric: { id: c.fabric, kind: fab.kind, label: fab.label, scan: fab.scan, mm: fab.mm, swatch: fab.swatch, colour: fab.shades[c.shade] ?? c.shade, shade: c.shade }, accent: { id: c.accent, ...AC }, legs: LEG_FINISHES[c.legFinish] },
    name: asSold(c) ? m.name : `${seats === 1 ? 'Single seater' : seats === 2 ? 'Two-seater' : 'Three-seater'} sofa, ${m.name.replace(/^Durian /, '').split(' ')[0]} style, ${W} x ${D} x ${H}`,
    asSold: asSold(c), code: asSold(c) ? m.code : null,
  };
}

/** the narrowest a sofa can be on an arm: its seats at the least a person and the two arms */
export const minW = (arm, seats = 3, w = SOFA.arm[arm].w) => Math.max(SOFA.size[seats].W.min, Math.ceil((seats * SOFA.seatPerPerson.min + 2 * w) / 10) * 10);
/** a part's top as it stands: a leaning part's height along its lean */
const topOf = (p) => p.lean ? p.box[1] + (p.box[4] - p.box[1]) * Math.cos(p.lean.deg * Math.PI / 180) : p.box[4];

/** every rule on one sofa: [{id, must, ok, text, got}] */
export function checkSofa(s) {
  const d = s.derived, inR = (v, r) => v >= r.min && v <= r.max, R = SOFA.size[s.seats];
  // what may stand outside the overall box: the Capria's panels, throws, and the Cassidy's pillow roll forward of the front
  const loose = (p) => p.kind === 'panel' || p.kind === 'pillow' || /^arm(Top|Drape|Fold)|^inlay|^band|^lattice|^head/.test(p.id);
  const got = {
    'L1.size': [inR(s.W, R.W) && inR(s.D, R.D) && inR(s.H, R.H), `${s.W} x ${s.D} x ${s.H}, ${s.seats} seat${s.seats > 1 ? 's' : ''}`],
    'L1.seat.person': [d.seatPerPerson >= SOFA.seatPerPerson.min, `${d.seatPerPerson} mm a person`],
    'L1.seat.height': [inR(s.seatH, SOFA.seatH), `${s.seatH} mm`],
    'L1.seat.depth': [inR(d.seatDepth, SOFA.seatDepth), `${d.seatDepth} mm`],
    'L1.cushions': [d.cushionW <= SOFA.cushionMax, `${d.cushions} cushion${d.cushions > 1 ? 's' : ''} of ${d.cushionW} mm`],
    'L1.back.above': [d.backAboveSeat >= 300, `${d.backAboveSeat} mm`],
    'L1.arm.below.back': [d.armTop < s.H, `arm ${d.armTop}, back ${s.H}`],
    'L1.legs.clear': [d.legH >= 60, `${d.legH} mm under the base`],
    'L1.throws.below.back': (() => { const hi = s.parts.filter((p) => p.kind === 'pillow' && topOf(p) > s.H + 40); return [!hi.length, hi.length ? hi.map((p) => `${p.id} at ${Math.round(topOf(p))}`).join(', ') : 'below']; })(),
    'L1.parts.fit': (() => { const out = s.parts.filter((p) => !loose(p) && (p.box[0] < -1 || p.box[3] > s.W + 1 || p.box[1] < -1 || topOf(p) > s.H + 1 || p.box[2] < -1 || p.box[5] > s.D + 1)); return [!out.length, out.length ? out.map((p) => p.id).join(', ') : 'all inside']; })(),
  };
  return RULES.map((r) => ({ id: r.id, must: r.must, text: r.text, ok: got[r.id][0], got: got[r.id][1] }));
}

/** the configurations the loop tests: each store sofa as sold; each at its seat count's size ends; then every arm with every
 *  back and seat, on one to three seats, at the standard size */
export function configs() {
  const out = Object.keys(MODELS).map((id) => modelConfig(id));
  for (const id of Object.keys(MODELS)) {
    const m = MODELS[id], R = SOFA.size[m.seats];
    for (const W of [minW(m.arm, m.seats), R.W.std, R.W.max]) for (const D of [R.D.min, R.D.std, R.D.max]) for (const H of [R.H.min, R.H.std, R.H.max])
      out.push({ ...m, model: id, W, D, H, seatH: Math.min(m.seatH, H - 300) });
  }
  for (const seats of [1, 2, 3]) for (const arm of Object.keys(SOFA.arm)) for (const back of Object.keys(SOFA.back)) for (const seat of Object.keys(SOFA.seat)) {
    const R = SOFA.size[seats], W = Math.max(R.W.std, minW(arm, seats));
    if (W > R.W.max) continue;   // an arm too wide for this many seats at the size they're sold
    out.push({ model: R.model, seats, cushions: seats, W, D: R.D.std, H: R.H.std, seatH: Math.min(SOFA.seatH.std, R.H.std - 300), arm, back, seat });
  }
  return out;
}
