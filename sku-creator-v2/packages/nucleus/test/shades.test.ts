// V2's shades against HomeLane's own catalogue (PD, 7 Nov 2026, decisions 19 and 20), offline: which shades are kept,
// which retired and what replaces one an item uses, and a new family's default shades as Nucleus offers its module.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { colourDistance, familyDefault, nearestShade, shadeFates, type ShadeIn } from '../src/index.ts';

const sh = (code: string, name: string, finish: string, hex: string | null, source: string, uses = 0): ShadeIn => ({ code, data: { name, finish_code: finish, hex }, source, state: 'live', uses });
const SHADES = [
  sh('lam-pine', 'Straight Pine', 'laminate', '#c9a77c', 'Core Finish Sheet', 40),
  sh('lam-grey', 'Chalk Grey', 'laminate', '#8e8f8a', 'Core Finish Sheet'),
  sh('lam-sand', 'Sand', 'laminate', '#d2bf96', 'made in V2', 1),
  sh('lam-chalk', 'Chalk Board', 'laminate', '#3c4a46', 'Core Finish Sheet', 5),
  sh('lam-store', 'Sandstone', 'laminate', '#d0bd95', 'https://www.homelanestore.com/a-table.html'),
  sh('pre-frosty', 'Frosty White', 'prelam', '#f2f2ee', 'Core Finish Sheet', 100),
  sh('pre-rich-walnut', 'Rich Walnut', 'prelam', null, 'Core Finish Sheet'),
  sh('pre-walnut', 'Walnut', 'prelam', '#7a5238', 'Core Finish Sheet', 8),
  sh('mir-plain', 'Plain Mirror', 'mirror', '#dfe7ea', 'Core Finish Sheet', 87),
  sh('mir-bronze', 'Bronze Mirror', 'mirror', '#726350', 'Core Finish Sheet'),
];
const O = { dump: new Set(['lam-pine', 'lam-grey']), carcassColours: new Set(['frosty white', 'rich walnut']), shadeless: new Set(['mirror']), finishNames: new Map([['mirror', 'Mirror'], ['laminate', 'Laminate'], ['prelam', 'Prelam']]) };

test('a shade is kept when the dump, a Nucleus core colour, a shadeless finish or the store has it; any other is retired', () => {
  const f = new Map(shadeFates(SHADES, O).map((x) => [x.code, x]));
  for (const c of ['lam-pine', 'lam-grey', 'pre-frosty', 'pre-rich-walnut', 'mir-plain', 'lam-store']) assert.equal(f.get(c)!.keep, true, c);
  for (const c of ['lam-sand', 'lam-chalk', 'pre-walnut', 'mir-bronze']) assert.equal(f.get(c)!.rule, 'nx.shade.retire', c);
  assert.match(f.get('mir-plain')!.why, /no shades of its own/);
  // a retired shade an item uses takes the dump's nearest, sharing a word of its name first; never the store's while the dump has one
  assert.equal(f.get('lam-sand')!.replacement, 'lam-pine', 'nearer in colour than Chalk Grey; the store\'s Sandstone is not a candidate');
  assert.equal(f.get('lam-chalk')!.replacement, 'lam-grey', 'shares a word of its name');
  assert.equal(f.get('pre-walnut')!.replacement, 'pre-rich-walnut', 'a name match wins though it has no swatch colour');
  assert.equal(f.get('mir-bronze')!.replacement, undefined, 'no item uses it: closed with the rest');
});

test('the nearest shade by colour, and how far apart two swatches look', () => {
  assert.ok(colourDistance('#d2bf96', '#c9a77c') < colourDistance('#d2bf96', '#8e8f8a'));
  assert.equal(colourDistance('#fff', '#000'), Infinity, 'a swatch colour that is not six hex digits is unknown');
  assert.equal(nearestShade({ name: 'Olive', hex: '#6b6b3a' }, [{ code: 'a', data: { name: 'Pine', hex: '#c9a77c' } }, { code: 'b', data: { name: 'Moss', hex: '#5d6639' } }]), 'b');
});

test("a new family's default shades are those Nucleus offers its module (decision 20)", () => {
  const shades = new Map(SHADES.map((m) => [m.code, m])), kept = new Set(shadeFates(SHADES, O).filter((x) => x.keep).map((x) => x.code));
  const carcass = { 'bwr-plywood': { colours: ['Frosty White', 'Hazel Cambric'], common: 'Frosty White' } };
  const offered = new Map([[1, new Set(['lam-grey'])], [2, new Set(['lam-pine', 'lam-grey'])]]);
  const front = (module: number, current: string) => familyDefault({ key: 'shutter', current, finishes: ['laminate'], board: 'bwr-plywood' }, { module, offered, shades, kept, carcass });
  assert.equal(front(2, 'lam-pine').code, 'lam-pine', 'the template\'s, where Nucleus offers the module it');
  assert.equal(front(1, 'lam-pine').code, 'lam-grey', 'else the shade Nucleus offers it nearest in colour');
  assert.equal(front(3, 'lam-pine').code, 'lam-pine', 'Nucleus offers it none V2 holds: as it was');
  const car = familyDefault({ key: 'carcass', current: 'pre-walnut', finishes: ['prelam'], board: 'bwr-plywood' }, { module: 1, offered, shades, kept, carcass });
  assert.deepEqual([car.code, car.detail], ['pre-frosty', "bwr-plywood's own colour in Nucleus, Frosty White"]);
});

test("with no swatch colour to go by, a new family takes the shade Nucleus offers the most modules, and never a white front unless the template's was", () => {
  const S = [sh('a-snow', 'Galaxy White', 'acrylic', null, 'Core Finish Sheet'), sh('a-red', 'Ruby', 'acrylic', null, 'Core Finish Sheet'), sh('a-blue', 'Azure', 'acrylic', null, 'Core Finish Sheet'), sh('a-tpl', 'Teak Gloss', 'acrylic', null, 'Core Finish Sheet')];
  const shades = new Map(S.map((m) => [m.code, m])), kept = new Set(S.map((m) => m.code));
  const offered = new Map([[1, new Set(['a-snow', 'a-red', 'a-blue'])], [2, new Set(['a-snow', 'a-blue'])], [3, new Set(['a-snow', 'a-blue'])]]);
  const breadth = new Map([['a-snow', 3], ['a-blue', 3], ['a-red', 1]]);
  const d = familyDefault({ key: 'shutter', current: 'a-tpl', finishes: ['acrylic'], board: null }, { module: 1, offered, shades, kept, carcass: {}, breadth });
  assert.equal(d.code, 'a-blue', 'not Galaxy White though Nucleus offers it as widely; Azure over Ruby by how widely Nucleus offers it');
  assert.match(d.detail, /the one Nucleus offers the most modules/);
  const w = familyDefault({ key: 'shutter', current: 'a-snow', finishes: ['acrylic'], board: null }, { module: 1, offered, shades, kept, carcass: {}, breadth });
  assert.equal(w.code, 'a-snow', 'a white template keeps its white where Nucleus offers it');
});
