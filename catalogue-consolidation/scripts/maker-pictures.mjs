// Catalogue Consolidation: shade pictures from the makers' own websites, by maker code (PD, 28 Nov 2026: "go ahead with
// the maker pictures"; approved as a source on the same day). Kept on this Mac for internal reference, each with its
// source page; HomeLane's own picture always wins where there is one.
//   node scripts/maker-pictures.mjs [--limit 200] [--maker merino] [--cat shades|handles|parts] [--retry] [--dry]
// --cat parts: accessories and fittings from Hettich, Ebco and Tyrox (scripts/makers.mjs PART_MAKERS); --retry tries again
// accessories and fittings an earlier run did not find (by default each is tried once)
// Order: the laminates homes chose most, first. Polite: one request a second per site, a plain client name, images only
// (checked by content type and size), never more than --limit pictures a run; a run picks up where the last one stopped
// (.data/maker-pictures/log.json). Each picture: the original in .data/maker-pictures/<maker>/, a 320 px thumbnail in
// .data/pictures/ with its average colour (macOS sips), and an entry in .data/pictures.json (byPhysical, source the page).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { averageColour } from './pictures.mjs';
import { MAKERS, makerFor, handleMakerFor, partMakerFor, ralColours } from './makers.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA = path.join(ROOT, '.data');
const OUT = path.join(DATA, 'maker-pictures');
const PICS = path.join(DATA, 'pictures');
const UA = 'catalogue-consolidation/1.0 (internal catalogue reference; one request a second)';
const MAX_BYTES = 6 * 1024 * 1024;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };

const lastHit = new Map();
/** one polite request: a second between requests to the same site */
export async function politeFetch(url, opts = {}) {
  const host = new URL(url).host, wait = 1000 - (Date.now() - (lastHit.get(host) ?? 0));
  if (wait > 0) await sleep(wait);
  lastHit.set(host, Date.now());
  return fetch(url, { ...opts, headers: { 'user-agent': UA, accept: opts.accept ?? '*/*', ...(opts.headers ?? {}) }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
}
/** an image, checked: an image content type, under the size limit */
async function getImage(url) {
  const r = await politeFetch(url, { accept: 'image/*' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const type = r.headers.get('content-type') ?? '';
  if (!/^image\/(jpe?g|png|webp|gif)/.test(type)) throw new Error(`not an image (${type || 'no type'})`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > MAX_BYTES) throw new Error('too large');
  return { buf, ext: type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : type.includes('gif') ? 'gif' : 'jpg' };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), arg = (k, d) => { const i = a.indexOf(`--${k}`); return i < 0 ? d : a[i + 1]; };
  const limit = Number(arg('limit', 200)), only = arg('maker', null), dry = a.includes('--dry'), cat = arg('cat', 'shades');
  // --catalogue <maker>: swatches cropped from the maker's own e-catalogue PDF (scripts/catalogue-pdf.py), matched by maker
  // code: the same code and finish first, else the same décor in another finish (said so). Fills only laminates with no
  // picture; HomeLane's own picture always wins.
  if (a.includes('--catalogue')) {
    const mk = arg('catalogue', 'merino'), dir = path.join(DATA, 'maker-catalogues', mk), idx = read(path.join(dir, 'index.json'), null);
    if (!idx) { console.error(`no catalogue for ${mk}: python3 scripts/catalogue-pdf.py <pdf> --maker ${mk}`); process.exit(1); }
    const inputs0 = read(path.join(DATA, 'inputs.json'), null), pics0 = read(path.join(DATA, 'pictures.json'), { pictures: {}, byPhysical: {}, colours: {} });
    fs.mkdirSync(PICS, { recursive: true });
    const byCode = new Map(); for (const l of idx.labels) byCode.set(l.code, [...(byCode.get(l.code) ?? []), l]);
    const toks = (f) => String(f ?? '').toUpperCase().replace(/\+/g, 'P').split(/[^A-Z0-9]+/).filter(Boolean);
    const Mk = mk.charAt(0).toUpperCase() + mk.slice(1), title = idx.title || 'e-catalogue';
    const words = (t) => new Set(String(t ?? '').normalize('NFKC').toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter((x) => x.length > 2 && !['txt', 'the', 'abt', 'laminate', 'hgl', 'sap'].includes(x)));
    const agrees = (a1, b1) => { const A = words(a1); return [...words(b1)].some((x) => A.has(x)); };
    let exact = 0, other = 0, kept = 0, none = 0, noMake = 0, check = 0;
    for (const p of Object.values(inputs0.categories.shades.phys)) {
      // the maker's own items; and items Nucleus gives no maker whose code AND name are in the maker's catalogue
      const own = new RegExp(mk, 'i').test(p.make ?? '');
      if (!own && p.make) continue;
      const cur = pics0.byPhysical[p.key];
      if (cur && !/e-catalogue/.test(cur.source ?? '')) { if (own) kept++; continue; }
      const m = String(p.code ?? '').toUpperCase().match(/^\s*(\d{5}|\d{2}[A-Z]\d{2})\s*(.*)$/), ls = m && byCode.get(m[1]);
      if (!ls) { if (own) none++; continue; }
      if (!own && !ls.some((l) => agrees(p.name, l.name))) continue;
      const want = toks(m[2]);
      // with no finish to match, the plainest surface shows the colour best: matt and suede first, textures last
      const plain = (l) => { const i = ['MRP', 'SF', 'FT', 'LV', 'HGL'].indexOf(toks(l.finish).join(' ')); return i < 0 ? 9 : i; };
      const score = (l) => { const t = toks(l.finish); return want.length && want.join(' ') === t.join(' ') ? 3 : want.length && want.every((w) => t.includes(w)) ? 2 : 0; };
      const best = [...(own ? ls : ls.filter((l) => agrees(p.name, l.name)))].sort((x, y) => score(y) - score(x) || plain(x) - plain(y) || toks(x.finish).length - toks(y.finish).length)[0], same = score(best) > 0;
      const crop = path.join(dir, best.crop), id = crypto.createHash('sha1').update(`${mk}|${best.crop}`).digest('hex').slice(0, 16), thumb = path.join(PICS, `${id}.jpg`);
      if (!dry && !fs.existsSync(thumb)) execFileSync('sips', ['-s', 'format', 'jpeg', '-Z', '320', crop, '--out', thumb], { stdio: 'ignore' });
      const where = `${Mk}'s ${title}, page ${best.page}: ${best.code} ${best.finish}, ${best.name}`;
      pics0.pictures[id] = { file: `${id}.jpg`, from: where, name: best.name, codes: [`${best.code} ${best.finish}`], family: p.family, hex: best.hex, archived: false };
      pics0.byPhysical[p.key] = { picture: id, source: `${Mk}'s e-catalogue (${title}, page ${best.page})`, hex: best.hex, archived: false,
        closeness: `${same ? `this shade, by its code and finish in ${Mk}'s catalogue (${best.name})` : `the same ${Mk} décor (${best.code}, ${best.name}) as the catalogue shows it in ${best.finish}: the colour and pattern, not this surface${m[2] ? ` (${m[2].trim()})` : ''}`}${own ? '' : `; Nucleus gives no maker, matched by code and name`}${!/laminate|floor/i.test(p.family ?? '') ? `; this is a ${String(p.family).toLowerCase()} shade, ${Mk}'s picture is its laminate` : ''}${own && !agrees(p.name, best.name) ? `; the names differ (Nucleus: ${p.name}), check by eye` : ''}` };
      same ? exact++ : other++; if (!own) noMake++; if (own && !agrees(p.name, best.name)) check++;
    }
    if (!dry) fs.writeFileSync(path.join(DATA, 'pictures.json'), JSON.stringify(pics0));
    console.log(`${Mk} catalogue: ${idx.labels.length} swatches; ${exact} laminates matched by code and finish, ${other} by code in another finish; ${noMake} of them have no maker in Nucleus (code and name agree); ${check} have a different name in Nucleus (check by eye); ${kept} already had HomeLane's own picture; ${none} ${Mk} items not in the catalogue${dry ? ' (dry run)' : ''}`);
    process.exit(0);
  }
  // --ral: the RAL standard colour for every RAL shade (PU and paint), from RAL's own overview page, read once
  if (a.includes('--ral')) {
    const inputs0 = read(path.join(DATA, 'inputs.json'), null), pics0 = read(path.join(DATA, 'pictures.json'), { pictures: {}, byPhysical: {}, colours: {} });
    const ral = await ralColours(politeFetch);
    let n0 = 0;
    for (const p of Object.values(inputs0.categories.shades.phys)) {
      if (pics0.byPhysical[p.key]) continue;
      const m = `${p.code} ${p.name} ${p.make}`.match(/(?:RAL\s*)?\b([1-9]\d{3})\b/i), isRal = /RAL/i.test(`${p.make} ${p.name} ${p.code}`) || /^\d{4}$/.test(String(p.code).trim());
      if (!m || !isRal || !ral[m[1]]) continue;
      pics0.colours[p.key] = { hex: ral[m[1]].hex, name: `RAL ${m[1]} ${ral[m[1]].name}`, source: `RAL's own colour chart (ral-farben.de): RAL ${m[1]}, ${ral[m[1]].name}; the standard colour, shown as RAL's on-screen approximation` };
      n0++;
    }
    if (!dry) fs.writeFileSync(path.join(DATA, 'pictures.json'), JSON.stringify(pics0));
    console.log(`RAL: ${Object.keys(ral).length} colours read from RAL's page; ${n0} shades take their RAL colour${dry ? ' (dry run)' : ''}`);
    process.exit(0);
  }
  const inputs = read(path.join(DATA, 'inputs.json'), null); if (!inputs) { console.error('npm run inputs first'); process.exit(1); }
  const pics = read(path.join(DATA, 'pictures.json'), { pictures: {}, byPhysical: {}, colours: {} });
  const log = read(path.join(OUT, 'log.json'), { tried: {} });
  fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(PICS, { recursive: true });
  const homes = (p) => (p.use?.HL?.homes ?? 0) + (p.use?.DC?.homes ?? 0);
  // --cat parts: accessories and fittings together (PD, 29 Nov 2026: Hettich, Ebco and Tyrox)
  const cats = cat === 'parts' ? ['accessories', 'hardware'] : [cat], retry = a.includes('--retry');
  const queue = cats.flatMap((c) => Object.values(inputs.categories[c].phys))
    .filter((p) => !pics.byPhysical[p.key] && !log.tried[p.key]?.ok && (retry || cat !== 'parts' || !log.tried[p.key]))
    .map((p) => ({ p, m: cat === 'handles' ? handleMakerFor(p) : cat === 'parts' ? partMakerFor(p) : makerFor(p) })).filter((x) => x.m && (!only || x.m.key === only))
    .sort((x, y) => homes(y.p) - homes(x.p) || x.p.key.localeCompare(y.p.key));
  console.log(`maker pictures (${cat}): ${queue.length} to try${only ? ` (${only})` : ''}; this run up to ${limit}${dry ? ', dry run' : ''}`);
  const tmp = path.join(PICS, '.tmp-maker.bmp');
  let got = 0, n = 0;
  const imgCache = new Map();
  for (const { p, m } of queue) {
    if (got >= limit) break;
    n++;
    try {
      const hit = await m.resolve(p, politeFetch);
      if (!hit) { log.tried[p.key] = { ok: false, maker: m.key, why: 'not found on the site', at: new Date().toISOString() }; continue; }
      if (dry) { console.log(`  ${p.code} (${m.name}) ${p.name}: ${hit.closeness} -> ${hit.image}`); got++; continue; }
      // one download a picture: a range's picture or a series' shot serves every item that shares it
      let got1 = imgCache.get(hit.image); if (!got1) { try { got1 = await getImage(hit.image); } catch (e) { if (!hit.alt) throw e; got1 = await getImage(hit.alt); hit.image = hit.alt; } imgCache.set(hit.image, got1); }
      const { buf, ext } = got1;
      const dir = path.join(OUT, m.key); fs.mkdirSync(dir, { recursive: true });
      const orig = path.join(dir, `${(String(p.code ?? '').replace(/[^A-Za-z0-9]+/g, '_') || 'item')}-${crypto.createHash('sha1').update(p.key).digest('hex').slice(0, 6)}.${ext}`); fs.writeFileSync(orig, buf);
      const id = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16), thumb = path.join(PICS, `${id}.jpg`);
      execFileSync('sips', ['-s', 'format', 'jpeg', '-Z', '320', orig, '--out', thumb], { stdio: 'ignore' });
      let hex = null; try { hex = averageColour(orig, tmp); } catch {}
      pics.pictures[id] = { file: `${id}.jpg`, from: `${m.name}'s website: ${hit.page ?? hit.image}`, name: p.name, codes: [p.code], family: p.family, hex, archived: false };
      pics.byPhysical[p.key] = { picture: id, source: `${m.name}'s website (${new URL(hit.page ?? hit.image).host})`, closeness: hit.closeness ?? 'this shade, by its maker code on the maker\'s site', hex, archived: false };
      log.tried[p.key] = { ok: true, maker: m.key, image: hit.image, page: hit.page ?? null, at: new Date().toISOString() };
      got++;
      if (got % 20 === 0) { fs.writeFileSync(path.join(DATA, 'pictures.json'), JSON.stringify(pics)); fs.writeFileSync(path.join(OUT, 'log.json'), JSON.stringify(log)); console.log(`  ${got} pictures so far`); }
    } catch (e) { log.tried[p.key] = { ok: false, maker: m.key, why: String(e.message).slice(0, 200), at: new Date().toISOString() }; }
  }
  try { fs.unlinkSync(tmp); } catch {}
  if (!dry) { fs.writeFileSync(path.join(DATA, 'pictures.json'), JSON.stringify(pics)); fs.writeFileSync(path.join(OUT, 'log.json'), JSON.stringify(log)); }
  const byMaker = {}; for (const v of Object.values(log.tried)) { const k = `${v.maker}:${v.ok ? 'found' : 'not found'}`; byMaker[k] = (byMaker[k] ?? 0) + 1; }
  console.log(`maker pictures: ${got} found in ${n} tried this run; all runs: ${JSON.stringify(byMaker)}`);
  void MAKERS;
}
