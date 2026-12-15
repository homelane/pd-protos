// SKU Creator V3, loop WF: a front type laid over a built wardrobe or loft (pure: the loop and the page share it). The box
// is built as its own loop builds it, asking only that each door have the hinges its weight needs (the builder takes the
// larger of the size rule's count and this); then every front takes the finish: its thickness, edge, weight, hinge type,
// the handle it can take, and whether its cup is drilled. A front type a unit can't take is refused, with why.
import { finishOf, frontKg, hingesForKg, trackFor, handleFor, HINGE, FILLER_FOR_FRAME, DRAWERS_FOR_FRAME } from './rules/finishes.mjs';
import { SLIDE } from './rules/sliding.mjs';

const r1 = (x) => Math.round(x * 10) / 10;
const FACED = ['door', 'drawer', 'pullout', 'slide', 'lift']; // 'lift': a lift-up's front (loop FX, K11)

/** the finish one front takes under a front type: an aluminium frame's filler and drawer fronts are board (a mixed front,
 *  PD 11 Dec 2026), every other front the type itself */
export function ownOf(F, f) {
  if (F?.kind !== 'frame') return F;
  if (f.kind === 'filler') return finishOf(FILLER_FOR_FRAME.finish);
  if (f.kind === 'drawer' || f.kind === 'pullout') return finishOf(DRAWERS_FOR_FRAME.finish);
  return F;
}

/** what the builder asks a door for: the hinges its weight needs under this front type */
export const hingeHook = (F) => (d) => hingesForKg(frontKg(F, d.w, d.h));

/** why a unit can't take this front type (empty when it can): each front's size, the handle its opening asks for */
export function refusalsOf(F, fronts, opening) {
  const why = [];
  for (const f of fronts.filter((x) => FACED.includes(x.kind))) {
    const G = ownOf(F, f); // an aluminium frame's drawer front is board
    if (f.w > G.max.w + 0.5 || f.h > G.max.h + 0.5) why.push(`${f.name ?? `a ${f.kind}`} ${Math.round(f.w)} x ${Math.round(f.h)}: ${G.label} is made to ${G.max.w} x ${G.max.h}`);
    if (f.w < G.min.w - 0.5 || f.h < G.min.h - 0.5) why.push(`${f.name ?? `a ${f.kind}`} ${Math.round(f.w)} x ${Math.round(f.h)}: under the ${G.label.toLowerCase()} least, ${G.min.w} x ${G.min.h}`);
  }
  if (fronts.some((f) => FACED.includes(f.kind)) && opening !== 'None' && !handleFor(F, opening)) why.push(`${F.label} takes no ${opening === 'G-profile' ? 'G-profile' : opening === 'Push' ? 'push latch' : opening === 'Gola' ? 'Gola channel' : 'handle'}`);
  return why;
}

/** the finish on one front, as the unit records it */
function finished(F, f) {
  const own = ownOf(F, f);
  return { ...f, t: own.t, edge: own.edge, kg: FACED.includes(f.kind) ? frontKg(own, f.w, f.h) : null, finish: { id: own.id, label: own.label, family: own.family, kind: own.kind, glass: own.glass, look: own.look, frame: own.frame ?? null } };
}

/** a built loft or hinged wardrobe (built with hingeHook) with its fronts finished. The unit as built is kept as `pre` for
 *  its own loop's checks. */
export function finishUnit(u, F) {
  const refused = refusalsOf(F, u.fronts, u.opening);
  const kind = handleFor(F, u.opening), byId = new Map();
  const fronts = u.fronts.map((f) => { const g = finished(F, f); byId.set(g.id, g); return g; });
  let holes = u.holes;
  const pulls = [];
  for (const f of fronts.filter((x) => FACED.includes(x.kind))) {
    // a frame's hinge sits in its profile: no cup drilled; a board's cup as built
    if (f.kind === 'door') { f.hingeType = F.kind === 'frame' ? 'alu' : 'cup'; f.hingeName = HINGE[f.hingeType].name; if (!F.cup) holes = holes.filter((h) => !(h.part === f.id && h.purpose === 'hinge cup')); }
    // a front that takes no drilled handle: the holes go, a pull runs along its free edge (a door's) or its top (a drawer's)
    if (kind === 'profile') {
      holes = holes.filter((h) => !(h.part === f.id && h.purpose === 'handle'));
      f.handle = null;
      f.pull = f.kind === 'door' ? { vertical: true, x: r1(f.hinge === 'L' ? f.x0 + f.w : f.x0), y0: f.y0, y1: r1(f.y0 + f.h), side: f.hinge === 'L' ? 'R' : 'L' } : { vertical: false, x0: f.x0, x1: r1(f.x0 + f.w), y: r1(f.y0 + f.h) };
      pulls.push({ front: f.id, ...f.pull });
    }
  }
  const doors = fronts.filter((f) => f.kind === 'door'), heaviest = Math.max(0, ...fronts.filter((f) => f.kg != null).map((f) => f.kg));
  const out = { ...u, fronts, doors, holes, pulls, refused, pre: u };
  out.moving = u.moving?.map((f) => byId.get(f.id) ?? f);
  out.finish = { id: F.id, label: F.label, family: F.family, kind: F.kind, glass: F.glass, t: F.t, edge: F.edge, handle: kind, cup: F.cup, hinge: doors.length ? HINGE[F.kind === 'frame' ? 'alu' : 'cup'].name : null, heaviest, mixed: F.kind === 'frame' && fronts.some((x) => x.kind === 'drawer' || x.kind === 'pullout') ? { drawers: DRAWERS_FOR_FRAME.finish } : null };
  return out;
}

/** a built sliding wardrobe with its doors finished, and the track that carries them */
export function finishSliding(s, F) {
  const refused = refusalsOf(F, s.slides, s.opening);
  const slides = s.slides.map((d) => { const g = finished(F, d); g.z0 = r1(d.z0 - (F.t - SLIDE.door.t) / 2); g.pull = { vertical: true, x: d.travel < 0 ? d.x0 : r1(d.x0 + d.w), y0: d.y0, y1: r1(d.y0 + d.h) }; return g; });
  const heaviest = Math.max(...slides.map((d) => d.kg)), track = trackFor(heaviest, F.t);
  if (!track) refused.push(`no track carries a ${heaviest} kg door ${F.t} mm thick (${'the heaviest track 80 kg'})`);
  return { ...s, slides, refused, pre: s, track, finish: { id: F.id, label: F.label, family: F.family, kind: F.kind, glass: F.glass, t: F.t, edge: F.edge, handle: 'profile', cup: false, hinge: null, heaviest, mixed: null } };
}
