// Reads a Nucleus export folder (the design platform's CSV dump) into plain
// records. Nothing here writes; import.ts stores them.

import fs from 'node:fs';
import path from 'node:path';
import type { ModuleFront, ModuleSpec } from '@sku/core';

/** RFC 4180 CSV: quoted fields, doubled quotes, newlines inside quotes. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.length > 1 || r[0]);
  const keys = (head ?? []).map((k) => k.replace(/^﻿/, '').trim());
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i] ?? ''])));
}

const bool = (v: string) => v === 'true' || v === 'True' || v === '1';
const int = (v: string) => { const x = Number(v); return Number.isFinite(x) ? x : null; };
/** Export damage: JSON fields came out as "[object Object]"; treat them as missing. */
const clean = (v: string) => (v === '[object Object]' ? '' : v.trim());

export interface NucleusModuleRow {
  id: number; code: string; name: string; module_class: string; shutter_class: string; front_combo: string; construction: string;
  flags: ModuleSpec['flags'];
  min_w: number | null; max_w: number | null; min_h: number | null; max_h: number | null; min_d: number | null; max_d: number | null;
  steps: { w: number | null; h: number | null; d: number | null };
  allow_accessories: boolean; skirt_mm: number | null; brands: string[]; applicable: string; enabled: boolean; modified: string | null;
}

/** One row per module: the export lists a module once per front layout (W1S as KIT-1S, KIT-1S-ALU, KIT-1S-Wooden), with
 *  nothing else different; the module keeps them all, its first as its default (PD, 28 Oct 2026: the import had kept the
 *  first row and dropped the rest). */
export function modulesById(rows: NucleusModuleRow[]): (NucleusModuleRow & { front_combos: string[] })[] {
  const by = new Map<number, NucleusModuleRow & { front_combos: string[] }>();
  for (const r of rows) {
    const m = by.get(r.id);
    if (!m) by.set(r.id, { ...r, front_combos: [r.front_combo] });
    else if (!m.front_combos.includes(r.front_combo)) m.front_combos.push(r.front_combo);
  }
  return [...by.values()];
}

export interface NucleusData {
  dir: string;
  exported: string | null;
  modules: NucleusModuleRow[];
  fronts: Map<string, ModuleFront[]>;
  accessories: Record<string, string>[];
  fits: Record<string, string>[];
  hardware: Record<string, string>[];
  shutterHardware: Record<string, string>[];
  accessoryHardware: Record<string, string>[];
}

const FILES = {
  modules: 'All_Cabinets.csv', fronts: 'Shutter_combinations.csv', accessories: 'Accessories.csv', fits: 'Accessory_Cabinets.csv',
  hardware: 'Hardware.csv', shutterHardware: 'Shutter_Hardware.csv', accessoryHardware: 'Accessory_Hardware.csv',
} as const;

export function isNucleusDir(dir: string): boolean {
  return fs.existsSync(path.join(dir, FILES.modules)) && fs.existsSync(path.join(dir, FILES.fronts));
}

export function readNucleus(dir: string): NucleusData {
  const read = (f: string) => (fs.existsSync(path.join(dir, f)) ? parseCsv(fs.readFileSync(path.join(dir, f), 'utf8')) : []);
  const exported = fs.existsSync(path.join(dir, FILES.modules)) ? fs.statSync(path.join(dir, FILES.modules)).mtime.toISOString().slice(0, 10) : null;
  const modules: NucleusModuleRow[] = read(FILES.modules).map((r) => {
    const step = (allow: string, st: string) => (bool(allow) ? int(st) || 1 : null);
    return {
      id: Number(r.CSubTID), code: clean(r.ModuleName), name: clean(r.Remarks) || clean(r.ModuleName), module_class: clean(r.ModuleClass),
      shutter_class: clean(r.ShutterClass), front_combo: clean(r.ShutterCombo), construction: clean(r.ConstructionType),
      flags: {
        wall: bool(r.IsWallMounted), tall: bool(r.IsTallCabinet), base: bool(r.IsBaseCabinet), gola: bool(r.IsGola), suspended: bool(r.IsSuspended),
        alu_frame: bool(r.HasAluFrame), legs: bool(r.HasLegs), corner: bool(r.IsCorner), countertop: bool(r.HasCounterTop), no_hinge_holes: bool(r.IsHingeHoleNotRequired),
      },
      min_w: int(r.MinWidth), max_w: int(r.MaxWidth), min_h: int(r.MinHeight), max_h: int(r.MaxHeight), min_d: int(r.MinDepth), max_d: int(r.MaxDepth),
      steps: { w: step(r.AllowNonStdWidth, r.NSWidthStep), h: step(r.AllowNonStdHeight, r.NSHeightStep), d: step(r.AllowNonStdDepth, r.NSDepthStep) },
      allow_accessories: bool(r.AllowAccessories), skirt_mm: int(clean(r.SkirtHeight)) || null,
      brands: clean(r.Brands).split('|').filter(Boolean), applicable: clean(r.ApplicableFTs), enabled: bool(r.IsEnabled), modified: clean(r.ModifiedDate) || null,
    };
  }).filter((m) => Number.isFinite(m.id) && m.code);
  const fronts = new Map<string, ModuleFront[]>();
  for (const r of read(FILES.fronts)) {
    const combo = clean(r.ShutterSubType);
    if (!combo) continue;
    const list = fronts.get(combo) ?? [];
    list.push({ name: clean(r.ShutterName), type: clean(r.ShutterType), w: clean(r.Width), h: clean(r.Height), x: clean(r.XOffset), y: clean(r.YOffset), z: clean(r.ZOffset) });
    fronts.set(combo, list);
  }
  fillVariantPositions(fronts);
  return {
    dir, exported, modules, fronts,
    accessories: read(FILES.accessories), fits: read(FILES.fits), hardware: read(FILES.hardware),
    shutterHardware: read(FILES.shutterHardware), accessoryHardware: read(FILES.accessoryHardware),
  };
}

// A front named for its place, without the words for its material: "Aluminium Profile Shutter Top" and "Plain Shutter
// Top" are both "shutter top", "Aluminium Profile Drawer" and "Drawer Facia" both "drawer".
const MATERIAL_WORDS = /\b(aluminium|alu|profile|plain|facia|wooden|wood|frame|sleek|lacquered|signature|sig|glass)\b/g;
const placeOf = (name: string) => name.toLowerCase().replace(MATERIAL_WORDS, ' ').split(/\s+/).filter(Boolean).sort().join(' ');

/** A material variant of a front layout (...-ALU-CNR1-DC, ...-SIG-CNR3-DC: aluminium profile or wooden frames round
 *  glass or wood infills) is its plain layout in another material. The export gets many variants' rows wrong (found 20
 *  Oct 2026 in the 25 May 2026 export): every front at height 0, so a tall unit's top door is drawn over its bottom one;
 *  a shutter given the filler's row and the filler left out; a two-door unit with doors of 200 and 402 mm. So each
 *  front of a variant takes its size and place from the same front of the plain layout ("Aluminium Profile Shutter
 *  Top" from "Plain Shutter Top"), at the frame's 3 mm gaps; a filler the variant leaves out comes back from the plain
 *  layout; infills are sized by their frames. Returns how many fronts it set. */
export function fillVariantPositions(fronts: Map<string, ModuleFront[]>) {
  let set = 0;
  const gap3 = (x: string) => x.replace(/-2(?=\)?$)/, '-3');
  for (const [combo, list] of fronts) {
    const base = fronts.get(combo.replace(/-(ALU|SIG|WOODEN|GLASS)(-CNR\d+)?/i, ''));
    if (!base || base === list) continue;
    const doors = list.filter((f) => !/infill/i.test(f.name));
    for (const b of base) {
      const f = doors.find((x) => placeOf(x.name) === placeOf(b.name));
      if (!f) {
        if (/filler/i.test(b.name)) { list.push({ ...b }); set++; }
        continue;
      }
      const next = { w: gap3(b.w), h: gap3(b.h), x: b.x, z: b.z };
      if (f.w !== next.w || f.h !== next.h || f.x !== next.x || f.z !== next.z) { Object.assign(f, next); set++; }
    }
  }
  return set;
}

/** The definition a SKU carries, from a module row and its front layout. */
export function moduleSpec(m: NucleusModuleRow, fronts: ModuleFront[], exported?: string | null): ModuleSpec {
  return {
    source: 'nucleus', id: m.id, code: m.code, name: m.name, module_class: m.module_class, construction: m.construction,
    front_combo: m.front_combo, flags: m.flags, skirt_mm: m.skirt_mm, fronts, ...(exported ? { exported } : {}),
  };
}
