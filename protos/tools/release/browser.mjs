// The release gate's browser run: where only the screens prove the seam (PD, 21 Oct 2026: bugs found only by clicking
// through a home, like a sofa missing in 3D). In headless Chrome (tools/release/chrome.mjs), on its own throwaway world:
//   1. a new test home starts as the website starts it (Ben-T-3020000001, nameless), on a throwaway sandbox serving
//      the sandbox pages the gate just built
//   2. SpaceCraft v3, served from a throwaway library (serve-spacecraft.py, SC_LIBRARY_ROOT) with ?ledger= that sandbox,
//      opens it by its ID (the Start box's SCHomes.openById, through js/journey.js), designs it (Design reveal), and the
//      design check (tools/release/design-check.js) reads the canvas as the headless one does
//   3. the 3D view: every piece and unit on the plan is drawn in the 3D scene, with its model loaded
//   4. Lock quote, then Send to Homebook: the design, quote, quote used, BOM, the 2D plan and the 3D views
//   5. the customer app (/customer on that sandbox) shows the version SpaceCraft sent, at SpaceCraft's price, with its views
// Screenshots go to tools/.release/shots/. Nothing reaches the shared sandbox, SpaceCraft's libraries or Claude.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { P, freePort, start, stop, waitFor } from '../lib.mjs'
import { hasChrome, launch } from './chrome.mjs'
import { http, makeWorld } from './world.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const inr = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`
const noDigits = (s) => String(s).replace(/₹[\d,]+|\d+(\.\d+)?/g, '#')

export async function browserCheck(ctx) {
  if (!hasChrome()) return { ok: true, detail: 'Google Chrome is not installed: the browser run was not made', items: [{ level: 'warn', key: 'browser|no chrome', text: 'no Chrome in /Applications' }] }
  const shots = P('tools/.release/shots', new Date().toISOString().replace(/[:.]/g, '-'))
  const steps = [], items = []
  const step = (name, ok, detail) => { steps.push({ name, ok, detail }); ctx.log(`${ok ? 'ok ' : 'BAD'} ${name}: ${detail}`); if (!ok) items.push({ level: 'fail', key: `browser|${name}|${noDigits(detail)}`, text: `${name}: ${detail}` }) }
  // its own world, so the hand-off check's sends never mix with the home this run designs
  const world = await makeWorld({ pagesDir: ctx.pagesDir, log: (m) => ctx.log(m) })
  let page = null
  try {
    const sb = await world.startSandbox(), sc = await world.startSpaceCraft({ appRoot: ctx.scripts })
    const lead = await http('POST', `${sb}/api/homes`, { source: 'website', phone: '9990001301', whatsapp: false, page: '/release-browser', brief: { config: '2 BHK', signals: {} } })
    const id = lead.json && lead.json.id
    step('a new home from the website', !!id, id || lead.text.slice(0, 160))
    if (!id) return { ok: true, detail: 'no home to design', items }

    page = await launch({ profile: path.join(ctx.tmp, 'chrome-profile') })
    await page.go(`${sc}/editor.html?ledger=${encodeURIComponent(sb)}`)
    const ready = await page.until(`!!(window.SCJourney && window.SCHomes && typeof layer !== 'undefined' && window.HL_CATALOGUE)`, { timeoutMs: 90000 })
    if (ready) await page.eval('Promise.resolve(window.HL_READY).then(() => true)')
    step('SpaceCraft v3 opens on the throwaway sandbox', !!ready, ready ? `${sc}/editor.html` : `it did not load: ${page.errors.slice(0, 3).join(' | ')}`)
    if (!ready) return { ok: true, detail: 'SpaceCraft did not load', items }

    const opened = await page.eval(`SCJourney.open({ id: ${JSON.stringify(id)} })`)
    if (opened.needs === 'trace') { await page.eval('SCJourney.trace()'); }
    await page.eval('SCJourney.confirmPlan()').catch(() => null)
    const rev = await page.eval('SCJourney.reveal()', { timeoutMs: 180000 })
    step('Design reveal on its plan', rev.units > 0, `${rev.units} units, ${rev.rooms} rooms on ${rev.plan}, ${inr(rev.payable || 0)}`)
    await page.shot(path.join(shots, '1-design.png'))

    // the design check, in the page
    await page.eval(readFileSync(path.join(HERE, 'design-check.js'), 'utf8'))
    const chk = await page.eval('SC_RELEASE_CHECK()')
    // known by rule, room and count, as the headless design check knows them
    const nth = {}, nkey = (pre, p) => { const g = `${p.rule}|${p.room || ''}`; nth[g] = (nth[g] || 0) + 1; return `${pre}|design|${g}|#${nth[g]}` }
    for (const p of chk.problems.filter((x) => x.level !== 'warn')) items.push({ level: 'fail', key: nkey('browser', p), text: `the design in the browser: ${p.rule}${p.room ? ` (${p.room})` : ''}: ${p.what}` })
    for (const p of chk.problems.filter((x) => x.level === 'warn')) items.push({ level: 'warn', key: `browser|design|${p.rule}|${noDigits(p.what)}`, text: `the design in the browser: ${p.rule}: ${p.what}` })
    steps.push({ name: 'the design check in the browser', ok: true, detail: `${chk.problems.length} finding(s)` })

    // the 3D view: every piece and unit drawn, its model loaded
    await page.eval(`(typeof setView === 'function' ? setView('3d') : enter3D(), true)`)
    const drawn = `(() => { const nodes = layer.find('.sku').concat(layer.find('.modular')), seen = new Set();
      if (typeof v3_scene !== 'undefined' && v3_scene) v3_scene.traverse(o => { if (o.userData && o.userData.node) seen.add(o.userData.node) });
      const pieces = layer.find('.sku'), noModel = pieces.filter(n => !(SKUS[n.getAttr('skuId')] || {}).proto).map(n => (SKUS[n.getAttr('skuId')] || {}).name || n.getAttr('skuId')).concat(window.HL_UNITS ? HL_UNITS.pending() : []);
      return { total: nodes.length, missing: nodes.filter(n => !seen.has(n)).map(n => n.getAttr('skuId') ? ((SKUS[n.getAttr('skuId')] || {}).name || n.getAttr('skuId')) : (((MODULES[n.getAttr('modType')] || {}).hl || {}).code || n.getAttr('modType'))), noModel } })()`
    let d3 = await page.until(`(() => { const r = ${drawn}; return r.total && !r.missing.length && !r.noModel.length ? r : null })()`, { timeoutMs: 60000 })
    if (!d3) d3 = await page.eval(drawn)
    await page.shot(path.join(shots, '2-3d.png'))
    step('the 3D view draws every piece and unit', !d3.missing.length && !d3.noModel.length, d3.missing.length || d3.noModel.length ? `${[...new Set([...d3.missing, ...d3.noModel])].slice(0, 6).join(', ')} not drawn in 3D (${d3.missing.length} missing from the scene, ${d3.noModel.length} with no model loaded)` : `${d3.total} drawn`)
    // the joinery, as the walkthrough shows it (PD, 4 Nov 2026; design case 6 in prototype-3/docs/22_design_cases.md): a
    // filler or a loft's closure with its face on the face of the unit it closes beside; a run's two colours at one height
    // on its doors and fillers; and every room corner where a wall stands closed, never a slot open to the next room
    const joins = await page.eval(`(() => { const out = { faces:[], split:[], corners:[], checked:{ faces:0, runs:0, corners:0 } }, mm = v => Math.round(v * 304.8);
      const SIDE = { 0:'T', 180:'B', 270:'L', 90:'R' }, sideOf = n => SIDE[((Math.round(n.rotation()) % 360) + 360) % 360], groups = new Map();
      v3_scene.traverse(o => { if (o.userData && o.userData.node && o.userData.node.hasName && o.userData.node.hasName('modular')) groups.set(o.userData.node, o) });
      const face = (g, s) => { let f = null; const b = new THREE.Box3(); g.updateMatrixWorld(true); g.traverse(o => { if (!o.isMesh || !o.material || o.material.transparent || o.material.metalness > 0.5) return; b.setFromObject(o);
        const v = s === 'T' ? b.max.z : s === 'B' ? -b.min.z : s === 'L' ? b.max.x : -b.min.x; if (f == null || v > f) f = v }); return f };
      const faceOnly = d => !!d && (d.d2 === 'hlfill' || !!d.closureOf || /^loftSide|^loftBase|^loftTopFiller/.test((d.hl || {}).role || ''));
      const units = [...groups.keys()], along = (n, s) => (s === 'T' || s === 'B') ? n.x() : n.y(), half = n => (n.getAttr('wft') || 0) * FT / 2;
      units.forEach(n => { const d = MODULES[n.getAttr('modType')]; if (!faceOnly(d)) return; const s = sideOf(n), r = roomOf(n); if (!s || !r) return;
        const lvl = m => { const e = MODULES[m.getAttr('modType')] || {}, y = e.mountFt || e.baseFt || 0; return [y, y + (m.getAttr('hft') || e.heightFt || 0)] }, [a0, a1] = lvl(n);
        const gap = m => Math.max(0, Math.abs(along(m, s) - along(n, s)) - half(m) - half(n)) / FT;
        const refs = units.filter(m => m !== n && roomOf(m) === r && sideOf(m) === s && !faceOnly(MODULES[m.getAttr('modType')]) && (MODULES[m.getAttr('modType')] || {}).d2 === 'hl' && !/orner/.test(((MODULES[m.getAttr('modType')] || {}).hl || {}).role || '')
          && (d.closureOf ? m.getAttr('modType') === d.closureOf : (gap(m) < 0.25 && Math.min(lvl(m)[1], a1) - Math.max(lvl(m)[0], a0) > 0.2))).sort((p, q) => gap(p) - gap(q));
        if (!refs.length) return; out.checked.faces++;
        const off = face(groups.get(n), s) - face(groups.get(refs[0]), s);
        if (Math.abs(off) > 3 / 304.8) out.faces.push(((d.hl || {}).code || n.getAttr('modType')) + ' in ' + r.getAttr('roomLabel') + ' ' + mm(off) + ' mm ' + (off > 0 ? 'proud of' : 'behind') + ' ' + (((MODULES[refs[0].getAttr('modType')] || {}).hl || {}).code || '')) });
      // design case 9: a loft's side panel as wide as the plan makes it (over a wall's filler, the filler's width); a filler
      // a plain front (no insert or mirror on it, only a split or band the whole run carries); a wardrobe's skirting its
      // whole width, at its doors' face, so no side shows below the doors as a leg
      out.widths = []; out.fills = []; out.legs = []; out.checked.panels = 0; out.checked.fillers = 0; out.checked.skirts = 0;
      const ext = (g, s) => { const b = new THREE.Box3(), e = new THREE.Box3(); g.updateMatrixWorld(true); g.traverse(o => { if (o.isMesh && o.material && !o.material.transparent && !(o.material.metalness > 0.5)) e.union(b.setFromObject(o)) }); return (s === 'T' || s === 'B') ? e.max.x - e.min.x : e.max.z - e.min.z };
      const label = (n, d) => ((d.hl || {}).code || n.getAttr('modType')) + ' in ' + (roomOf(n) ? roomOf(n).getAttr('roomLabel') : '?');
      units.forEach(n => { const d = MODULES[n.getAttr('modType')] || {}, h = d.hl || {}, s = sideOf(n), g = groups.get(n); if (!s || !g) return;
        if (d.closureOf && /^loftSide/.test(h.role || '')) { out.checked.panels++; const w = ext(g, s), want = (n.getAttr('wft') || d.wFt) || 0; if (Math.abs(w - want) > 3 / 304.8) out.widths.push(label(n, d) + ' ' + mm(w) + ' mm wide in 3D, ' + mm(want) + ' in the plan') }
        if (d.d2 === 'hlfill') { out.checked.fillers++; const W = ext(g, s), b = new THREE.Box3(); let ins = 0;
          g.traverse(o => { const p = o.isMesh && o.geometry && o.geometry.parameters; if (p && Math.abs((p.depth || 0) - 0.006) < 1e-6 && p.width < 0.9 * W) ins++ });
          if (ins) out.fills.push(label(n, d) + ' carries ' + ins + ' panel(s) narrower than itself') }
        if (h.group === 'Wardrobe' && d.d2 === 'hl' && !d.closureOf && !(d.mountFt > 0) && !/Loft$|^wardrobeLoft|^loft|Panel$|Filler$/.test(h.role || '')) { let k = null;
          g.traverse(o => { if (o.isMesh && o.userData.skirting) k = o }); out.checked.skirts++;
          if (!k) { out.legs.push(label(n, d) + ': no skirting under its doors'); return }   // a standing wardrobe always has one (PD, 14 Nov 2026: "a standard rule")
          const kb = new THREE.Box3().setFromObject(k), kw = (s === 'T' || s === 'B') ? kb.max.x - kb.min.x : kb.max.z - kb.min.z, back = face(g, s) - face(k, s);
          if (kw < ext(g, s) - 3 / 304.8 || back > 20 / 304.8) out.legs.push(label(n, d) + ': skirting ' + mm(kw) + ' of ' + mm(ext(g, s)) + ' mm, ' + mm(back) + ' mm behind its doors') } });
      // design case 18: a loft's frame and shutters up to its top filler, the Loft CID's 100 mm under the top it is made to (a
      // loft made up to the ceiling was drawn at its catalogue height, 43 mm short of it); an inset sliding wardrobe's doors up
      // to its top, no slot over them where the frame round them showed in the carcass colour
      out.lofts = []; out.slides = []; out.checked.lofts = 0; out.checked.slides = 0;
      const solidTop = (g, keep) => { let t = -Infinity; const b = new THREE.Box3(); g.updateMatrixWorld(true); g.traverse(o => { if (o.isMesh && o.material && !o.material.transparent && !(o.material.metalness > 0.5) && keep(b.setFromObject(o))) t = Math.max(t, b.max.y) }); return t };
      units.forEach(n => { const d = MODULES[n.getAttr('modType')] || {}, h = d.hl || {}, g = groups.get(n); if (!g) return;
        if (d.toWidth && !d.closureOf && /^loft|Loft$/.test(h.role || '')) { out.checked.lofts++;
          const want = (d.mountFt || 0) + (n.getAttr('hft') || d.heightFt) - 100 / 304.8, top = solidTop(g, () => true);
          if (Math.abs(top - want) > 3 / 304.8) out.lofts.push(label(n, d) + ': its front up to ' + mm(top) + ' mm, its top filler from ' + mm(want)) }
        if (h.role === 'wardrobeSliding') { out.checked.slides++; const s = sideOf(n), F = face(g, s), b = new THREE.Box3(), along = o => (s === 'T' || s === 'B') ? o.max.x - o.min.x : o.max.z - o.min.z;
          const fr = o => (s === 'T' ? o.max.z : s === 'B' ? -o.min.z : s === 'L' ? o.max.x : -o.min.x) >= F - 0.3, all = new THREE.Box3().setFromObject(g), H = all.max.y - all.min.y, W = along(all);
          const front = []; g.traverse(o => { if (o.isMesh && o.material && !o.material.transparent && !(o.material.metalness > 0.5)) { const x = new THREE.Box3().setFromObject(o); if (fr(x)) front.push(x) } });
          const doors = Math.max(...front.filter(x => x.max.y - x.min.y >= 0.5 * H && along(x) > 0.12).map(x => x.max.y)), over = front.filter(x => x.min.y >= doors - 0.003 && along(x) > 0.5 * W).map(x => x.min.y);
          const gap = over.length ? Math.min(...over) - doors : 0; if (isFinite(doors) && gap > 3 / 304.8) out.slides.push(label(n, d) + ': a ' + mm(gap) + ' mm slot over its doors') } });
      // design case 20: no wallpaper on a wall the design does not paper (a free damask behind every bed covered each room's
      // own feature wall); a kitchen unit's plinth turned back to the wall at each open end of its run, never its legs on show;
      // a blind corner's fillers in the fronts' plane, none standing proud
      out.papers = []; out.plinths = []; out.blinds = []; out.checked.plinths = 0; out.checked.blinds = 0;
      v3_scene.traverse(o => { if (!o.isMesh || !o.userData || !o.userData.temp || !o.material || !o.material.map || !o.material.map.isCanvasTexture || (o.material.userData && o.material.userData.look === 'wall')) return;   // a look's painted plaster (js/style3d.js) is paint, not paper
        const b = new THREE.Box3().setFromObject(o); if (Math.min(b.max.x - b.min.x, b.max.z - b.min.z) > 0.3 || b.max.y - b.min.y < 3) return;   // a wall or a sheet on one: thin and tall (a floor's tiles are not)
        const r = o.userData.room, a = r && r.getAttr ? r.getAttr('accent') : null; if (!a || !a.wallpaper) out.papers.push(r && r.getAttr ? r.getAttr('roomLabel') : 'a wall of no room') });
      units.forEach(n => { const d = MODULES[n.getAttr('modType')] || {}, h = d.hl || {}, g = groups.get(n); if (!g || d.d2 !== 'hl') return;
        const e = /^(Base|Tall)$/.test(h.group || '') && /^(k|gola)/.test(h.role || '') && !(d.mountFt > 0.1) && window.HL_OPEN_ENDS ? HL_OPEN_ENDS(n) : null, k = e ? (e.lo ? 1 : 0) + (e.hi ? 1 : 0) : 0;
        if (k) { let sk = 0, ret = 0; g.traverse(o => { if (o.isMesh && o.userData.skirting) sk++; if (o.isMesh && o.userData.plinthReturn) ret++ }); out.checked.plinths++;
          if (ret < k) { let low = false; const all = new THREE.Box3().setFromObject(g), b = new THREE.Box3(); g.traverse(o => { if (o.isMesh && o.material && o.material.metalness > 0.5 && b.setFromObject(o).max.y - all.min.y < 0.5 && Math.max(b.max.x - b.min.x, b.max.z - b.min.z) > 0.3) low = true });
            if (low || sk) out.plinths.push(label(n, d) + ': ' + k + ' open end' + (k > 1 ? 's' : '') + ', ' + ret + ' plinth return' + (ret === 1 ? '' : 's')) } }
        if (/Blind/.test(h.role || '')) { out.checked.blinds++; const s = sideOf(n), b = new THREE.Box3(), fronts = [];   // each part's face, the most forward first
          g.traverse(o => { if (o.isMesh && o.material && !o.material.transparent && !(o.material.metalness > 0.5)) { b.setFromObject(o); fronts.push(s === 'T' ? b.max.z : s === 'B' ? -b.min.z : s === 'L' ? b.max.x : -b.min.x) } });
          const sorted = fronts.sort((x, y) => y - x), proud = sorted.length > 1 ? sorted[0] - sorted[1] : 0;
          if (proud > 3 / 304.8 && sorted.filter(v => v > sorted[0] - 1 / 304.8).length < 2) out.blinds.push(label(n, d) + ': a part ' + mm(proud) + ' mm proud of its fronts') } });
      // design case 21: one standard floor (a light marble tile in every dry room, small anti-skid tiles where it gets wet),
      // and a floor that mirrors the room only a little (it went black and jagged on some screens: js/look3d.js caps it)
      out.floors = []; out.checked.floors = 0; const wetRe = /toilet|bath|powder|wash|wc\b|balcony|utility|terrace|sit ?out|deck/, imgs = new Map();
      v3_scene.traverse(o => { if (!o.isMesh || !o.userData || !o.userData.room || !o.geometry || !o.geometry.parameters || o.geometry.parameters.height !== 0.1 || !o.material) return;
        const r = o.userData.room, t = ((r.getAttr && r.getAttr('rtype')) || '') + ' ' + ((r.getAttr && r.getAttr('roomLabel')) || ''); if (wetRe.test(t.toLowerCase())) return; out.checked.floors++;
        const im = o.material.map && o.material.map.image; if (!imgs.has(im)) imgs.set(im, []); imgs.get(im).push(r.getAttr ? r.getAttr('roomLabel') : '?') });
      if (imgs.size > 1) out.floors.push(imgs.size + ' different floors in the dry rooms: ' + [...imgs.values()].map(l => l.slice(0, 3).join(', ')).join(' / '));
      v3_scene.traverse(o => { const m = o.isMesh && o.material; if (m && m.userData && m.userData.look === 'floor' && (m.userData.refl || 0) > 0.35) out.floors.push((o.userData.room && o.userData.room.getAttr ? o.userData.room.getAttr('roomLabel') : 'a floor') + ' mirrors at ' + m.userData.refl) });
      // a run's two colours: the tops of the panels laid on each door's and filler's face (js/kitchen_styles.js), by room and wall
      const runs = new Map(); units.forEach(n => { if (!/^ks:ws_[^:]+:shutter$/.test(n.getAttr('finish') || '')) return; const tops = new Set();
        groups.get(n).traverse(o => { const p = o.isMesh && o.geometry && o.geometry.parameters; if (p && Math.abs((p.depth || 0) - 0.006) < 1e-6) { const b = new THREE.Box3().setFromObject(o); if (b.max.y < 6) tops.add(mm(b.max.y)) } });
        if (!tops.size) return; const k = (roomOf(n) ? roomOf(n).getAttr('roomLabel') : '') + '|' + sideOf(n); if (!runs.has(k)) runs.set(k, []); runs.get(k).push({ code:((MODULES[n.getAttr('modType')] || {}).hl || {}).code || n.getAttr('modType'), tops:[...tops].sort((a, b) => a - b) }) });
      runs.forEach((us, k) => { if (us.length < 2) return; out.checked.runs++; const ref = us[0].tops, bad = us.filter(u => u.tops.length !== ref.length || u.tops.some((t, i) => Math.abs(t - ref[i]) > 3));
        if (bad.length) out.split.push(k.split('|')[0] + ': ' + bad.map(u => u.code + ' at ' + u.tops.join('/')).join(', ') + ' against ' + us[0].code + ' at ' + ref.join('/') + ' mm') });
      // a room's corner: where a wall stands at it, a point just inside the corner, 4 ft up, is in a wall
      const HT = WALL_T / 2, C = _layoutCenter(), walls = (v3_scene.userData.walls || []).map(m => new THREE.Box3().setFromObject(m)), P = new THREE.Vector3();
      layer.find('.room').filter(r => r.getAttr('rtype') !== 'balcony').forEach(r => { const x = r.x() / FT, y = r.y() / FT, w = r.width() / FT, h = r.height() / FT;
        const open = (s, end) => { const L = (s === 'T' || s === 'B') ? w : h, a = end ? L - HT - 0.02 : 0, b = end ? L : HT + 0.02;
          return (r.openings || []).some(o => o.getAttr('side') === s && o.getAttr('openType') === 'door' && o.getAttr('off') / FT - o.getAttr('wpx') / FT / 2 < b && o.getAttr('off') / FT + o.getAttr('wpx') / FT / 2 > a) };
        [['T', 'L', false, false, x, y], ['T', 'R', true, false, x + w, y], ['B', 'L', false, true, x, y + h], ['B', 'R', true, true, x + w, y + h]].forEach(([hs, vs, he, ve, cx, cy]) => {
          const glass = (s, end) => { const L = (s === 'T' || s === 'B') ? w : h, a = end ? L - HT - 0.02 : 0, b = end ? L : HT + 0.02;
            return (r.openings || []).some(o => o.getAttr('side') === s && o.getAttr('openType') === 'window' && o.getAttr('off') / FT - o.getAttr('wpx') / FT / 2 < b && o.getAttr('off') / FT + o.getAttr('wpx') / FT / 2 > a) };
          if ((open(hs, he) && open(vs, ve)) || glass(hs, he)) return; out.checked.corners++;   // a window in the corner: glass there
          P.set(cx + (he ? -HT / 2 : HT / 2) - C.ctrX, 4, cy + (ve ? -HT / 2 : HT / 2) - C.ctrZ);
          if (!walls.some(b => b.containsPoint(P))) out.corners.push(r.getAttr('roomLabel') + ' ' + hs + vs) }) });
      return out })()`).catch((e) => ({ error: e.message }))
    step('the 3D joinery: fillers and loft panels level with their units and as wide as the plan, fillers plain, wardrobes on a full skirting, a run of wardrobes in one line of colour, lofts up to their top filler, sliding doors up to their top, kitchen run ends on a returned plinth, blind corners flush, no wallpaper the design does not put up, one standard floor mirroring a little, no open corner in a wall',
      !joins.error && !joins.faces.length && !joins.split.length && !joins.corners.length && !joins.widths.length && !joins.fills.length && !joins.legs.length && !joins.lofts.length && !joins.slides.length && !joins.papers.length && !joins.plinths.length && !joins.blinds.length && !joins.floors.length,
      joins.error || [joins.faces.length ? `${joins.faces.length} off the face beside them: ${joins.faces.slice(0, 4).join('; ')}` : '', joins.split.length ? `colours stepping: ${joins.split.slice(0, 3).join('; ')}` : '',
        joins.corners.length ? `${joins.corners.length} corners open: ${joins.corners.slice(0, 6).join(', ')}` : '', joins.widths.length ? `loft panels off their width: ${joins.widths.slice(0, 3).join('; ')}` : '',
        joins.fills.length ? `fillers dressed as doors: ${joins.fills.slice(0, 3).join('; ')}` : '', joins.legs.length ? `skirtings short or set back: ${joins.legs.slice(0, 3).join('; ')}` : '',
        joins.lofts.length ? `lofts short of their top filler: ${joins.lofts.slice(0, 3).join('; ')}` : '', joins.slides.length ? `sliding wardrobes open over their doors: ${joins.slides.slice(0, 3).join('; ')}` : '',
        joins.papers.length ? `wallpaper on ${joins.papers.length} wall piece(s) the design does not paper: ${[...new Set(joins.papers)].slice(0, 4).join(', ')}` : '', joins.plinths.length ? `kitchen run ends showing their legs: ${joins.plinths.slice(0, 3).join('; ')}` : '',
        joins.blinds.length ? `blind corners with a filler standing proud: ${joins.blinds.slice(0, 3).join('; ')}` : '', joins.floors.length ? `floors: ${joins.floors.join('; ')}` : ''].filter(Boolean).join(' · ')
        || `${joins.checked.faces} fillers and panels level, ${joins.checked.panels} loft side panels to width, ${joins.checked.fillers} fillers plain, ${joins.checked.skirts} wardrobes on a full skirting, ${joins.checked.runs} runs' colours at one height, ${joins.checked.lofts} lofts up to their top filler, ${joins.checked.slides} sliding wardrobes closed over their doors, ${joins.checked.plinths} kitchen run ends on a returned plinth, ${joins.checked.blinds} blind corners flush, no wallpaper the design does not put up, ${joins.checked.floors} dry floors in the one standard tile, ${joins.checked.corners} corners closed`)
    await page.eval(`(typeof setView === 'function' ? setView('2d') : exit3D(), true)`).catch(() => null)

    // lock and Send
    const lock = await page.eval('SCJourney.lock()', { timeoutMs: 120000 }).catch((e) => ({ error: e.message }))
    step('Lock quote', !!(lock && lock.locked), lock.error || `v${lock.version}, ${inr(lock.payable || 0)}`)
    const sent = lock && lock.locked ? await page.eval('SCJourney.send()', { timeoutMs: 180000 }).catch((e) => ({ error: e.message })) : { error: 'not locked' }
    step('Send to Homebook', !!(sent && sent.ok), sent.error || `Homebook v${sent.version}`)
    await page.shot(path.join(shots, '3-sent.png'))
    if (!(sent && sent.ok)) return { ok: true, detail: 'not sent', items, steps }

    // what reached Homebook
    const evs = (await http('GET', `${sb}/api/orders/${id}/events`)).json.events || []
    const types = evs.map((e) => e.type), v = sent.version
    const files = ((await http('GET', `${sb}/api/events/live?since=0`)).json.events || []).filter((e) => e.order_id === id && e.type === 'file.stored').map((e) => e.data)
    const has = (t) => evs.some((e) => e.type === t && String(e.data.version) === String(v))
    const missing = ['design.version', 'quote.version', 'quote.used', 'bom.version'].filter((t) => !has(t))
    const plan = files.filter((f) => f.kind === 'drawing' && f.about && f.about.version === v).length, views = files.filter((f) => f.kind === 'render' && f.about && f.about.version === v).length
    step('Homebook has the design, quote, BOM, plan and 3D views', !missing.length && plan > 0 && views > 0, missing.length || !plan || !views ? `${missing.length ? `missing ${missing.join(', ')}; ` : ''}${plan} plan drawing(s), ${views} 3D view(s) for v${v}` : `v${v}: ${types.filter((t) => /design|quote|bom/.test(t)).length} events, the plan and ${views} 3D views`)
    const quote = evs.filter((e) => e.type === 'quote.version' && e.data.version === v).pop()
    const payable = quote && quote.data.quote && quote.data.quote.summary && quote.data.quote.summary.payable

    // the customer app, on the same sandbox
    await page.go(`${sb}/customer#/${encodeURIComponent(id)}/design`)
    const cv = await page.until(`(() => { try { const st = getOrderSync(${JSON.stringify(id)}); if (!st) return null; const v = caView(st); return v && v.quote ? { version: v.quote.version, payable: v.quote.payable, rooms: (v.quote.rooms || []).length, views: (v.views || []).length } : null } catch (e) { return null } })()`, { timeoutMs: 60000 })
    await page.until(`document.body && document.body.innerText.length > 200`, { timeoutMs: 15000 })
    await page.shot(path.join(shots, '4-customer-design.png'))
    const text = await page.eval('document.body.innerText')
    const lakh = payable ? [(payable / 1e5).toFixed(1), (payable / 1e5).toFixed(2), Math.round(payable).toLocaleString('en-IN')] : []
    const showsPrice = lakh.some((x) => text.includes(x))
    step('the customer app shows the design SpaceCraft sent', !!(cv && cv.version === v && cv.payable === payable && cv.views > 0 && showsPrice),
      !cv ? `the customer app did not load the home (${page.errors.slice(-3).join(' | ') || 'no error'})` : `quote v${cv.version} (sent v${v}) at ${inr(cv.payable || 0)} (sent ${inr(payable || 0)}), ${cv.rooms} room cards, ${cv.views} 3D view(s); the price ${showsPrice ? 'is' : 'is not'} on the screen`)
    const errs = [...new Set(page.errors)].filter((e) => !/favicon|fonts\.g|net::ERR_NAME_NOT_RESOLVED|anthropic/i.test(e))
    if (errs.length) items.push(...errs.slice(0, 5).map((e) => ({ level: 'warn', key: `browser|page error|${noDigits(e).slice(0, 120)}`, text: `a page error: ${e.slice(0, 200)}` })))
    return { ok: true, detail: `${steps.filter((s) => s.ok).length} of ${steps.length} steps; screenshots in ${path.relative(P(), shots)}`, items, steps }
  } finally {
    if (page) await page.close()
    await world.stop()
  }
}

// The deployed build in the browser (SpaceCraft Alterego/deploy): the page colleagues use, its canvas behind
// window.SC_DEPLOY (no Homebook, Send for production). Its own server on a spare port with sign-in off and a throwaway
// data folder (as npm run try runs it), on the build the gate made (or deploy/dist for the live copy):
//   a new customer ID starts a home, a plan from the plans library, Design reveal, the design check, Lock quote, and
//   Send for production: the Production queue has it, with its BOM, cut list, order list and plan.
export async function browserDeployCheck(ctx) {
  if (!hasChrome()) return { ok: true, detail: 'Google Chrome is not installed: the browser run was not made', items: [{ level: 'warn', key: 'browser-deploy|no chrome', text: 'no Chrome in /Applications' }] }
  if (ctx.deployDist === false) return { ok: true, detail: 'not run: the deployed build above failed, so there is no fresh build to open', items: [{ level: 'warn', key: 'browser-deploy|no build', text: 'the deployed build failed, so the deployed page was not opened (deploy/dist is not what this change builds)' }] }
  const dist = ctx.deployDist || P('SpaceCraft Alterego/deploy/dist')
  const shots = P('tools/.release/shots', `${new Date().toISOString().replace(/[:.]/g, '-')}-deployed`)
  const steps = [], items = []
  const step = (name, ok, detail) => { steps.push({ name, ok, detail }); ctx.log(`${ok ? 'ok ' : 'BAD'} ${name}: ${detail}`); if (!ok) items.push({ level: 'fail', key: `browser-deploy|${name}|${noDigits(detail)}`, text: `${name}: ${detail}` }) }
  const port = await freePort(), url = `http://127.0.0.1:${port}`, data = path.join(ctx.tmp, 'deploy-data')
  const server = start('deployed', 'node server.mjs', { cwd: P('SpaceCraft Alterego/deploy'), quiet: true,
    env: { AUTH: 'off', HOST: '127.0.0.1', PORT: String(port), DATA_DIR: data, APP_DIR: path.join(dist, 'app'), SEED_DIR: path.join(dist, 'seed'), ANTHROPIC_API_KEY: '', SC_KEEP_AWAKE: '' } })
  let page = null
  try {
    const up = await waitFor(`${url}/healthz`, { ms: 30000 })
    step('the deployed server starts (sign-in off, a throwaway data folder)', !!up, up ? url : `no answer: ${server.tail()}`)
    if (!up) return { ok: true, detail: 'the deployed server did not start', items }
    page = await launch({ profile: path.join(ctx.tmp, 'chrome-deployed') })
    await page.go(`${url}/editor.html`)
    const ready = await page.until(`!!(window.SC_DEPLOY && window.SCJourney && window.SCHomes && typeof layer !== 'undefined' && window.HL_CATALOGUE)`, { timeoutMs: 90000 })
    if (ready) await page.eval('Promise.resolve(window.HL_READY).then(() => true)')
    step('the deployed canvas opens', !!ready, ready ? `build ${(await page.eval('JSON.stringify((window.SC_DEPLOY || {}).build || {})')).slice(0, 120)}` : `it did not load: ${page.errors.slice(0, 3).join(' | ')}`)
    if (!ready) return { ok: true, detail: 'the deployed canvas did not load', items }
    // a new customer ID, its plan from the library (seeded from spacecraft-plans), the first design
    await page.eval(`SCJourney.open({ id: 'REL-CHECK-0001' })`)
    const plan = await page.eval(`PlanLib.use('template-lakeside-3bhk').then(() => (window.SC_PLAN || {}).id || null)`).catch((e) => `error: ${e.message}`)
    await page.eval('SCJourney.confirmPlan()').catch(() => null)
    const rev = await page.eval('SCJourney.reveal()', { timeoutMs: 180000 }).catch((e) => ({ error: e.message }))
    step('a new home on a library plan, designed', !!(rev && rev.units > 0), rev.error || `${rev.units} units, ${rev.rooms} rooms on ${plan}, ₹${Math.round(rev.payable || 0).toLocaleString('en-IN')}`)
    await page.shot(path.join(shots, '1-design.png'))
    await page.eval(readFileSync(path.join(HERE, 'design-check.js'), 'utf8'))
    const chk = await page.eval('SC_RELEASE_CHECK()')
    const nth = {}, nkey = (p) => { const g = `${p.rule}|${p.room || ''}`; nth[g] = (nth[g] || 0) + 1; return `browser-deploy|design|${g}|#${nth[g]}` }
    for (const p of chk.problems.filter((x) => x.level !== 'warn')) items.push({ level: 'fail', key: nkey(p), text: `the deployed design: ${p.rule}${p.room ? ` (${p.room})` : ''}: ${p.what}` })
    // lock and Send for production
    const lock = await page.eval('SCJourney.lock()', { timeoutMs: 120000 }).catch((e) => ({ error: e.message }))
    step('Lock quote', !!(lock && lock.locked), lock.error || `v${lock.version}`)
    const sent = lock && lock.locked ? await page.eval('SCJourney.send()', { timeoutMs: 180000 }).catch((e) => ({ error: e.message })) : { error: 'not locked' }
    step('Send for production', !!(sent && sent.ok), sent.error || `sent ${sent.id}`)
    await page.shot(path.join(shots, '2-sent.png'))
    if (sent && sent.ok) {
      const q = await fetch(`${url}/api/production`).then((r) => r.json()).catch(() => null)
      const s = q && (q.sends || []).find((x) => x.id === sent.id)
      const want = ['bom.csv', 'cut-list.csv', 'order-list.csv', 'plan.png'], miss = want.filter((f) => !JSON.stringify(s || {}).includes(f))
      if (s && s.summary && s.summary.uncoded) items.push({ level: 'warn', key: 'browser-deploy|uncoded lines', text: `the order list sent for production has ${s.summary.uncoded} line(s) with no code yet` })
      step('the Production queue has it, with its BOM, cut list, order list and plan', !!s && !miss.length, !s ? `not on /api/production (${JSON.stringify(q).slice(0, 160)})` : miss.length ? `missing ${miss.join(', ')}` : `${s.summary ? `${s.summary.units} units, ${s.summary.panels} panels, ${s.summary.sheets} sheets` : 'sent'}${s.summary && s.summary.uncoded ? `, ${s.summary.uncoded} line(s) with no code yet` : ''}`)
    }
    const errs = [...new Set(page.errors)].filter((e) => !/favicon|fonts\.g|net::ERR_NAME_NOT_RESOLVED|anthropic|\/claude|\/api\/me/i.test(e))
    if (errs.length) items.push(...errs.slice(0, 5).map((e) => ({ level: 'warn', key: `browser-deploy|page error|${noDigits(e).slice(0, 120)}`, text: `a page error: ${e.slice(0, 200)}` })))
    return { ok: true, detail: `${steps.filter((x) => x.ok).length} of ${steps.length} steps; screenshots in ${path.relative(P(), shots)}`, items, steps }
  } finally {
    if (page) await page.close()
    await stop(server)
  }
}
