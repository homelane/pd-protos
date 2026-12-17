// SKU Creator V3, loop WF: the front type's own checks, on top of the unit's own loop's (W1, W2 or W3, run on the unit as
// built). Musts block it going live. K1.hinges (the size rule's count) gives way to WF.hinges (the larger of size and weight).
import { finishFor } from './rules/fronts-offer.mjs';
import { FINISHES, GLASSES, HINGE, TRACKS, WF_ASSUMED, frontKg, hingesForKg, handleFor, finishOf, FILLER_FOR_FRAME } from './rules/finishes.mjs';
import { hingesFor } from './rules/kitchen-base.mjs';
import { SLIDE } from './rules/sliding.mjs';
import { ownOf } from './finish.mjs';

export const FINISH_CHECKS = [
  { id: 'WF.type', severity: 'must', rule: 'The front type is one of the rulebook\'s (an aluminium frame with one of its glasses); every front carries it at its thickness (an aluminium frame\'s filler and drawer fronts in prelam: a mixed front).' },
  { id: 'WF.size', severity: 'must', rule: "Every door and drawer front within the size its front type is made in (Nucleus's limits where it has them: membrane 600 x 2,250, laminate and aluminium 1,200 x 2,400)." },
  { id: 'WF.edge', severity: 'must', rule: 'A board front banded all round at its band (prelam 1, laminate 2, acrylic 1.3, mirror 1); a membrane wrapped and a frame its own edge, no band.' },
  { id: 'WF.hinges', severity: 'must', rule: "Each door has the larger of the size rule's hinge count and its weight's (7 kg a hinge), each plate at most 16 mm from its place; a board door on the maker's cup hinge within its thickness, an aluminium frame on Hettich's alu-frame hinge." },
  { id: 'WF.cup', severity: 'must', rule: "A board door's cups drilled, 13 deep in at least 15 mm; nothing drilled in an aluminium frame." },
  { id: 'WF.handle', severity: 'must', rule: 'The handle is one the front type takes: a drilled handle only through a board that takes one; otherwise a pull along its edge and no handle holes; a G-profile or a push latch where asked and taken.' },
  { id: 'WF.track', severity: 'must', rule: "A sliding door in its lane at its thickness, on the lightest track that carries the heaviest door (50 kg Ebco Hi-Slide 50 or Slido F-Line18 50; 80 kg Ebco's Topper 16-46)." },
  { id: 'WF.data', severity: 'should', rule: "Every number is Nucleus's, homes', a maker's, physics or assumed and said." },
];
const FACED = ['door', 'drawer', 'pullout', 'slide', 'lift']; // 'lift': a lift-up's front (loop FX, K11)

export function checkFinish(u) {
  const out = [], put = (id, ok, what) => out.push({ id, severity: FINISH_CHECKS.find((c) => c.id === id).severity, ok, what });
  const F = u.fx ? finishFor(u.fx.cls, u.finish?.id, u.finish?.glass?.id) : finishOf(u.finish?.id, u.finish?.glass?.id), sliding = u.kind === 'sliding', fronts = sliding ? u.slides : u.fronts;
  {
    const bad = [];
    if (!F || !FINISHES[u.finish.id]) bad.push(`no front type ${u.finish?.id}`);
    else if (F.kind === 'frame' && !GLASSES[u.finish.glass?.kind]) bad.push('an aluminium frame with no glass');
    else for (const f of fronts.filter((x) => FACED.includes(x.kind) || x.kind === 'filler')) {
      const want = ownOf(F, f);
      if (f.finish?.id !== want.id) bad.push(`${f.name} in ${f.finish?.id ?? 'nothing'}`); else if (f.t !== want.t) bad.push(`${f.name} ${f.t} thick for ${want.t}`);
    }
    put('WF.type', !bad.length, bad.length ? bad.join('; ') : `${u.finish.label}${F.glass ? `, ${F.glass.label.toLowerCase()} glass ${F.glass.mm} mm` : ''}, ${F.t} mm, on ${fronts.filter((x) => FACED.includes(x.kind)).length} fronts`);
  }
  {
    const out_ = (f, G) => f.w > G.max.w + 0.5 || f.h > G.max.h + 0.5 || f.w < G.min.w - 0.5 || f.h < G.min.h - 0.5;
    const bad = F ? fronts.filter((f) => FACED.includes(f.kind) && out_(f, ownOf(F, f))).map((f) => `${f.name} ${Math.round(f.w)} x ${Math.round(f.h)} (${ownOf(F, f).label})`) : ['no front type'];
    const big = fronts.filter((f) => FACED.includes(f.kind)).sort((a, b) => b.w * b.h - a.w * a.h)[0];
    put('WF.size', !bad.length, bad.length ? `${bad.join('; ')}, made to ${F?.max.w} x ${F?.max.h}` : big ? `the largest front ${Math.round(big.w)} x ${Math.round(big.h)}, made to ${F.max.w} x ${F.max.h}` : 'no fronts');
  }
  {
    const bad = [];
    for (const f of fronts.filter((x) => FACED.includes(x.kind) || x.kind === 'filler')) { const e = f.edge, want = (F ? ownOf(F, f) : null)?.edge; if (!e || !want || e.band !== want.band || e.mm !== want.mm) bad.push(`${f.name}'s edge ${e ? (e.band ? `${e.mm} mm band` : 'unbanded') : 'unset'}`); }
    put('WF.edge', !bad.length, bad.length ? bad.join('; ') : F?.edge.band ? `banded all round, ${F.edge.mm} mm` : F?.kind === 'frame' ? 'the frame is the edge, no band' : 'wrapped, no band');
  }
  if (!sliding) {
    const bad = [];
    for (const d of u.doors) {
      const size = hingesFor(d.h, d.w), weight = hingesForKg(frontKg(F, d.w, d.h)), want = Math.max(size, weight);
      if (d.hinges.length !== want) bad.push(`${d.name}: ${d.hinges.length} hinges for ${want} (size ${size}, ${d.kg} kg ${weight})`);
      const type = F.kind === 'frame' ? 'alu' : 'cup'; if (d.hingeType !== type) bad.push(`${d.name} on a ${d.hingeType} hinge`);
      if (F.t < HINGE[type].t[0] || F.t > HINGE[type].t[1]) bad.push(`${d.name} ${F.t} mm, the hinge takes ${HINGE[type].t.join(' to ')}`);
    }
    const hmax = Math.max(0, ...u.shifts.filter((s) => s.purpose === 'hinge plate').map((s) => Math.abs(s.shift)));
    if (hmax > 16) bad.push(`a hinge plate moves ${hmax} mm`);
    const decided = u.doors.filter((d) => hingesForKg(d.kg) > hingesFor(d.h, d.w)).length;
    put('WF.hinges', !bad.length, bad.length ? bad.join('; ') : u.doors.length ? `${u.doors.reduce((a, d) => a + d.hinges.length, 0)} hinges (${u.finish.hinge}); the heaviest door ${Math.max(...u.doors.map((d) => d.kg))} kg${decided ? `, its weight adding hinges on ${decided}` : ', the size rule enough'}` : 'no doors');
    const cups = (d) => u.holes.filter((h) => h.part === d.id && h.purpose === 'hinge cup').length, cb = [];
    // the cups a door was built with by its own loop: one a hinge, but a folding leaf hung on its neighbour by fold hinges
    // has none (K6's and K10's L corners, loop FX)
    const cupsBuilt = (d) => (u.pre ? u.pre.holes.filter((h) => h.part === d.id && h.purpose === 'hinge cup').length : d.hinges.length);
    for (const d of u.doors) { if (F.cup && cups(d) !== cupsBuilt(d)) cb.push(`${d.name ?? d.id}: ${cups(d)} cups for ${cupsBuilt(d)} hinges on the carcass`); if (!F.cup && cups(d)) cb.push(`${d.name}: a cup drilled in an aluminium frame`); }
    if (F.cup && u.doors.length && F.t < HINGE.cup.t[0]) cb.push(`a ${F.t} mm door can't take a 13 mm cup`);
    put('WF.cup', !cb.length, cb.length ? cb.join('; ') : !u.doors.length ? 'no doors' : F.cup ? `${u.doors.reduce((a, d) => a + cups(d), 0)} cups, 13 deep in ${F.t} mm` : 'no cups: the hinges sit in the frame');
  } else {
    put('WF.hinges', true, 'sliding doors: no hinges'); put('WF.cup', true, 'sliding doors: nothing drilled for hinges');
  }
  {
    const want = F ? handleFor(F, u.opening) : null, bad = [], faced = fronts.filter((x) => FACED.includes(x.kind));
    if (faced.length && u.opening !== 'None' && !want) bad.push(`${F?.label} takes no handle for ${u.opening}`);
    const holesOf = (f) => (sliding ? [] : u.holes.filter((h) => h.part === f.id && h.purpose === 'handle'));
    for (const f of faced) {
      if (want === 'drilled' && !holesOf(f).length && !(u.pre && !u.pre.holes.some((h) => h.part === f.id && h.purpose === 'handle')) && !(u.opening === 'Handle' && f.kind === 'pullout')) bad.push(`${f.name} has no handle`);
      if (want === 'profile') { if (holesOf(f).length) bad.push(`${f.name} drilled for a handle`); if (!f.pull) bad.push(`${f.name} has no pull`); }
      if (want === 'gprofile' && holesOf(f).length) bad.push(`${f.name} drilled under a G-profile`);
      if (want === 'push' && holesOf(f).length) bad.push(`${f.name} drilled with a push latch`);
      if (want === 'gola' && holesOf(f).length) bad.push(`${f.name} drilled over a Gola channel`);
    }
    if (want === 'gprofile' && !(u.gprofiles ?? []).length) bad.push('no G-profile');
    if (want === 'push' && (u.latches ?? []).length < fronts.filter((x) => x.kind === 'door').length) bad.push('a door with no push latch');
    put('WF.handle', !bad.length, bad.length ? bad.join('; ') : !faced.length || u.opening === 'None' ? 'no handles' : { drilled: 'a drilled handle on each front', profile: `a pull along each front's edge, nothing drilled`, gprofile: 'a G-profile, nothing drilled', push: 'push latches, nothing drilled', gola: 'handleless over the Gola channel, nothing drilled' }[want]);
  }
  if (sliding) {
    const bad = [], T = SLIDE.track, heaviest = Math.max(...u.slides.map((d) => d.kg));
    if (!u.track) bad.push(`no track for a ${heaviest} kg door`);
    else { if (u.track.kg < heaviest) bad.push(`${u.track.name} carries ${u.track.kg} kg, the heaviest door ${heaviest}`); if (F.t < u.track.t[0] || F.t > u.track.t[1]) bad.push(`${F.t} mm doors on a track for ${u.track.t.join(' to ')}`); const lighter = TRACKS.find((x) => x.kg < u.track.kg && x.kg >= heaviest && F.t >= x.t[0] && F.t <= x.t[1]); if (lighter) bad.push(`${lighter.name} would carry it`); }
    for (const d of u.slides) { const z1 = u.lanes.front - d.lane * T.lane, z0 = z1 - T.lane; if (d.z0 < z0 + 2 - 0.05 || d.z0 + d.t > z1 - 2 + 0.05) bad.push(`${d.name} ${d.t} mm out of its ${T.lane} mm lane`); }
    put('WF.track', !bad.length, bad.length ? bad.join('; ') : `${u.track.name} (${u.track.kg} kg), the heaviest door ${heaviest} kg, ${F.t} mm in ${T.lane} mm lanes`);
  } else put('WF.track', true, 'hinged: no track');
  put('WF.data', false, WF_ASSUMED.join('; '));
  return out;
}
