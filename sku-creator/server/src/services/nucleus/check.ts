// Every enabled module in a Nucleus export built with the library generator, cut and drilled: what fails, module by
// module. No database. npm run check:modules prints it; npm run check:rules compares it with the baseline.
import { buildGeometry, cutList, drilling, hasCutList } from '@sku/core';
import { moduleSpec, readNucleus } from './read.js';

export interface LibraryFinding { kind: 'no fronts' | 'skipped' | 'front outside width' | 'drilling' | 'threw'; code: string; combo: string; message: string }
export interface LibraryCheck {
  modules: number; combos: number; exported: string | null;
  stats: { ok: number; noFronts: number; threw: number; skippedFronts: number; outOfBox: number; cut: number; drill: number; issues: number };
  findings: LibraryFinding[];
}

export function checkLibrary(dir: string): LibraryCheck {
  const d = readNucleus(dir);
  const stats = { ok: 0, noFronts: 0, threw: 0, skippedFronts: 0, outOfBox: 0, cut: 0, drill: 0, issues: 0 };
  const findings: LibraryFinding[] = [];
  const add = (kind: LibraryFinding['kind'], m: { code: string; front_combo: string }, message: string) => findings.push({ kind, code: m.code, combo: m.front_combo, message });
  for (const m of d.modules.filter((x) => x.enabled)) {
    const fr = d.fronts.get(m.front_combo) ?? [];
    if (!fr.length) { stats.noFronts++; add('no fronts', m, 'no fronts in the export'); }
    // built at the middle of its ranges
    const mid = (a: number | null, b: number | null, def: number) => (a != null && b != null ? Math.round((a + b) / 2) : a ?? b ?? def);
    const W = mid(m.min_w, m.max_w, 600), H = mid(m.min_h, m.max_h, 720), D = mid(m.min_d, m.max_d, 560);
    try {
      const ir = buildGeometry({ generator_key: 'nucleus.module@1', parameters: [], geometry: { module: moduleSpec(m, fr, d.exported) } }, { width_mm: W, height_mm: H, depth_mm: D })!;
      const skip = ir.notes?.find((n) => /skipped|no position/.test(n));
      if (skip) { stats.skippedFronts++; add('skipped', m, skip); }
      const fronts = ir.parts.filter((p) => p.cut?.group === 'front' || p.cut?.group === 'glass' || p.cut?.group === 'profile');
      const bad = fronts.filter((p) => p.at[0] - p.size[0] / 2 < -W / 2 - 2 || p.at[0] + p.size[0] / 2 > W / 2 + 2);
      if (bad.length && !m.flags.corner) { stats.outOfBox++; add('front outside width', m, `W${W}: ${bad.map((p) => p.cut?.name).slice(0, 3).join(', ')}`); }
      if (hasCutList(ir)) {
        stats.cut++;
        cutList(ir, { materialFor: () => null, finishFor: () => null, hardware: [] });
        const dr = drilling(ir);
        stats.drill++;
        if (dr.issues.length) { stats.issues++; for (const is of dr.issues) add('drilling', m, is.message); }
      }
      stats.ok++;
    } catch (e) { stats.threw++; add('threw', m, (e as Error).message); }
  }
  return { modules: d.modules.length, combos: d.fronts.size, exported: d.exported, stats, findings };
}
