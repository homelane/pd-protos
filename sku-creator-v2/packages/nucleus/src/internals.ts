// Stage N11: a wardrobe's internals from Nucleus (PD, 6 Nov 2026: "then do the wardrobe internals"). Nucleus keeps a
// wardrobe's internals apart from its shell: internal sets (shelves, verticals, hanger rods, internal drawers), each its
// panel rows and hardware, offered to the wardrobe modules they fit, section by section (Left, Mid, Right). A module's
// sections are the ones its own rows name (one Mid section where they name none); each section takes one set. Nucleus
// marks none as the default, so a rule picks the plainest that fits as the module's own setting, and every other set it
// is offered is listed to choose from.
import type { DatabaseSync } from 'node:sqlite';
import { sectionOf, type ModuleInternals, type ModuleKitPart, type ModulePanel } from '@v2/geometry';

export const INTERNALS_RULES = [
  { code: 'nx.internals.section', title: "A wardrobe's sections", decides: "the sections its own rows name (Left, Mid, Right), each as wide as the span its rows take; one Mid section as wide as the module where they name none; a section no set is offered for has none" },
  { code: 'nx.internals.default', title: "A section's own internal set", decides: "of the enabled sets Nucleus offers the module for that section, the Regular ones (not Mio) whose widths, heights and depths take the section at the module's own size and whose parts are all priced: the plainest, with the fewest panels, then the fewest hardware parts, then Nucleus's first" },
  { code: 'nx.internals.options', title: "A wardrobe's other internal sets", decides: 'every enabled set Nucleus offers it for each of its sections, listed by name to choose from' },
];

type Row = Record<string, any>;
const b = (x: unknown) => Number(x) === 1;
const s = (x: unknown) => (x === null || x === undefined ? '' : String(x).trim());

/** Every internal set, its rows and hardware, and the modules each is offered to. */
export function internalSets(stage: DatabaseSync, o: { dummy: (hid: number) => boolean; priced: (hid: number) => boolean; kits: Map<number, Row[]>; hwName: (hid: number) => string }) {
  const all = (sql: string) => stage.prepare(sql).all() as Row[];
  const sets = new Map(all('select * from wardrobeinternalsets where IsEnabled = 1').map((r) => [Number(r.WISID), r]));
  const rows = new Map<number, ModulePanel[]>();
  for (const r of all('select * from wardrobeinternalsetassemblies order by WISID, WISAID')) {
    if (!sets.has(Number(r.WISID))) continue;
    const p: ModulePanel = {
      name: s(r.Component), type: s(r.PanelType), thickness: Number(r.Thickness) || 0, w: s(r.Width), h: s(r.Height), d: s(r.Depth), x: s(r.XOffset), y: s(r.YOffset), z: s(r.ZOffset),
      ...(b(r.IsLeg) ? { leg: true } : {}), ...(b(r.IsSymbol) ? { symbol: true } : {}), ...(b(r.UseShutterFinish) ? { shutter_finish: true } : {}), internal: true,
      ...(r.CMID !== null && r.CMID !== '' && r.CMID !== undefined ? { core: Number(r.CMID) } : {}),
    };
    rows.set(Number(r.WISID), [...(rows.get(Number(r.WISID)) ?? []), p]);
  }
  const kit = new Map<number, ModuleKitPart[]>();
  for (const h of all('select WISID, HID, Qty, Formula from wardrobeinternalsethardware')) {
    if (!sets.has(Number(h.WISID))) continue;
    const parts = o.kits.get(Number(h.HID));
    const list = parts ? parts.map((k) => ({ hid: Number(k.HID), qty: Number(k.Qty) * (Number(h.Qty) || 1), formula: k.Formula ? String(k.Formula) : null }))
      : [{ hid: Number(h.HID), qty: Number(h.Qty), formula: h.Formula ? String(h.Formula) : null }];
    const runner = (hid: number) => /runner|channel|slide/i.test(o.hwName(hid));
    for (const x of list) {
      if (o.dummy(x.hid) && !runner(x.hid)) continue;
      kit.set(Number(h.WISID), [...(kit.get(Number(h.WISID)) ?? []), { part: x.hid, code: null, name: o.hwName(x.hid), qty: x.qty, ...(x.formula ? { formula: x.formula } : {}), ...(o.dummy(x.hid) ? { placeholder: true } : {}), from: 'construction' }]);
    }
  }
  const offered = new Map<number, number[]>();
  for (const r of all('select CSubTID, WISID from wardrobeinternalsetcabinets')) if (sets.has(Number(r.WISID))) offered.set(Number(r.CSubTID), [...(offered.get(Number(r.CSubTID)) ?? []), Number(r.WISID)]);
  const fits = (lo: unknown, hi: unknown, v: number) => !(Number(lo) > 0 && v < Number(lo) - 0.5) && !(Number(hi) > 0 && v > Number(hi) + 0.5);

  /** A module's internals at its own size: each section's plainest set that fits, and every set it is offered. */
  const pick = (module: number, moduleRows: ModulePanel[], size: { W: number; H: number; D: number; T?: number; F?: number; S?: number }) => {
    const ids = offered.get(module) ?? [];
    if (!ids.length) return null;
    const named = [...new Set(moduleRows.map((r) => r.section).filter(Boolean) as string[])];
    const sections = named.length ? named : ['Mid'];
    const vars = { W: size.W, H: size.H, D: size.D, T: size.T ?? 18, F: size.F ?? 100, S: size.S ?? 0 };
    const internals: ModuleInternals[] = [], unfit: string[] = [];
    for (const sec of sections) {
      const w = sectionOf(moduleRows, sec, vars).w;
      const cand = ids.map((id) => sets.get(id)!).filter((st) => s(st.Sections) === sec && s(st.Brand) !== 'Mio' && fits(st.MinWidth, st.MaxWidth, w) && fits(st.MinHeight, st.MaxHeight, size.H) && fits(st.MinDepth, st.MaxDepth, size.D)
        && (kit.get(Number(st.WISID)) ?? []).every((k) => !k.placeholder && o.priced(k.part)));
      if (!cand.length) { if (ids.some((id) => s(sets.get(id)!.Sections) === sec)) unfit.push(sec); continue; }
      const panels = (id: number) => (rows.get(id) ?? []).filter((r) => !r.leg).length, parts = (id: number) => (kit.get(id) ?? []).reduce((n, k) => n + (k.formula ? 1 : k.qty), 0);
      const best = cand.sort((a, c) => panels(Number(a.WISID)) - panels(Number(c.WISID)) || parts(Number(a.WISID)) - parts(Number(c.WISID)) || Number(a.WISID) - Number(c.WISID))[0];
      internals.push({ section: sec, set: Number(best.WISID), name: s(best.WISName), rows: rows.get(Number(best.WISID)) ?? [], kit: kit.get(Number(best.WISID)) ?? [] });
    }
    const options = ids.map((id) => sets.get(id)!).filter((st) => sections.includes(s(st.Sections))).map((st) => ({ set: Number(st.WISID), name: s(st.WISName), section: s(st.Sections) })).sort((a, c) => a.section.localeCompare(c.section) || a.set - c.set);
    return { internals, options, unfit };
  };
  return { sets, pick, kitOf: (id: number) => kit.get(id) ?? [] };
}
