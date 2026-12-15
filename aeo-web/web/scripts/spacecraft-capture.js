// Refresh the plan pictures behind the estimates, in the browser. The designs and prices themselves come from
// SpaceCraft's design engine headless (node scripts/spacecraft-estimates.mjs); this is only needed for the pictures.
//
// 1. Run SpaceCraft prototype-3 (python3 ../serve-spacecraft.py) and this site (npm run dev).
// 2. Open http://localhost:5199/editor.html?start=sample. Sample homes still autosave, so this script refuses every
//    save to SpaceCraft's homes, plans and drawings while it runs; close the tab after.
// 3. Paste this file into that tab's developer console.
// 4. Back here: node scripts/spacecraft-estimates.mjs (designs again with the engine; --raw keeps what the browser
//    posted), then npm run verify.
//
// It designs each template home for each design-ready customer brief (and the Kapoor
// brief again at Signature grade), reads SpaceCraft's own quote data room by room,
// captures each floor plan, and posts both to /api/internal/spacecraft-import.
(async () => {
  window.confirm = () => true;
  // never write to SpaceCraft's libraries from here: a sample customer's saved home resumes and would autosave
  const realFetch = window.fetch;
  window.fetch = (u, o) => (o && o.method && o.method !== 'GET' && /\/api\/(homes|plans|drawings)/.test(String(u))) ? Promise.resolve(new Response('{"ok":false}', { status: 409 })) : realFetch(u, o);
  if (window.SC_PROJECT) SC_PROJECT.source = 'none';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const post = (body) => fetch('http://localhost:5201/api/internal/spacecraft-import', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

  function read(t, customer, grade) {
    const data = buildQuoteData(), q = quoteTotals();
    const sum = (items, f) => Math.round(items.filter(f).reduce((s, i) => s + (i.price || 0), 0));
    return {
      template: t.id, home: t.name, bhk: t.bhk, line: t.line, customer, persona: currentParams && currentParams.summary, grade, finish: currentParams && currentParams.finish, budget: q.budget,
      rooms: Object.entries(data).map(([room, items]) => ({
        room,
        modular: sum(items, (i) => i.kind === 'mod' && i.cat === 'modular'),
        appliance: sum(items, (i) => i.cat === 'appliance'),
        furnAccepted: sum(items, (i) => i.kind === 'furn' && i.accepted),
        units: items.filter((i) => i.kind === 'mod').reduce((s, i) => s + (i.parts || 1), 0),
        names: items.filter((i) => i.kind === 'mod').map((i) => i.name).slice(0, 12),
      })),
      totals: { modules: Math.round(q.modules), appliances: Math.round(q.appliances), services: Math.round(q.services), designFee: Math.round(q.designFee), acceptedFurn: Math.round(q.acceptedFurn), listCore: Math.round(q.listCore), payable: q.payable, gst: q.gst, dMod: +q.dMod.toFixed(3), disc: +q.disc.toFixed(3) },
      unitsPlaced: layer.find('.modular').length,
    };
  }

  async function capture() {
    const s = stage, w0 = s.width(), h0 = s.height();
    s.width(1400); s.height(1000); zoomFit(); s.batchDraw(); await sleep(250);
    const [grid, , over] = s.getLayers();
    grid.visible(false); if (over) over.visible(false); s.batchDraw();
    const r = layer.getClientRect(), pad = 20;
    const box = { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: Math.min(s.width(), r.width + 2 * pad), height: Math.min(s.height(), r.height + 2 * pad) };
    const c = layer.toCanvas({ ...box, pixelRatio: 1.25 });
    const out = document.createElement('canvas'); out.width = c.width; out.height = c.height;
    const g = out.getContext('2d'); g.fillStyle = '#FAF9F5'; g.fillRect(0, 0, out.width, out.height); g.drawImage(c, 0, 0);
    grid.visible(true); if (over) over.visible(true); s.width(w0); s.height(h0); zoomFit();
    return out.toDataURL('image/jpeg', 0.8);
  }

  const runs = [];
  for (const k of ['mehta', 'kapoor', 'reddy', 'rao']) for (const t of HOME_TEMPLATES) runs.push({ k, t, luxe: false });
  for (const t of HOME_TEMPLATES) runs.push({ k: 'kapoor', t, luxe: true });

  const projects = [];
  for (const { k, t, luxe } of runs) {
    selectCustomer(k);
    await SCTemplates.load(t.id);
    await sleep(800);
    if (luxe) { setAllGrade('luxe'); updateSummary(); await sleep(250); }
    const p = read(t, k, luxe ? 'luxe' : currentParams.startGrade);
    projects.push(p);
    if (!(k === 'kapoor' && !luxe)) await post({ kind: 'image', id: `${t.id}-${p.grade}`, dataUrl: await capture() });
  }
  await post({ kind: 'projects', data: projects });
  console.log(`Sent ${projects.length} SpaceCraft projects. Now run: node scripts/spacecraft-estimates.mjs`);
})();
