// Loads a Nucleus export into the module library tables. Replaces the
// library wholesale; SKUs already built keep their own copy of the module.

import { db, one, type Queryable } from '../../db.js';
import { modulesById, readNucleus, type NucleusData } from './read.js';

/** Our category for a Nucleus module class (and its construction, for float units). */
export function categoryFor(moduleClass: string, construction: string): string {
  const c = `${moduleClass} ${construction}`;
  const rules: [RegExp, string][] = [
    [/float/i, 'kitchen.float-kitchen'],
    [/semi modular/i, 'kitchen.semi-modular-kitchen'],
    [/midway/i, 'kitchen.kitchen-accessories'],
    [/breakfast|chimney/i, 'kitchen.kitchen-new-modules'],
    [/kitchen/i, 'kitchen.floor-standing-handles-kitchen'],
    [/utility/i, 'kitchen.utility-modules'],
    [/floor to ceiling/i, 'bedroom-wardrobe.floor-to-ceiling-wardrobes'],
    [/sliding/i, 'bedroom-wardrobe.sliding-wardrobes'],
    [/wardrobe|armadio/i, 'bedroom-wardrobe.hinged-wardrobes'],
    [/loft/i, 'loft'],
    [/vanity.*(suspended|wall)|(suspended|wall).*vanity/i, 'vanity.suspended-vanity-modules'],
    [/vanity/i, 'vanity.floor-standing-vanity-modules'],
    [/pantheon|puja|pooja|shrine/i, 'storage-other-modules.pooja-units'],
    [/study|work from home/i, 'storage-other-modules.study-and-wfh-modules'],
    [/partition/i, 'storage-other-modules.storage-partition-units'],
    [/jaali/i, 'miscellaneous-hardware.jaali-offerings'],
    [/wall panelling|wall paneling|wall panel|linea|floret|ovalis|oblique|salvis/i, 'ceiling.wall-panelling'],
    [/\bbed|hl junior/i, 'miscellaneous-hardware.hl-beds'],
    [/other|cube|mondrian|ventana|salvis|pet|book shelf|panel|display|grab|skirting/i, 'storage-other-modules'],
  ];
  return rules.find(([re]) => re.test(c))?.[1] ?? 'modular';
}

async function insertJson(t: Queryable, table: string, cols: string, rows: unknown[], chunk = 1000) {
  for (let i = 0; i < rows.length; i += chunk) {
    await t.query(`insert into ${table} select * from jsonb_to_recordset($1::jsonb) as x(${cols}) on conflict do nothing`, [JSON.stringify(rows.slice(i, i + chunk))]);
  }
}

const int = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : null; };
const bool = (v: unknown) => v === 'true' || v === 'True';

export async function importNucleus(dir: string, data: NucleusData = readNucleus(dir)) {
  const cats = new Set((await db.query<{ code: string }>(`select code from category`)).rows.map((r) => r.code));
  const counts: Record<string, number> = {};
  await db.transaction(async (t) => {
    for (const table of ['nucleus_module', 'nucleus_front', 'nucleus_accessory', 'nucleus_accessory_fit', 'nucleus_hardware', 'nucleus_shutter_hardware']) {
      await t.query(`delete from ${table}`);
    }
    const modules = modulesById(data.modules).map((m) => {
      const cat = categoryFor(m.module_class, m.construction);
      return {
        id: m.id, code: m.code, name: m.name, module_class: m.module_class, shutter_class: m.shutter_class, front_combo: m.front_combo, front_combos: m.front_combos, layouts: m.front_combos.join(' '),
        construction: m.construction, flags: m.flags, min_w: m.min_w, max_w: m.max_w, min_h: m.min_h, max_h: m.max_h, min_d: m.min_d, max_d: m.max_d,
        steps: m.steps, allow_accessories: m.allow_accessories, skirt_mm: m.skirt_mm, brands: m.brands, applicable: m.applicable,
        enabled: m.enabled, modified_at: m.modified, category_code: cats.has(cat) ? cat : 'modular',
      };
    });
    await insertJson(t, 'nucleus_module', `id int, code text, name text, module_class text, shutter_class text, front_combo text, construction text,
      flags jsonb, min_w numeric, max_w numeric, min_h numeric, max_h numeric, min_d numeric, max_d numeric, steps jsonb, allow_accessories boolean, skirt_mm numeric,
      brands text[], applicable text, enabled boolean, modified_at timestamptz, category_code text, front_combos text[], layouts text`, modules);
    counts.modules = modules.length;
    counts.layouts = data.modules.length;
    const fronts = [...data.fronts].flatMap(([combo, list]) => list.map((f, seq) => ({ combo, seq, ...f })));
    await insertJson(t, 'nucleus_front', 'combo text, seq int, name text, type text, w text, h text, x text, y text, z text', fronts);
    counts.fronts = fronts.length;
    const acc = data.accessories.filter((a) => int(a.AID)).map((a) => ({ id: int(a.AID), name: a.Name, make: a.Make || null, data: a }));
    await insertJson(t, 'nucleus_accessory', 'id int, name text, make text, data jsonb', acc);
    counts.accessories = acc.length;
    const fits = data.fits.filter((f) => int(f.AID) && int(f.CSubTID)).map((f) => ({
      accessory_id: int(f.AID), module_id: int(f.CSubTID),
      data: Object.fromEntries(Object.entries(f).filter(([k]) => !['AID', 'CSubTID', 'ModuleName', 'ModuleDesc'].includes(k))),
    }));
    await insertJson(t, 'nucleus_accessory_fit', 'accessory_id int, module_id int, data jsonb', fits);
    counts.fits = fits.length;
    const hw = data.hardware.filter((h) => int(h.HID)).map((h) => ({ id: int(h.HID), name: h.Name, make: h.Make || null, mfg_code: h.MfgCode || null, category: h.Category || null, enabled: bool(h.IsEnabled), data: h }));
    await insertJson(t, 'nucleus_hardware', 'id int, name text, make text, mfg_code text, category text, enabled boolean, data jsonb', hw);
    counts.hardware = hw.length;
    const sh = data.shutterHardware.filter((h) => int(h.STSHID)).map((h) => ({
      id: int(h.STSHID), subtype: h.ShutterSubType, hardware: h.Hardware, make: h.Make || null,
      formula: h.Formula === '[object Object]' ? null : h.Formula || null, qty: int(h.Qty), enabled: bool(h.IsEnabled),
    }));
    await insertJson(t, 'nucleus_shutter_hardware', 'id int, subtype text, hardware text, make text, formula text, qty numeric, enabled boolean', sh);
    counts.shutter_hardware = sh.length;
    await t.query(`insert into nucleus_import (source_dir, exported_on, counts) values ($1, $2, $3)`, [dir, data.exported, JSON.stringify(counts)]);
  });
  return { exported: data.exported, counts };
}

export async function lastImport() {
  return one<{ source_dir: string; exported_on: string | null; counts: Record<string, number>; imported_at: string }>(
    `select source_dir, exported_on::text as exported_on, counts, imported_at from nucleus_import order by id desc limit 1`);
}
