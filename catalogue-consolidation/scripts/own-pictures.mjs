// Catalogue Consolidation: pictures of handles, accessories and fittings from HomeLane's own material (PD, 29 Nov 2026:
// "fill the pictures where possible"). Sources, every picture keeping its source and how close it is:
//   1. Handles: HomeLane's handle offering workbook (HLCatalog, "Copy of Handles Offering _ Homelane.xlsx"), one picture
//      per design and finish at the first row of its group; each row is matched to a Nucleus handle by its HomeLane code
//      (through the category team's list), else by its maker code, with the maker agreeing. scripts/workbook-pictures.py
//      copies the pictures out first.
//   2. Accessories: the pictures in HomeLane's Decko folders (kitchen and wardrobe accessory images), named for the
//      accessory, matched to a Nucleus accessory by name, make and size.
//   3. SKU Creator's image library, as SpaceCraft's catalogue release carries it (prototype-3/data/media): its real
//      pictures (HomeLane's documents and the makers' own pages) by maker and code; its drawn board samples for the raw
//      boards, said to be drawn.
// HomeLane's folder pictures (scripts/pictures.mjs) still win for laminates; here HomeLane's own sources win over a
// maker's website. Thumbnails (320 px) and average colours as scripts/pictures.mjs makes them. Adds to .data/pictures.json
// (byPhysical; boards under byBoard) and is kept when scripts/pictures.mjs runs again. Read-only on every source.
//   python3 scripts/workbook-pictures.py "<HLCatalog>/Catalogue Awareness AI - Base Data/Accessories & Handles/Copy of Handles Offering _ Homelane.xlsx" .data/own-pictures/handles-offering
//   node scripts/own-pictures.mjs [--dry]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { averageColour } from './pictures.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA = path.join(ROOT, '.data');
const PICS = path.join(DATA, 'pictures');
const HLC = process.env.CC_HLCATALOG ?? `${process.env.HOME}/Downloads/HLCatalog/HomeLane Designers_ Folder`;
const SHEET = path.join(DATA, 'own-pictures', 'handles-offering', 'index.json');
const DECKO = [`${HLC}/2. Decko - Design /Offering/Kitchen - Accessory Images `, `${HLC}/2. Decko - Design /Offering/Wardrobe - Accessory images`];
const SC = path.resolve(ROOT, '../SpaceCraft Alterego/prototype-3');
export const SOURCES = { sheet: "HomeLane's handle offering sheet", decko: "HomeLane's Decko accessory pictures", library: "SKU Creator's image library", drawn: "SKU Creator's image library (drawn)" };
export const OWN = /handle offering|Decko accessory|image library/;

export const normCode = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const normMake = (s) => normCode(s).replace(/^HETTICHINDIA$/, 'HETTICH');
// a name's words: sizes in mm (centimetres turned into mm, "386X500X100" into its three sizes), a weight dropped, the
// common abbreviations spelled out
export const words = (s) => String(s ?? '').toLowerCase().replace(/&/g, ' and ').replace(/\bpot\s*n\s*pan\b/g, 'pot and pan').replace(/(\d+)\s*kgs?\b/g, ' ')
  .replace(/(\d+(?:\.\d+)?)\s*cm\b/g, (m, n) => ` ${Math.round(Number(n) * 10)} `).replace(/(\d)\s*x\s*(?=\d)/g, '$1 ').replace(/(\d)\s*mm\b/g, '$1')
  .replace(/\bhet\b/g, 'hettich').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
const STOP = new Set(['for', 'with', 'and', 'the', 'of', 'cabinet', 'dw', 'mm', 'ht', 'set', 'a', 'in', 'n', 'w', 'width', 'height']);
const MAKES = ['hettich', 'hafele', 'everyday', 'tyrox', 'spitze', 'ebco', 'blum', 'hepo', 'innotech', 'cargo', 'cargoman', 'kessebohmer', 'rehau'];

/** the pictures of the handle offering sheet, each with the rows it covers: from its row to the row before the next
 * picture, never past the start of the next numbered design (a design with no picture of its own takes none) */
export function sheetBlocks(sheet) {
  const rows = sheet.rows, nums = Object.keys(rows).map(Number).sort((a, b) => a - b);
  const pics = [...sheet.images].sort((a, b) => a.row - b.row || a.col - b.col).filter((p, i, a) => i === 0 || a[i - 1].row !== p.row);
  const starts = new Set(nums.filter((r) => r > 1 && rows[r]?.[0] != null && rows[r][0] !== ''));
  const blocks = [];
  for (let k = 0; k < pics.length; k++) {
    const from = pics[k].row, to = (pics[k + 1]?.row ?? Infinity) - 1, cover = [];
    for (const r of nums) { if (r < from || r > to) continue; if (r > from && starts.has(r)) break; if (rows[r]?.slice(1, 4).some((v) => v != null && v !== '')) cover.push(r); }
    let brand = null; for (const r of nums) { if (r > from) break; if (rows[r]?.[7]) brand = rows[r][7]; }
    blocks.push({ file: pics[k].file, row: from, rows: cover.map((r) => ({ r, hl: rows[r][1], item: rows[r][2], name: rows[r][3], pitch: rows[r][4], finish: rows[r][6], brand: rows[r][7] ?? brand })) });
  }
  return blocks;
}

/** a handle row's Nucleus handles: by its HomeLane code through the team's list, else by maker code, the maker agreeing */
export function matchHandleRow(row, { byHL, byCode }) {
  const t = byHL.get(normCode(row.hl));
  if (t?.size) return { keys: [...t], how: 'this handle, by its HomeLane code' };
  const mk = normMake(String(row.brand ?? '').trim());
  for (const c of [row.name, row.item, row.hl]) {
    const k = normCode(String(c ?? '').split('\n')[0]); if (k.length < 4) continue;
    const s = [...(byCode.get(k) ?? [])].filter((p) => !mk || normMake(p.make) === mk);
    if (s.length && s.length <= 8) return { keys: s.map((p) => p.key), how: 'its design and finish, by the maker code (one picture for every size)' };
  }
  return null;
}

/** an accessory picture's name (its file name) against a Nucleus accessory: every size in the picture's name in the
 * accessory's, the maker the same where the picture names one, and the share of the picture's words in the accessory's
 * name (s) and of the accessory's words in the picture's (cover, which breaks ties: the plainer name wins) */
export function accessoryScore(pic, acc) {
  const pw = [...new Set(words(pic).filter((w) => !STOP.has(w)))], aw = new Set(words(`${acc.name} ${acc.make ?? ''}`).filter((w) => !STOP.has(w)));
  if (!pw.length) return { s: 0 };
  const nums = (ws) => ws.filter((w) => /^\d{2,4}$/.test(w));
  if (nums(pw).some((n) => !aw.has(n))) return { s: 0 };
  // where the accessory is for a cabinet of a width, the picture names that width (its other sizes are depth or height)
  const cab = String(acc.name).match(/cabinet\s*(\d{3,4})/i); if (cab && nums(pw).length && !nums(pw).includes(cab[1])) return { s: 0 };
  const sameMake = (m) => aw.has(m) || (['innotech', 'cargo', 'cargoman'].includes(m) && aw.has('hettich'));
  const pm = pw.filter((w) => MAKES.includes(w)); if (pm.some((m) => !sameMake(m))) return { s: 0 };
  const hit = pw.filter((w) => aw.has(w)).length;
  // a picture that names no maker and no size says too little to be matched ("Pull out shelf")
  if (!pm.length && !nums(pw).length) return { s: 0 };
  return { s: hit / pw.length, cover: hit / Math.max(aw.size, 1), named: pm.length > 0 };
}

function thumb(src, id, tmp) {
  const out = path.join(PICS, `${id}.jpg`);
  if (!fs.existsSync(out)) execFileSync('sips', ['-s', 'format', 'jpeg', '-Z', '320', src, '--out', out], { stdio: 'ignore' });
  let hex = null; try { hex = averageColour(src, tmp); } catch {}
  return { file: `${id}.jpg`, hex };
}
const idOf = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dry = process.argv.includes('--dry');
  fs.mkdirSync(PICS, { recursive: true });
  const tmp = path.join(PICS, '.tmp-own.bmp');
  const I = JSON.parse(fs.readFileSync(path.join(DATA, 'inputs.json'), 'utf8')).categories;
  const P = JSON.parse(fs.readFileSync(path.join(DATA, 'pictures.json'), 'utf8'));
  // start from what other runs made, without this run's own earlier entries
  for (const [k, v] of Object.entries(P.byPhysical)) if (OWN.test(v.source ?? '')) delete P.byPhysical[k];
  P.byBoard = {};
  const add = (key, pic, entry, say) => {
    const cur = P.byPhysical[key];
    if (cur && !/website|e-catalogue/.test(cur.source ?? '')) return false; // HomeLane's folder or an earlier own source keeps it
    P.pictures[pic.id] = { file: pic.file, from: pic.from, name: pic.name, codes: pic.codes ?? [], family: null, hex: pic.hex, archived: false };
    P.byPhysical[key] = { picture: pic.id, source: entry.source, closeness: entry.how, hex: pic.hex, archived: false };
    say.n++; return true;
  };
  const used = (p) => (p.use?.HL?.homes ?? 0) + (p.use?.DC?.homes ?? 0) > 0;
  const report = {};

  // ---------- 1. handles from the offering sheet
  {
    const H = I.handles, say = (report.handles = { n: 0, blocks: 0, unmatched: [] });
    const byHL = new Map(), byCode = new Map();
    for (const it of H.items) for (const side of ['HL', 'DC']) { const t = it.team?.[side]; if (side === 'HL' && t?.code && t.physical) { const k = normCode(t.code); const s = byHL.get(k) ?? new Set(); s.add(t.physical); byHL.set(k, s); } }
    for (const p of Object.values(H.phys)) for (const c of [p.code, p.name]) { const k = normCode(c); if (!k) continue; const s = byCode.get(k) ?? new Set(); s.add(p); byCode.set(k, s); }
    const sheet = JSON.parse(fs.readFileSync(SHEET, 'utf8')).sheets.find((s) => /standard handles/i.test(s.name));
    for (const b of sheetBlocks(sheet)) {
      const src = path.join(path.dirname(SHEET), b.file), id = idOf(`sheet|${b.file}`);
      let t; try { t = dry ? { file: `${id}.jpg`, hex: null } : thumb(src, id, tmp); } catch { continue; }
      const pic = { id, ...t, from: `HLCatalog: Catalogue Awareness AI - Base Data/Accessories & Handles/Copy of Handles Offering _ Homelane.xlsx, Standard Handles row ${b.row}`, name: String(b.rows[0]?.name ?? b.rows[0]?.hl ?? ''), codes: b.rows.map((r) => r.hl).filter(Boolean) };
      let any = false;
      for (const r of b.rows) { const m = matchHandleRow(r, { byHL, byCode }); if (!m) continue; for (const k of m.keys) if (H.phys[k]) { add(k, pic, { source: SOURCES.sheet, how: m.how }, say); any = true; } }
      if (any) say.blocks++; else say.unmatched.push(`${b.row}: ${b.rows.map((r) => r.hl).filter(Boolean).slice(0, 2).join(', ')}`);
    }
    // another size of the same design and finish (PD, 29 Nov 2026: "make the handle-size change for the two MCH
    // handles"): a handle with no picture takes the picture of a size of its design that has one, the same maker, the
    // same design in its Nucleus name (MAKE_DESIGN_..., HAFELE_MCH1_100-05-002 is MCH1) and the same finish, said so
    const designOf = (p) => { const t = String(p.name ?? '').split('_'); return t.length >= 4 ? `${normMake(p.make)}|${normCode(t[1])}|${normCode(p.finish)}` : null; };
    const withPic = new Map(); for (const p of Object.values(H.phys)) { const d = designOf(p), e = P.byPhysical[p.key]; if (d && e && !/another size/.test(e.closeness ?? '')) { const cur = withPic.get(d); if (!cur || (/handle offering/.test(e.source) && !/handle offering/.test(cur.e.source))) withPic.set(d, { p, e }); } }
    say.sizes = 0;
    for (const p of Object.values(H.phys)) {
      if (P.byPhysical[p.key]) continue; const d = designOf(p), w = d && withPic.get(d); if (!w) continue;
      P.byPhysical[p.key] = { ...w.e, closeness: `another size of this design and finish: the picture of its ${w.p.pitch ? `${w.p.pitch} mm` : w.p.name} size` };
      say.sizes++; say.sizeNames = [...(say.sizeNames ?? []), p.name];
    }
    const ph = Object.values(H.phys); say.withPic = ph.filter((p) => P.byPhysical[p.key]).length; say.used = ph.filter(used).length; say.usedWithPic = ph.filter((p) => used(p) && P.byPhysical[p.key]).length;
  }

  // ---------- 2. accessories from HomeLane's Decko folders, by name
  {
    const A = I.accessories, say = (report.accessories = { n: 0, files: 0, unmatched: [] }), accs = Object.values(A.phys);
    for (const dir of DECKO.filter((d) => fs.existsSync(d))) for (const f of fs.readdirSync(dir).filter((x) => /\.(jpe?g|png)$/i.test(x))) {
      say.files++;
      const name = f.replace(/\.[a-z]+$/i, '').replace(/-DW$/i, '').trim();
      const scored = accs.map((a) => ({ a, ...accessoryScore(name, a) })).filter((x) => x.s >= 0.75).sort((x, y) => y.s - x.s || y.cover - x.cover);
      if (!scored.length) { say.unmatched.push(name); continue; }
      // a picture that names its maker goes to the one accessory that fits it best; one that names none shows the kind,
      // so it goes to each maker's accessory of that kind and size, said to be representative
      const top = scored[0], hits = top.named ? [top] : scored.filter((x) => x.s === top.s).filter((x, i, a) => a.findIndex((y) => normMake(y.a.make) === normMake(x.a.make)) === i).slice(0, 4);
      const src = path.join(dir, f), id = idOf(`decko|${path.basename(dir)}|${f}`);
      let t; try { t = dry ? { file: `${id}.jpg`, hex: null } : thumb(src, id, tmp); } catch { continue; }
      const pic = { id, ...t, from: `HLCatalog: 2. Decko - Design/Offering/${path.basename(dir).trim()}/${f}`, name };
      for (const x of hits) add(x.a.key, pic, { source: SOURCES.decko, how: top.named ? (x.s === 1 ? `this accessory, by its name in the picture (${name})` : `the accessory named in the picture (${name}), matched by its words, make and size`) : `an accessory of this kind and size (${name}), not necessarily this maker's: a representative picture` }, say);
      say.matched = (say.matched ?? []).concat(hits.map((x) => `${name} -> ${x.a.name}`));
    }
    say.withPic = accs.filter((p) => P.byPhysical[p.key]).length; say.used = accs.filter(used).length; say.usedWithPic = accs.filter((p) => used(p) && P.byPhysical[p.key]).length;
  }

  // ---------- 3. SKU Creator's image library, as SpaceCraft's release carries it
  {
    const say = (report.library = { n: 0 });
    let media = {}; try { const w = {}; new Function('window', fs.readFileSync(path.join(SC, 'data/hl_catalogue.js'), 'utf8'))(w); media = w.HL_CATALOGUE?.media ?? {}; } catch {}
    const byMakeCode = new Map();
    for (const g of ['handles', 'accessories', 'hardware']) for (const p of Object.values(I[g]?.phys ?? {})) { const k = `${normMake(p.make)}|${normCode(p.code)}`; if (normCode(p.code).length < 4) continue; const s = byMakeCode.get(k) ?? []; s.push(p); byMakeCode.set(k, s); }
    for (const [ref, m] of Object.entries(media)) {
      if (!['homelane', 'maker'].includes(m.source) || /^(shade|finish|board|edge|glass):/.test(ref) || !m.code || !m.make) continue;
      const codes = [m.code, String(m.code).replace(/^HL-[A-Z]-/, '').replace(/\s+[A-Z]{2}$/, '')];
      let hit = null; for (const c of codes) { hit = byMakeCode.get(`${normMake(m.make)}|${normCode(c)}`); if (hit?.length) break; }
      if (!hit?.length) continue;
      const src = path.join(SC, m.src), id = idOf(`library|${ref}`);
      if (!fs.existsSync(src)) continue;
      let t; try { t = dry ? { file: `${id}.jpg`, hex: null } : thumb(src, id, tmp); } catch { continue; }
      const pic = { id, ...t, from: `SKU Creator's image library (${ref}): ${m.title}${m.page ? `, ${m.page}` : ''}`, name: m.title };
      for (const p of hit) add(p.key, pic, { source: SOURCES.library, how: m.source === 'maker' ? `this part, by its maker code, from the maker's own page${m.match && m.match !== 'exact' ? ` (${m.match})` : ''}` : `this part, by its maker code, from HomeLane's own documents` }, say);
    }
    // the raw boards: SKU Creator's drawn cut samples, by core and the nearest thickness, said to be drawn
    const boards = Object.entries(media).filter(([r, m]) => r.startsWith('board:') && m.source === 'drawn').map(([r, m]) => ({ ref: r, m, core: r.split(':')[1].split('.')[0], t: Number(r.split('.').pop()) }));
    const coreOf = (b) => { const s = `${b.name} ${b.type?.name ?? ''}`.toLowerCase(); return /hdhmr|hydmr/.test(s) ? 'hdhmr' : /\bmdf\b|hdf/.test(s) ? 'mdf' : /particle|\bpb\b/.test(s) ? null : /bwp/.test(s) ? 'bwp-plywood' : /ply/.test(s) ? 'bwr-plywood' : null; }; // the drawn particle board is pre-laminated: not a raw board's look
    say.boards = 0;
    for (const b of I.boards?.items ?? []) {
      if (!/raw/i.test(`${b.colour} ${b.name}`) || /^(prelam|plpb|pl\b)/i.test(b.name)) continue;
      const core = coreOf(b), opts = boards.filter((x) => x.core === core); if (!opts.length) continue;
      const best = opts.sort((x, y) => Math.abs(x.t - (b.thickness ?? 18)) - Math.abs(y.t - (b.thickness ?? 18)))[0];
      const src = path.join(SC, best.m.src), id = idOf(`library|${best.ref}`); if (!fs.existsSync(src)) continue;
      let t; try { t = dry ? { file: `${id}.jpg`, hex: null } : thumb(src, id, tmp); } catch { continue; }
      P.pictures[id] = { file: t.file, from: `SKU Creator's image library (${best.ref}): ${best.m.title}`, name: best.m.title, codes: [], family: null, hex: t.hex, archived: false };
      P.byBoard[b.key] = { picture: id, source: SOURCES.drawn, closeness: `a drawing of ${best.m.title.replace(/^Drawn: /, '').replace(/,.*$/, '').replace(/\s*\d+(\.\d+)?\s*mm/, '')}, not a photograph${best.t !== b.thickness ? ` (drawn at ${best.t} mm)` : ''}`, hex: t.hex, archived: false };
      say.boards++;
    }
  }
  try { fs.unlinkSync(tmp); } catch {}
  P.own = { made: new Date().toISOString(), report: Object.fromEntries(Object.entries(report).map(([k, v]) => [k, { ...v, unmatched: v.unmatched?.length ?? 0 }])) };
  if (!dry) fs.writeFileSync(path.join(DATA, 'pictures.json'), JSON.stringify(P));
  for (const [k, v] of Object.entries(report)) console.log(k, JSON.stringify({ ...v, unmatched: v.unmatched?.slice(0, 40) }));
}
