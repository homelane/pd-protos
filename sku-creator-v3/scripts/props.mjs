// SKU Creator V3: the photoreal props as models, each tagged to the real units of the same shape and size (PD, 12 Dec 2026:
// "These photoreal props, we should add them in the SKU Creator V3, and we try to tag them against real units that have a
// similar shape and size, for now at least. If we take one of those pyramid chimneys, then we tag it against all the pyramid
// chimneys that are the same size as that particular unit").
//
// The props are SpaceCraft's (SpaceCraft Alterego/prototype-3/js/props3d.js, drawn in three.js); the real units are SKU
// Creator V2's appliances and tambour units as SpaceCraft's V2 export carries them (data/v2/hl_catalogue.js); the photos and
// the store's own words are the HomeLane Store's, as V2 staged them (SKU Creator V2/.data/hlstore/catalogue/pages). All read
// only. A unit's shape comes from its name or the store's words where they say it, else from its store photo, read by Claude
// on V3's key and ledger (src/claude.mjs). A tag is a rule's match, never a person's check.
//
//   node scripts/props.mjs units     the real units in scope, with their store words and photo link (.data/props/units.json)
//   node scripts/props.mjs photos    each chimney's store photo, 640 px (.data/props/photos/, HomeLane's public store)
//   node scripts/props.mjs shapes    each chimney's shape and finish from its photo (Claude; kept in .data/props/shapes.json)
//   node scripts/props.mjs tag       the tags (data/props/tags.json): each model and the units it stands for
//   node scripts/props.mjs models    each tagged model drawn and saved as a GLB (data/props/models/, headless Chrome)
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROTOS = path.resolve(ROOT, '..');
const SC = path.join(PROTOS, 'SpaceCraft Alterego/prototype-3');
const STORE = path.join(PROTOS, 'SKU Creator V2/.data/hlstore/catalogue/pages');
const WORK = path.join(ROOT, '.data/props');
const OUT = path.join(ROOT, 'data/props');
const rd = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const wr = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(x, null, 1) + '\n'); };

/* ---------------- the real units ---------------- */
function catalogue() {
  const ctx = { window: {} }; ctx.window.window = ctx.window; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(SC, 'data/v2/hl_catalogue.js'), 'utf8'), ctx);
  return ctx.window.HL_CATALOGUE;
}
function storePages() {
  const bySku = {};
  if (!fs.existsSync(STORE)) return bySku;
  for (const f of fs.readdirSync(STORE)) for (const p of rd(path.join(STORE, f)).items ?? []) {
    bySku[p.sku] = p;
    // a variant (a colour or size of a configurable product): its own words and photo where it has them, else its parent's
    for (const v of p.variants ?? []) { const q = v.product ?? v; if (!q?.sku || bySku[q.sku]) continue;
      const own = (q.media_gallery ?? []).filter((m) => m?.url && !/Config_Image_7/.test(m.url));
      bySku[q.sku] = { ...p, ...q, media_gallery: own.length ? own : p.media_gallery, custom_attributesV2: q.custom_attributesV2 ?? p.custom_attributesV2, description: q.description ?? p.description, short_description: q.short_description ?? p.short_description }; }
  }
  return bySku;
}
const text = (h) => String(h ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&amp;/g, ' ').replace(/\s+/g, ' ').trim();
const attr = (p, code) => { const a = (p?.custom_attributesV2?.items ?? []).find((x) => x.code === code); return a ? (a.value ?? (a.selected_options ?? []).map((o) => o.label).join(', ')).trim() : ''; };
const mediaUrl = (u) => u && u.replace(/^https:\/\/hlstore\.gumlet\.io\//, 'https://www.homelanestore.com/').replace(/\?.*$/, '');

/** which prop kind a unit falls to: the kinds the props draw (chimney, oven, microwave, OTG, fridge, tambour) */
export function kindOf(a) {
  const r = String(a.role ?? ''), n = String(a.name ?? '');
  if (/^chimney/.test(r)) return 'chimney';
  if (/^otg/.test(r) || /oven toaster|\bOTG\b/i.test(n)) return 'otg';
  if (/^oven/.test(r) && !/free ?standing|place setting|\d+ place/i.test(n)) return 'oven';
  if (/^microwave/.test(r)) return 'microwave';
  if (/^fridge/.test(r)) return 'fridge';
  return null;
}
function units() {
  const C = catalogue(), pages = storePages(), out = [];
  for (const a of C.appliances) {
    const kind = kindOf(a); if (!kind) continue;
    const p = pages[String(a.code).replace(/^HLS-/, '')];
    out.push({ code: a.code, name: a.name, brand: a.brand ?? attr(p, 'brand') ?? '', kind, role: a.role, live: a.live !== false, w: a.w_mm, h: a.h_mm, d: a.d_mm,
      price: a.price, store: p ? { sku: p.sku, colour: attr(p, 'color'), size: attr(p, 'chimney_size'), dims: attr(p, 'dimensions'), mount: attr(p, 'mount_type'), material: attr(p, 'primary_material'),
        words: text(p.short_description?.html) + ' ' + text(p.description?.html), photo: mediaUrl((p.media_gallery ?? []).map((m) => m.url).find((u) => u && !/Config_Image_7/.test(u))) } : null });
  }
  // the tambour units: V2's Wall Tambour Units (Nucleus's WTMB family), drawn by SpaceCraft as the tambour prop
  for (const it of C.items) if (/^(DW-)?WTMB(-V1)?$/i.test(it.code ?? '')) out.push({ code: it.code, name: it.name, brand: /^DW-/i.test(it.code) ? 'Doowup' : 'HomeLane', kind: 'tambour', role: it.role, live: it.live !== false, w: it.w, h: it.h, d: it.d, price: it.est_mrp ?? it.price, sizes: it.sizes ? { w: [it.sizes.w?.min, it.sizes.w?.max, it.sizes.w?.step] } : null, store: null });
  return out;
}

/* ---------------- shape, finish and size: by rule ---------------- */
const BLACK = /\bblack\b|\bBK\b|\bBLK\b|\bEBK\b|\bBL\)|-B\)|-MBL\b|\bBL\b|anthracite|graphite black|dark grey glass/i;
/** a chimney's shape where its name or the store's words say it outright; null where they don't */
export function chimneyShapeByWords(u) {
  const t = `${u.name} ${u.store?.words ?? ''}`;
  if (/\bisland\b/i.test(u.name)) return 'island';
  if (/\bpyramid\b/i.test(t)) return 'pyramid';
  if (/\bcurv(ed|e)\b[^.]{0,30}glass|glass[^.]{0,20}\bcurv/i.test(t) || /\bcurv\b/i.test(u.name)) return 'curved';
  if (/\binclin|\bincl\b|\bslant|\bangular\b|\bvertical\b/i.test(t)) return 'inclined';
  if (/\bT[- ]?shape|\bbox\b/i.test(t)) return 'box';
  return null;
}
/** a chimney's width as its name or the store says (60, 75 or 90 cm; the store's box size is often its packing) */
export function chimneyWidth(u) {
  const m = `${u.name} ${u.store?.size ?? ''}`.match(/\b(60|75|76|90)\s*cm\b/i) || u.name.match(/\b(60|75|90)\b(?=\D*(?:wall|hood|chimney|ducted|ductless|bldc|m3|island))/i);
  const w = m ? 10 * +m[1] : u.w;
  return w >= 860 ? 900 : w >= 700 ? 750 : 600;
}
const r50 = (v) => Math.round(v / 50) * 50, r10 = (v) => Math.round(v / 10) * 10, r100 = (v) => Math.round(v / 100) * 100;
/** a standing unit's size the way up: its tallest side its height (V2 sends a few fridges with height and depth swapped) */
const upright = (u) => { const s = [u.w, u.h, u.d].map((v) => +v || 0); if (s[1] >= s[0] && s[1] >= s[2]) return { w: s[0], h: s[1], d: s[2] }; const h = Math.max(...s), o = s.filter((v, i) => i !== s.indexOf(h)); return { w: o[0], h, d: o[1] }; };
/** what model a unit is drawn by: the props3d kind, variant and size; null with a reason where no model fits yet */
export function modelFor(u, shapes = {}) {
  const sh = shapes[u.code], black = sh?.finish ? sh.finish === 'black' : BLACK.test(`${u.name} ${u.store?.colour ?? ''}`), white = /\bwhite\b/i.test(`${u.name} ${u.store?.colour ?? ''}`);
  if (u.kind === 'chimney') {
    const shape = chimneyShapeByWords(u) ?? sh?.shape ?? null;
    if (!shape) return { why: 'shape not read yet' };
    const style = { pyramid: 'pyramid', box: 'straight', inclined: 'inclined', curved: 'curved' }[shape];
    if (!style) return { why: `no ${shape} chimney model yet`, shape };
    const w = chimneyWidth(u);
    return { kind: 'chimney', variant: `${style}-${black ? 'black' : 'chrome'}`, size: { w }, shape, by: chimneyShapeByWords(u) ? 'name or store words' : 'store photo, read by Claude' };
  }
  if (u.kind === 'oven') return { kind: 'oven', variant: black ? 'black' : 'steel', size: { w: 600, h: u.h >= 400 && u.h <= 480 ? 455 : 595 }, shape: u.h >= 400 && u.h <= 480 ? 'compact built-in oven' : 'built-in oven' };
  if (u.kind === 'microwave') {
    const counter = u.role === 'microwaveConvection' || /countertop|free ?standing|solo|grill/i.test(u.name) && !/built.?in/i.test(u.name);
    const fin = black ? 'black' : white ? 'white' : 'steel';
    return counter ? { kind: 'microwave', variant: `counter-${fin}`, size: { w: r50(u.w), h: r50(u.h) }, depth: u.d, shape: 'counter microwave' }
      : { kind: 'microwave', variant: fin, size: { w: 600, h: u.h >= 420 && u.h <= 470 ? 455 : 388 }, shape: 'built-in microwave' };
  }
  if (u.kind === 'otg') return { kind: 'otg', variant: black ? 'black' : 'steel', size: { w: r50(u.w), h: r50(u.h) }, depth: u.d, shape: 'oven toaster grill' };
  if (u.kind === 'fridge') {
    const n = u.name;
    if (u.role === 'fridge1D' || /single door|\b1 door/i.test(n)) return { why: 'no single-door fridge model yet', shape: 'single door' };
    if (u.role === 'fridgeSxS' || /side.?by.?side|almirah/i.test(n)) return { why: 'no side-by-side fridge model yet', shape: 'side by side' };
    const four = /^fridge4D/.test(u.role) || /quad|french|four door|4 door|multi.?door/i.test(n);
    const s = upright(u);
    return { kind: 'fridge', variant: `${four ? 'four' : 'two'}-door-${black ? 'black' : 'grey'}`, size: { w: r50(s.w), h: r100(s.h) }, depth: s.d, shape: four ? 'four door' : 'two door, freezer on top' };
  }
  if (u.kind === 'tambour') return { kind: 'tambour', variant: 'black', size: { w: 600, h: 1240, d: r10(u.d || 330) }, shape: 'tambour unit', note: 'black by default (PD, 12 Dec 2026); its silver twin is the same unit' };
  return { why: 'no model for its kind' };
}
const keyOf = (m) => [m.kind, m.variant, ...['w', 'h', 'd'].filter((k) => m.size[k]).map((k) => m.size[k])].join('-');

/* ---------------- the photos and Claude's read of them ---------------- */
async function photos() {
  const U = rd(path.join(WORK, 'units.json')).units.filter((u) => u.store?.photo);   // every unit's, so a tag can be checked by eye; only chimneys' are read by Claude
  const dir = path.join(WORK, 'photos'); fs.mkdirSync(dir, { recursive: true });
  let got = 0, had = 0, bad = [];
  for (const u of U) {
    const f = path.join(dir, `${u.code}.jpg`);
    if (fs.existsSync(f)) { had++; continue; }
    try {
      const r = await fetch(u.store.photo, { headers: { 'user-agent': 'protos-props/1' }, signal: AbortSignal.timeout(30000) });
      if (!r.ok || !/^image\//.test(r.headers.get('content-type') ?? '')) { bad.push(`${u.code} ${r.status}`); continue; }
      const raw = path.join(dir, `${u.code}.raw`); fs.writeFileSync(raw, Buffer.from(await r.arrayBuffer()));
      execFileSync('sips', ['-s', 'format', 'jpeg', '-Z', '640', raw, '--out', f], { stdio: 'ignore' }); fs.rmSync(raw); got++;
    } catch (e) { bad.push(`${u.code} ${e.message}`); }
  }
  console.log(`photos (every unit with a store photo): ${got} fetched, ${had} already here, ${bad.length} not got`); if (bad.length) console.log(bad.slice(0, 10).join('\n'));
}

const SHAPES_F = path.join(WORK, 'shapes.json');
const PROMPT = `Each photo is a kitchen chimney (cooker hood) from HomeLane's store. For each, say its shape and its finish, from the photo alone.
Shapes:
- pyramid: a canopy whose sides slope in from a wide bottom to a narrow chimney column (a trapezoid seen from the front, a hipped hood)
- box: a straight box or T-shape: a flat, level-bottomed rectangular hood (thin or deep) under a straight column, no slope
- inclined: a flat panel (usually glass) leaning back from the wall at an angle, the hood a wedge seen from the side, no canopy
- curved: a curved glass canopy (a sheet of glass bent in a curve) under or round a column
- island: hangs from the ceiling, away from the wall
- other: anything else (undermount, built-in, telescopic, downdraft), or not a chimney
Finish: black (black body or black glass all over), steel (stainless or silver body, any glass), white, or other.
Answer only with JSON: [{"n": <photo number>, "shape": "...", "finish": "...", "sure": "yes"|"no", "note": "<under 12 words>"}]`;
async function shapes({ limit = 999, batch = 8 } = {}) {
  const { call, spent } = await import('../src/claude.mjs');
  const U = rd(path.join(WORK, 'units.json')).units.filter((u) => u.kind === 'chimney');
  const have = fs.existsSync(SHAPES_F) ? rd(SHAPES_F) : {};
  const todo = U.filter((u) => !have[u.code] && fs.existsSync(path.join(WORK, 'photos', `${u.code}.jpg`))).slice(0, limit);
  console.log(`shapes: ${todo.length} to read (${Object.keys(have).length} read before); V3 has spent $${spent().usd.toFixed(2)}`);
  for (let i = 0; i < todo.length; i += batch) {
    const part = todo.slice(i, i + batch), content = [];
    part.forEach((u, k) => { content.push({ type: 'text', text: `Photo ${k + 1}: ${u.name}` }); content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: fs.readFileSync(path.join(WORK, 'photos', `${u.code}.jpg`)).toString('base64') } }); });
    content.push({ type: 'text', text: PROMPT });
    const { msg, usage } = await call({ max_tokens: 4000, thinking: { type: 'adaptive' }, output_config: { effort: 'low' }, messages: [{ role: 'user', content }] }, { use: 'props-shapes' });
    const t = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    let rows = []; try { rows = JSON.parse(t.slice(t.indexOf('['), t.lastIndexOf(']') + 1)); } catch { console.log('unreadable answer', t.slice(0, 200)); continue; }
    for (const r of rows) { const u = part[r.n - 1]; if (u && ['pyramid', 'box', 'inclined', 'curved', 'island', 'other'].includes(r.shape)) have[u.code] = { shape: r.shape, finish: ['black', 'steel', 'white'].includes(r.finish) ? r.finish : 'other', sure: r.sure === 'yes', note: String(r.note ?? '').slice(0, 120), by: msg.model, at: new Date().toISOString().slice(0, 10) }; }
    wr(SHAPES_F, have);
    console.log(`  ${Math.min(i + batch, todo.length)}/${todo.length}  $${usage.cost.toFixed(3)}`);
  }
}

/* ---------------- the tags ---------------- */
function tag() {
  const U = rd(path.join(WORK, 'units.json')).units, S = fs.existsSync(SHAPES_F) ? rd(SHAPES_F) : {};
  const models = {}, untagged = [];
  for (const u of U) {
    const m = modelFor(u, S), unit = { code: u.code, name: u.name, brand: u.brand, live: u.live, size_mm: [u.w, u.d, u.h], shape: m.shape ?? null,
      shape_by: u.kind === 'chimney' ? (m.by ?? (S[u.code] ? 'store photo, read by Claude' : null)) : 'its name and role', sure: u.kind === 'chimney' && !chimneyShapeByWords(u) ? !!S[u.code]?.sure : true };
    if (!m.kind) { untagged.push({ ...unit, why: m.why }); continue; }
    const id = keyOf(m);
    const e = (models[id] ??= { id, kind: m.kind, variant: m.variant, size_mm: { ...m.size }, shape: m.shape, note: m.note, glb: `models/${id}.glb`, units: [], depths: [] });
    e.units.push(unit); if (m.depth) e.depths.push(+m.depth);
  }
  // a model grouped by its front takes its units' middle depth, to 10 mm
  for (const e of Object.values(models)) { if (e.depths.length) { const d = e.depths.sort((a, b) => a - b); e.size_mm.d = r10(d[Math.floor(d.length / 2)]); } delete e.depths; }
  const list = Object.values(models).sort((a, b) => a.kind.localeCompare(b.kind) || b.units.length - a.units.length);
  const out = { made: new Date().toISOString().slice(0, 10),
    about: 'Each model is one of SpaceCraft\'s photoreal props (js/props3d.js) at one size, tagged to the real units of the same kind, shape, finish and size. A tag is a rule\'s match, not a person\'s check; for now (PD, 12 Dec 2026).',
    rule: { chimney: 'same shape (pyramid, box or T, inclined glass, curved glass), black or steel, and width (60, 75 or 90 cm, from the name or the store\'s size); shape from the name or store words where they say it, else the store photo read by Claude',
      oven: 'built-in, black or steel, 60 cm wide at full (595) or compact (455) height', microwave: 'built-in (600 wide, 388 or 455 high) or on the counter (to 50 mm), by finish',
      otg: 'by finish, to 50 mm', fridge: 'two door (freezer on top) or four door, black or grey, to 50 mm', tambour: 'V2\'s Wall Tambour Units, black by default' },
    sources: { units: 'SKU Creator V2 through SpaceCraft\'s V2 export (data/v2/hl_catalogue.js)', words_and_photos: 'the HomeLane Store, as SKU Creator V2 staged it', models: 'SpaceCraft Alterego/prototype-3/js/props3d.js' },
    counts: { models: list.length, units_tagged: list.reduce((s, m) => s + m.units.length, 0), untagged: untagged.length },
    models: list, untagged };
  wr(path.join(OUT, 'tags.json'), out);
  console.log(`tags: ${out.counts.models} models, ${out.counts.units_tagged} units tagged, ${out.counts.untagged} not (${[...new Set(untagged.map((u) => u.why))].map((w) => `${untagged.filter((u) => u.why === w).length} ${w}`).join('; ')})`);
}

/* ---------------- the models: drawn by props3d in three.js r137, saved as GLB by r169's exporter ---------------- */
async function models({ only } = {}) {
  const T = rd(path.join(OUT, 'tags.json'));
  const { launch } = await import(path.join(PROTOS, 'tools/release/chrome.mjs'));
  const THREE169 = path.join(PROTOS, 'SKU Creator V2/node_modules/three');
  const page0 = `<!doctype html><meta charset="utf-8"><body><script src="/sc/js/lib/three.min.js"></script><script>window.SCProps3D_NO_STORE=1</script><script src="/sc/js/props3d.js"></script>`;
  const files = { '/': [page0, 'text/html'], '/x/three.module.js': [() => fs.readFileSync(path.join(THREE169, 'build/three.module.js'), 'utf8'), 'text/javascript'],
    '/x/GLTFExporter.js': [() => fs.readFileSync(path.join(THREE169, 'examples/jsm/exporters/GLTFExporter.js'), 'utf8').replace(/from 'three'/g, "from '/x/three.module.js'").replace(/from '\.\/\.\.\/utils\/TextureUtils\.js'/g, "from '/x/TextureUtils.js'"), 'text/javascript'],
    '/x/TextureUtils.js': [() => fs.readFileSync(path.join(THREE169, 'examples/jsm/utils/TextureUtils.js'), 'utf8').replace(/from 'three'/g, "from '/x/three.module.js'"), 'text/javascript'] };
  const srv = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (files[p]) { const [b, t] = files[p]; res.writeHead(200, { 'content-type': t }); return res.end(typeof b === 'function' ? b() : b); }
    if (p === '/sc/js/lib/three.min.js' || p === '/sc/js/props3d.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(fs.readFileSync(path.join(SC, p.slice(4)))); }
    res.writeHead(404); res.end();
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const page = await launch({ profile: path.join(WORK, 'chrome'), width: 800, height: 600 });
  try {
    await page.go(`http://127.0.0.1:${srv.address().port}/`);
    await page.until('window.SCProps3D && window.THREE');
    await page.eval(`(async()=>{ window.T2=await import('/x/three.module.js'); window.GX=(await import('/x/GLTFExporter.js')).GLTFExporter; return 1; })()`);
    fs.mkdirSync(path.join(OUT, 'models'), { recursive: true });
    for (const m of T.models) {
      if (only && !m.id.includes(only)) continue;
      const opts = { variant: m.variant, ...Object.fromEntries(Object.entries(m.size_mm).map(([k, v]) => [k, v])) };
      const b64 = await page.eval(`(async()=>{ const g=SCProps3D.make(${JSON.stringify(m.kind)}, ${JSON.stringify(opts)});
        // to metres, as glTF reads them; the contact shadow left out (the scene that shows it makes its own)
        g.traverse(o=>{ if(o.userData && o.userData.contactShadow) o.visible=false; }); const keep=[]; g.traverse(o=>{ if(o.visible===false) keep.push(o); }); keep.forEach(o=>o.parent && o.parent.remove(o));
        const root=new THREE.Group(); root.add(g); root.scale.setScalar(0.3048); root.updateMatrixWorld(true);
        const J=root.toJSON(); (J.textures||[]).forEach(t=>{ if(t.encoding===3001) t.colorSpace='srgb'; });
        const obj=await new T2.ObjectLoader().parseAsync(J);
        const buf=await new GX().parseAsync(obj, { binary:true, onlyVisible:true });
        let s=''; const u=new Uint8Array(buf); for(let i=0;i<u.length;i+=32768) s+=String.fromCharCode.apply(null, u.subarray(i, i+32768)); return btoa(s); })()`, { timeoutMs: 180000 });
      const f = path.join(OUT, m.glb); fs.writeFileSync(f, Buffer.from(b64, 'base64'));
      console.log(`  ${m.id}: ${(fs.statSync(f).size / 1024).toFixed(0)} KB, ${m.units.length} units`);
    }
    if (page.errors.length) console.log('page errors:', page.errors.slice(0, 5).join(' | '));
  } finally { await page.close(); srv.close(); }
}

const [cmd, ...rest] = process.argv.slice(2);
const flag = (k) => { const i = rest.indexOf(`--${k}`); return i >= 0 ? rest[i + 1] : undefined; };
if (cmd === 'units') { const u = units(); wr(path.join(WORK, 'units.json'), { made: new Date().toISOString(), units: u }); console.log(`units: ${u.length} (${Object.entries(u.reduce((s, x) => (s[x.kind] = (s[x.kind] ?? 0) + 1, s), {})).map(([k, v]) => `${v} ${k}`).join(', ')}); with a store page ${u.filter((x) => x.store).length}`); }
else if (cmd === 'photos') await photos();
else if (cmd === 'shapes') await shapes({ limit: +(flag('limit') ?? 999) });
else if (cmd === 'tag') tag();
else if (cmd === 'models') await models({ only: flag('only') });
else if (cmd) { console.log('node scripts/props.mjs units | photos | shapes [--limit n] | tag | models [--only id]'); process.exitCode = 1; }
