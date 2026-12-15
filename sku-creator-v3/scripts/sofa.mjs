// SKU Creator V3, loop L1: the sofa's passes against the store's photos, and its GLB (PD, 12 Dec 2026: "run multiple passes at
// it to make it as photoreal as possible, including the fabric detailing"). V3's page (web/sofa.html) runs in a headless
// Chrome on this Mac, served by V3's own server in this process on 127.0.0.1.
// Every command takes --model capria|martha|verdant|cassidy (the Capria by default): its renders go in renders/<model>/.
//   node scripts/sofa.mjs shots  [--pass n] [--views front,quarter]   each view rendered (.data/sofa/renders/<model>/pass-<n>/)
//   node scripts/sofa.mjs review [--pass n] [--views ...]             Claude compares each render with its store photo, on
//                                                                     V3's key and ledger (src/claude.mjs): what differs,
//                                                                     most visible first (.data/sofa/renders/pass-<n>/review.json)
//   node scripts/sofa.mjs colour [--pass n]                           the cover's colour, store photo against render
//   node scripts/sofa.mjs glb [--W 2440 --D 1060 --H 890 ...]        the sofa as a GLB (data/sofa/models/), for SpaceCraft
// The reviews are a model's reading, kept as notes for the next pass; a person judges the look.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROTOS = path.resolve(ROOT, '..');
const WORK = path.join(ROOT, '.data/sofa');
const args = process.argv.slice(2), cmd = args[0];
const flag = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const { MODELS } = await import('../src/rules/sofa.mjs');
const MODEL = flag('model', 'capria');
if (!MODELS[MODEL]) { console.log(`no model ${MODEL}: ${Object.keys(MODELS).join(', ')}`); process.exit(1); }

async function withPage(fn, { size = 1000 } = {}) {
  const { server } = await import('../src/server.mjs');
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { launch } = await import(path.join(PROTOS, 'tools/release/chrome.mjs'));
  const page = await launch({ profile: path.join(WORK, 'chrome'), width: size, height: size });
  try {
    await page.go(`http://127.0.0.1:${server.address().port}/sofa.html?bare=1&model=${MODEL}`);
    await page.until('window.SOFA && window.SOFA.ready', { timeoutMs: 120000 });
    await page.eval('window.SOFA.ready', { timeoutMs: 300000 });
    return await fn(page);
  } finally { if (page.errors.length) console.log('page errors:', page.errors.slice(0, 5).join(' | ')); await page.close(); server.close(); }
}
// the Capria's first eight passes stay where they were made (renders/pass-<n>); every later pass by model
const RENDERS = path.join(WORK, 'renders', MODEL);
const passDir = (n) => path.join(RENDERS, `pass-${n}`);
const lastPass = () => { const d = RENDERS; return fs.existsSync(d) ? Math.max(0, ...fs.readdirSync(d).map((f) => +(f.match(/^pass-(\d+)$/)?.[1] ?? 0))) : 0; };
// the views the page has for this model, and each one's store photo (web/sofa.js CAMS)
let VIEWS = null;
const viewNames = () => Object.keys(VIEWS);
async function loadViews(page) { VIEWS = await page.eval('Object.fromEntries(Object.entries(window.SOFA.VIEWS).map(([k, v]) => [k, v.photo]))'); return VIEWS; }
const VIEW_PHOTO_FILE = path.join(WORK, 'views.json');   // kept from the last page run, so review needs no browser
const photoOf = (model) => JSON.parse(fs.readFileSync(VIEW_PHOTO_FILE, 'utf8'))[model];

async function shots() {
  const n = +(flag('pass') ?? lastPass() + 1), dir = passDir(n);
  fs.mkdirSync(dir, { recursive: true });
  await withPage(async (page) => {
    await loadViews(page);
    const all = fs.existsSync(VIEW_PHOTO_FILE) ? JSON.parse(fs.readFileSync(VIEW_PHOTO_FILE, 'utf8')) : {}; all[MODEL] = VIEWS; fs.writeFileSync(VIEW_PHOTO_FILE, JSON.stringify(all, null, 1));
    const views = (flag('views') ?? viewNames().join(',')).split(',');
    for (const v of views) {
      await page.eval(`window.SOFA.view(${JSON.stringify(v)})`);
      await new Promise((r) => setTimeout(r, 400));
      await page.eval('window.SOFA.frame()');
      await page.shot(path.join(dir, `${v}.png`));
      console.log(`  pass ${n}: ${v}.png`);
    }
  });
  return n;
}

const PROMPT = (name) => `You are checking a real-time 3D model of a sofa against the store's photo of the real product (the ${name}, sold by HomeLane). Image 1 is the store photo; image 2 is our render from about the same side. The goal is a render a shopper would take for a photo of this sofa.

List what differs, most visible first, as concrete changes a 3D artist can make: shape and proportions (arms, cushions, back, base band, legs, gaps), how full and soft the cushions look (their puffiness, how the cover swells, creases and pulls at seams, tufts and channels), the throw cushions, the cover (colour, its texture's scale and contrast, sheen), the trims (wood, metal, leatherette, piping), the lighting and the shadows, the materials' realism. Say where on the sofa, and how much (in mm or percent where you can). Ignore the background, the photo's caption text, and differences in camera angle that are only framing.

Answer only with JSON: {"score": <0 to 10, how photoreal and how like the product the render is>, "changes": [{"what": "...", "where": "...", "how": "...", "priority": 1|2|3}]}`;

async function review() {
  const { call, spent } = await import('../src/claude.mjs');
  const VIEW_PHOTO = photoOf(MODEL), n = +(flag('pass') ?? lastPass()), dir = passDir(n), views = (flag('views') ?? Object.keys(VIEW_PHOTO).join(',')).split(',');
  const out = {};
  console.log(`review of pass ${n}; V3 has spent $${spent().usd.toFixed(2)} of its cap`);
  for (const v of views) {
    const shot = path.join(dir, `${v}.png`); if (!fs.existsSync(shot)) continue;
    const img = (f, t) => ({ type: 'image', source: { type: 'base64', media_type: t, data: fs.readFileSync(f).toString('base64') } });
    const { msg, usage } = await call({ max_tokens: 6000, thinking: { type: 'adaptive' }, output_config: { effort: 'medium' }, messages: [{ role: 'user', content: [
      { type: 'text', text: 'Image 1, the store photo:' }, img(path.join(WORK, 'photos', VIEW_PHOTO[v]), 'image/jpeg'),
      { type: 'text', text: `Image 2, our render (${v} view):` }, img(shot, 'image/png'), { type: 'text', text: PROMPT(MODELS[MODEL].name) }] }] }, { use: 'sofa-review' });
    const t = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    try { out[v] = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); } catch { out[v] = { raw: t }; }
    console.log(`  ${v}: score ${out[v].score ?? '?'}, ${out[v].changes?.length ?? 0} changes, $${usage.cost.toFixed(3)}`);
    for (const c of (out[v].changes ?? []).filter((c) => c.priority === 1)) console.log(`     - ${c.what} (${c.where}): ${c.how}`);
  }
  fs.writeFileSync(path.join(dir, 'review.json'), JSON.stringify(out, null, 1));
}

async function glb() {
  const c = Object.fromEntries(['seats', 'cushions', 'W', 'D', 'H', 'seatH', 'arm', 'seat', 'back', 'legs', 'legFinish', 'fabric', 'shade', 'accent', 'throws'].map((k) => [k, flag(k)]).filter(([, v]) => v != null).map(([k, v]) => [k, /^\d+$/.test(v) ? +v : v]));
  await withPage(async (page) => {
    const s = await page.eval(`window.SOFA.set(${JSON.stringify({ ...c, model: MODEL })}).then(s => ({ name: s.name, W: s.W, D: s.D, H: s.H, config: s.config }))`, { timeoutMs: 300000 });
    const b64 = await page.eval('window.SOFA.glb()', { timeoutMs: 300000 });
    const k = s.config, id = `sofa${k.seats}-${k.model}-${k.arm}-${k.back}-${k.fabric}-${k.shade}-${s.W}x${s.D}x${s.H}`;
    const f = path.join(ROOT, 'data/sofa/models', `${id}.glb`); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(b64, 'base64'));
    console.log(`${s.name}: ${path.relative(ROOT, f)}, ${(fs.statSync(f).size / 1024 / 1024).toFixed(1)} MB`);
  });
}

// the cloth's colour, store photo against render: the median of the pixels that are neither the white ground, the shadow,
// nor dark (legs, leatherette), in sRGB. A number to steer the light and the shade by, not a judgement of the look
async function colour() {
  const DARK = +flag('dark', MODEL === 'capria' ? 110 : 45), GREY = +flag('grey', MODEL === 'capria' ? 10 : 3);   // a grey cover (the Cassidy's) needs the grey kept   // the Capria's leatherette and legs left out; darker covers kept
  const VIEW_PHOTO = photoOf(MODEL), n = +(flag('pass') ?? lastPass()), views = (flag('views') ?? Object.keys(VIEW_PHOTO).filter((k) => fs.existsSync(path.join(passDir(n), `${k}.png`))).join(',')).split(',');
  await withPage(async (page) => {
    for (const v of views) {
      const fs2 = (f) => `'data:image/${f.endsWith('png') ? 'png' : 'jpeg'};base64,${fs.readFileSync(f).toString('base64')}'`;
      const [a, b] = await Promise.all([path.join(WORK, 'photos', VIEW_PHOTO[v]), path.join(passDir(n), `${v}.png`)].map((f) => page.eval(`new Promise(ok => { const im = new Image(); im.onload = () => {
        const c = document.createElement('canvas'); c.width = 300; c.height = 300; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 300, 300);
        const d = g.getImageData(0, 0, 300, 300).data, px = [];
        for (let i = 0; i < d.length; i += 4) { const r = d[i], gg = d[i + 1], b = d[i + 2], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b); if (mx > 235 && mx - mn < 14) continue; if (mx < ${DARK}) continue; if (mx - mn < ${GREY} || mx > 225) continue; px.push([r, gg, b]); }
        const med = (k) => px.map((p) => p[k]).sort((x, y) => x - y)[px.length >> 1] ?? 0;
        ok({ n: px.length, rgb: [med(0), med(1), med(2)] }); }; im.src = ${fs2(f)}; })`)));
      const hx = (c) => '#' + c.map((x) => x.toString(16).padStart(2, '0')).join('');
      console.log(`  ${v}: store ${hx(a.rgb)} (${a.n} px)  render ${hx(b.rgb)} (${b.n} px)  render/store ${b.rgb.map((x, k) => (x / a.rgb[k]).toFixed(2)).join(' ')}`);
    }
  });
}

if (cmd === 'colour') await colour();
else if (cmd === 'shots') await shots();
else if (cmd === 'review') await review();
else if (cmd === 'glb') await glb();
else { console.log('node scripts/sofa.mjs shots [--pass n] [--views a,b] | review [--pass n] | glb [--W ...]'); process.exitCode = 1; }
