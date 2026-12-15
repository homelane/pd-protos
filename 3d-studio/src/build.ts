// One model made (docs/3d-platform.md, section 2): an item version at a setting in, its GLB, its thumbnails and its check
// report out. Pure: no store, no files, so it runs in a worker thread (models3d-thread.ts) and in tests alike. The colours
// are the item's own slots' default shades, as the item's model.glb draws them, so a kept model is the same file a
// request for it would make.
import { buildGeometry, partExtent, settingAt, type GeometryIR, type MaterialSlot, type ParamValue, type Part, type VersionFull } from '../geometry/index.ts';
import { inspectGlb, irToGlb } from './glb.ts';
import { renderPng } from './render.ts';

export interface BuildIn {
  code: string;
  /** the version as drawn (a Nucleus module already cut as Nucleus's bill cuts it) */
  version: VersionFull;
  setting: Record<string, ParamValue>;
  /** each shade's colour, by code */
  hex: Record<string, string | null>;
  /** which thumbnails to make: false makes none (a test of the checks alone) */
  thumbs?: boolean;
}
export interface BuildOut {
  ok: boolean;
  checks: { id: string; ok: boolean; what: string }[];
  bounds_mm: { w: number; d: number; h: number };
  expected_mm: { param: { w: number | null; d: number | null; h: number | null }; stated: { w: number | null; d: number | null; h: number | null } };
  parts: number; triangles: number;
  files: Record<string, Uint8Array>;
}

/** The thumbnails kept with every model: three views large, one small (the cards; 14 Nov 2026 doubled, for sharp screens). */
export const THUMBS: { name: string; view: string; w: number; h: number }[] = [
  { name: '3q.png', view: '3q', w: 960, h: 720 }, { name: 'front.png', view: 'front', w: 960, h: 720 },
  { name: 'side.png', view: 'side', w: 960, h: 720 }, { name: '3q-sm.png', view: '3q', w: 480, h: 360 },
];
export const FILES = new Set(['model.glb', ...THUMBS.map((t) => t.name)]);

/** How far a model may be from its stated size on an axis: 8% or 30 mm, whichever is more (a handle, a leg or a
 *  skirting stands proud of the carcass the size names). */
export const SIZE_TOLERANCE = { pct: 8, mm: 30 };
const MAX_TRIANGLES = 300_000;

const colourOf = (slots: MaterialSlot[], hex: Record<string, string | null>) => (p: Part) => {
  if (!p.slot) return p.color ?? '#c8ccd1';
  const shade = slots.find((s) => s.slot_key === p.slot)?.default_shade_code;
  return (shade && hex[shade]) || '#d8d2c8';
};

type Size = { w: number | null; d: number | null; h: number | null };
/** The sizes the item states, two ways: its size setting (a Nucleus module's is its carcass: 720 mm high, 560 deep) and
 *  its own overall size (Nucleus's: 830 mm high on its legs, 578 deep with its shutters). A model meets either. */
export function expectedSize(v: VersionFull, setting: Record<string, ParamValue>): { param: Size; stated: Size } {
  const at = (v.generator_key ? settingAt(v, setting) : null) ?? {};
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : null);
  const param = { w: num(at.width_mm), d: num(at.depth_mm), h: num(at.height_mm) };
  // the item's own overall size, unless the setting moves that axis away from its own
  const moved = (k: 'width_mm' | 'depth_mm' | 'height_mm') => setting[k] != null;
  const stated = { w: moved('width_mm') ? null : num(v.width_mm), d: moved('depth_mm') ? null : num(v.depth_mm), h: moved('height_mm') ? null : num(v.height_mm) };
  return { param, stated };
}

/** What stands under a unit's body (its legs, its skirting, a plinth) is not in the size the item states: a Nucleus base
 *  unit is 720 mm high on 110 mm legs. Nor, in its depth, are its fronts and handles: a unit's stated depth is its
 *  carcass's, and its shutters and handles stand proud of it. */
const UNDER = /^(leg|skirting|plinth)\b/i;
/** A set's stated size is its main piece's: a dining set's is its table's, its chairs and bench round it; a cladding strip's
 *  its one strip, the copies laid beside it to show it on a wall (PD, 15 Nov 2026). */
const SET_PIECE = /^(chair|bench|laid beside)\b/i;
// fronts by their part's name: a unit in a shutter finish has every panel in its shutter slot
const PROUD = /shutter|\bDF\b|\bfront\b|handle|knob|\bpull\b|g-?profile|counter ?top/i;
const nameOf = (p: Part) => (p as { cut?: { name?: string } }).cut?.name ?? '';
/** the extent of some parts, lowest point to highest on each axis (a wall unit drawn hung at 1450 mm is its own height) */
function extent(parts: Part[]): { w: number; d: number; h: number } {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of parts) { const e = partExtent(p); for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], e.min[i]); hi[i] = Math.max(hi[i], e.max[i]); } }
  return { w: Math.round(hi[0] - lo[0]), h: Math.round(hi[1] - lo[1]), d: Math.round(hi[2] - lo[2]) };
}
/** what is seen: every part not hidden inside and not the room's context, as the GLB holds them */
export const seen = (parts: Part[]) => parts.filter((p) => !p.hidden && !p.context);
/** The body's size, as the item states it: width and height without what stands under it, depth without its fronts and
 *  handles too. */
export function bodySize(parts: Part[]): { w: number; d: number; h: number } {
  const own = seen(parts);
  const body = own.filter((p) => !UNDER.test(nameOf(p)) && !SET_PIECE.test(nameOf(p)));
  const carcass = body.filter((p) => !PROUD.test(nameOf(p)));
  const wh = extent(body.length ? body : own), d = extent(carcass.length ? carcass : body.length ? body : own);
  return { w: wh.w, h: wh.h, d: d.d };
}

/** A bed's stated height is its base's (the store's convention: "Gemma King, 350 mm"): the headboard rises above it, so
 *  a bed's height is checked as at least that. */
export const AT_LEAST_HEIGHT = new Set(['furniture.hlBed@1', 'furniture.bedRecipe@1']);
/** A wallpaper's stated size is its roll's; its model is a 1 m sample of its look, so its size is not checked against the roll's
 *  (PD, 15 Nov 2026). */
export const SAMPLE_ONLY = new Set(['wall.wallpaper@1']);

/** The model's size against the sizes the item states, axis by axis, within SIZE_TOLERANCE: its body against its size
 *  setting or its stated size, or the whole model against its stated size. An axis named in atLeast only has to reach it. */
export function sizeCheck(body: { w: number; d: number; h: number }, whole: { w: number; d: number; h: number }, expected: { param: Size; stated: Size }, atLeast: ('w' | 'd' | 'h')[] = []) {
  const off: string[] = [];
  let named = 0;
  const tolOf = (e: number) => Math.max(SIZE_TOLERANCE.mm, (e * SIZE_TOLERANCE.pct) / 100);
  const meets = (got: number, e: number | null, k: 'w' | 'd' | 'h') => e == null ? null : atLeast.includes(k) ? got >= e - tolOf(e) : Math.abs(got - e) <= tolOf(e);
  for (const k of ['w', 'd', 'h'] as const) {
    // the body against its setting or its stated size (a TV's listing gives it without its stand), or the whole against
    // its stated size (Nucleus's: on its legs, with its shutters)
    const a = meets(body[k], expected.param[k], k), b = meets(whole[k], expected.stated[k], k), c = meets(body[k], expected.stated[k], k);
    if (a == null && b == null) continue;
    named++;
    if (a || b || c) continue;
    const e = expected.stated[k] ?? expected.param[k]!, got = expected.stated[k] != null ? whole[k] : body[k];
    off.push(`${k === 'w' ? 'width' : k === 'd' ? 'depth' : 'height'} ${got} mm against ${atLeast.includes(k) ? 'at least ' : ''}${e} mm`);
  }
  return { id: 'size', ok: !off.length, what: off.length ? off.join('; ') : named ? `within ${SIZE_TOLERANCE.pct}% or ${SIZE_TOLERANCE.mm} mm of the ${named} size(s) it states${atLeast.length ? ' (a bed at least its base\'s height: its headboard rises above it)' : ''}` : 'it states no size to check against' };
}

export async function buildModel(x: BuildIn): Promise<BuildOut> {
  const checks: BuildOut['checks'] = [];
  const expected = expectedSize(x.version, x.setting);
  const fail = (id: string, what: string): BuildOut => ({ ok: false, checks: [...checks, { id, ok: false, what }], bounds_mm: { w: 0, d: 0, h: 0 }, expected_mm: expected, parts: 0, triangles: 0, files: {} });
  let ir: GeometryIR | null;
  try { ir = buildGeometry(x.version, x.setting); } catch (e) { return fail('builds', `the design type failed: ${(e as Error).message}`); }
  if (!ir) return fail('builds', `no design type ${x.version.generator_key ?? '(none)'}`);
  const own = seen(ir.parts);
  if (!own.length) return fail('builds', 'the design type drew no parts');
  checks.push({ id: 'builds', ok: true, what: `${own.length} parts` });

  const b = { w: Math.round(ir.bounds.w), d: Math.round(ir.bounds.d), h: Math.round(ir.bounds.h) };
  const finite = [ir.bounds.w, ir.bounds.d, ir.bounds.h].every((n) => Number.isFinite(n) && n > 0);
  checks.push({ id: 'finite', ok: finite, what: finite ? 'every size is a number above zero' : `sizes ${JSON.stringify(b)}` });
  if (!finite) return { ok: false, checks, bounds_mm: b, expected_mm: expected, parts: own.length, triangles: 0, files: {} };

  // the size it says it is, axis by axis, on its body
  checks.push(SAMPLE_ONLY.has(x.version.generator_key ?? '') ? { id: 'size', ok: true, what: 'a sample of its look: its stated size is its roll\'s' }
    : sizeCheck(bodySize(own), extent(own), expected, AT_LEAST_HEIGHT.has(x.version.generator_key ?? '') ? ['h'] : []));

  const colours = colourOf(x.version.slots ?? [], x.hex);
  let glb: Uint8Array;
  try { glb = await irToGlb(ir, colours, x.code, { originAtBottom: true }); } catch (e) { return { ...fail('glb', `the GLB could not be written: ${(e as Error).message}`), bounds_mm: b, parts: own.length }; }
  const info = await inspectGlb(Buffer.from(glb));
  const gb = { w: info.bbox_m.x * 1000, h: info.bbox_m.y * 1000, d: info.bbox_m.z * 1000 };
  // against what is seen: the GLB holds no hidden part
  const vb = extent(own);
  // (8%: the drawing's measure of a curved or bevelled part is rough; a GLB in the wrong unit is 10 or 25 times off)
  const glbOff = (['w', 'd', 'h'] as const).filter((k) => Math.abs(gb[k] - vb[k]) > Math.max(5, vb[k] * 0.08));
  checks.push({ id: 'glb', ok: !glbOff.length, what: glbOff.length ? `the GLB is ${Math.round(gb.w)} x ${Math.round(gb.d)} x ${Math.round(gb.h)} mm, the drawing ${vb.w} x ${vb.d} x ${vb.h} mm` : `the GLB is the drawing's size (${info.meshes} meshes)` });
  checks.push({ id: 'triangles', ok: info.triangles <= MAX_TRIANGLES, what: `${info.triangles.toLocaleString('en-IN')} triangles${info.triangles > MAX_TRIANGLES ? `, over ${MAX_TRIANGLES.toLocaleString('en-IN')}: too heavy for SpaceCraft's canvas` : ''}` });

  const files: Record<string, Uint8Array> = { 'model.glb': glb };
  if (x.thumbs !== false) for (const t of THUMBS) files[t.name] = renderPng(ir, colours, t.view, t.w, t.h);
  return { ok: checks.every((c) => c.ok), checks, bounds_mm: b, expected_mm: expected, parts: own.length, triangles: info.triangles, files };
}
