// Catalogue Consolidation: pictures of the shades, pass 3 of step 1 (PD, 28 Nov 2026: colours for each item, so anyone
// can confirm a shade by eye). Sources, best first; every picture keeps its source and how close it is:
//   1. HomeLane's own: the catalogue folder's finish pictures (HLCatalog, Spacecraft-Pro "All Finishes-Colors"), matched
//      to a Nucleus laminate by the maker code in the file name, else by the shade's name in the same family
//   2. SKU Creator's Core Finish digitisation (V2's nucleus/work/shades.json): a measured colour, no picture
//   3. the makers' websites by maker code (approved by PD; a later run, scripts/maker-pictures.mjs)
//   4. HomeLane's handle offering sheet, its Decko accessory pictures and SKU Creator's image library (a later run,
//      scripts/own-pictures.mjs); kept when this runs again
//   5. HomeLane's material library: the swatches of material_dump_ap.csv by Nucleus shade id (a later run,
//      scripts/library-swatches.mjs); kept when this runs again
// A thumbnail of each picture is kept in .data/pictures/ (320 px) with its average colour, measured with macOS's sips.
// Writes .data/pictures.json. Read-only on every source.
//   node scripts/pictures.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA = path.join(ROOT, '.data');
const PICS = path.join(DATA, 'pictures');
const HLC = process.env.CC_HLCATALOG ?? `${process.env.HOME}/Downloads/HLCatalog/HomeLane Designers_ Folder`;
// HomeLane's own finish pictures: Spacecraft-Pro's finishes and colours, Decko's digital samples, Cubico's prelam
const FOLDERS = [`${HLC}/1. HL- Design/Spacecraft-Pro/4. All Finishes-Colors - Carcass & Shutters`, `${HLC}/2. Decko - Design /Core and Color Offering /Digital samples`, `${HLC}/4. Cubico/2. Core Material Finish /Prelam`];
const FOLDER = FOLDERS[0];
const V2_SHADES = path.resolve(ROOT, '../SKU Creator V2/nucleus/work/shades.json');
const STAGE = process.env.CC_STAGE ?? path.resolve(ROOT, '../SKU Creator V2/.data/nucleus/preprod-2026-11-06/staging.sqlite');
const normCode = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const normName = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** the family a picture's folder points to (as src/shades.mjs names families) */
export function folderFamily(rel) {
  const u = rel.toUpperCase();
  if (/PU FINISH|RAL|DUCO/.test(u)) return 'PU';
  if (/MEMBRANE/.test(u)) return 'Membrane';
  if (/ACRYLIC|ACRYLINE/.test(u)) return 'Acrylic';
  if (/PRELAM/.test(u)) return 'Prelam';
  if (/ARMADIO|FTC/.test(u)) return 'Floor to ceiling';
  if (/GLASS|SAINT GOBAIN|\bLG\b|MIRROR/.test(u)) return 'Other';
  if (/LAMINATE/.test(u)) return 'Laminate';
  return null;
}
/** a picture's name and the codes in its file name: "Classic Grey_LS-SU-S-1717SD", "PU_Light Blue_diff", "Duco-0765_Morning Glory" */
export function parseName(file) {
  let b = path.basename(file).replace(/\.[a-z0-9]+$/i, '').replace(/_diff$/i, '').trim();
  b = b.replace(/^(Lac Glass-|ar_lac_glass_|Lac_|PU_|MEM_|SG_|HGL_)/i, '');
  const parts = b.split(/[_]/).map((x) => x.trim()).filter(Boolean);
  const codes = [], words = [];
  for (const p of parts) {
    // an HL Core code ends in the maker's code: LS-SU-M-21007 -> 21007, ACS-SA-AL-1323 -> 1323, LF-TX-RT-1183 -> 1183
    if (/\d/.test(p) && /^[A-Z0-9 .+-]+$/i.test(p) && !/\s[a-z]{3,}/.test(p)) { codes.push(p); const tail = p.split('-').filter(Boolean).pop(); if (tail && tail !== p) codes.push(tail); }
    else words.push(p);
  }
  const m = b.match(/(?:Duco|RAL)[- ]?(\d{3,4})/i); if (m) codes.push(m[1]);
  return { name: words.join(' ').replace(/\s+/g, ' ').trim(), codes: [...new Set(codes)] };
}
/** an image's average colour as #rrggbb, from a 1x1 BMP that sips makes */
export function averageColour(file, tmp) {
  execFileSync('sips', ['-s', 'format', 'bmp', '--resampleHeightWidth', '1', '1', file, '--out', tmp], { stdio: 'ignore' });
  const b = fs.readFileSync(tmp), off = b.readUInt32LE(10), bpp = b.readUInt16LE(28) / 8;
  const [bl, g, r] = [b[off], b[off + 1], b[off + 2]]; void bpp;
  return `#${[r, g, bl].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}

function walk(dir) { const out = []; for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) out.push(...walk(p)); else if (/\.(jpe?g|png|tiff?)$/i.test(e.name)) out.push(p); } return out; }

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  fs.mkdirSync(PICS, { recursive: true });
  const DatabaseSync = createRequire(import.meta.url)('node:sqlite').DatabaseSync;
  const db = new DatabaseSync(STAGE, { readOnly: true });
  const rows = db.prepare("select s.FTSSID id, s.Name name, s.MfgCode code, s.IsEnabled en, ft.Name ft from finishtypeseriesshades s join finishtypeseries fs on fs.FTSID = s.FTSID join finishtypes ft on ft.FTID = fs.FTID").all();
  db.close();
  const { familyOf } = await import('../src/shades.mjs');
  const byCode = new Map(), byName = new Map();
  for (const r of rows) {
    const fam = familyOf(r.ft)[0], phys = `${fam}|${normCode(r.code) || `NO-CODE-${r.id}`}`;
    const add = (m, k) => { if (!k) return; const s = m.get(k) ?? new Set(); s.add(phys); m.set(k, s); };
    add(byCode, `${fam}|${normCode(r.code)}`); add(byCode, `*|${normCode(r.code)}`); add(byName, `${fam}|${normName(r.name)}`);
  }
  const tmp = path.join(PICS, '.tmp.bmp');
  const files = FOLDERS.filter((d) => fs.existsSync(d)).flatMap((d) => walk(d).map((f) => Object.assign(new String(f), { root: d })));
  const pictures = {}, byPhysical = {};
  let matched = 0;
  for (const f of files) {
    const root = f.root, f0 = String(f), rel = `${path.basename(path.dirname(root)) === 'Core and Color Offering ' || /Decko/.test(root) ? 'Decko: ' : /Cubico/.test(root) ? 'Cubico: ' : ''}${path.relative(root, f0)}`;
    const fam = folderFamily(rel) ?? (/PLMDF|Post Lam|Prelam/i.test(rel) ? 'Prelam' : null), { name, codes } = parseName(f0);
    const st = fs.statSync(f0), id = crypto.createHash('sha1').update(`${rel}|${st.size}|${st.mtimeMs}`).digest('hex').slice(0, 16);
    const thumb = path.join(PICS, `${id}.jpg`);
    try { if (!fs.existsSync(thumb)) execFileSync('sips', ['-s', 'format', 'jpeg', '-Z', '320', f0, '--out', thumb], { stdio: 'ignore' }); } catch { continue; }
    let hex = null; try { hex = averageColour(f0, tmp); } catch {}
    const archived = /ARCHIVE|DISCONTINUED/i.test(rel);
    pictures[id] = { file: `${id}.jpg`, from: `HLCatalog: ${rel}`, name, codes, family: fam, hex, archived };
    // by maker code in its family (else in any family), then by name in its family
    let hit = null, how = null;
    for (const c of codes) { const k = normCode(c); if (k.length < 3) continue; const s = byCode.get(`${fam}|${k}`) ?? byCode.get(`*|${k}`); if (s?.size) { hit = s; how = 'this shade, by the maker code in the file name'; break; } }
    if (!hit && name && fam) { const s = byName.get(`${fam}|${normName(name)}`); if (s?.size && s.size <= 3) { hit = s; how = 'this shade, by its name in the same family'; } }
    if (!hit) continue;
    matched++;
    for (const p of hit) if (!byPhysical[p] || (archived ? false : byPhysical[p].archived)) byPhysical[p] = { picture: id, source: "HomeLane's own catalogue folder", closeness: how, hex, archived };
  }
  // SKU Creator's Core Finish digitisation: a measured colour where there is no picture
  const colours = {};
  if (fs.existsSync(V2_SHADES)) {
    for (const s of JSON.parse(fs.readFileSync(V2_SHADES, 'utf8'))) {
      const d = s.data ?? {}; if (!d.hex) continue;
      for (const c of [d.shade_no, d.hl_code, d.erp_code].filter(Boolean)) { const k = normCode(String(c).split('-').pop()); const set = byCode.get(`*|${k}`); if (set) for (const p of set) colours[p] ??= { hex: d.hex, source: "SKU Creator's Core Finish digitisation (a measured or vendor swatch colour)", name: d.name }; }
    }
  }
  try { fs.unlinkSync(tmp); } catch {}
  // keep what the makers' websites, their e-catalogues and RAL gave in earlier runs (scripts/maker-pictures.mjs); HomeLane's own pictures win
  const prev = (() => { try { return JSON.parse(fs.readFileSync(path.join(DATA, 'pictures.json'), 'utf8')); } catch { return null; } })();
  if (prev) {
    for (const [k, v] of Object.entries(prev.byPhysical ?? {})) if (!byPhysical[k] && /website|e-catalogue|handle offering|Decko accessory|image library|material library/.test(v.source ?? '')) { byPhysical[k] = v; pictures[v.picture] = prev.pictures[v.picture]; }
    // HomeLane's material library swatches (scripts/library-swatches.mjs), each kept with its picture
    for (const id of Object.values(prev.library?.byShade ?? {})) if (prev.pictures[id]) pictures[id] = prev.pictures[id];
    // and the raw boards' drawn samples (scripts/own-pictures.mjs)
    for (const v of Object.values(prev.byBoard ?? {})) pictures[v.picture] = prev.pictures[v.picture];
    for (const [k, v] of Object.entries(prev.colours ?? {})) if (!colours[k] && /RAL/.test(v.source ?? '')) colours[k] = v;
  }
  fs.writeFileSync(path.join(DATA, 'pictures.json'), JSON.stringify({ made: new Date().toISOString(), folders: FOLDERS, pictures, byPhysical, colours, byBoard: prev?.byBoard ?? {}, own: prev?.own ?? null, library: prev?.library ?? null }));
  console.log(`pictures: ${files.length} files, ${matched} matched to a Nucleus laminate, ${Object.keys(byPhysical).length} laminates with a picture, ${Object.keys(colours).length} with a colour from the digitisation`);
}
