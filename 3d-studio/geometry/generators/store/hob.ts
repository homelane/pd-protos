// A hob (cooktop) modelled to its product (PD, 15 Nov 2026: "continue the same loop for 4 to 5 more categories", wave
// B of docs/3d-next-passes.md). The stand-ins drew a hob as a flat box; this draws what tells one from another: the
// top (black or coloured glass, or steel), its burners (one to five, in a row, two by two, or round a big wok burner;
// brass or black caps on their rings) or an induction or ceramic hob's zones, the pan supports (cast iron, one per
// burner or one across all, or wire), the knobs (along the front or at the right), the body under the counter, a logo.
// Its settings are read off its photos by Claude; its size is the stated W x D x H, the body under the top.
// Millimetres; x centred, y up from the body's bottom, z from the back toward the person cooking.

import { boxFrom, cylinder, extrude, lathe, measure, type Part, type PartFinish } from '../../ir.js';
import { b, choice, fitting, flag, n, num, s, type GeneratorDef } from '../types.js';
import { colour, hex, tone } from './shared.js';

const sat = (c: string, f: PartFinish = 'satin'): Partial<Part> => ({ color: c, finish: f });
const named = (name: string) => ({ cut: { name, group: 'hardware' as const } });

export const HOB_LAYOUTS: [string, string][] = [
  ['row', 'In a row, left to right'],
  ['square', 'Two by two (four burners), or two at the back and one at the front (three)'],
  ['wok', 'Round a big wok burner in the middle'],
  ['triangle', 'Three in a shallow triangle: two at the front sides, the middle one set back'],
];

export const hobDesign: GeneratorDef = {
  key: 'appliance.hob@1',
  label: 'Hob or cooktop, modelled to its product',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: { w: 700, d: 500, h: 120 },
  description: 'A hob modelled to its product: the glass or steel top, its gas burners (one to five, their caps and rings) or induction zones, the pan supports, the knobs, the body under it, a logo. Built to the stated size, in its own colours.',
  params: [
    choice('kind', 'Kind', 'gas', [['gas', 'Gas burners'], ['induction', 'Induction or ceramic: flat zones on glass']]),
    choice('mount', 'Mounted', 'built_in', [['built_in', 'Built in: set into the counter, its body under it'], ['cooktop', 'A cooktop: free standing on the counter, its steel body showing, on feet']]),
    colour('body_colour', 'Cooktop: the body\'s colour (hex)', '#b9bdc3'),
    choice('outline', 'The top\'s outline', 'rect', [['rect', 'Rectangular'], ['shaped', 'Shaped: its front and back edges curving round each burner']]),
    num('burners', 'Burners or zones', 4, 1, 5, 1),
    choice('layout', 'Burners: laid out', 'row', HOB_LAYOUTS),
    colour('top_colour', 'Top colour (hex; black glass is near black, steel a mid grey)', '#16181b'),
    choice('top_finish', 'Top', 'gloss', [['gloss', 'Glass (toughened, glossy)'], ['metal', 'Steel']]),
    num('top_mm', 'Top: thickness', 8, 1, 14, 1),
    num('corner_mm', 'Top: corners rounded, mm', 6, 0, 40, 1),
    flag('frame', 'A steel frame round the top\'s edge', false),
    num('big_pct', 'The big (wok) burner\'s size, % of a normal one', 135, 100, 180, 1, '%'),
    choice('big_at', 'The big burner: which', 'middle', [['middle', 'The middle one (or the back left of two by two)'], ['left', 'The left one'], ['right', 'The right one'], ['none', 'All the same size']]),
    num('small_pct', 'The smallest burner\'s size, % of a normal one (a simmer burner)', 100, 55, 100, 1, '%'),
    choice('cap', 'Burner caps', 'black', [['black', 'Black enamel'], ['brass', 'Brass'], ['steel', 'Steel']]),
    flag('rings', 'A dish round each burner (its tray)', true),
    colour('ring_colour', 'The dishes\' colour (hex; steel a light grey, black enamel near black)', '#b9bdc3'),
    choice('supports', 'Pan supports', 'single', [['single', 'Cast iron, one over each burner (square)'], ['round', 'Round: a ring over each burner on its fingers'], ['bridge', 'Cast iron across all the burners'], ['wire', 'Thin wire'], ['none', 'None']]),
    colour('support_colour', 'Pan support colour (hex)', '#1d1e20'),
    choice('knobs', 'Knobs', 'front', [['front', 'Along the front edge'], ['front_right', 'Grouped at the front right'], ['right', 'In a column at the right'], ['touch', 'Touch keys (induction)'], ['side', 'On the body\'s front, under the top']]),
    colour('knob_colour', 'Knob colour (hex)', '#c7cbd0'),
    flag('knob_rims', 'A chrome rim round each knob', false),
    colour('zone_colour', 'Induction: the zones\' printed rings (hex)', '#8a9097'),
    flag('logo', 'A logo', true),
    colour('logo_colour', 'Logo colour (hex)', '#c7cbd0'),
  ],
  hiddenParams: (p) => {
    const ind = s(p.kind, 'gas') === 'induction';
    return [
      ...(ind ? ['cap', 'rings', 'supports', 'support_colour', 'big_pct', 'knob_colour'] : ['zone_colour']),
      ...(!ind && s(p.supports, 'single') === 'none' ? ['support_colour'] : []), ...(s(p.mount, 'built_in') === 'cooktop' ? [] : ['body_colour']), ...(b(p.logo, true) ? [] : ['logo_colour']),
    ];
  },
  slots: [],
  mountFor: (p) => (s(p.mount, 'built_in') === 'cooktop' ? 'countertop' : 'hosted'),
  build(ctx) {
    const p = ctx.params, W = ctx.dims.w || 700, D = ctx.dims.d || 500, H = ctx.dims.h || 120, P: Part[] = [];
    const ind = s(p.kind, 'gas') === 'induction', nb = Math.round(Math.min(5, Math.max(1, n(p.burners, 4)))), lay = s(p.layout, 'row');
    const tc = hex(p.top_colour, '#16181b'), tf = s(p.top_finish, 'gloss') === 'metal' ? 'metal' : 'gloss', tt = Math.min(n(p.top_mm, 8), 14);
    const knobs = s(p.knobs, ind ? 'touch' : 'front'), kc = hex(p.knob_colour, '#c7cbd0');
    // the parts above the top (supports, caps, knobs) take some of the stated height; the body takes the rest
    const above = ind ? (['front', 'right'].includes(knobs) ? 24 : 2) : s(p.supports, 'single') === 'none' ? 24 : 36, ty = Math.max(30, H - above - tt);
    const y1 = ty + tt, cook = s(p.mount, 'built_in') === 'cooktop', shaped = s(p.outline, 'rect') === 'shaped';
    // where the burners go: the cooking area leaves room for the knobs at the front or the right
    const kRight = knobs === 'right', kFront = knobs === 'front' || knobs === 'front_right' || knobs === 'touch';
    const ax0 = -W / 2 + 30, ax1 = W / 2 - (kRight ? 110 : 30), az0 = 30, az1 = D - (kFront ? 90 : 30);
    const aw = ax1 - ax0, ad = az1 - az0, cx = (ax0 + ax1) / 2, cz = (az0 + az1) / 2;
    const base = Math.min(ind ? 200 : 95, aw / Math.max(1, lay === 'row' ? nb : 2) * (ind ? 0.85 : 0.7), ad * (ind ? 0.48 : 0.55));
    const big = base * (ind ? 1.25 : Math.min(180, Math.max(100, n(p.big_pct, 135))) / 100);
    const spots: { x: number; z: number; d: number }[] = [];
    if (nb === 1) spots.push({ x: cx, z: cz, d: big });
    else if (lay === 'triangle' && nb === 3) { for (const [fx, fz] of [[0.18, 0.66], [0.5, 0.34], [0.82, 0.66]]) spots.push({ x: ax0 + aw * fx, z: az0 + ad * fz, d: base }); }
    else if (lay === 'row' || nb === 2) for (let i = 0; i < nb; i++) spots.push({ x: ax0 + aw * (i + 0.5) / nb, z: cz, d: base });
    else if (lay === 'wok') {
      spots.push({ x: cx, z: cz, d: big });
      const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].slice(0, nb - 1);
      for (const [sx, sz] of corners) spots.push({ x: cx + sx * aw * 0.33, z: cz + sz * ad * 0.28, d: base * 0.9 });
    } else {
      const back = nb === 3 ? 2 : Math.ceil(nb / 2), front = nb - back;
      for (let i = 0; i < back; i++) spots.push({ x: ax0 + aw * (i + 0.5) / back, z: az0 + ad * 0.27, d: base });
      for (let i = 0; i < front; i++) spots.push({ x: ax0 + aw * (i + 0.5) / front, z: az0 + ad * 0.75, d: base });
    }
    // which burner is the big one, and a smaller simmer burner (the wok layout keeps its big one in the middle)
    if (nb > 1 && lay !== 'wok') {
      const ba = s(p.big_at, 'middle'), bySide = [...spots].sort((a2, b2) => a2.x - b2.x || a2.z - b2.z);
      const bigOne = ba === 'none' ? null : ba === 'left' ? bySide[0] : ba === 'right' ? bySide[bySide.length - 1]
        : lay === 'square' ? spots[0] : [...spots].sort((a2, b2) => Math.abs(a2.x - cx) - Math.abs(b2.x - cx))[0];
      if (bigOne) bigOne.d = big;
      const small = Math.min(100, Math.max(55, n(p.small_pct, 100))) / 100;
      if (small < 1) { const far = [...spots].filter((x) => x !== bigOne).sort((a2, b2) => (bigOne ? Math.abs(b2.x - bigOne.x) - Math.abs(a2.x - bigOne.x) : b2.x - a2.x))[0]; if (far) far.d = base * small; }
    }
    // the body: under the counter (built in), or a steel body on feet showing under the top (a cooktop); then the top,
    // rectangular or shaped (its front and back edges bulging round each burner and drawn in between them)
    if (cook) {
      // the body tucked in under the top (under a shaped top's narrowest), so the top's edge shows over it
      const bc = hex(p.body_colour, '#b9bdc3'), ft = Math.min(18, ty * 0.3), tuck = shaped && spots.length > 1 ? 14 + Math.min(D * 0.12, 60) : 14;
      P.push(boxFrom(-W / 2 + 14, ft, tuck * 0.6, W - 28, ty - ft, D - tuck * 1.6, { ...sat(bc, 'metal'), radius: 10, ...named('Body') }));
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) P.push(cylinder(22, ft, [sx * (W / 2 - 40), ft / 2, D / 2 + sz * (D / 2 - 40)], sat('#1d1e20', 'matte')));
    } else P.push(boxFrom(-W / 2 + 30, 0, 30, W - 60, ty, D - 60, sat('#3b3e43', 'matte')));
    if (shaped && spots.length > 1) {
      const cr = Math.min(n(p.corner_mm, 6), 40), dip = Math.min(D * 0.12, 60), N = 60, front: [number, number][] = [], back: [number, number][] = [];
      // how near x is to a burner: 1 over one, 0 halfway between two
      const near = (x: number) => Math.max(...spots.map((sp) => { const r = Math.abs(x - sp.x) / Math.max(1, aw / spots.length / 2 + 1); return r >= 1 ? 0 : Math.cos(r * Math.PI / 2) ** 2; }));
      for (let i = 0; i <= N; i++) { const x = -W / 2 + cr + ((W - 2 * cr) * i) / N, k = 1 - near(x); front.push([x, D - dip * k]); back.push([x, dip * 0.6 * k]); }
      const outline: [number, number][] = [[-W / 2, D / 2], ...front, [W / 2, D / 2], ...back.reverse()];
      P.push(extrude({ outer: outline.map(([x, z]) => [x, z - D / 2] as [number, number]) }, [W, tt, D], [0, ty + tt / 2, D / 2], { ...sat(tc, tf), axis: 'y', bevel: 2, ...named('Top') }));
    } else P.push(boxFrom(-W / 2, ty, 0, W, tt, D, { ...sat(tc, tf), radius: Math.min(n(p.corner_mm, 6), 40), ...named('Top') }));
    if (b(p.frame)) for (const [x, z, w, d] of [[-W / 2, 0, W, 6], [-W / 2, D - 6, W, 6], [-W / 2, 0, 6, D], [W / 2 - 6, 0, 6, D]] as const) P.push(boxFrom(x, y1, z, w, 1.5, d, sat('#b8bcc2', 'metal')));
    if (ind) {
      const zc = hex(p.zone_colour, '#8a9097');
      for (const sp of spots) {
        P.push(cylinder(sp.d, 0.4, [sp.x, y1 + 0.2, sp.z], { axis: 'y', color: zc, finish: 'satin' }));
        P.push(cylinder(sp.d - 6, 0.5, [sp.x, y1 + 0.3, sp.z], { axis: 'y', color: tc, finish: 'gloss' }));
        P.push(cylinder(sp.d * 0.12, 0.6, [sp.x, y1 + 0.35, sp.z], { axis: 'y', color: zc, finish: 'satin' }));
      }
    } else {
      const capC = { black: '#1b1c1e', brass: '#b8893d', steel: '#a9adb3' }[s(p.cap, 'black') as 'black'] ?? '#1b1c1e';
      for (const sp of spots) {
        if (b(p.rings, true)) { const rc = hex(p.ring_colour, '#b9bdc3'); P.push(cylinder(sp.d * 1.45, 1.5, [sp.x, y1 + 0.75, sp.z], sat(rc, rc < '#555555' ? 'gloss' : 'metal'))); }
        // the burner: a turned base, its crown, the cap on top (a big one has an inner cap too)
        P.push(lathe([[sp.d * 0.5, 0], [sp.d * 0.52, 8], [sp.d * 0.46, 14], [0, 14]], [sp.x, y1, sp.z], sat('#2a2b2e', 'matte')));
        P.push(cylinder(sp.d * 0.42, 6, [sp.x, y1 + 17, sp.z], sat(capC, s(p.cap, 'black') === 'black' ? 'gloss' : 'metal')));
        if (sp.d > base) P.push(cylinder(sp.d * 0.2, 4, [sp.x, y1 + 22, sp.z], sat(capC, 'metal')));
      }
      const sup = s(p.supports, 'single'), sc = hex(p.support_colour, '#1d1e20'), sh = above - 4;
      if (sup === 'round') {
        for (const sp of spots) {
          const r = Math.min(sp.d * 0.95, W / 2 - 8 - Math.abs(sp.x), D - 8 - sp.z, sp.z - 8), t = 8;
          P.push(lathe([[r, 0], [r, t], [r - t, t], [r - t, 0]], [sp.x, y1 + sh - t, sp.z], sat(sc, 'matte')));          // the ring
          for (let k = 0; k < 5; k++) {
            const a = (k * 2 * Math.PI) / 5 + Math.PI / 2, len = r * 0.55;
            const f = boxFrom(-t / 2, 0, -len / 2, t, t, len, sat(sc, 'matte'));
            f.at = [sp.x + Math.cos(a) * (r - len / 2), y1 + sh - t / 2 + 4, sp.z + Math.sin(a) * (r - len / 2)]; f.rot = [0, -a * 180 / Math.PI + 90, 0];
            P.push(f);
            P.push(cylinder(t, sh - t, [sp.x + Math.cos(a) * (r - t / 2), y1 + (sh - t) / 2, sp.z + Math.sin(a) * (r - t / 2)], sat(sc, 'matte')));   // its foot
          }
        }
      } else if (sup === 'single' || sup === 'wire') {
        const t = sup === 'wire' ? 5 : 10;
        for (const sp of spots) {
          const r = Math.min(sp.d * 0.95, W / 2 - 6 - Math.abs(sp.x), D - 6 - sp.z, sp.z - 6);          // kept on the top
          for (let k = 0; k < 4; k++) {
            const a = (k * Math.PI) / 2 + Math.PI / 4, along = r * 0.55;
            const part = boxFrom(-t / 2, 0, -along / 2, t, sh, along, sat(sc, sup === 'wire' ? 'metal' : 'matte'));
            part.at = [sp.x + Math.cos(a) * r * 0.62, y1 + sh / 2, sp.z + Math.sin(a) * r * 0.62]; part.rot = [0, -a * 180 / Math.PI + 90, 0];
            P.push(part);
          }
          // the frame they stand on
          for (const [dx, dz, w, d] of [[-r, -r, 2 * r, t], [-r, r - t, 2 * r, t], [-r, -r, t, 2 * r], [r - t, -r, t, 2 * r]] as const) P.push(boxFrom(sp.x + dx, y1 + sh - t, sp.z + dz, w, t, d, sat(sc, 'matte')));
        }
      } else if (sup === 'bridge') {
        const t = 10;
        for (const zz of [az0 + 6, az1 - 16]) P.push(boxFrom(ax0 + 6, y1 + sh - t, zz, aw - 12, t, t, sat(sc, 'matte')));
        for (const sp of spots) for (const dx of [-sp.d * 0.6, sp.d * 0.6]) P.push(boxFrom(sp.x + dx - t / 2, y1 + sh - t, az0 + 6, t, t, ad - 12, sat(sc, 'matte')));
        for (const sp of spots) for (const sx of [-1, 1]) P.push(boxFrom(sp.x + sx * sp.d * 0.6 - 3, y1, sp.z - 3, 6, sh - t, 6, sat(sc, 'matte')));
      }
    }
    // the knobs (or keys): one a burner
    if (knobs === 'touch') {
      for (let i = 0; i < nb; i++) P.push(cylinder(16, 0.5, [-W * 0.3 + (W * 0.6 * (i + 0.5)) / nb, y1 + 0.3, D - 45], { axis: 'y', color: '#e9edf2', finish: 'emissive' }));
      P.push(boxFrom(-28, y1 + 0.2, D - 56, 56, 0.4, 22, { color: '#ff5a3c', finish: 'emissive' }));
    } else if (!ind || knobs !== 'touch') {
      const kd = 40, kh = 22;
      const at = (i: number): [number, number, number] => knobs === 'right' ? [W / 2 - 60, y1 + kh / 2, az0 + ad * (i + 0.5) / nb]
        : knobs === 'side' ? [-W * 0.35 + (W * 0.7 * (i + 0.5)) / nb, ty / 2, D + 0]
        : knobs === 'front_right' ? [W / 2 - 50 - (nb - 1 - i) * 56, y1 + kh / 2, D - 45] : [ax0 + aw * (i + 0.5) / nb, y1 + kh / 2, D - 45];
      for (let i = 0; i < nb; i++) {
        const [x, y, z] = at(i);
        const rim = b(p.knob_rims);
        if (knobs === 'side') { if (rim) P.push(cylinder(kd + 10, 2, [x, y, D - kh - 1], { axis: 'z', ...sat('#d9dce0', 'metal') })); P.push(cylinder(kd, kh, [x, y, D - kh / 2], { axis: 'z', ...sat(kc, 'metal'), ...named('Knob') })); continue; }
        P.push(cylinder(kd + 10, rim ? 4 : 1, [x, y1 + (rim ? 2 : 0.5), z], sat(rim ? '#d9dce0' : tone(tc, 1.6), 'metal')));
        P.push(lathe([[kd / 2, 0], [kd / 2, kh * 0.7], [kd * 0.42, kh], [0, kh]], [x, y1 + 1, z], { ...sat(kc, 'metal'), ...named('Knob') }));
        P.push(boxFrom(x - 2.5, y1 + kh + 0.6, z - kd * 0.36, 5, 1, kd * 0.3, sat(tone(kc, 0.4), 'matte')));          // its pointer
        void y;
      }
    }
    if (b(p.logo, true)) P.push(boxFrom(knobs === 'right' ? W / 2 - 100 : -W / 2 + 40, y1 + 0.2, knobs === 'right' ? D - 34 : 18, 70, 0.6, 10, sat(hex(p.logo_colour, '#c7cbd0'), 'metal')));
    const kept = fitting(P);
    return { parts: kept, bounds: measure(kept), metrics: { units: 1 },
      notes: [`${ind ? 'Induction' : 'Gas'}, ${nb} ${ind ? 'zone' : 'burner'}${nb === 1 ? '' : 's'}; built to ${Math.round(W)} x ${Math.round(D)} x ${Math.round(H)} mm, its body under the top.`] };
  },
};
