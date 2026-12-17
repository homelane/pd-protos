// HomeLane's own sofa range (homelanestore.com > HomeLane Sofas, read 16 Oct 2026): every design, the configurations it
// is sold in and their sizes (mm), and the fabrics each range comes in, with the store's swatch colours.
// New range (Mavaro ... Siena): sizes from the store's own dimension drawings, which differ a little from the page
// text (noted per design). Older range (Regal ... Oasis): sizes from the page data; it has no drawings.
// Fabric kinds: the old range's names say velvet or PU where stated; the rest are read from the swatch photos (a woven
// melange as linen, a looped weave as boucle, suede-look as velvet); the three florals are printed, drawn as their ground
// colour on a weave until the prints are scanned. The new range's 'Polyster' collections are read as JB a woven linen
// look, Magic a chenille and Napoli a velvet (assumed from the renders, not stated).
import type { FabricKind } from '../../ir.js';

export type SofaConfig = '1s' | '2s' | '3s' | 'lounger_l' | 'lounger_r' | 'ottoman' | '2s_lounger_l' | '2s_lounger_r' | '3s_lounger_l' | '3s_lounger_r' | 'sectional_l' | 'sectional_r';
export type SofaDesign = 'mavaro' | 'aurelia' | 'novara' | 'elara' | 'sereno' | 'valora' | 'siena' | 'regal' | 'zenith' | 'verdant' | 'royal_chester' | 'oasis';
export interface SofaSize { w: number; d: number; h: number }
export interface SofaSpec { id: SofaDesign; name: string; design: string; range: 'new' | 'old'; legs: 'steel' | 'wood' | 'pvc' | 'abs' | 'metal'; seat_h: number; sizes: Partial<Record<SofaConfig, SofaSize>>; source: string }
export interface SofaFabric { id: string; name: string; collection: string; hex: string; kind: FabricKind; sold: boolean }

export const CONFIG_LABEL: Record<SofaConfig, string> = { '1s': '1 seater', '2s': '2 seater', '3s': '3 seater', lounger_l: 'Lounger, left', lounger_r: 'Lounger, right', ottoman: 'Ottoman',
  '2s_lounger_l': '2 seater with lounger, left', '2s_lounger_r': '2 seater with lounger, right', '3s_lounger_l': '3 seater with lounger, left', '3s_lounger_r': '3 seater with lounger, right',
  sectional_l: 'Sectional with chaise, left', sectional_r: 'Sectional with chaise, right' };

const mm = (inch: number) => Math.round(inch * 25.4);
export const SOFAS: SofaSpec[] = [
  { id: 'mavaro', name: 'Mavaro', design: 'Liam', range: 'new', legs: 'steel', seat_h: mm(18), sizes: { '1s': { w: mm(40), d: mm(37), h: mm(32) }, '2s': { w: mm(65), d: mm(37), h: mm(32) }, '3s': { w: mm(90), d: mm(37), h: mm(32) } }, source: 'store drawing (page data: 40/65/89 x 38.5 x 32, seat 18.5)' },
  { id: 'aurelia', name: 'Aurelia', design: 'Bilance', range: 'new', legs: 'steel', seat_h: mm(17), sizes: { '1s': { w: mm(38), d: mm(36.5), h: mm(37) }, '2s': { w: mm(60), d: mm(36.5), h: mm(37) }, '3s': { w: mm(86), d: mm(36.5), h: mm(37) } }, source: 'store drawing (page data: 38/60/86 x 36.5 (3S 36) x 37.5, seat 19)' },
  { id: 'novara', name: 'Novara', design: 'Corbida', range: 'new', legs: 'steel', seat_h: mm(18), sizes: { '1s': { w: mm(32.5), d: mm(34), h: mm(37) }, '2s': { w: mm(57), d: mm(34), h: mm(37) }, '3s': { w: mm(80.5), d: mm(34), h: mm(37) } }, source: 'store drawing for the 3-seater (80.5 x 34 x 37, seat 18); 1- and 2-seater widths from the page (32.5, 57)' },
  { id: 'elara', name: 'Elara', design: 'Marco', range: 'new', legs: 'steel', seat_h: mm(18), sizes: { '1s': { w: mm(37), d: mm(31), h: mm(32) }, '2s': { w: mm(59), d: mm(31), h: mm(32) }, '3s': { w: mm(81), d: mm(31), h: mm(32) }, '2s_lounger_l': { w: mm(84), d: mm(60), h: mm(32) }, '2s_lounger_r': { w: mm(84), d: mm(60), h: mm(32) }, '3s_lounger_l': { w: mm(105), d: mm(60), h: mm(32) }, '3s_lounger_r': { w: mm(105), d: mm(60), h: mm(32) } }, source: 'store drawing (page data: 38/61.5/81 x 31 x 33, seat 16.5); the 3-seater with lounger from the page (105 x 60 x 32)' },
  { id: 'sereno', name: 'Sereno', design: 'Arrasso', range: 'new', legs: 'steel', seat_h: mm(18), sizes: { '1s': { w: mm(33.5), d: mm(33.5), h: mm(36.5) }, '2s': { w: mm(57.5), d: mm(33.5), h: mm(36.5) }, '3s': { w: mm(81.5), d: mm(33.5), h: mm(36.5) }, '2s_lounger_l': { w: mm(83), d: mm(60), h: mm(36.5) }, '2s_lounger_r': { w: mm(83), d: mm(60), h: mm(36.5) } }, source: 'store drawing (page data: 33.5/57.5/81.5 x 34.5 x 37.5); the sofa cum bed (7 ft and 9 ft wide, 5.5 ft lounger) is not drawn yet' },
  { id: 'valora', name: 'Valora', design: 'Sahara', range: 'new', legs: 'wood', seat_h: mm(18.5), sizes: { '2s': { w: mm(61.5), d: mm(34), h: mm(36.5) }, '3s': { w: mm(82.5), d: mm(34), h: mm(36.5) } }, source: 'store drawing (page data: 62/82.5 x 38.5 x 33)' },
  { id: 'siena', name: 'Siena', design: 'Hana', range: 'new', legs: 'steel', seat_h: mm(19), sizes: { '2s': { w: mm(56), d: mm(33), h: mm(35) }, '3s': { w: mm(78), d: mm(33), h: mm(35) } }, source: 'store drawing (page data: 57/80 x 32 x 30, seat 17)' },
  { id: 'regal', name: 'Regal', design: 'Regal', range: 'old', legs: 'wood', seat_h: mm(18), sizes: { '1s': { w: mm(32), d: mm(34), h: mm(31) }, '2s': { w: mm(54), d: mm(34), h: mm(31) }, '3s': { w: mm(76), d: mm(34), h: mm(32) }, lounger_l: { w: mm(24), d: mm(48), h: mm(32) }, lounger_r: { w: mm(24), d: mm(48), h: mm(32) }, ottoman: { w: mm(22), d: mm(22), h: mm(17) }, '2s_lounger_l': { w: mm(76), d: mm(58), h: mm(32) }, '2s_lounger_r': { w: mm(76), d: mm(58), h: mm(32) }, '3s_lounger_l': { w: mm(98), d: mm(58), h: mm(32) }, '3s_lounger_r': { w: mm(98), d: mm(58), h: mm(32) } }, source: 'page data, (W) x (H) x (D) in inches' },
  { id: 'zenith', name: 'Zenith', design: 'Zenith', range: 'old', legs: 'pvc', seat_h: mm(17), sizes: { '1s': { w: mm(31), d: mm(33), h: mm(31) }, '2s': { w: mm(52), d: mm(33), h: mm(31) }, '3s': { w: mm(70), d: mm(33), h: mm(31) } }, source: 'page data, (W) x (H) x (D) in inches' },
  { id: 'verdant', name: 'Verdant', design: 'Verdant', range: 'old', legs: 'abs', seat_h: mm(18), sizes: { '1s': { w: mm(42), d: mm(32), h: mm(28) }, '2s': { w: mm(64), d: mm(32), h: mm(28) }, '3s': { w: mm(84), d: mm(32), h: mm(28) } }, source: 'page data, (W) x (H) x (D) in inches (the same figures as Royal Chester)' },
  { id: 'royal_chester', name: 'Royal Chester', design: 'Royal Chester', range: 'old', legs: 'wood', seat_h: mm(18), sizes: { '1s': { w: mm(42), d: mm(32), h: mm(28) }, '2s': { w: mm(64), d: mm(32), h: mm(28) }, '3s': { w: mm(84), d: mm(32), h: mm(28) } }, source: 'page data, (W) x (H) x (D) in inches' },
  { id: 'oasis', name: 'Oasis', design: 'Oasis', range: 'old', legs: 'metal', seat_h: mm(17), sizes: { sectional_l: { w: mm(79), d: mm(62), h: mm(31) }, sectional_r: { w: mm(79), d: mm(62), h: mm(31) }, lounger_l: { w: mm(32), d: mm(62), h: mm(31) }, lounger_r: { w: mm(32), d: mm(62), h: mm(31) } }, source: 'page data, (W) x (H) x (D) in inches; the lounger is read as 32 wide x 62 deep (the page gives 62 x 31 x 32)' },
];

export const NEW_RANGE_FABRICS: SofaFabric[] = [
  { id: 'jb_purple', name: 'JB purple', collection: 'JB', hex: '#7e4751', kind: 'linen', sold: true },
  { id: 'jb_blue', name: 'JB Blue', collection: 'JB', hex: '#485c80', kind: 'linen', sold: true },
  { id: 'jb_maroon', name: 'JB Maroon', collection: 'JB', hex: '#882e2e', kind: 'linen', sold: true },
  { id: 'jb_oak', name: 'JB Oak', collection: 'JB', hex: '#a47c5f', kind: 'linen', sold: true },
  { id: 'jb_rust', name: 'JB Rust', collection: 'JB', hex: '#cb5331', kind: 'linen', sold: true },
  { id: 'jb_ash', name: 'JB Ash', collection: 'JB', hex: '#675e58', kind: 'linen', sold: true },
  { id: 'jb_tabasco', name: 'JB Tabasco', collection: 'JB', hex: '#922a23', kind: 'linen', sold: true },
  { id: 'jb_bone', name: 'JB Bone', collection: 'JB', hex: '#c2bbb3', kind: 'linen', sold: true },
  { id: 'magic_mesa_biege', name: 'Magic Mesa Biege', collection: 'Magic', hex: '#d0c9c3', kind: 'chenille', sold: true },
  { id: 'magic_healing_aloe', name: 'Magic Healing Aloe', collection: 'Magic', hex: '#b2bdc1', kind: 'chenille', sold: true },
  { id: 'napoli_dovetail', name: 'Napoli Dovetail', collection: 'Napoli', hex: '#ddccc0', kind: 'velvet', sold: true },
  { id: 'napoli_daffodil', name: 'Napoli Daffodil', collection: 'Napoli', hex: '#d29743', kind: 'velvet', sold: true },
  { id: 'napoli_wine', name: 'Napoli wine', collection: 'Napoli', hex: '#854c59', kind: 'velvet', sold: true },
  { id: 'napoli_cedar', name: 'Napoli cedar', collection: 'Napoli', hex: '#a87f62', kind: 'velvet', sold: true },
  { id: 'napoli_persian', name: 'Napoli persian', collection: 'Napoli', hex: '#354a65', kind: 'velvet', sold: true },
  { id: 'napoli_flamingo', name: 'Napoli flamingo', collection: 'Napoli', hex: '#9b6d67', kind: 'velvet', sold: true },
  { id: 'napoli_pine', name: 'Napoli pine', collection: 'Napoli', hex: '#2a4632', kind: 'velvet', sold: true },
  { id: 'napoli_trout', name: 'Napoli Trout', collection: 'Napoli', hex: '#525254', kind: 'velvet', sold: true },
];
export const OLD_RANGE_FABRICS: SofaFabric[] = [
  { id: 'tan_brown_pu', name: 'Tan Brown PU', collection: 'Gold', hex: '#2f2422', kind: 'leather', sold: true },
  { id: 'azure_blue', name: 'Azure Blue', collection: 'Gold', hex: '#3e85b0', kind: 'linen', sold: true },
  { id: 'pastel_green', name: 'Pastel Green', collection: 'Gold', hex: '#3a5a5f', kind: 'chenille', sold: true },
  { id: 'rose_floral', name: 'Rose Floral', collection: 'Diamond', hex: '#e2caad', kind: 'linen', sold: true },
  { id: 'pink_floral', name: 'Pink Floral', collection: 'Diamond', hex: '#d4beb9', kind: 'linen', sold: true },
  { id: 'grey_floral', name: 'Grey Floral', collection: 'Diamond', hex: '#c2c0bd', kind: 'linen', sold: true },
  { id: 'sunset_purple_pu', name: 'Sunset Purple PU', collection: 'Diamond', hex: '#6c4a5b', kind: 'leather', sold: true },
  { id: 'ivory_tusk_pu', name: 'Ivory Tusk PU', collection: 'Diamond', hex: '#837b71', kind: 'leather', sold: true },
  { id: 'camel_pu', name: 'Camel PU', collection: 'Diamond', hex: '#ae7d4b', kind: 'leather', sold: true },
  { id: 'aqua_blue', name: 'Aqua Blue', collection: 'Diamond', hex: '#3e7596', kind: 'velvet', sold: false },
  { id: 'mustard', name: 'Mustard', collection: 'Diamond', hex: '#c27b34', kind: 'velvet', sold: true },
  { id: 'pale_pink', name: 'Pale Pink', collection: 'Diamond', hex: '#b0656c', kind: 'velvet', sold: false },
  { id: 'velvet_blue', name: 'Velvet Blue', collection: 'Diamond', hex: '#162c5d', kind: 'velvet', sold: true },
  { id: 'velvet_mocha', name: 'Velvet Mocha', collection: 'Diamond', hex: '#724e3b', kind: 'velvet', sold: true },
  { id: 'velvet_grey', name: 'Velvet Grey', collection: 'Diamond', hex: '#6d7069', kind: 'velvet', sold: true },
  { id: 'velvet_emerald_green', name: 'Velvet Emerald Green', collection: 'Diamond', hex: '#1d372e', kind: 'velvet', sold: true },
  { id: 'velvet_camel_beige', name: 'Velvet Camel Beige', collection: 'Diamond', hex: '#bcac9a', kind: 'velvet', sold: true },
  { id: 'velvet_berry_wine', name: 'Velvet Berry Wine', collection: 'Diamond', hex: '#7a5454', kind: 'velvet', sold: true },
  { id: 'ash_grey', name: 'Ash Grey', collection: 'Diamond', hex: '#5c6063', kind: 'linen', sold: true },
  { id: 'bliss_beige', name: 'Bliss Beige', collection: 'Diamond', hex: '#736352', kind: 'linen', sold: false },
  { id: 'pine_green', name: 'Pine Green', collection: 'Ruby', hex: '#4f5a5c', kind: 'chenille', sold: true },
  { id: 'sand_brown', name: 'Sand Brown', collection: 'Ruby', hex: '#8e847a', kind: 'linen', sold: true },
  { id: 'chocolate', name: 'Chocolate', collection: 'Ruby', hex: '#86715e', kind: 'boucle', sold: true },
];
