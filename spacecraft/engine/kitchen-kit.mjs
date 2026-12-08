// SpaceCraft's kitchen kit: one box, its facades (PD, 6 Dec 2026: "when I'm choosing to replace modules, I have hundreds of
// options ... The changes should always, in the new structures, be on the facade, not the structure itself"; the Base Unit
// Lab, PD 4 Dec 2026: "whether one box with a set of rules can make every configuration"). A kitchen base unit is a box that
// does a job (a plain base, the sink's, the hob's) and a facade: a front layout (Base Unit Lab's layouts: 1 shutter, 2
// shutters, 3 drawers graduated ...) in the kitchen's opening (Handle, G-profile, Gola). Changing a unit changes only its
// facade: the canvas swaps it for the catalogue unit with the same job and opening and the layout asked for, made to the
// space it stands in (js/kitchen_kit.js, js/unit_tools.js).
//
// It joins three things, read-only:
//   - Base Unit Lab Alterego/.data/catalogue.json   the layouts homes chose on the standard box, with their pieces and homes
//   - Catalogue Consolidation Alterego/.data/base-units.json   each Nucleus base module's layout (look) and opening (grip),
//                                                              and the homes that chose it last year
//   - prototype-3/data/v2/hl_catalogue.js   the units SpaceCraft places (SKU Creator V2's export), matched by code
// into prototype-3/data/kitchen_kit.js (window.SC_KITCHEN_KIT). Codes, layouts and counts of homes and pieces, no price or
// cost; still HomeLane's usage, so it stays on this Mac (git-ignored, left out of the deployed build and the containers),
// as data/room_budgets.js does. Pull-out, cylinder, corner, tall and wall boxes are read from the catalogue's codes below.
//
//   node "SpaceCraft Alterego/engine/kitchen-kit.mjs"
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const HERE = import.meta.dirname, SC = path.resolve(HERE, '..'), PROTOS = path.resolve(SC, '..');
const LAB = path.join(PROTOS, 'Base Unit Lab Alterego/.data/catalogue.json');
const ATOM = path.join(PROTOS, 'Catalogue Consolidation Alterego/.data/base-units.json');
const V2 = path.join(SC, 'prototype-3/data/v2/hl_catalogue.js');
const OUT = path.join(SC, 'prototype-3/data/kitchen_kit.js');

const lab = JSON.parse(fs.readFileSync(LAB, 'utf8')), atom = JSON.parse(fs.readFileSync(ATOM, 'utf8'));
const ctx = { window: {} }; vm.runInNewContext(fs.readFileSync(V2, 'utf8'), ctx); const C = ctx.window.HL_CATALOGUE;

const norm = (s) => String(s || '').toUpperCase().replace(/[\s_]+/g, '-');
// the box's job, from the canvas role: the sink's and the hob's boxes are placed for their job, the rest are plain bases
const JOB = (role) => /Sink$/.test(role) ? 'sink' : /Hob$/.test(role) ? 'hob'
  : /^(kBase|kBaseDrawer|kBaseShutterDrawer|golaBase2S|golaDrawer2|golaDrawer3|golaBaseShutterDrawer)$/.test(role) ? 'base' : null;
const looks = new Map(lab.layouts.filter((l) => l.pieces > 0).map((l) => [l.key, l]));   // (a layout no home chose is left out)
const INNER = /cylinder|wicker|basket|internal|innotech|bottle|cutlery|tandem|table unit/i;
// one Nucleus module per code, HomeLane's where both brands have it
const byCode = new Map();
for (const u of atom.units) { const k = norm(u.code), o = byCode.get(k); if (!o || (u.brand === 'HL' && o.brand !== 'HL')) byCode.set(k, u); }

const items = {}, cands = {};
for (const i of C.items) {
  const job = JOB(i.role || ''); if (!job || i.group !== 'Base' || i.discontinued || i.closed) continue;
  const u = [i.module, i.code, ...(i.aliases || [])].map(norm).map((k) => byCode.get(k)).find(Boolean);
  // the standard box only: its layout is one of the lab's, not a pull-out, semi-modular or a unit with no bottom or back
  if (!u || !looks.has(u.look) || u.pullout || u.semi || u.nbb) continue;
  items[i.id] = [job, u.grip, u.look];
  const k = `${job}::${u.grip}::${u.look}`;
  const lead = looks.get(u.look).openings?.[u.grip]?.code;
  (cands[k] = cands[k] || []).push({ id: i.id, code: i.code, homes: (u.homes?.HL || 0) + (u.homes?.DC || 0), sized: !!(i.sizes && i.sizes.w), v1: /-V\d+$/.test(i.code), dw: /^(GP-|GOLA-)?DW-/.test(i.code),
    lead: !!lead && [i.module, i.code].map(norm).includes(norm(lead)), inner: INNER.test(`${i.name} ${i.code}`) });
}
// the unit a facade is made with: the lab's own unit for the layout and opening (its most used), else a plain box (no
// cylinder trolley, wicker basket or internal drawer inside: those are inner sets, not facades), made to measure, the one
// most homes chose; a Doowup or a -V1 copy only when the plain one isn't there
const pick = {};
for (const [k, list] of Object.entries(cands)) {
  list.sort((a, b) => (b.lead - a.lead) || (a.inner - b.inner) || (b.sized - a.sized) || (a.dw - b.dw) || (a.v1 - b.v1) || (b.homes - a.homes) || a.code.length - b.code.length);
  pick[k] = list[0].id;
}
const used = new Set(Object.keys(cands).map((k) => k.split("::")[2]));
const looksOut = lab.layouts.filter((l) => used.has(l.key)).map((l) => ({ key: l.key, label: l.label, pieces: l.pieces, homes: l.homes?.all ?? null }));

// ---- the other boxes (PD, 6 Dec 2026: "the oil and masala pull-out as a separate type of unit ... The corner units and
// the cylinder units need to be kept separate. The tall unit needs to be separate, and tall also needs to have a rule
// where you design it a certain way on the base side ... the middle section ... the top section"). No lab has measured
// these yet, so a box and its facades are read from the catalogue's own codes: the opening is the code's prefix (GOLA-
// Gola, GP- G-profile, none Handle), the box is what the unit is built as, the facade the fronts on it. Only the
// standard build: no Doowup copy, semi-modular frame, float, no-bottom-no-back, push-to-open, coloured carcass or -V1.
const GRIP = (code) => /^GOLA-/.test(code) ? 'Gola' : /^GP-/.test(code) ? 'G-profile' : 'Handle';
const NOT_STD = /(^|-)DW-|(^|-)TF-S|^(GP-|GOLA-)?F-|-REGULAR|-NBB|-PO(-|$)|-COLOURED|CUBO|-V\d+$|UTILITY|^OW-|^NON-GOLA-|-150(-|$)/;
const stem = (code) => code.replace(/^(GOLA-GLASS-|GOLA-|GP-)/, '');
const deep = (code) => /-430D?(-|$)/.test(code) ? '430' : '';
// each rule: the box (job), the facade's key and label, with the tall's three zones where it has them
const ZONES = { // tall units: base · middle · top, read from the code (T2BDR1TSTWO: 2 bottom drawers, oven, 1 shutter)
  'T1BS1TSO': ['1 shutter', 'Oven', '1 shutter'], 'T1DR1SBOBM': ['1 drawer', 'Oven and microwave', '1 shutter'],
  'T1BDR1TSTWO': ['1 drawer', 'Oven', '1 shutter'], 'T2BDR1TSTWO': ['2 drawers', 'Oven', '1 shutter'],
  'T1TDR1TSBWO': ['1 shutter', '1 drawer and oven', 'None'], 'T2TDR1TSBWO': ['1 shutter', '2 drawers and oven', 'None'],
  'T1S': ['None', '1 door, full height', 'None'], 'T2S': ['None', '2 doors, full height', 'None'],
  'T1DS': ['1 shutter', 'None', '1 shutter'], 'T2DS': ['2 shutters', 'None', '2 shutters'],
  'MT1S': ['None', '1 door', 'None'], 'MT2S': ['None', '2 doors', 'None'], 'MT1GS': ['None', '1 glass door', 'None'], 'MT2GS': ['None', '2 glass doors', 'None'],
  'MT1SBO': ['1 shutter', 'Oven', 'None'],
};
const zoneLabel = (z) => z.map((x, i) => `${['Base', 'Middle', 'Top'][i]}: ${x.toLowerCase()}`).join(' · ');
const WALL = { W1S: '1 shutter', W2S: '2 shutters', W1GS: '1 glass shutter', W2GS: '2 glass shutters', W1AGS: '1 aluminium glass shutter', W2AGS: '2 aluminium glass shutters',
  W1TL: 'Lift-up', W1TLG: 'Lift-up, glass', W1TLAG: 'Lift-up, aluminium glass', WDL: 'Dual lift-up', WDLG: 'Dual lift-up, glass', WDLAG: 'Dual lift-up, aluminium glass' };
const AQUA = { WAQ1S: '1 shutter', WAQ2S: '2 shutters', WAQ1AGS: '1 aluminium glass shutter', WAQ2AGS: '2 aluminium glass shutters' };
function boxOf(i) {
  const c = i.code, s = stem(c), glass = /^GOLA-GLASS-/.test(c), role = i.role || '';
  if (i.group === 'Base') {
    if (/Pullout|Trolley/.test(role)) return /B1DR1GT/.test(s) ? ['pullout', 'trolley', '1 drawer over a grain trolley'] : /B1SPO$/.test(s) ? ['pullout', glass ? 'bottle-glass' : 'bottle', glass ? 'Bottle pull-out, glass front' : 'Bottle pull-out'] : null;
    if (/(^|-)G[12]S$/.test(s) && /cylinder/i.test(i.name)) return ['cylinder', s, s === 'G1S' ? '1 shutter' : '2 shutters'];
    const m = s.match(/^BLC(2S|2DR|3DR)$/); if (m) return ['corner-l', m[1], { '2S': '2 shutters', '2DR': '2 drawers', '3DR': '3 drawers' }[m[1]]];
    const b = s.match(/^BBC(G?)1S-(LEFT|RIGHT)(-450W-S)?$/);
    if (b) return [`corner-blind-${b[2].toLowerCase()}`, `${b[1]}${b[3] || ''}`, `1 shutter${b[3] ? ', 450 wide' : ''}${b[1] ? ', with a cylinder' : ''}`];
    return null;
  }
  if (i.group === 'Tall') {
    if (/^T1SPOJC$/.test(s)) return ['tall-pullout', 'janitor', 'Pull-out janitor'];
    const t = s.match(/^TBC1S-(LEFT|RIGHT)$/); if (t) return [`tall-corner-${t[1].toLowerCase()}`, '1S', '1 shutter'];
    const k = s.replace(/-(LEFT|RIGHT)$/, ''), z = ZONES[k]; if (!z) return null;
    const box = /^MT/.test(k) ? 'tall-medium' : i.d_mm >= 500 ? 'tall' : 'pantry';        // a tall at kitchen depth takes an oven; a pantry is shallow
    // the hinge side (-LEFT, -RIGHT) is the door's, not the box's: the same facade either way
    return [box, k + (glass ? '-G' : ''), zoneLabel(z) + (glass ? ' (glass)' : ''), z];
  }
  if (i.group === 'Wall') {
    const k = s.replace(/-430D?$/, ''), d = deep(c) ? '-430' : '';
    if (WALL[k]) return [`wall${d}`, k, WALL[k]];
    if (AQUA[k]) return [`aqua${d}`, k, AQUA[k]];
    const wc = k.match(/^(WLC2S|WLC2AGS|OWLC)$/); if (wc) return ['wall-corner', k, { WLC2S: '2 shutters', WLC2AGS: '2 aluminium glass shutters', OWLC: 'Open' }[k]];
    const wb = k.match(/^WBC-(LEFT|RIGHT)(-300W-S)?$/); if (wb) return [`wall-blind-${wb[1].toLowerCase()}`, wb[2] ? '300' : 'std', wb[2] ? '1 shutter, 300 wide' : '1 shutter'];
  }
  return null;
}
const oLooks = {}, oc = {};
for (const i of C.items) {
  if (i.discontinued || i.closed || items[i.id] || NOT_STD.test(i.code) || !/^(k|gola)/.test(i.role || '')) continue;
  const b = boxOf(i); if (!b) continue;
  const [job, look, label, zones] = b, grip = GRIP(i.code);
  items[i.id] = [job, grip, look];
  oLooks[look + '@' + job] = { key: look, label, job, ...(zones ? { zones } : {}) };
  const k = `${job}::${grip}::${look}`;
  (oc[k] = oc[k] || []).push({ id: i.id, code: i.code, sized: !!(i.sizes && i.sizes.w) });
}
for (const [k, list] of Object.entries(oc)) { list.sort((a, b) => (b.sized - a.sized) || /-LEFT$/.test(a.code) - /-LEFT$/.test(b.code) || a.code.length - b.code.length); pick[k] = list[0].id; }
const BOXES = { base: 'Base box', sink: 'Sink box', hob: 'Hob box', pullout: 'Pull-out box', cylinder: 'Cylinder box', 'corner-l': 'L-corner box',
  'corner-blind-left': 'Blind corner box, left', 'corner-blind-right': 'Blind corner box, right', tall: 'Tall box',
  pantry: 'Pantry box', 'tall-medium': 'Medium tall box', 'tall-pullout': 'Tall pull-out box',
  'tall-corner-left': 'Tall blind corner, left', 'tall-corner-right': 'Tall blind corner, right', wall: 'Wall box', 'wall-430': 'Wall box, 430 deep',
  aqua: 'Purifier wall box', 'aqua-430': 'Purifier wall box, 430 deep', 'wall-corner': 'Wall L-corner box', 'wall-blind-left': 'Wall blind corner, left', 'wall-blind-right': 'Wall blind corner, right' };
const kit = {
  made: new Date().toISOString(), box: { label: 'Base box', h: lab.H, d: lab.D },
  grips: ['Handle', 'G-profile', 'Gola'], boxes: BOXES,
  looks: looksOut.concat(Object.values(oLooks)),
  items, pick,
};
fs.writeFileSync(OUT, `/* generated by engine/kitchen-kit.mjs (${kit.made.slice(0, 10)}): never edit. This Mac only (git-ignored, not deployed). */\nwindow.SC_KITCHEN_KIT=${JSON.stringify(kit)};\n`);
const jobs = {}; for (const k of Object.keys(pick)) { const j = k.split("::")[0]; jobs[j] = (jobs[j] || 0) + 1; }
console.log(`kitchen kit: ${Object.keys(items).length} units on the standard box, ${Object.keys(pick).length} facades (${Object.entries(jobs).map(([j, n]) => `${j} ${n}`).join(', ')}), ${looksOut.length} base layouts, ${Object.keys(oLooks).length} other facades -> ${path.relative(PROTOS, OUT)}`);
