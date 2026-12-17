// Catalogue Consolidation: the layers a module is unbundled into (PD, 28 Nov 2026: "bundling together ... except for the
// front face shutter"; "fold them into one module because ultimately they are all built inside"; "if there are fixed
// shelves or internal partitions ... let's also separate that out"; "the drawer box should be a module completely, with
// the front, the side, and everything else"). The same rules as scripts/modules-use.sql, so a quote's bill and the
// catalogue's bill split a module the same way:
//   box           the carcass: sides, bottom, back, top or its rails, and what holds it together (joinery, screws,
//                 brackets, legs, skirting)
//   inner         the inner set: shelves, partitions, blind-corner and vertical panels, shelf fittings, a wardrobe's
//                 hanging rails
//   accessory     what the inner set carries: pull-outs, baskets, corner units, inserts, bins, mats, lights
//   drawer        the drawer box: its sides, back and bottom, channels and drawer systems
//   drawer front  the drawer's facia, finished like a front (it belongs to the drawer module)
//   front         shutters, flaps and lift-ups, their hinges, handles and handleless profiles, sliding and folding
//                 door systems
//   filler        fillers and infills, which are modules of their own
//   service       processing charges
export const LAYERS = ['box', 'inner', 'accessory', 'drawer', 'drawer front', 'front', 'filler', 'service'];
export const LAYER_LABEL = { box: 'Box (carcass)', inner: 'Inner set', accessory: 'Accessories', drawer: 'Drawer box', 'drawer front': 'Drawer fronts', front: 'Fronts', filler: 'Fillers', service: 'Service' };

/** a hardware part's layer, by its quote category ("Hinge - Soft-Close") or its name */
export function hardwareLayer(cat, name = '') {
  const c = String(cat ?? ''), n = String(name ?? '');
  // sliding and folding door systems (SL 16, HI50, Slyde, TopLine, WingLine, SlideLine) hang the fronts: front, not accessory
  if (/^(hinge|handle|lift up|sliding system)/i.test(c) || ['Alu Shutter', 'Glass', 'Rolling Shutter', 'Lock', 'Dummy', 'Fitting - Mirror / Glass', 'Shutter', 'Multi-part Shutter Panel', 'Brush Strip', 'Fitting - Straightener', 'Armadio Hardware'].includes(c)) return 'front';
  if (/^(channel|drawer system)/i.test(c)) return 'drawer';
  if (/^(pull out|basket)/i.test(c) || ['Insert', 'Wall Rack', 'Waste Bin', 'Corner Unit', 'Corner Accessories', 'Mat', 'Cube', 'Fitting - Home Office', 'Light', 'Midway'].includes(c)) return 'accessory';
  // a wardrobe's hanging rails and their supports belong to its inner set, with its shelves
  if (c === 'Fitting - Shelf' || c === 'Fitting - Wardrobe') return 'inner';
  if (/^proc/i.test(c)) return 'service';
  if (!c && n) {
    if (/sliding|hinge|handle|profile|straightener|brush strip/i.test(n)) return 'front';
    if (/channel|drawer|tandem|slide|runner/i.test(n)) return 'drawer';
    if (/basket|pull ?out|corner unit|\bbins?\b|light/i.test(n)) return 'accessory';
    if (/shelf (support|stud|pin)|stud|wardrobe (rod|tube|rail)|hanger|oval tube/i.test(n)) return 'inner';
  }
  return 'box';
}

/** a panel's layer, by its part name */
export function panelLayer(part) {
  const p = String(part ?? '').toLowerCase();
  if (/filler|infill/.test(p)) return 'filler';
  if (/skirting|ripper/.test(p)) return 'box';
  if (/shelf|shelve|^removable/.test(p)) return 'inner';
  if (/facia|fascia/.test(p)) return 'drawer front';
  if (/drawer|tandem|tyrox|innotech|pnp|trolley|tray/.test(p)) return 'drawer';
  if (/shutte|front|flap|dummy|door|lift up|^dfb|hinged wardrobe/.test(p)) return 'front';
  // a loft's or wardrobe's sides drawn as verticals ("Left Side Vertical") are its box, not a partition
  if (/side vertical/.test(p)) return 'box';
  if (/partition|partion|vertical|middle|center|centre|blind|divider|support/.test(p)) return 'inner';
  return 'box';
}
