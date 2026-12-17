// Styling props: the small things that make a room read as lived in (a kettle on the
// counter, books and a vase on the TV unit, a lamp on the bedside). Built from simple
// shapes to a believable size, so the design canvas can dress rooms without third-party
// models. Props are styling, not stock: they carry no cut list and no price.

import { boxFrom, cylinder, measure, sphere, type Part } from '../ir.js';
import { choice, s, type GeneratorDef } from './types.js';

type Prop =
  | 'kettle' | 'fruit_bowl' | 'utensil_holder' | 'canisters' | 'chopping_board' | 'herb_pot'
  | 'books' | 'vase_tall' | 'vase_round' | 'table_plant' | 'tray_candles' | 'wall_art'
  | 'table_lamp' | 'photo_frame' | 'soap_set' | 'towel_rolls';

export const PROPS: [Prop, string, string][] = [
  ['kettle', 'Electric kettle', 'kitchen'], ['fruit_bowl', 'Fruit bowl', 'kitchen'], ['utensil_holder', 'Utensil holder', 'kitchen'],
  ['canisters', 'Canister set', 'kitchen'], ['chopping_board', 'Chopping board with vegetables', 'kitchen'], ['herb_pot', 'Herb pot', 'kitchen'],
  ['books', 'Stack of books', 'living'], ['vase_tall', 'Tall vase with dried stems', 'living'], ['vase_round', 'Round ceramic vase', 'living'],
  ['table_plant', 'Table plant', 'living'], ['tray_candles', 'Tray with candles', 'living'], ['wall_art', 'Framed wall art', 'wall'],
  ['table_lamp', 'Table lamp', 'bedroom'], ['photo_frame', 'Photo frame', 'bedroom'], ['soap_set', 'Soap dispenser and tumbler', 'bath'],
  ['towel_rolls', 'Rolled towels in a basket', 'bath'],
];

const C = {
  steel: '#c9ccd1', black: '#26272b', white: '#f1efe9', wood: '#b9875a', woodDark: '#7a5537', terracotta: '#c0643a',
  leaf: '#4f8a3c', leafDark: '#3c6f2f', brass: '#b08d57', cream: '#f2ebdd', linen: '#e4dccb',
};
const m = (color: string, finish: Part['finish'] = 'satin') => ({ color, finish });

function build(prop: Prop): Part[] {
  const p: Part[] = [];
  const cyl = (d: number, len: number, y: number, o: Partial<Part>, x = 0, z = 0) => p.push(cylinder(d, len, [x, y + len / 2, z], o));
  const ball = (d: number, x: number, y: number, z: number, o: Partial<Part>) => p.push(sphere(d, [x, y, z], o));
  switch (prop) {
    case 'kettle':
      cyl(170, 18, 0, m(C.black, 'gloss'), 0, 90);
      cyl(160, 190, 18, { ...m(C.steel, 'metal'), top: 130 }, 0, 90);
      cyl(118, 12, 208, m(C.black, 'gloss'), 0, 90); ball(26, 0, 226, 90, m(C.black, 'gloss'));
      p.push(boxFrom(70, 60, 80, 22, 150, 22, m(C.black, 'gloss')));
      p.push(cylinder(26, 60, [-95, 150, 90], { ...m(C.steel, 'metal'), axis: 'x', top: 14 }));
      break;
    case 'fruit_bowl':
      cyl(140, 80, 0, { ...m(C.white, 'gloss'), top: 280 }, 0, 140);
      ball(72, -50, 105, 130, m('#f08a24')); ball(76, 30, 108, 120, m('#b8322a', 'gloss')); ball(66, 0, 100, 175, m('#7cb342', 'gloss'));
      ball(60, 55, 102, 175, m('#e8b923')); p.push(cylinder(38, 170, [-10, 140, 150], { ...m('#f2cf3a'), axis: 'x' }));
      break;
    case 'utensil_holder':
      cyl(110, 150, 0, m(C.white, 'gloss'), 0, 60);
      [[-22, -12], [18, -16], [0, 18], [-20, 18]].forEach(([x, z], i) => {
        cyl(12, 190 + i * 15, 60, m(C.wood), x, 60 + z);
        if (i % 2) ball(38, x, 250 + i * 15, 60 + z, m(C.woodDark)); else p.push(boxFrom(x - 22, 240 + i * 15, 60 + z - 3, 44, 55, 6, m(C.black)));
      });
      break;
    case 'canisters':
      [[-120, 160], [0, 210], [120, 240]].forEach(([x, h]) => { cyl(100, h, 0, m(C.white, 'gloss'), x, 60); cyl(106, 22, h, m(C.wood), x, 60); });
      break;
    case 'chopping_board':
      p.push(boxFrom(-190, 0, 0, 380, 18, 260, m(C.wood)));
      ball(62, -110, 49, 90, m('#c0392b', 'gloss')); ball(56, -40, 46, 170, m('#7b3f74'));
      p.push(cylinder(42, 190, [70, 39, 110], { ...m('#3f7d32'), axis: 'x' }));
      break;
    case 'herb_pot':
      cyl(105, 120, 0, { ...m(C.terracotta), top: 140 }, 0, 70);
      ball(100, -15, 165, 70, m(C.leaf)); ball(85, 30, 190, 60, m(C.leafDark)); ball(75, -5, 225, 80, m(C.leaf));
      break;
    case 'books':
      [['#2c3e66', 270, 38, 210], ['#c58b2b', 250, 32, 195], ['#7f9c84', 285, 40, 215], ['#a24b39', 240, 30, 190]].reduce((y, [col, w, h, d], i) => {
        p.push(boxFrom(-(w as number) / 2 + (i % 2 ? 8 : -6), y, 10 + (i % 2) * 6, w as number, h as number, d as number, m(col as string)));
        return y + (h as number);
      }, 0);
      break;
    case 'vase_tall':
      cyl(110, 300, 0, { ...m('#d9cbb5'), top: 70 }, 0, 80); cyl(62, 60, 300, { ...m('#d9cbb5'), top: 90 }, 0, 80);
      [[-30, 290], [-10, 330], [12, 300], [30, 270], [0, 350]].forEach(([x, len]) => { cyl(7, len, 330, m('#8b6b45'), x, 80 + x / 3); ball(34, x, 330 + len, 80 + x / 3, m('#d8b48a')); });
      break;
    case 'vase_round':
      ball(180, 0, 92, 100, m('#3f5f6b', 'gloss')); cyl(62, 50, 172, { ...m('#3f5f6b', 'gloss'), top: 80 }, 0, 100);
      break;
    case 'table_plant':
      cyl(220, 220, 0, { ...m(C.linen), top: 260 }, 0, 140);
      [[0, 300, 140, 200], [-70, 340, 110, 150], [70, 350, 160, 160], [-20, 420, 120, 170], [50, 450, 150, 140], [-55, 470, 130, 120]].forEach(([x, y, z, d], i) =>
        ball(d, x, y, z, m(i % 2 ? C.leafDark : C.leaf)));
      break;
    case 'tray_candles':
      p.push(boxFrom(-190, 0, 0, 380, 15, 230, m(C.brass, 'metal')));
      [[-100, 80, 60], [0, 110, 66], [95, 60, 60]].forEach(([x, h, d]) => { cyl(d, h, 15, m(C.cream), x, 115); cyl(4, 12, 15 + h, m(C.black), x, 115); });
      break;
    case 'wall_art':
      p.push(boxFrom(-450, 0, 0, 900, 600, 25, m('#222326')));
      p.push(boxFrom(-420, 30, 25, 840, 540, 4, m('#efe8dc')));
      p.push(boxFrom(-330, 90, 29, 300, 380, 3, m('#c9a27a')), boxFrom(-60, 150, 29, 220, 300, 3, m('#5b7b8a')), boxFrom(170, 110, 29, 160, 240, 3, m('#b4523f')));
      break;
    case 'table_lamp':
      cyl(140, 220, 0, { ...m('#c7b299', 'gloss'), top: 110 }, 0, 150);
      cyl(16, 90, 220, m(C.brass, 'metal'), 0, 150);
      cyl(300, 220, 300, { ...m(C.cream, 'fabric'), top: 220 }, 0, 150);
      break;
    case 'photo_frame':
      p.push(boxFrom(-90, 0, 30, 180, 230, 16, m(C.woodDark)));
      p.push(boxFrom(-72, 18, 46, 144, 194, 2, m('#a9bccb')));
      p.push(boxFrom(-10, 0, 0, 20, 160, 30, m(C.woodDark)));
      break;
    case 'soap_set':
      cyl(70, 150, 0, m('#e9e6df', 'gloss'), -50, 50); cyl(16, 34, 150, m(C.steel, 'metal'), -50, 50);
      p.push(boxFrom(-52, 176, 50, 40, 10, 12, m(C.steel, 'metal')));
      cyl(72, 100, 0, { ...m('#cfd8d6', 'gloss'), top: 80 }, 55, 50);
      break;
    case 'towel_rolls':
      p.push(boxFrom(-150, 0, 0, 300, 70, 150, m('#a88a64')));
      [[-75, '#f4f2ee'], [0, '#c9cfd3'], [75, '#f4f2ee']].forEach(([x, col]) => p.push(cylinder(80, 140, [x as number, 105, 75], { ...m(col as string, 'fabric'), axis: 'z' })));
      break;
  }
  return p;
}

export const decorProp: GeneratorDef = {
  key: 'decor.prop@1',
  label: 'Styling prop',
  kinds: ['fixed'],
  description: 'A styling prop for staging rooms on the design canvas: kitchen counter items, books, vases, plants, lamps, frames and bath accessories. Not stock: no cut list, no price.',
  params: [choice('prop', 'Prop', 'books', PROPS.map(([k, label]) => [k, label]))],
  slots: [],
  mountFor: (p) => (p.prop === 'wall_art' ? 'wall' : 'countertop'),
  build(ctx) {
    const prop = s(ctx.params.prop, 'books') as Prop;
    const parts = build(prop);
    return { parts, bounds: measure(parts), metrics: { units: 1 }, notes: ['Styling prop: shown on the design canvas, not quoted or manufactured.'] };
  },
};
