// The catalogue as Homebook reads it (PD, 17 Oct 2026: "combine the catalogue into one catalogue"). Every live SKU,
// and every discontinued one at its last version, with what a home's design, BOM and margin need of it:
// - its name, kind, line, category, the room it goes in, its group (as the catalogue's Category team groups it);
// - its size and price;
// - whether it is live, closed to new designs (and why), or discontinued;
// - the finishes it offers, its default finish and shade, and whether that reads as gloss;
// - its handle options;
// - what it is built with: boards, finishes, edge band, hardware, profiles and glass, from its own costing.
// The SpaceCraft export adds each unit's cost and writes it into Homebook (scripts/homebook-catalogue.ts). Nothing
// here is made up: a SKU with no cut list (furniture, appliances, surfaces) has no parts list, and says so.

import { rows } from '../db.js';
import { groups } from './control/groups.js';
import { closedToNew } from './control/model.js';
import { parts } from './control/parts.js';

/** Finishes that read as gloss in a home (a customer who said "no gloss" means these); PU by its shade's name. */
const GLOSSY = new Set(['high-gloss', 'acrylic', 'glass', 'mirror', 'saint-gobain-lg']);
export const glossOf = (finish: string | null, shadeName?: string | null) =>
  !!finish && (GLOSSY.has(finish) || (finish === 'pu' && /gloss/i.test(shadeName ?? '')));

/** The room a category goes in; null where it goes in any room (lofts, ceilings, panelling, paint, site work). */
const ROOMS: [RegExp, string][] = [
  [/^kitchen|^appliances|^presets\.kitchen/, 'Kitchen'],
  [/^bedroom-wardrobe|^furniture\.beds|^miscellaneous-hardware\.hl-beds|^presets\.bedroom|study/, 'Bedroom'],
  [/^vanity/, 'Bathroom'],
  [/pooja|^furniture\.mandirs/, 'Puja'],
  [/entertainment|^storage-other-modules|^furniture\.(sofas|chairs|coffee-tables|dining-tables|decor)|^presets\.living/, 'Living'],
];
const roomOf = (category: string) => ROOMS.find(([re]) => re.test(category))?.[1] ?? null;

export interface HomebookItem {
  name: string; kind: string; line: string | null; category: string; category_name: string; room: string | null; group: string | null; brand: string | null;
  w: number | null; h: number | null; d: number | null; price: number | null;
  state: 'live' | 'closed' | 'discontinued'; because?: string | null;
  finish: { offered: string[]; default: string | null; shade: string | null; shade_name: string | null; gloss: boolean } | null;
  handles: string[];
  /** what it is built with, from its costing: [group, item, quantity, unit] */
  parts: [string, string, number, string][] | null;
}

export async function homebookCatalogue() {
  const [p, closed, finishRows] = await Promise.all([parts(), closedToNew(), rows<{ code: string; name: string }>(`select code, name from finish order by code`)]);
  const shut = new Map(closed.map((c) => [c.code, c.because]));
  const groupOf = new Map<string, string>();
  for (const g of groups(p)) for (const code of g.codes) groupOf.set(code, g.label);
  const shade = new Map(p.inputs.filter((i) => i.cls === 'shade').map((i) => [i.ref.slice(6), i]));
  const items: Record<string, HomebookItem> = {};
  for (const s of p.skus) {
    const sh = s.default_shade ? shade.get(s.default_shade) : undefined;
    const fin = s.default_shutter ?? (sh?.finish ?? null);
    items[s.code] = {
      name: s.name.replace(/\s*\([^)]*\)\s*$/, ''), kind: s.kind, line: s.product_line, category: s.category_code, category_name: s.category_name,
      room: roomOf(s.category_code), group: groupOf.get(s.code) ?? null, brand: s.brand,
      w: s.width_mm, h: s.height_mm, d: s.depth_mm, price: s.price,
      state: s.status === 'discontinued' ? 'discontinued' : shut.has(s.code) ? 'closed' : 'live',
      ...(shut.has(s.code) ? { because: shut.get(s.code) ?? null } : {}),
      finish: s.shutter_finishes.length || s.default_shade
        ? { offered: s.shutter_finishes, default: fin, shade: s.default_shade, shade_name: sh?.label ?? null, gloss: glossOf(fin, sh?.label) }
        : null,
      handles: s.handles,
      parts: s.bom ? s.bom.map((l) => [l.group, l.item, Math.round(l.qty * 100) / 100, l.unit]) : null,
    };
  }
  const finishes = Object.fromEntries(finishRows.map((f) => [f.code, { name: f.name, gloss: glossOf(f.code) }]));
  // old codes (a SKU re-coded to its family code keeps the codes it was known by): old -> the code it is now
  const aliases = Object.fromEntries((await rows<{ old: string; now: string }>(`select a.code as old, s.code as now from sku_alias a join sku s on s.id = a.sku_id order by a.code`)).map((r) => [r.old, r.now]));
  return { at: p.at, fingerprint: p.fingerprint, count: Object.keys(items).length, finishes, items, aliases };
}
