// SpaceCraft's TV unit, built up from its bays (PD, 13 Dec 2026: "the ability to individually change is also a fairly powerful
// thing that we should enable in the TV unit. It should not feel like one cohesive unit, but like a set of boxes put
// together"; "one shell with dividers, 200 upwards"; "typically, our preference will be drawers ... Else ... horizontal doors
// with the hinges at the bottom or at the top ... or they're open").
//
// SKU Creator V3's loop W5 (released into engine/v3): one shell (two end sides, one top, one bottom, one back) with one
// divider between two bays; each bay drawers (1 to 3), a flap-down, a lift-up, open (0 to 3 shelves) or a side-hinged
// shutter, in that order of preference. Built and checked here at request time with V3's own builder and checks; a choice V3
// refuses comes back with V3's why and nothing changes. Nothing is saved or priced (pricing is a ballpark until V3).
//
// composeTvUnit(s): s = { W, H, D, mount: 'floor' | 'wall', opening: 'Handle' | 'Push' | 'Gola', maker, bays: [{ W, kind, n,
//   shelves }], fill: { kind, n, shelves }, mountAt, piece }. Without bays, the width is split into even bays of the fill (drawers
//   unless said). The same shell makes the add-ons over and beside the TV (PD, 13 Dec 2026: "closed or open shelving or
//   cabinetry options as standalone features to add on top"): a wall cabinet (hung, lift-ups) and open shelving (hung, open
//   boxes); mountAt (mm, the underside off the floor) and piece are kept for SpaceCraft.
import fs from 'node:fs';
import path from 'node:path';
import { buildShell } from './v3/src/tvunit.mjs';
import { checkTvUnit } from './v3/src/checks-tvunit.mjs';
import { TVU, KINDS, PREFERRED, FLAP, LIFTUP, drawerBayMin } from './v3/src/rules/tvunit.mjs';
import { drawn } from './v3-units.mjs';

const RELEASE = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'v3/release.json'), 'utf8'));
const LIVE = RELEASE.live.includes('W5');
const STEP = TVU.bay.step, snap = (w) => Math.round(w / STEP) * STEP;
const OPENINGS = ['Handle', 'Push', 'Gola'];

/** even bays across W on the 50 mm step, the odd millimetres in the middle bay; as many as keep each at most 600 */
export function evenBays(W, kind = 'drawers', n = 2, shelves = 0) {
  let k = Math.max(TVU.bays.min, Math.ceil(W / TVU.bay.maxFront));
  k = Math.min(TVU.bays.max, k);
  const w = Math.floor(W / k / STEP) * STEP, ws = Array(k).fill(w);
  ws[Math.floor(k / 2)] += W - w * k;
  return ws.map((x) => ({ W: x, kind, ...(kind === 'drawers' ? { n } : {}), ...(kind === 'open' ? { shelves } : {}) }));
}

/** what each bay may be at its width and place, by V3's rules (the build says the rest) */
function kindsFor(b, i, n, maker) {
  const ends = (i === 0) + (i === n - 1);
  const row = (kind, min, max) => ({ kind, label: KINDS[kind].label, ok: b.W >= min && b.W <= max, why: b.W < min ? `at least ${min} mm wide` : b.W > max ? `at most ${max} mm wide` : '' });
  const big = TVU.bay.maxFront;
  return PREFERRED.map((k) => (k === 'drawers' ? row(k, drawerBayMin(maker, ends), big) : k === 'flapdown' ? row(k, FLAP.min, big) : k === 'liftup' ? row(k, LIFTUP.min, big) : k === 'shutter' ? row(k, 300, big) : row(k, TVU.bay.min, TVU.shell.maxW)));
}

export function composeTvUnit(s = {}) {
  const why = [];
  if (!LIVE) return { ok: false, why: ['the TV unit (V3 loop W5) is not live'] };
  const mount = s.mount === 'wall' ? 'wall' : 'floor';
  const H = TVU.heights.includes(Number(s.H)) ? Number(s.H) : 400;
  const D = TVU.depths.includes(Number(s.D)) ? Number(s.D) : 430;
  const opening = OPENINGS.includes(s.opening) ? s.opening : 'Handle';
  const maker = s.maker || 'hettich';
  let bays = Array.isArray(s.bays) && s.bays.length ? s.bays.map((b) => ({ W: snap(Number(b.W) || 0), kind: KINDS[b.kind] ? b.kind : 'drawers', n: b.kind === 'drawers' || !b.kind ? Math.min(3, Math.max(1, Number(b.n) || 2)) : undefined, shelves: b.kind === 'open' ? Math.min(3, Math.max(0, Number(b.shelves) || 0)) : undefined })) : null;
  const W0 = snap(Number(s.W) || (bays ? bays.reduce((a, b) => a + b.W, 0) : 1800));
  const W = Math.min(TVU.shell.maxW, Math.max(TVU.bays.min * TVU.bay.min, W0));
  if (W !== W0) why.push(`V3 makes the TV unit ${TVU.bays.min * TVU.bay.min} to ${TVU.shell.maxW} mm wide: ${W} mm`);
  // without bays: even bays of the piece's fill (a wall cabinet's lift-ups, open shelving's open boxes), else drawers (PD)
  const fill = s.fill && KINDS[s.fill.kind] ? s.fill : { kind: 'drawers' };
  if (!bays) bays = evenBays(W, fill.kind, Math.min(3, Math.max(1, Number(fill.n) || (H >= 400 ? 2 : 1))), Math.min(3, Math.max(0, Number(fill.shelves) || 0)));
  // the bays add up to the unit: the last bay takes up the difference
  const sum = bays.reduce((a, b) => a + b.W, 0);
  if (sum !== W) bays[bays.length - 1].W += W - sum;
  const cfg = { H, D, mount, opening, maker, bays };
  const keep = { ...(mount === 'wall' && Number(s.mountAt) > 0 ? { mountAt: Math.round(Number(s.mountAt)) } : {}), ...(s.fill ? { fill } : {}), ...(s.piece ? { piece: String(s.piece) } : {}) };
  let u;
  try { u = buildShell(cfg); } catch (e) { return { ok: false, why: [String(e?.message ?? e)], state: cfg }; }
  const checks = checkTvUnit(u), musts = checks.filter((c) => c.severity === 'must' && !c.ok), warns = checks.filter((c) => c.severity !== 'must' && !c.ok && c.id !== 'W5.data');
  if (musts.length) return { ok: false, why: musts.map((c) => c.what), state: cfg };
  const n = bays.length;
  return {
    ok: true, loop: 'W5', rules: RELEASE.files?.['src/rules/tvunit.mjs'] ?? null, state: { W, ...cfg, ...keep }, why,
    label: u.label, key: u.layout, W: u.W, H: u.H, D: u.D, mount, plinth: u.plinth, drawn: drawn(u),
    bays: u.bays.map((b, i) => ({ i, W: b.W, kind: b.kind, n: b.n, shelves: b.shelves, label: KINDS[b.kind].label, kinds: kindsFor(b, i, n, maker) })),
    heights: TVU.usualHeights, depths: TVU.usualDepths, openings: OPENINGS,
    limits: { minW: TVU.bays.min * TVU.bay.min, maxW: TVU.shell.maxW, step: STEP, bays: TVU.bays, maxFront: TVU.bay.maxFront },
    warnings: warns.map((c) => (mount === 'wall' && /swings up over the top/.test(c.what) ? `${c.what.split(':')[0]}: keep the height of its front clear over the cabinet, for it to lift` : c.what)),
    parts: u.parts.length, fronts: u.fronts.length,
  };
}
