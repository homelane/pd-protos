// Model checks: the construction rulebook read against the 3D model itself, for every library module.
// The other rules check what a SKU states; these check what it builds: where each handle lands, that every
// drawer face has a drawer behind it, that a top is closed unless a counter top goes over it, that no drawer
// opens onto open space, that no front sticks out of its unit. They read the generated model geometrically,
// so a generator fault shows up here instead of in a customer's 3D view.

import { classifyFront, counterTopOf, handleZone, ownTopOf, REACH_MM, VANITY_OVERHANG_MM, VANITY_TOP_MM } from '../generators/nucleus.js';
import { partExtent, type Part } from '../ir.js';
import type { Finding, Rule, RuleFacts, RuleSource } from './engine.js';

const KB = 'catalogue-docs/spacecraft-pro';
const HANDLES: RuleSource = { title: 'Handle Position details 2025 (CID) and Hinged Wardrobe CID V3', doc: `${KB}/kitchen/handle-position-details-2025.md`,
  quote: 'wall units 60 mm from the bottom of the shutter, base units and drawers 60 mm from the top; wardrobe and dresser handles 1042 mm from the floor' };
const DRAWERS: RuleSource = { title: 'Floor Standing Kitchen CID V4, Wardrobe drawer construction, HL Junior CID', doc: `${KB}/bedroom/wardrobe-drawer-construction.md`, locator: 'drawer box behind each facia' };
const TOPS: RuleSource = { title: 'Kitchen CID V4, Suspended Vanity CIDs, Entertainment Unit CID V4', doc: `${KB}/kitchen/floor-standing-handle-gola-kitchen.md`,
  quote: 'top ripper only where a counter top goes over the unit; other units have a top panel' };
const NICHE: RuleSource = { title: 'HL Junior CID (side table: open storage over the drawer, shelf offset 20 mm)', doc: `${KB}/bedroom/hl-junior-updated-19-09.md` };
const LIBRARY: RuleSource = { title: 'Module library (Nucleus export)', locator: "the module's own front formulas" };

type Box = { min: [number, number, number]; max: [number, number, number] };
const own = (f: RuleFacts) => (f.ir?.parts ?? []).filter((p) => !p.context);
const ext = (ps: Part[]): Box => {
  const min: [number, number, number] = [Infinity, Infinity, Infinity], max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const p of ps) { const e = partExtent(p); for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], e.min[i]); max[i] = Math.max(max[i], e.max[i]); } }
  return { min, max };
};
const FRONT_GROUPS = new Set(['front', 'glass', 'profile']);
const kindOf = (name: string) => classifyFront({ name, type: '', w: '', h: '', x: '', y: '', z: '' });

/** Each front the model draws (doors, drawer faces, flaps), with its outline: frame pieces and panes are one front. */
function frontsOf(f: RuleFacts) {
  const by = new Map<string, Part[]>();
  for (const p of own(f)) if (p.of && p.cut && FRONT_GROUPS.has(p.cut.group)) by.set(p.of, [...(by.get(p.of) ?? []), p]);
  return [...by].map(([name, ps]) => {
    const b = ext(ps), c = kindOf(name);
    // a front on an L corner's return arm faces +x: its thin side is x
    const facesX = b.max[0] - b.min[0] < b.max[2] - b.min[2];
    return { name, kind: c.kind, flapDown: c.flapDown, b, facesX };
  }).filter((x) => x.kind !== 'filler' && x.kind !== 'panel' && x.kind !== 'top' && !/side panel/i.test(x.name));
}
/** the unit hangs on the wall (wall units, lofts): its doors are above hand height */
const wallHung = (f: RuleFacts) => !!f.spec.flags?.wall || /loft|wall/i.test(f.spec.module_class ?? '') || /loft/i.test(f.spec.construction ?? '');
const carcassBox = (f: RuleFacts) => {
  const ps = own(f).filter((p) => p.slot === 'carcass' && !p.hidden && p.cut && ['carcass', 'back'].includes(p.cut.group));
  return ps.length ? ext(ps) : null;
};
const mm = (v: number) => `${Math.round(v)} mm`;
const ALL = ['kitchen-base', 'library-module'] as const;

export const MODEL_RULES: Rule[] = [
  { id: 'mc.handle', kind: 'check', basis: 'cid', tier: 'must', families: [...ALL], source: HANDLES, applies: (f) => !!f.ir,
    title: 'Handle positions', why: 'A handle sits where the hand meets the front: 60 mm from the top below hand height, 60 mm from the bottom above it, at 1042 mm on a tall door; drawers and flap-downs centred, 60 mm from the top.',
    check: (f) => {
      const fronts = new Map(frontsOf(f).map((x) => [x.name, x]));
      const out: Finding[] = [];
      for (const h of own(f).filter((p) => p.of && p.cut?.group === 'hardware' && /handle|knob/i.test(p.cut.name))) {
        const fr = fronts.get(h.of!);
        if (!fr || fr.facesX) continue;
        const e = partExtent(h), cy = (e.min[1] + e.max[1]) / 2, cx = (e.min[0] + e.max[0]) / 2;
        const bottom = fr.b.min[1], top = fr.b.max[1], H = top - bottom, mid = (fr.b.min[0] + fr.b.max[0]) / 2;
        const vertical = e.max[1] - e.min[1] > e.max[0] - e.min[0], len = vertical ? e.max[1] - e.min[1] : 0;
        // where it is and where it should be, each said the way the document measures it
        let want: number, is: string, should: string;
        const fromTop = `${mm(top - (vertical ? e.max[1] : cy))} from the top of the front`, fromBottom = `${mm((vertical ? e.min[1] : cy) - bottom)} from its bottom`;
        // a framed front carries it on its top rail; a front under 120 mm high, centred
        const rail = own(f).filter((p) => p.of === fr.name && / rail$/.test(p.cut?.name ?? '')).map(partExtent).sort((a, b) => b.max[1] - a.max[1])[0];
        if (!vertical && rail && fr.kind !== 'flap') { want = (rail.min[1] + rail.max[1]) / 2; is = fromTop; should = 'a framed front takes it on its top rail'; }
        else if (fr.kind === 'drawer' || (fr.kind === 'flap' && fr.flapDown)) { want = top - Math.min(60, H / 2); is = fromTop; should = `${fr.kind === 'drawer' ? 'drawers' : 'flap-down shutters'} take it 60 mm from the top (Handle Position 2025, Foyer CID V3)`; }
        else if (fr.kind === 'flap') { want = bottom + 60; is = fromBottom; should = 'lift-ups take it 60 mm from the bottom (Handle Position 2025)'; }
        else {
          const zone = handleZone(bottom, H, wallHung(f), len);
          if (zone === 'reach') { want = REACH_MM; is = `centred ${mm(cy)} from the floor`; should = `a door that reaches past hand height takes it at ${REACH_MM} mm (Hinged Wardrobe CID V3)`; }
          else if (zone === 'above') { want = bottom + 60 + len / 2; is = fromBottom; should = 'a door above hand height takes it 60 mm from its bottom, as on wall units (Handle Position 2025)'; }
          else { want = top - 60 - len / 2; is = fromTop; should = 'a door below hand height takes it 60 mm from its top, as on base units (Handle Position 2025)'; }
        }
        // framed fronts carry a horizontal handle on the rail, nearer the edge
        if (Math.abs(cy - want) > (vertical ? 20 : 40))
          out.push({ level: 'error', message: `The handle on "${fr.name}" is ${is}; ${should}.` });
        if (!vertical && Math.abs(cx - mid) > 10) out.push({ level: 'error', message: `The handle on "${fr.name}" is ${mm(Math.abs(cx - mid))} off centre; drawer and flap handles are centred.` });
      }
      return out;
    } },
  { id: 'mc.drawer-box', kind: 'check', basis: 'cid', tier: 'must', families: [...ALL], source: DRAWERS, applies: (f) => !!f.ir && f.drawers,
    title: 'A drawer behind every drawer face', why: 'Each drawer facia is fixed to a drawer box on runners; a facia with nothing behind it is a dummy front.',
    check: (f) => {
      const boxes = own(f).filter((p) => p.cut?.group === 'drawer').map(partExtent);
      return frontsOf(f).filter((x) => x.kind === 'drawer').filter((d) => !boxes.some((b) => {
        const [a, c] = d.facesX ? [2, 2] : [0, 0];
        return b.max[a] > d.b.min[c] + 20 && b.min[a] < d.b.max[c] - 20 && b.max[1] > d.b.min[1] && b.min[1] < d.b.max[1];
      })).map((d) => ({ level: 'error' as const, message: `"${d.name}" has no drawer box behind it.` }));
    } },
  { id: 'mc.top', kind: 'check', basis: 'cid', tier: 'must', families: [...ALL], source: TOPS, applies: (f) => !!f.ir,
    title: 'A closed top', why: 'Every unit closes its own top: a top panel, or on rippers its own counter top (a TV unit in the shutter finish, a vanity in granite). Only a kitchen base unit stands open under the kitchen counter laid over the run.',
    check: (f) => {
      const ps = own(f), names = ps.map((p) => p.cut?.name ?? '');
      const closed = names.includes('Top') || ps.some((p) => p.cut?.group === 'worktop');
      const rippers = names.includes('Side panel') && names.some((n) => /ripper/i.test(n) && !/bottom/i.test(n));
      if (closed || !rippers || counterTopOf(f.spec)) return [];
      return [{ level: 'error', message: `The top is open (rippers only), but a ${f.spec.module_class} unit is not a kitchen unit: it closes with its own top.` }];
    } },
  { id: 'mc.counter-top', kind: 'fit', basis: 'cid', families: [...ALL], source: TOPS, applies: (f) => !!counterTopOf(f.spec),
    title: 'Counter top over it', why: 'A kitchen base unit is built open-topped to stand under the kitchen counter; the kitchen it goes into lays one over the run.',
    derive: (f) => {
      const c = counterTopOf(f.spec)!;
      return [{ field: 'spec.counter_top', label: 'Counter top', value: c.basin ? `${c.top}+${c.basin}` : c.top,
        display: `the kitchen counter top over the run${c.basin === 'sink' ? ', with the sink cut out over this unit' : ''}` }];
    } },
  { id: 'mc.own-top', kind: 'fit', basis: 'cid', families: [...ALL], source: TOPS, applies: (f) => !!ownTopOf(f.spec),
    title: 'Its own counter top', why: 'Not a kitchen unit, so it closes its own top: on its rippers, the counter top its CID gives it, part of the unit.',
    derive: (f) => {
      const c = ownTopOf(f.spec)!;
      const display = c.top === 'vanity' ? `a ${VANITY_TOP_MM} mm granite top, ${VANITY_OVERHANG_MM} mm past the shutters${c.basin ? ', with a counter-mount basin and its tap' : ''}`
        : 'an 18 mm counter top in the shutter finish, over the unit and its shutters';
      return [{ field: 'spec.own_top', label: 'Own top', value: c.basin ? `${c.top}+${c.basin}` : c.top, display }];
    } },
  { id: 'mc.drawer-space', kind: 'check', basis: 'cid', tier: 'must', families: [...ALL], source: NICHE, applies: (f) => !!f.ir && f.drawers,
    title: 'No drawer onto open space', why: 'A drawer next to open space (an open niche over it, knee space under it) closes on a fixed shelf, its own cavity.',
    check: (f) => {
      const fronts = frontsOf(f), all = own(f).filter((p) => p.cut && FRONT_GROUPS.has(p.cut.group) || p.cut?.group === 'worktop').map(partExtent);
      const boards = own(f).filter((p) => p.cut && ['carcass', 'shelf'].includes(p.cut.group) && p.size[1] <= 25 && p.size[0] > 100).map(partExtent);
      const out: Finding[] = [];
      for (const d of fronts.filter((x) => x.kind === 'drawer' && !x.facesX)) {
        // closed along an edge when the fronts and boards meeting it cover most of the drawer's width between them
        const span = d.b.max[0] - d.b.min[0];
        const closed = (edge: (e: Box) => number, y: number) => {
          const cuts = [...all, ...boards].filter((e) => Math.abs(edge(e) - y) <= 40).map((e) => [Math.max(e.min[0], d.b.min[0]), Math.min(e.max[0], d.b.max[0])]).filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0]);
          let cover = 0, at = d.b.min[0];
          for (const [a, b] of cuts) { if (b > at) { cover += b - Math.max(a, at); at = b; } }
          return cover >= span * 0.8;
        };
        const above = closed((e) => e.min[1], d.b.max[1]), below = closed((e) => e.max[1], d.b.min[1]);
        if (!above) out.push({ level: 'error', message: `"${d.name}" opens onto open space above it: it needs a fixed shelf over the drawer.` });
        if (!below) out.push({ level: 'error', message: `"${d.name}" has open space under it: it needs a fixed shelf under the drawer.` });
      }
      return out;
    } },
  { id: 'mc.blind-panel', kind: 'check', basis: 'cid', tier: 'must', families: [...ALL], applies: (f) => !!f.ir && f.blindCorner,
    source: { title: 'Floor Standing Kitchen CID V4 and Blind Corner fixed shutter width 2026', doc: `${KB}/kitchen/blind-corner-fixed-shutter-width-2026.md`, quote: 'Blind panel will be colored panel; its width varies' },
    title: 'Blind panel', why: "A blind corner's blind part is closed by a coloured blind panel, as wide as the blind part.",
    check: (f) => {
      const c = carcassBox(f);
      if (!c) return [];
      // what covers the unit's face, across its width
      const face = own(f).filter((p) => p.cut && FRONT_GROUPS.has(p.cut.group)).map(partExtent).filter((e) => e.min[2] >= c.max[2] - 2 && e.min[2] <= c.max[2] + 25)
        .map((e) => [e.min[0], e.max[0]]).sort((a, b) => a[0] - b[0]);
      let at = c.min[0], open = 0;
      for (const [a, b] of face) { if (a > at) open = Math.max(open, a - at); at = Math.max(at, b); }
      open = Math.max(open, c.max[0] - at);
      return open > 50 ? [{ level: 'error', message: `${mm(open)} of the face is open: the blind part takes a blind panel in the shutter colour.` }] : [];
    } },
  { id: 'mc.loft-closures', kind: 'fit', basis: 'cid', families: [...ALL], applies: (f) => /loft/i.test(f.spec.module_class ?? '') && /frame and shutter|frame & shutter/i.test(f.spec.construction ?? ''),
    source: { title: 'Frame and Shutter Loft CID V3', doc: `${KB}/loft/frame-and-shutter-loft.md`, quote: 'Side panel will extend till ceiling; Side Panel is fixed towards open end, by default in shutter material; loft base 1800 to 2300 wide with a vertical aligned with the shutter opening joint; minimum 50mm filler space from ceiling to shutter level' },
    title: 'What closes it', why: 'A frame-and-shutter loft is a frame and shutters only: an open end of a loft run takes a side panel, a loft with no unit under it sits on a loft base, and the filler space over its shutters takes a top filler.',
    derive: () => [{ field: 'spec.loft_closures', label: 'Closed by', value: 'side panel at an open end; loft base with no unit below; top filler to the ceiling',
      display: 'a Loft Side Panel (left or right) up to the ceiling, in the shutter material, at an open end of the run; with no unit under it, a loft base (at most 1200 wide without support, 1800 on a wall; 1800 to 2300 with a vertical at a door joint), with a visible panel where its underside shows; a Loft Top Filler (30 to 300 high, in the shutter material) from its shutters to the ceiling' }] },
  { id: 'mc.fronts-inside', kind: 'check', basis: 'library', tier: 'must', families: [...ALL], source: LIBRARY, applies: (f) => !!f.ir,
    title: 'Fronts inside the unit', why: 'Every door, drawer face and flap lies within the unit it closes; one outside it means a formula was read wrong.',
    check: (f) => {
      const c = carcassBox(f);
      if (!c) return [];
      return frontsOf(f).filter((x) => x.b.min[0] < c.min[0] - 2 || x.b.max[0] > c.max[0] + 2 || x.b.min[1] < c.min[1] - 2 || x.b.max[1] > c.max[1] + 2)
        .map((x) => ({ level: 'error' as const, message: `"${x.name}" reaches outside the unit (${x.b.max[1] > c.max[1] + 2 ? `${mm(x.b.max[1] - c.max[1])} above its top` : x.b.min[1] < c.min[1] - 2 ? `${mm(c.min[1] - x.b.min[1])} below it` : 'past its side'}).` }));
    } },
];
