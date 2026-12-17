// A few of the HomeLane Store's SKUs in 3D, each category's, to look at beside the store's photo (PD, 7 Nov 2026: "just do a
// few elements of all the categories first so that we can see, track, get feedback, and build it out"). Each SKU is drawn
// by the generator for what it is (a sofa by the store sofa, a chimney by the store kitchen appliance, a wallpaper as a
// swatch, a curtain as a curtain), set from what the store says of it (seats, chair or table type, pattern, colour) at the
// store's size where it gives one; a kind with no generator yet is a box at its size. Nothing goes into V2: each model and
// its front drawing are written to .data/hlstore/looks/ with a page that shows them beside the photo.
//   npm run hlstore:looks                 three SKUs a category (--n 5 for more; --only decor.wall-cladding,services.painting)
//   then serve .data/hlstore/looks on 127.0.0.1 (npm run hlstore:looks -- --serve 5233)
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildGeometry, elevationSvg, getGenerator, type ParamValue, type Part } from '@v2/geometry';
import { irToGlb } from '../../packages/server/src/glb.ts';
import type { Sku } from './build.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BUILD = path.join(ROOT, '.data/hlstore/catalogue/build'), OUT = path.join(ROOT, '.data/hlstore/looks');
const opt = (a: string) => { const i = process.argv.indexOf(a); return i >= 0 ? process.argv[i + 1] : null; };
const N = Number(opt('--n') ?? 3), ONLY = opt('--only')?.split(',');

// the store's colour words as a colour to draw with (the store gives no hex)
const HEX: [RegExp, string][] = [[/black|charcoal|ebony/, '#26272b'], [/white|ivory/, '#eeece6'], [/cream|off ?white|beige|sand|natural/, '#d9c9aa'], [/grey|gray|silver|ash/, '#8a8d91'],
  [/brown|walnut|teak|wenge|cappuccino|coffee/, '#6b4a2f'], [/oak|honey|maple|light wood/, '#b98f5e'], [/blue|navy|indigo|teal|aqua/, '#3b5b8c'], [/green|olive|sage/, '#55784f'],
  [/red|maroon|wine|brick|rust/, '#93332f'], [/yellow|mustard|gold/, '#c9a24c'], [/pink|peach|blush/, '#d79aa3'], [/orange|tan/, '#cf7f3d'], [/purple|lilac|lavender/, '#6d4e86'], [/steel|chrome|stainless/, '#b9bdc2']];
const hexOf = (s: Sku, fallback: string) => { const c = `${s.options.color ?? ''} ${s.attrs.color ?? ''} ${s.attrs.color_theme ?? ''} ${s.attrs.shade ?? ''}`.toLowerCase(); return HEX.find(([re]) => re.test(c))?.[1] ?? fallback; };
// a panel's size, width x thickness x height in mm, as the store writes it (120mm x 15mm x 2440mm, 121*12*2400)
const readSizeOf = (x?: string) => { const m = /(\d+(?:\.\d+)?)\s*(?:mm)?\s*[x*X]\s*(\d+(?:\.\d+)?)\s*(?:mm)?\s*[x*X]\s*(\d+(?:\.\d+)?)/.exec(x ?? ''); return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null; };
const num = (x?: string) => { const m = /(\d+)/.exec(x ?? ''); return m ? Number(m[1]) : null; };
const has = (s: Sku, re: RegExp, ...keys: string[]) => re.test(`${s.name} ${keys.map((k) => s.attrs[k] ?? s.options[k] ?? '').join(' ')}`.toLowerCase());

/** The generator for what a SKU is, and its settings from what the store says, or a box at its size. */
export function lookOf(s: Sku): { key: string; params: Record<string, ParamValue>; why: string } | null {
  const [room, kind] = s.category.split('.');
  const t = `${s.name} ${s.group.replace(/^spacecraft\//, '')}`.toLowerCase();
  // HDS first (PD, 7 Nov 2026): wall cladding, paint, then false ceiling; a part, a labour line or a trim is data only
  if (kind === 'wall-cladding' || (kind === 'ceiling-wall-panels' && /panel/.test(t) && !/accessor|trim|profile|corner|installation/.test(t))) {
    const dims = readSizeOf(s.attrs.panel_dimension), w = dims ? dims[0] : 120, h = dims ? Math.max(dims[0], dims[2]) : 2440;
    const profile = /flut/.test(t) ? 'fluted' : /rib|slat|louver|linear|plank|charcoal|pvc/.test(t) ? 'ribbed' : /trim/.test(t) ? 'trims' : 'beaded';
    return { key: 'wall.profiled@1', params: { profile, width_mm: 1200, height_mm: Math.min(3000, Math.max(600, h)), pitch_mm: Math.min(600, Math.max(20, w)) }, why: `a wall of ${profile} panels, each ${w} mm wide` };
  }
  if (kind === 'painting') {
    if (/furniture|polish|wood|metal|waterproof|water-proof|surface-preparation|putty only/.test(t)) return null;
    const textured = /texture|royale play|sandstorm|stucco|metallic|rough/.test(t);
    return { key: 'surface.swatch@1', params: { application: 'wall', pattern: textured ? 'texture' : 'plain', area_sqft: 100, ground: /exterior/.test(t) ? '#d9cfbf' : '#ece6db' }, why: `${textured ? 'a textured' : 'a painted'} wall` };
  }
  if (kind === 'false-ceiling') {
    if (/channel|labour|support|angle|screw|board only|material|rawl|groove/.test(t) && !/ceiling -|ceiling:/.test(t)) return null;
    const layout = /\bround|circular|\bcove/.test(t) ? 'round' : /\bisland|\brafters?\b/.test(t) ? 'island' : /step|two[- ]level|double/.test(t) ? 'stepped' : /vertical|peripher|bulkhead|border/.test(t) ? 'peripheral' : 'full';
    return { key: 'ceiling.falseCeiling@1', params: { layout, room_w_mm: /washroom|bath/.test(t) ? 2400 : 3600, room_d_mm: /washroom|bath/.test(t) ? 2000 : 3000, cove: !/without light|no light/.test(t) }, why: `a ${layout} false ceiling` };
  }
  if (room === 'services' || room === 'custom' || room === 'uncategorised') return null;
  if (kind === 'sofas' || kind === 'recliners') {
    const seats = Math.min(6, Math.max(1, num(s.attrs.seating_capacity ?? s.options.seating_capacity) ?? 3));
    const design = kind === 'recliners' || has(s, /recliner/) ? 'recliner' : has(s, /l[- ]?shape|lounger|chaise|sectional|corner/) ? 'modular' : has(s, /curved|round/) ? 'curved' : has(s, /tailored|tuxedo|chesterfield/) ? 'tailored' : 'plush';
    const fabric_kind = has(s, /leather/, 'upholstery_material', 'primary_material') ? 'leather' : has(s, /velvet/, 'upholstery_material') ? 'velvet' : has(s, /boucle/, 'upholstery_material') ? 'boucle' : has(s, /linen/, 'upholstery_material') ? 'linen' : 'chenille';
    return { key: 'furniture.storeSofa@1', params: { design, seats, fabric_kind, fabric: hexOf(s, '#c9bfb1') }, why: `a ${seats}-seat ${design} sofa in ${fabric_kind}` };
  }
  if (kind === 'chairs') {
    const t = `${s.attrs.chair_type ?? ''} ${s.name}`.toLowerCase();
    const design = /office|ergonomic|mesh/.test(t) ? 'office_mesh' : /gaming/.test(t) ? 'gaming' : /executive|high back/.test(t) ? 'executive' : /dining/.test(t) ? 'dining_cutout' : /rocking|rocker/.test(t) ? 'rocker' : /lounge|accent|arm/.test(t) ? 'lounge_frame' : /pouf|ottoman|stool|pod/.test(t) ? 'pod' : 'barrel_shell';
    return { key: 'furniture.storeChair@1', params: { design, fabric: hexOf(s, '#40536e') }, why: `a ${design.replace('_', ' ')} chair` };
  }
  if (/tables$|^study$|^consoles$/.test(kind)) {
    const t = `${s.attrs.table_type ?? ''} ${s.name} ${s.attrs.primary_material ?? ''}`.toLowerCase();
    const design = /nest/.test(t) ? 'nesting_frustum' : /marble/.test(t) ? 'marble_gold_frame' : /round|pebble/.test(t) ? 'pebble_dish' : /study|console|computer|writing/.test(t) ? 'c_frame' : /dining/.test(t) ? 'splayed_legs' : /shelf|storage/.test(t) ? 'wood_shelf' : 'slab_blocks';
    const top_kind = /marble/.test(t) ? 'marble' : /glass/.test(t) ? 'glass' : /stone|granite/.test(t) ? 'stone' : 'wood';
    return { key: 'furniture.storeTable@1', params: { design, top_kind, top: hexOf(s, '#5a3c2c') }, why: `a ${design.replace(/_/g, ' ')} table, ${top_kind} top` };
  }
  if (kind === 'mandirs') return { key: 'furniture.storeMandir@1', params: { design: has(s, /tall|shelves/) ? 'temple_tall_shelves' : has(s, /drawer/) ? 'temple_drawer' : 'temple_cabinet', body: hexOf(s, '#f4f2ee') }, why: 'a mandir' };
  if (kind === 'storage') {
    const t = `${s.attrs.storage_unit_type ?? ''} ${s.attrs.furniture_type ?? ''} ${s.name}`.toLowerCase();
    const style = /shoe/.test(t) ? 'shoe_rack' : /tv/.test(t) ? 'tv_unit' : /sideboard|buffet/.test(t) ? 'sideboard' : /console/.test(t) ? 'console' : /book|shelf/.test(t) ? 'bookshelf' : /drawer|chest/.test(t) ? 'drawers' : 'cabinet';
    return { key: 'proxy.storage@1', params: { style, drawers: num(s.attrs.number_of_drawers) ?? 0, shelves: num(s.attrs.number_of_shelves) ?? 0 }, why: `storage drawn as a ${style.replace('_', ' ')}` };
  }
  if (kind === 'lighting' || /light/.test(kind)) {
    const t = `${s.attrs.lights_type ?? ''} ${s.attrs.mount_type ?? ''} ${s.name}`.toLowerCase();
    const design = /track/.test(t) ? 'track_laser' : /wall/.test(t) ? (/tulip|twin|two/.test(t) ? 'wall_two_tulip' : 'wall_globe_rod') : /surface/.test(t) ? 'surface_round' : 'panel_round';
    return { key: 'light.store@1', params: { design }, why: `a ${design.replace(/_/g, ' ')} light` };
  }
  if (kind === 'chimneys' || kind === 'hobs') {
    const t = `${s.attrs.hob_type ?? ''} ${s.attrs.mount_type ?? ''} ${s.name}`.toLowerCase();
    const design = kind === 'hobs' ? (/induction/.test(t) ? 'hob_induction_domino' : /built/.test(t) ? 'hob_built_in' : 'hob_cooktop') : /island/.test(t) ? 'chimney_island' : /curved/.test(t) ? 'chimney_curved_glass' : /vertical|angled|tilt/.test(t) ? 'chimney_vertical_glass' : /pyramid|t[- ]?shape/.test(t) ? 'chimney_pyramid' : 'chimney_t_box';
    const burners = Math.min(4, Math.max(1, num(s.attrs.burner_count) ?? 4));
    return { key: 'appliance.storeKitchen@1', params: { design, burners: String(burners) }, why: `a ${design.replace(/_/g, ' ')}` };
  }
  if (kind === 'geysers' || kind === 'water-purifiers' || kind === 'televisions') {
    const design = kind === 'televisions' ? 'tv_panel' : kind === 'geysers' ? (has(s, /instant/) ? 'geyser_instant' : has(s, /horizontal/) ? 'geyser_horizontal' : 'geyser_vertical') : has(s, /hot/) ? 'purifier_hot' : 'purifier_window';
    return { key: 'appliance.storeHome@1', params: { design }, why: `a ${design.replace(/_/g, ' ')}` };
  }
  if (kind === 'wallpapers' || kind === 'rugs' || kind === 'wraps' || kind === 'flooring') {
    const p = `${s.attrs.pattern ?? ''} ${s.options.paper_type ?? ''} ${s.name}`.toLowerCase();
    const pattern = /kid|toddle|tiny/.test(p) ? 'kids' : /tropical|leaf|palm/.test(p) ? 'tropical' : /floral|botanical|flower/.test(p) ? 'floral' : /stripe/.test(p) ? 'stripe' : /chevron|geometric/.test(p) ? 'chevron' : /damask|motif|abstract|ikat/.test(p) ? 'motif' : /texture|plain|solid/.test(p) ? 'texture' : 'motif';
    return { key: 'surface.swatch@1', params: { application: kind === 'rugs' || kind === 'flooring' ? 'floor' : 'wall', pattern, accent: hexOf(s, '#8a7a66') }, why: `a ${pattern} ${kind === 'rugs' ? 'rug' : kind === 'flooring' ? 'floor' : 'wall'} swatch` };
  }
  if (kind === 'curtains-blinds') {
    const t = `${s.attrs.fabric_type ?? ''} ${s.options.lining ?? ''} ${s.name}`.toLowerCase();
    const style = /roman/.test(t) ? 'roman' : /roller|blind/.test(t) ? 'roller' : /eyelet/.test(t) ? 'eyelet' : 'pleated';
    return { key: 'furnishing.curtain@1', params: { style, fabric: /sheer/.test(t) ? 'sheer' : /blackout|opaque/.test(t) ? 'blackout' : 'regular', fabric_color: hexOf(s, '#8a6f55') }, why: `a ${style} curtain` };
  }
  if (kind === 'wall-cladding') return { key: 'wall.profiled@1', params: { profile: has(s, /flut/) ? 'fluted' : has(s, /rib|slat|louver/) ? 'ribbed' : 'beaded' }, why: 'wall panelling' };
  return s.size ? { key: 'proxy.box@1', params: {}, why: `no generator for ${kind} yet: a box at its size` } : null;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const port = opt('--serve');
  if (port) {
    if (!fs.existsSync(path.join(OUT, 'index.html'))) throw new Error('nothing drawn yet: npm run hlstore:looks');
    spawn('python3', ['-m', 'http.server', port, '--bind', '127.0.0.1'], { cwd: OUT, stdio: 'inherit' });
  } else {
    const skus = JSON.parse(fs.readFileSync(path.join(BUILD, 'skus.json'), 'utf8')) as Sku[];
    // a few a category: from different families, those with a size and a picture first
    const byCat = new Map<string, Sku[]>();
    for (const s of skus) if ((!ONLY || ONLY.includes(s.category)) && lookOf(s)) byCat.set(s.category, [...(byCat.get(s.category) ?? []), s]);
    fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(path.join(OUT, 'm'), { recursive: true });
    for (const f of ['build/three.module.js', 'examples/jsm/loaders/GLTFLoader.js', 'examples/jsm/controls/OrbitControls.js', 'examples/jsm/utils/BufferGeometryUtils.js']) {
      const src = path.join(ROOT, 'node_modules/three', f); if (fs.existsSync(src)) { fs.mkdirSync(path.dirname(path.join(OUT, 'three', f)), { recursive: true }); fs.copyFileSync(src, path.join(OUT, 'three', f)); }
    }
    const cards: string[] = [], tally: Record<string, number> = {};
    for (const [cat, xs] of [...byCat].sort((a, b) => a[0].localeCompare(b[0]))) {
      const fams = new Set<string>(), groups = new Map<string, number>(), pick: Sku[] = [];
      const ranked = [...xs].sort((a, b) => Number(!!b.size) - Number(!!a.size) || Number(!!b.image) - Number(!!a.image));
      for (let round = 0; pick.length < N && round < N; round++) for (const s of ranked) {
        if (pick.length >= N) break;
        if (fams.has(s.family) || (groups.get(s.group) ?? 0) > round) continue;
        fams.add(s.family); groups.set(s.group, (groups.get(s.group) ?? 0) + 1); pick.push(s);
      }
      for (const s of pick) {
        const look = lookOf(s)!, g = getGenerator(look.key);
        if (!g) continue;
        const ir = buildGeometry({ generator_key: look.key, width_mm: s.size?.w ?? null, depth_mm: s.size?.d ?? null, height_mm: s.size?.h ?? null, parameters: [], geometry: {} }, look.params);
        if (!ir) continue;
        const colorFor = (p: Part) => (p.slot ? hexOf(s, p.slot === 'ceiling' ? '#f4f1ea' : '#d8d2c8') : p.color ?? '#c8ccd1'), file = s.code.toLowerCase();
        fs.writeFileSync(path.join(OUT, 'm', `${file}.glb`), await irToGlb(ir, colorFor, s.code, { originAtBottom: true }));
        fs.writeFileSync(path.join(OUT, 'm', `${file}.svg`), elevationSvg(ir, { colorFor, showDims: true }));
        tally[look.key] = (tally[look.key] ?? 0) + 1;
        const esc = (x: string) => x.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
        cards.push(`<article data-cat="${cat}"><header><b>${esc(cat)}</b> <code>${esc(s.code)}</code></header><div class="row"><img src="${esc(s.image ?? '')}" alt="the store's photo" loading="lazy"><div class="m" data-glb="m/${file}.glb"></div><img class="svg" src="m/${file}.svg" alt="front"></div><p>${esc(s.name)}</p><p class="s">${esc(look.why)} · ${esc(look.key)}${s.size ? ` · ${s.size.w} x ${s.size.d} x ${s.size.h} mm` : ' · the generator\'s own size (the store gives none)'}${s.price ? ` · ₹${s.price.toLocaleString('en-IN')}` : ''}</p></article>`);
      }
    }
    fs.writeFileSync(path.join(OUT, 'index.html'), `<!doctype html><meta charset="utf-8"><title>HomeLane Store in 3D: samples</title>
<style>body{font:14px system-ui;margin:16px;background:#f6f5f2;color:#1d1d1f}h1{font-size:20px}article{background:#fff;border-radius:8px;padding:10px;margin:10px 0}.row{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.row>*{width:100%;aspect-ratio:4/3;object-fit:contain;background:#fafafa;border-radius:6px}p{margin:6px 0}.s{color:#666;font-size:12px}code{color:#666}</style>
<h1>The HomeLane Store in 3D: ${cards.length} samples in ${byCat.size} categories</h1><p class="s">Left the store's photo, middle V2's model (drag to turn), right its front drawing. ${Object.entries(tally).map(([k, n]) => `${k} ${n}`).join(', ')}.</p>
${cards.join('\n')}
<script type="importmap">{"imports":{"three":"./three/build/three.module.js","three/addons/":"./three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three'; import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'; import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); show(e.target); } }));
document.querySelectorAll('.m').forEach((el) => io.observe(el));
function show(el) {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true }); r.setSize(el.clientWidth, el.clientHeight); el.appendChild(r.domElement);
  const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8478, 2.2)); const d = new THREE.DirectionalLight(0xffffff, 1.6); d.position.set(2, 3, 2); scene.add(d);
  const cam = new THREE.PerspectiveCamera(35, el.clientWidth / el.clientHeight, 0.01, 100); const ctl = new OrbitControls(cam, r.domElement);
  new GLTFLoader().load(el.dataset.glb, (g) => { scene.add(g.scene); const b = new THREE.Box3().setFromObject(g.scene), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), k = Math.max(s.x, s.y, s.z);
    cam.position.set(c.x + k * 1.2, c.y + k * 0.8, c.z + k * 1.6); ctl.target.copy(c); ctl.update(); r.render(scene, cam); });
  ctl.addEventListener('change', () => r.render(scene, cam));
}
</script>`);
    console.log(`${cards.length} samples in ${byCat.size} categories: ${Object.entries(tally).map(([k, n]) => `${k} ${n}`).join(', ')}`);
  }
}
