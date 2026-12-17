// Use what is live (PD, 18 Oct 2026). A unit from the module library is made to measure inside its range, so a request
// for a live unit at another size is the live unit at that size, not a new SKU. Create looks the live units up here
// before it makes a unit from a module, points the person to the one that covers the size, and shows it in the chat
// (a card that opens the unit). The same module also tells whether the unit is closed (core/closure.ts).

import { closureOf, coverOf, getGenerator, rangeOf, rangesText, type Axes, type Closure, type Coverage, type Wish } from '@sku/core';
import { rows } from '../../db.js';
import { defaultSize, getModule, moduleParams, specOf } from '../nucleus/index.js';

/** A live unit that already covers a request: shown in the chat as a card that opens it. */
export interface Reuse {
  sku_id: string; code: string; name: string;
  /** the sizes it is made to measure, in words */
  range: string;
  /** the size asked for, in words, when one was */
  at: string | null;
}

export interface LiveUnit {
  sku_id: string; code: string; name: string; version_id: string; module_id: number; own_top: boolean;
  axes: Axes;
  /** the module definition it is built from */
  spec: Record<string, unknown>;
}

const DIMS = ['width_mm', 'height_mm', 'depth_mm'] as const;
const marks = (n: number, from = 1) => Array.from({ length: n }, (_, i) => `$${i + from}`).join(', ');

const SELECT = `select s.id as sku_id, s.code, s.name, v.id as version_id, m.id as module_id, m.own_top, v.geometry -> 'module' as spec
  from sku s join sku_version v on v.id = s.current_version_id
  cross join lateral (select case when jsonb_typeof(v.geometry -> 'module' -> 'id') = 'number' then (v.geometry -> 'module' ->> 'id')::int end as id,
                             coalesce((v.geometry -> 'module' ->> 'own_top')::boolean, false) as own_top) m
  where s.status = 'current' and m.id is not null`;

async function load(where: string, args: unknown[]): Promise<LiveUnit[]> {
  const list = await rows<{ sku_id: string; code: string; name: string; version_id: string; module_id: number; own_top: boolean; spec: Record<string, unknown> }>(`${SELECT} and ${where} order by s.code`, args);
  if (!list.length) return [];
  const ps = await rows<{ version_id: string; key: string; min_value: number | null; max_value: number | null; step: number | null; default_value: unknown }>(
    `select version_id, key, min_value, max_value, step, default_value from sku_parameter where key in ('width_mm', 'height_mm', 'depth_mm') and version_id in (${marks(list.length)})`, list.map((l) => l.version_id));
  return list.map((l) => {
    const axes: Axes = {};
    for (const p of ps.filter((x) => x.version_id === l.version_id)) {
      const built = Number(p.default_value);
      axes[p.key as (typeof DIMS)[number]] = { range: rangeOf({ min_value: p.min_value, max_value: p.max_value, step: p.step, default_value: built as never }), built };
    }
    return { ...l, axes };
  });
}

/** The live SKUs made from these library modules, with the sizes each is made to measure. */
export const liveUnitsOf = (moduleIds: number[]) => moduleIds.length ? load(`m.id in (${marks(moduleIds.length)})`, moduleIds) : Promise.resolve([]);
/** The same, for live SKUs by code (those not made from a module are left out). */
export const liveUnitsByCode = (codes: string[]) => codes.length ? load(`s.code in (${marks(codes.length)})`, codes) : Promise.resolve([]);
/** The same, for SKU versions (a preset's parts). */
export const unitsByVersion = (versionIds: string[]) => versionIds.length ? load(`v.id in (${marks(versionIds.length)})`, versionIds) : Promise.resolve([]);

/** The sizes asked for, in words: "900 mm wide, 650 mm high". */
export function wishText(w: Wish): string | null {
  const bits = [w.width_mm != null ? `${w.width_mm} mm wide` : '', w.height_mm != null ? `${w.height_mm} mm high` : '', w.depth_mm != null ? `${w.depth_mm} mm deep` : ''].filter(Boolean);
  return bits.length ? bits.join(', ') : null;
}

export const reuseOf = (u: LiveUnit, w: Wish): Reuse => ({ sku_id: u.sku_id, code: u.code, name: u.name, range: rangesText(u.axes), at: wishText(w) });

export interface Covering { unit: LiveUnit; cover: Coverage }

/** The live unit of this module that covers the sizes asked (a unit with its own top only serves an ask for one), the
 *  one built nearest the ask first; when none does, the live units there are, with what each misses. */
export async function liveCover(moduleId: number, wish: Wish, ownTop: boolean): Promise<{ hit: Covering | null; near: Covering[] }> {
  const all = (await liveUnitsOf([moduleId])).filter((u) => u.own_top === ownTop).map((unit) => ({ unit, cover: coverOf(unit.axes, wish) }));
  const dist = (c: Covering) => Math.abs((c.unit.axes.width_mm?.built ?? 0) - (wish.width_mm ?? c.unit.axes.width_mm?.built ?? 0));
  const hit = all.filter((c) => c.cover.covers).sort((a, b) => dist(a) - dist(b))[0] ?? null;
  return { hit, near: hit ? [] : all };
}

// ------------------------------------------------------------------ closed or open

const closures = new Map<string, Closure>();

/** A table, desk or dresser is open underneath by design (knee space), not an open cabinet. */
const OPEN_BY_DESIGN = /\b(table|desk|dresser)\b/i;

function build(spec: Record<string, unknown>, size: { width_mm: number; height_mm: number; depth_mm: number }, params: Record<string, unknown>): Closure {
  if (OPEN_BY_DESIGN.test(`${spec.name ?? ''} ${spec.module_class ?? ''} ${spec.construction ?? ''}`)) return { applies: false, closed: true, open: [], front: 1 };
  const ir = getGenerator('nucleus.module@1')!.build({ dims: { w: size.width_mm, h: size.height_mm, d: size.depth_mm }, params: { ...params, width_mm: size.width_mm, height_mm: size.height_mm, depth_mm: size.depth_mm }, spec } as never);
  return closureOf(ir);
}

/** Whether a library module, at a typical size (or the given one), is a closed unit. */
export async function moduleClosure(moduleId: number, size?: Wish, ownTop = false): Promise<Closure> {
  const key = `m|${moduleId}|${size?.width_mm ?? ''}|${size?.height_mm ?? ''}|${size?.depth_mm ?? ''}|${ownTop}`;
  const hit = closures.get(key); if (hit) return hit;
  const m = await getModule(moduleId);
  const d = { ...defaultSize(m), ...Object.fromEntries(Object.entries(size ?? {}).filter(([, v]) => v != null)) } as { width_mm: number; height_mm: number; depth_mm: number };
  const c = build({ ...specOf(m, m.fronts, m.exported), ...(ownTop ? { own_top: true } : {}) }, d, Object.fromEntries(moduleParams(m, m.fronts, d).map((p) => [p.key, p.default_value])));
  closures.set(key, c);
  return c;
}

/** Whether a live unit, at the size it is built at, is closed. */
export function unitClosure(u: LiveUnit): Closure {
  const key = `u|${u.version_id}`;
  const hit = closures.get(key); if (hit) return hit;
  const size = { width_mm: u.axes.width_mm?.built ?? 600, height_mm: u.axes.height_mm?.built ?? 720, depth_mm: u.axes.depth_mm?.built ?? 560 };
  const c = build(u.spec, size, {});
  closures.set(key, c);
  return c;
}

/** A closure as a tool result shows it: true, or what is open; nothing for a flat panel or filler. */
export const closedField = (c: Closure | null | undefined) => !c || !c.applies ? undefined : c.closed ? true : { open: c.open, ...(c.inPlace ? { closed_in_place_by: c.inPlace } : {}) };

/** What to say when a unit is not closed. */
export const openAdvice = (c: Closure | null | undefined) => !c || c.closed || !c.applies ? null
  : c.inPlace ? `A frame loft: ${c.open.join('; ')} of its own; it is closed in place, by ${c.inPlace.join('; ')}. Use it only between walls or full-height units under a ceiling it meets; anywhere else pick a Loft Box (LBL), which has its own sides and top.`
  : `Open: ${c.open.join('; ')}. Wardrobes, lofts, TV units and cabinets are made closed (a side panel each end, a top, doors or drawer fronts over the opening) unless the person asked for open shelves. Pick a closed unit instead (a Loft Box, LBL, rather than a Loft Frame and Shutter, LF&S; a base with shutters or drawers rather than an open base), or tell the person this one is open.`;
