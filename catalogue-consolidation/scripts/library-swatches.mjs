// Project Atom: the swatches of HomeLane's material library (PD, 2 Dec 2026: "yes, download them"; the material dump
// material_dump_ap.csv, shared 1 Dec 2026). Each material row with a signed swatch link on HomeLane's image server is
// downloaded once into .data/library-swatches/ (kept only if it is a JPEG, PNG or WebP image), matched to its Nucleus shade
// by its material code (the shade's FTSSID) when the names agree, and added to .data/pictures.json as a picture source:
// "HomeLane's material library". HomeLane's catalogue folder pictures still win; a library swatch fills a laminate, front
// or prelam colour that has no picture. Kept when scripts/pictures.mjs runs again. The dump file is read as data only.
//   node scripts/library-swatches.mjs [<material_dump_ap.csv>] [--dry]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { averageColour } from './pictures.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA = path.join(ROOT, '.data');
const PICS = path.join(DATA, 'pictures');
const RAW = path.join(DATA, 'library-swatches');
const DUMP = path.resolve(ROOT, '../Catalogue Consolidation Inputs/material_dump_ap.csv');
const STAGE = process.env.CC_STAGE ?? path.resolve(ROOT, '../SKU Creator V2/.data/nucleus/preprod-2026-11-06/staging.sqlite');
export const SOURCE = "HomeLane's material library";
const HOST = 'd2sy33g84bb5i8.cloudfront.net';
const normCode = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const normName = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** one line of the dump: plain fields, "quoted" fields and JSON fields written as "[...]" or "{...}" with their own quotes unescaped */
export function fields(line) {
  const out = [], n = line.length; let i = 0;
  while (i <= n) {
    if (i === n) { out.push(''); break; }
    if (line.startsWith('"[', i) || line.startsWith('"{', i)) {
      const close = line[i + 1] === '[' ? ']"' : '}"'; let j = i + 2, k;
      for (;;) { k = line.indexOf(close, j); if (k < 0) throw new Error('unclosed json'); if (k + 2 === n || line[k + 2] === ',') break; j = k + 1; }
      out.push(line.slice(i + 1, k + 1)); i = k + 3; if (k + 2 === n) break;
    } else if (line[i] === '"') {
      let j = i + 1, k;
      for (;;) { k = line.indexOf('"', j); if (k < 0) throw new Error('unclosed quote'); if (k + 1 === n || line[k + 1] === ',') break; j = k + 1; }
      out.push(line.slice(i + 1, k)); i = k + 2; if (k + 1 === n) break;
    } else { const k = line.indexOf(',', i); if (k < 0) { out.push(line.slice(i)); break; } out.push(line.slice(i, k)); i = k + 1; }
  }
  return out;
}
export function readDump(file) {
  const lines = fs.readFileSync(file, 'utf8').replace(/^﻿/, '').split(/\r?\n/), head = fields(lines[0]), rows = [], bad = [];
  for (let ln = 1; ln < lines.length; ln++) {
    if (!lines[ln]) continue;
    try { const v = fields(lines[ln]); if (v.length !== head.length) { bad.push(ln + 1); continue; } rows.push(Object.fromEntries(head.map((h, j) => [h, v[j]]))); } catch { bad.push(ln + 1); }
  }
  return { head, rows, bad };
}
/** the kind of image a file holds, by its first bytes, or null */
export function imageKind(b) {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (b.length > 12 && b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  return null;
}
/** a swatch link we fetch: https, HomeLane's image server, its materials folder, and signed */
export function swatchUrl(r) {
  const u = String(r.swatch_url ?? '');
  try { const x = new URL(u); return x.protocol === 'https:' && x.host === HOST && /^\/materials\/[0-9a-f-]{36}(\.(jpe?g|png|webp))?$/i.test(x.pathname) && x.searchParams.get('Expires') ? x : null; } catch { return null; }
}
/** the names agree when one holds the other, or they share their first word of 3 letters or more */
export const namesAgree = (a, b) => { const x = normName(a).replace(/\b(os|dc|hl)\b/g, '').trim(), y = normName(b).replace(/\b(os|dc|hl)\b/g, '').trim(); if (!x || !y) return false; if (x.includes(y) || y.includes(x)) return true; const w = (s) => s.split(' ').find((t) => t.length >= 3); return !!w(x) && w(x) === w(y); };

async function fetchOne(url, dest) {
  const r = await fetch(url, { redirect: 'error' });
  if (!r.ok) return { ok: false, why: `HTTP ${r.status}` };
  const b = Buffer.from(await r.arrayBuffer());
  if (b.length > 8e6) return { ok: false, why: 'over 8 MB' };
  const k = imageKind(b); if (!k) return { ok: false, why: 'not an image' };
  fs.writeFileSync(`${dest}.${k}`, b); return { ok: true, kind: k, bytes: b.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dry = process.argv.includes('--dry'), file = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? DUMP;
  const { rows, bad } = readDump(file), sw = rows.filter((r) => swatchUrl(r));
  fs.mkdirSync(RAW, { recursive: true }); fs.mkdirSync(PICS, { recursive: true });
  const have = new Map(fs.readdirSync(RAW).map((f) => [f.replace(/\.[a-z]+$/, ''), f]));
  const todo = sw.filter((r) => !have.has(r.swatch_file_id)), fails = [];
  let done = 0, bytes = 0;
  if (!dry) {
    const q = [...todo];
    await Promise.all(Array.from({ length: 6 }, async () => { for (let r; (r = q.shift());) {
      try { const x = await fetchOne(swatchUrl(r).href, path.join(RAW, r.swatch_file_id)); if (x.ok) { done++; bytes += x.bytes; have.set(r.swatch_file_id, `${r.swatch_file_id}.${x.kind}`); } else fails.push([r.material_name, x.why]); }
      catch (e) { fails.push([r.material_name, String(e.message ?? e)]); }
    } }));
  }
  // match to Nucleus shades by material code (FTSSID), the names agreeing
  const DatabaseSync = createRequire(import.meta.url)('node:sqlite').DatabaseSync, db = new DatabaseSync(STAGE, { readOnly: true });
  const q = db.prepare('select s.FTSSID id, s.Name name, s.MfgCode code, ft.Name ft from finishtypeseriesshades s join finishtypeseries fs on fs.FTSID = s.FTSID join finishtypes ft on ft.FTID = fs.FTID where s.FTSSID = ?');
  const { familyOf } = await import('../src/shades.mjs');
  const P = JSON.parse(fs.readFileSync(path.join(DATA, 'pictures.json'), 'utf8')), tmp = path.join(PICS, '.tmp-lib.bmp');
  P.library = { made: new Date().toISOString(), file: path.basename(file), rows: rows.length, swatches: sw.length, byShade: {}, unmatched: [] };
  let added = 0, already = 0, notOurs = 0;
  for (const r of sw) {
    const f = have.get(r.swatch_file_id); if (!f) continue;
    const n = Number(r.material_code), s = Number.isInteger(n) ? q.get(n) : null;
    if (!s || !namesAgree(s.name, r.material_name)) { P.library.unmatched.push({ name: r.material_name, code: r.material_code, path: r.category_path, why: s ? `Nucleus ${n} is "${s.name}"` : 'no Nucleus shade with this id' }); continue; }
    const fam = familyOf(s.ft)[0], phys = `${fam}|${normCode(s.code) || `NO-CODE-${s.id}`}`;
    const id = crypto.createHash('sha1').update(`library|${r.swatch_file_id}`).digest('hex').slice(0, 16), thumb = path.join(PICS, `${id}.jpg`);
    if (!dry) { try { if (!fs.existsSync(thumb)) execFileSync('sips', ['-s', 'format', 'jpeg', '-Z', '320', path.join(RAW, f), '--out', thumb], { stdio: 'ignore' }); } catch { continue; } }
    let hex = null; if (!dry) { try { hex = averageColour(path.join(RAW, f), tmp); } catch {} }
    P.pictures[id] = { file: `${id}.jpg`, from: `${SOURCE}: ${r.category_path} / ${r.material_name}`, name: r.material_name, codes: [s.code].filter(Boolean), family: fam, hex, archived: false };
    P.library.byShade[s.id] = id;
    const cur = P.byPhysical[phys];
    if (!cur) { P.byPhysical[phys] = { picture: id, source: SOURCE, closeness: 'this shade, by its Nucleus id in the material library', hex }; added++; }
    else if (cur.source === SOURCE) { cur.picture = id; cur.hex = hex; } else { already++; }
    if (!['Laminate', 'Acrylic', 'Membrane', 'PU', 'Floor to ceiling', 'Prelam'].includes(fam)) notOurs++;
  }
  try { fs.unlinkSync(tmp); } catch {}
  db.close();
  if (!dry) fs.writeFileSync(path.join(DATA, 'pictures.json'), JSON.stringify(P));
  console.log(JSON.stringify({ rows: rows.length, unreadable: bad.length, swatches: sw.length, downloaded: done, mb: (bytes / 1e6).toFixed(1), failed: fails.length, failures: fails.slice(0, 8), matched: Object.keys(P.library.byShade).length, unmatched: P.library.unmatched.length, newPictures: added, alreadyHadOne: already, boardsOrOther: notOurs }));
}
