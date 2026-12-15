// Pictures from HomeLane's own material (scripts/own-pictures.mjs): the handle sheet's pictures cover their own group
// only, rows match by HomeLane code then maker code with the maker agreeing, and an accessory picture matches only an
// accessory of its maker and size.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sheetBlocks, matchHandleRow, accessoryScore, words } from '../scripts/own-pictures.mjs';

test('a handle sheet picture covers the rows of its group, never the next numbered design', () => {
  const rows = { 1: ['F', 'code'], 2: [1, 'CH-1_NB_96mm', 'C96', 'CH-1_NB_96mm', '96mm', 100, 'Nickel', 'Tyrox'], 3: [null, 'CH-1_NB_160mm', 'C160', 'CH-1_NB_160mm', '160mm'],
    4: [2, 'HL-H-X 96', 'X96', 'X-96', '96mm', 100, 'Steel', 'Ebco'], 5: [null, 'HL-H-X 160', 'X160', 'X-160', '160mm'], 6: [3, 'DP 9 CP', null, 'DP 9', 96, 108, 'Chrome', 'Tunes'] };
  const blocks = sheetBlocks({ rows, images: [{ row: 2, col: 9, file: 'a.png' }, { row: 6, col: 9, file: 'c.jpg' }, { row: 6, col: 10, file: 'd.jpg' }] });
  assert.deepEqual(blocks.map((b) => [b.file, b.rows.map((r) => r.r)]), [['a.png', [2, 3]], ['c.jpg', [6]]], 'design 2 has no picture of its own and takes none; one picture a row');
  assert.equal(blocks[0].rows[1].brand, 'Tyrox', 'a size row takes its group\'s maker');
});

test('a handle row matches by its HomeLane code, else by maker code with the same maker', () => {
  const p = (key, make, code) => ({ key, make, code });
  const byHL = new Map([['CONHLHSH35123AS', new Set(['EBCO|SH35123AL|96|AL'])]]);
  const byCode = new Map([['SH35123AL', new Set([p('EBCO|SH35123AL|96|AL', 'EBCO', 'SH 3512-3-AL')])], ['DP90625', new Set([p('TUNES|DP90625|96|CP', 'TUNES', 'DP 90625'), p('TUNES|DP90625|160|CP', 'TUNES', 'DP 90625')])]]);
  assert.match(matchHandleRow({ hl: 'Con-HL-H-SH 3512-3 AS', brand: 'Ebco' }, { byHL, byCode }).how, /HomeLane code/);
  const m = matchHandleRow({ hl: 'DP 90625 CP', name: 'DP  90625', brand: 'Tunes' }, { byHL, byCode });
  assert.deepEqual(m.keys, ['TUNES|DP90625|96|CP', 'TUNES|DP90625|160|CP'], 'one picture for every size of the design');
  assert.equal(matchHandleRow({ hl: 'DP 90625 CP', name: 'DP  90625', brand: 'Ebco' }, { byHL, byCode }), null, 'another maker\'s code is not this handle');
});

test('an accessory picture matches its maker and size, and a generic name says too little', () => {
  assert.deepEqual(words('Cup & Saucer 386X500X100 - 20 cm - 30 kgs'), ['cup', 'and', 'saucer', '386', '500', '100', '200']);
  const tyrox = { name: 'TYROX - 2 TIER BPO-FOR CABINET 200MM', make: 'Tyrox' }, every = { name: 'EVERYDAY - 2 TIER BPO-FOR CABINET 200MM', make: 'Everyday' };
  assert.equal(accessoryScore('Tyrox 2 Tier BPO For 20 Cm', tyrox).s, 1);
  assert.equal(accessoryScore('Tyrox 2 Tier BPO For 20 Cm', every).s, 0, 'another maker');
  assert.equal(accessoryScore('Tyrox 2 Tier BPO For 30 Cm', tyrox).s, 0, 'another size');
  assert.equal(accessoryScore('Everyday 2 Inner basket - 500mm', { name: 'EVERYDAY - INNER BASKET 381X500X150-FOR CABINET 450MM', make: 'Everyday' }).s, 0, 'a depth is not the cabinet width');
  assert.equal(accessoryScore('Pull out shelf', { name: 'HETTICH - PULL OUT SHELF CARGO W836 D500 900MM-FOR CABINET 900MM', make: 'Hettich' }).s, 0, 'no maker and no size');
  const r = accessoryScore('Plain Basket 600 mm , 100 mm Ht', { name: 'TYROX -  PLAIN WIRE BASKET 525X500X100-FOR CABINET 600MM', make: 'Tyrox' });
  assert.ok(r.s >= 0.75 && !r.named, 'a picture with no maker shows the kind: representative');
});

test('accessories and fittings: Hettich by article number, Tyrox by range, Häfele numbers skipped', async () => {
  const { hettichCode, tyroxRange, tyroxMainImage, partMakerFor } = await import('../scripts/makers.mjs');
  assert.equal(hettichCode('9079862'), '9079862');
  assert.equal(hettichCode('931820700'), '9318207', 'a nine-digit code with its colour suffix');
  assert.equal(hettichCode('315.07.075/315.07.132'), null, 'a Häfele number');
  assert.equal(partMakerFor({ make: 'HETTICH OR EQUIVALENT' }), null);
  assert.equal(partMakerFor({ make: 'Hepo' }).key, 'hettich');
  assert.equal(tyroxRange('TYROX - POT AND PAN 500MM GREY 35KG SOFT CLOSE')[0], 'drawers');
  assert.equal(tyroxRange('TYROX - 2 TIER BPO-FOR CABINET 200MM')[0], 'bottle-pull-out');
  assert.equal(tyroxRange('TYROX - FLAP UP GAS SPRING 9-INCH 8KG')[0], 'gas-springs');
  assert.equal(tyroxRange('TYROX - WICKER BASKET 520X500X210 WITH BEECH RUNNER-FOR CABINET 600MM'), null, 'a wicker basket is not a wire basket');
  assert.equal(tyroxRange('TYROX - SCREW CSK NICKET PLATED 4X15MM'), null);
  const u = (f) => `https://www.tyrox.in/wp-content/uploads/2022/03/${f}`;
  const html = [u('gas-spring-section.jpg'), u('gas-spring-section.jpg'), u('gas-spring-section.jpg'), u('Tyrox-Gas-Spring.png'), u('logoWhite.png'), u('logoWhite.png')].map((x) => `<img src="${x}">`).join('');
  assert.equal(tyroxMainImage(html), u('Tyrox-Gas-Spring.png'), 'the range\'s product shot, not the section banner it repeats');
});

test('Blum and Kesseböhmer by range: an insert goes to its insert range, not the drawer named in it', async () => {
  const { rangeOf, BLUM_RANGES, KESSE_RANGES } = await import('../scripts/makers.mjs');
  assert.match(rangeOf(BLUM_RANGES, 'BLUM - ANTARO CUISIO CUTLERY INSERT- FOR CABINET 600MM')[1], /ORGA-LINE/);
  assert.match(rangeOf(BLUM_RANGES, 'BLUM - ANTARO M-HEIGHT 30KG INNERDRAWER-500MM')[1], /TANDEMBOX/);
  assert.match(rangeOf(BLUM_RANGES, 'BLUM - DRAWER ORG 200MM BLACK')[1], /AMBIA-LINE/);
  assert.equal(rangeOf(BLUM_RANGES, 'BLUM - ANTI SKID MAT'), null, 'no range named: left without a picture');
  assert.match(rangeOf(KESSE_RANGES, 'FREE SLIDE / PARALLEL LIFT UP (430-600)MM, 2722037035')[1], /FREEslide/);
  assert.match(rangeOf(KESSE_RANGES, 'LEMANS II 450 LH')[1], /LeMans/);
});
