// Module Analytics: the fittings a module needs (PD, 16 Dec 2026: "if you have a hinged shutter, then you will add hinges
// to it ... If there's a drawer, you will typically add an undermount or a telescopic channel. If it's push-to-open, then
// along with it, you will also have push-to-open ... The lift-up aluminium or wooden units might have the lift-up
// accessories"). Worked out by rule from the module's own fronts, construction and kind (what any carpenter would fit),
// then checked against what Nucleus lists for it: its construction's hardware kit and the accessories it may take.
// The counts are typical (the hinges per shutter by its height follow the makers' usual guidance), so each line says
// whether Nucleus states it or the rule supplies it. Pure; the server and the descriptions use it.

const n = (x) => Number(x || 0);
/** hinges per shutter by its height: the makers' usual guidance (assumed, not Nucleus's) */
export const hingesFor = (h) => (h <= 900 ? 2 : h <= 1600 ? 3 : h <= 2000 ? 4 : 5);

/**
 * @param m the module row (modules.json)
 * @param b its construction (construction.json), fronts as [name, code, w, h, ...]
 * @param have what Nucleus lists for it: { kit: hardware parts with .fitting, accessories: accessory rows with .kind }
 * @returns [{ fitting, need, basis, listed }] where listed says how Nucleus covers it: 'kit', 'accessories' or null
 */
export function fittingsFor(m, b, have = {}) {
  const fronts = b?.fronts ?? [], con = String(b?.construction ?? ''), names = fronts.map((f) => f[0]).join(' ');
  const text = `${m.remarks ?? ''} ${m.name ?? ''} ${m.type ?? ''} ${con}`;
  const kitFits = new Set((have.kit ?? []).map((p) => p.fitting).filter(Boolean));
  const accKinds = new Set((have.accessories ?? []).map((a) => a.kind));
  const out = [];
  const add = (fitting, need, why, listed) => out.push({ fitting, need, basis: why, listed: listed ?? (kitFits.has(fitting) ? 'kit' : null) });

  const isDrawer = (f) => /facia|fascia|drawer/i.test(f[0]);
  const isFlap = (f) => /flap|lift/i.test(f[0]);
  const isShutter = (f) => /shutter|door/i.test(f[0]) && !/filler/i.test(f[0]) && !isFlap(f);
  const drawers = fronts.filter(isDrawer), shutters = fronts.filter(isShutter), flaps = fronts.filter(isFlap);
  const sliding = b?.construction?.sliding || /sliding|slide/i.test(`${m.type} ${con}`) || /sliding/i.test(m.construction?.name ?? '');
  const folding = /fold/i.test(`${m.type} ${con} ${names}`);
  const liftUp = /lift ?up|top lift|lift shutter/i.test(text) || flaps.length > 0 && !/flap ?down/i.test(text);
  const flapDown = /flap ?down/i.test(`${text} ${names}`);
  const pullout = /pullout|pull out|pull-out/i.test(names);
  const push = /push to open|push open|\bpo\b|-po\b|tip.?on/i.test(`${m.remarks} ${m.name} ${names}`);
  const gola = /gola/i.test(`${m.type} ${names} ${con}`), gp = /g ?profile|gprofile/i.test(`${m.type} ${names}`);
  const glass = /glass|aluminium|alu\b/i.test(names);
  const kind = String(m.kind ?? '').toLowerCase();

  // shutters that swing need hinges
  const hinged = shutters.filter(() => !sliding && !folding && !pullout && !liftUp && !flapDown);
  if (hinged.length) {
    const count = hinged.reduce((s, f) => s + hingesFor(n(f[3])), 0);
    const corner = b?.flags?.corner || /corner|blind/i.test(text);
    const type = glass ? 'hinges for aluminium-frame or glass doors' : corner ? 'concealed hinges, a wide-angle or corner hinge on the corner door' : 'concealed soft-close hinges';
    add('Hinge', `${count} ${type} (${hinged.length} ${hinged.length === 1 ? 'shutter' : 'shutters'}, 2 a door up to 900 mm high, 3 to 1,600, 4 to 2,000; typical)`, 'rule');
  }
  // drawers need a pair of channels each
  if (drawers.length) {
    const sys = accKinds.has('Drawer system');
    add('Drawer channel', `${drawers.length} ${drawers.length === 1 ? 'pair' : 'pairs'} of drawer channels, one a drawer: ${push ? 'push-to-open' : 'soft-close'} telescopic or undermount runners, or a metal-side drawer system`, 'rule', sys ? 'accessories' : null);
  }
  if (push) {
    const what = [shutters.length && `${shutters.length} push latch${shutters.length === 1 ? '' : 'es'} (one a door)`, flaps.length && 'push-to-open on the lift-up'].filter(Boolean);
    if (what.length) add('Push to open', what.join(', '), 'rule');
  }
  if (liftUp) {
    const lift = accKinds.has('Lift-up or lift-down fitting');
    add('Lift-up fitting', `${Math.max(flaps.length, shutters.length, 1)} lift-up fitting${Math.max(flaps.length, shutters.length, 1) === 1 ? '' : 's'}, picked by the door's weight: ${glass ? 'aluminium and glass (light)' : 'wooden (heavier)'}`, 'rule', lift ? 'accessories' : null);
  }
  if (flapDown) add('Flap stay', `${Math.max(flaps.length, 1) === 1 ? 'a flap stay or lift-down fitting' : `${Math.max(flaps.length, 1)} flap stays or lift-down fittings`} for the flap-down ${flaps.length > 1 ? 'doors' : 'door'}`, 'rule', accKinds.has('Lift-up or lift-down fitting') ? 'accessories' : null);
  if (sliding) add('Sliding system', `a top and bottom track with rollers for ${shutters.length || 'its'} sliding door${shutters.length === 1 ? '' : 's'}`, 'rule', accKinds.has('Sliding track') ? 'accessories' : null);
  if (folding) add('Folding fitting', 'a folding-door fitting (pivots and a guide) for the folding doors', 'rule');
  if (pullout) add('Drawer channel', 'a pair of heavy-duty full-extension channels for the pull-out', 'rule', accKinds.has('Pull-out') ? 'accessories' : null);
  if (gola) add('Handleless profile', 'Gola profiles: an L profile under the counter and a C profile between drawers', 'rule');
  else if (gp) add('Handleless profile', 'a G-profile on each front, the grip in place of a handle', 'rule');
  else if (!push && (drawers.length + shutters.length + flaps.length) > 0) add('Handle', `${drawers.length + shutters.length + flaps.length} handle${drawers.length + shutters.length + flaps.length === 1 ? '' : 's'}, one a front`, 'rule', have.handles?.length ? 'kit' : null);
  if (b?.legs) add('Leg or skirting', `${b.legs} legs with skirting clips (Nucleus's construction)`, 'nucleus', 'kit');
  else if (b?.skirt || m.skirt) add('Leg or skirting', `a skirting${m.skirt ? ` ${m.skirt} mm high` : ''}`, 'nucleus');
  if (kind === 'wall' || kind === 'suspended' || /float/i.test(m.type ?? '')) add('Wall hanger', '2 concealed wall hangers (adjustable cabinet hangers)', 'rule');
  if (glass) add('Glass fitting', 'glass clips or a frame for the glass panels', 'rule');
  if (kitFits.has('Joinery and screws')) add('Joinery and screws', 'connectors, dowels, minifix cams and screws for the box', 'nucleus', 'kit');
  return out;
}

/** the fittings in one line for a description */
export function fittingsLine(list) {
  return list.map((f) => `${f.need}${f.listed === 'kit' ? ' [in Nucleus\'s kit]' : f.listed === 'accessories' ? ' [in its Nucleus accessories]' : f.basis === 'rule' ? ' [not stated in Nucleus]' : ''}`).join('; ');
}
