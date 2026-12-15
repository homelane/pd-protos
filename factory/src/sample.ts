// The sample cut list, for showing the flow (PD, 13 Nov 2026: "a dummy flow that I can showcase to users"). The ten test
// projects (seed.ts: nameless Ben-T homes of V2 modules), drawn by V2's geometry into their panels, written in the cut
// list format the factories' project planners export (Nucleus's columns, as in the Homag and Biesse test files), so the
// sample goes through the same upload as a real file. Synthetic: no customer, name or price.
//
//   npm run sample    writes samples/sample-cutlist.csv
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { partsOf } from './parts.ts';
import { ROOT } from './paths.ts';
import { projectOf, TEST_PROJECTS } from './seed.ts';

/** Nucleus's cut list columns, in its order. */
export const NUCLEUS_COLUMNS = 'customerId,orderDate,roomIdentity,category,superOrdinateMaterialCode,superOrdinateMaterialDescription,moduleDimension,modulePosition,component,barCode,coreMaterial,coreThickness,coreColour,ebName,ebThickness,ebWidth,ebColour,topSurface,topSurfaceThickness,topSurfaceColour,topBarcode,bottomSurface,bottomSurfaceThickness,bottomSurfaceColour,bottomBarcode,cutLength,cutWidth,cutThickness,finishedLength,finishedWidth,finishedThickness,baseQty,topLaminateGrainDirection,bottomLaminateGrainDirection,finishedGrainDir,Sub Order No.,customerName,finishedMatlName,finishedMatlThickness,family,isMultiPartPiece,Sq No,Batch No,Project Seq No,level,customerNumber,roomType,discountProductSubCategory,discountProductCategory,subCategory,productionPlant,deliveryPlant,qty,componentCode,uomName,sellingPrice,itemLevelDiscount,assembly,panel,partCode,coreMaterialColourID,ebId,topSurfaceLaminateId,bottomSurfaceLaminateId,materialGrainOrientation,bitmapPath,cutboardNumber'.split(',');

export const SAMPLE = path.join(ROOT, 'samples', 'sample-cutlist.csv');

export function sampleCutList(today = '2026-09-12'): string {
  const cell = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const rows: string[] = [NUCLEUS_COLUMNS.join(',')];
  TEST_PROJECTS.forEach((t, n) => {
    const p = projectOf(t, n, today), { parts } = partsOf(p);
    const pos = new Map<string, number>();
    for (const q of parts) {
      if (!pos.has(q.line)) pos.set(q.line, pos.size + 1);
      // a part whose grain runs across its width is written the way the planners write it: length along the grain
      const across = q.grain === 'width', L = across ? q.width : q.length, W = across ? q.length : q.width;
      const board = `${q.material}_${q.finish}_${q.thickness}`.toUpperCase().replace(/\s+/g, ' ');
      const r: Record<string, unknown> = {
        customerId: p.id, roomIdentity: q.room, category: 'Modular', superOrdinateMaterialCode: q.module, superOrdinateMaterialDescription: q.module,
        modulePosition: `M${String(pos.get(q.line)).padStart(2, '0')}`, component: q.name, coreMaterial: q.material, coreThickness: q.thickness,
        ebThickness: q.band.long || q.band.short ? 1 : 0, ebColour: q.band.finish ?? '', topSurfaceColour: q.finish,
        cutLength: L, cutWidth: W, cutThickness: q.thickness, finishedLength: L, finishedWidth: W, finishedThickness: q.thickness, baseQty: 1,
        finishedGrainDir: q.grain === 'none' ? 0 : 1, finishedMatlName: board, finishedMatlThickness: q.thickness, roomType: q.room, qty: 1, uomName: 'no(s)', cutboardNumber: 'MODULE',
      };
      rows.push(NUCLEUS_COLUMNS.map((c) => cell(r[c])).join(','));
    }
  });
  return rows.join('\r\n') + '\r\n';
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  fs.mkdirSync(path.dirname(SAMPLE), { recursive: true });
  const text = sampleCutList();
  fs.writeFileSync(SAMPLE, text);
  console.log(`Wrote ${SAMPLE}: ${text.trim().split('\r\n').length - 1} parts of ${TEST_PROJECTS.length} sample projects.`);
}
