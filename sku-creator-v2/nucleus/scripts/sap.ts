// Stage N6: SAP (PD, 6 Nov 2026). Writes the dump's SAP material codes as .data/nucleus/erp-codes.json (V2's factory SAP
// lines and its Nucleus lookup read it), and each family's SAP fields from Nucleus's own mapping; n6.md beside the stage.
// On a copy (V2_API, default :4199) it also proposes V2's Nucleus items' SAP fields and counts the coded SAP lines of
// every item's factory output.
//   npm run nucleus:sap                 the codes and the fields
//   npm run nucleus:sap -- --measure    and every live item's coded SAP lines counted (reads only, any server)
//   npm run nucleus:sap -- --propose    and V2's Nucleus items' SAP fields proposed where Nucleus has any, on the copy
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { classCodes, erpCodes, moduleSap, openStage } from '@v2/nucleus';
import { ROOT, STAGES, stageDir } from './lib.ts';

const propose = process.argv.includes('--propose'), measure = propose || process.argv.includes('--measure');
const API = process.env.V2_API ?? (propose ? 'http://127.0.0.1:4199' : 'http://127.0.0.1:4192');
if (propose && /:4192\b/.test(API) && !process.argv.includes('--real')) throw new Error("this proposes on V2's own store: run it on a copy (V2_API), or say --real once PD has reviewed the copy");
const TOKEN = fs.readFileSync(process.env.V2_TOKEN_FILE ?? path.join(ROOT, '.data/token'), 'utf8').trim();
async function call<T>(p: string, body?: object, by = 'Nucleus ingest (Claude)'): Promise<T> {
  const r = await fetch(API + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` }, body: body ? JSON.stringify({ by, ...body }) : undefined });
  const j = await r.json() as T & { error?: string };
  if (!r.ok) throw new Error(`${p}: ${j.error ?? r.status}`);
  return j;
}

const dir = stageDir();
const { db: stage, manifest } = openStage(dir);
const crosswalk = new DatabaseSync(path.join(dir, 'crosswalk.sqlite'), { readOnly: true });
const codes = erpCodes(stage);
// how often HomeLane's modules use each part (their constructions' kits, counted), for the classes' codes
const usedHids = new Map<number, number>();
const hlCct = new Set((stage.prepare('select CCTID, CSubTID from cabinetsubtypes').all() as { CCTID: number; CSubTID: number }[])
  .filter((r) => new Set(fs.readFileSync(path.join(dir, 'families.csv'), 'utf8').split('\n').slice(1).map((l) => Number(l.split(',')[0].replace(/"/g, '')))).has(Number(r.CSubTID))).map((r) => Number(r.CCTID)));
const kits = new Map<number, number[]>();
for (const r of stage.prepare(`select ParentID, HID from subassemblies where ParentType = 'Hardware Group'`).all() as { ParentID: number; HID: number }[]) kits.set(Number(r.ParentID), [...(kits.get(Number(r.ParentID)) ?? []), Number(r.HID)]);
for (const r of stage.prepare('select CCTID, HID from cabinetconstructiontypehardwares').all() as { CCTID: number; HID: number }[]) {
  if (!hlCct.has(Number(r.CCTID))) continue;
  for (const h of kits.get(Number(r.HID)) ?? [Number(r.HID)]) usedHids.set(h, (usedHids.get(h) ?? 0) + 1);
}
for (const r of stage.prepare('select HID from shuttersubtypehardware').all() as { HID: number }[]) usedHids.set(Number(r.HID), (usedHids.get(Number(r.HID)) ?? 0) + 1);
const classes = classCodes(stage, codes, usedHids);
const body = JSON.stringify({ dump: manifest.id, made: new Date().toISOString().slice(0, 10), codes, classes }, null, 1);
fs.writeFileSync(path.join(dir, 'erp-codes.json'), body);
fs.writeFileSync(path.join(STAGES, 'erp-codes.json'), body);
const byKind = new Map<string, number>();
const classLine = `**V2's generic keys as codes (nx.sap.class):** ${Object.keys(classes).length}: ${Object.entries(classes).map(([k, v]) => `${k} ${v.codes.join('+')}`).join('; ')}.`;
for (const c of codes) byKind.set(c.kind, (byKind.get(c.kind) ?? 0) + 1);
// the parts HomeLane's modules use, against the codes
const coded = new Set(codes.filter((c) => c.kind === 'hardware').map((c) => c.nucleus));
const parts = crosswalk.prepare(`select nucleus from xwalk where kind = 'hardware' and state in ('known', 'new')`).all() as { nucleus: string }[];
const partsCoded = parts.filter((p) => coded.has(Number(p.nucleus))).length;
// each family's SAP fields
const fams = fs.readFileSync(path.join(dir, 'families.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.match(/"((?:[^"]|"")*)"/g)!.map((c) => c.slice(1, -1)))
  .filter(([, , state]) => state === 'known' || state === 'new').map(([id]) => Number(id));
const sap = moduleSap(stage, new Set(fams));
const withHsn = [...sap.values()].filter((s) => s.hsn.value).length, badHsn = [...sap.values()].filter((s) => s.rule === 'nx.sap.hsn').length, unset = [...sap.values()].filter((s) => s.rule === 'nx.sap.default').length;
const lines = [
  `# Nucleus ingest N6: SAP on ${manifest.id}`, '',
  `**Codes:** ${codes.length} SAP material codes (${[...byKind].map(([k, n]) => `${n} ${k}`).join(', ')}) written to .data/nucleus/erp-codes.json, which V2's factory SAP lines read. ${partsCoded} of the ${parts.length} hardware parts HomeLane's modules use have one.`, '',
  classLine, '',
  `**Families:** ${sap.size} of ${fams.length} HomeLane families have a SAP mapping in Nucleus; ${unset} of them are its unconfigured default (HSN "100", purchasing group ZFG, MRP type ND, item category ERLA on every module; Nucleus's HSN table is empty in the dump), so nothing is taken from them (nx.sap.default); ${withHsn} carry an HSN code, ${badHsn} an HSN that is not one.`,
];

if (measure) {
  type Listed = { sku_id: string; version_id: string; code: string; kind: string | null };
  // the Nucleus modules (phase 6 counted these): every item's would mix in bought pieces, which have no cut list
  const listed = (await call<{ rows: Listed[] }>('/api/items')).rows.filter((r) => r.kind === 'nucleus.module@1');
  let proposed = 0, sapLines = 0, sapCoded = 0;
  for (const r of listed) {
    if (r.kind === 'nucleus.module@1') {
      const it = (await call<{ item: { module: { id: number } } }>(`/api/items/${r.sku_id}`)).item;
      const s = sap.get(Number(it.module.id));
      if (propose && s && (s.hsn.value || s.sourcing.value)) { await call('/api/erp/propose', { sku_id: r.sku_id, version_id: r.version_id, fields: { hsn: s.hsn, sourcing: s.sourcing, ...(s.procurement ? { procurement: s.procurement } : {}) } }); proposed++; }
    }
    // every item's factory SAP lines, coded or not
    const f = await fetch(`${API}/api/items/${r.sku_id}/factory.json`, { headers: { authorization: `Bearer ${TOKEN}` } });
    if (!f.ok) continue;
    const j = await f.json() as { sap?: { lines: { material: string | null }[] } };
    for (const l of j.sap?.lines ?? []) { sapLines++; if (l.material) sapCoded++; }
  }
  lines.push('', `**V2's factory outputs:** across V2's Nucleus modules, ${sapCoded} of ${sapLines} SAP lines carry a code (phase 6: 223 of 1,765).${propose ? ` ${proposed} items' SAP fields proposed from Nucleus.` : ''}`);
}
fs.writeFileSync(path.join(dir, 'n6.md'), lines.join('\n') + '\n');
console.log(lines.join('\n'));
