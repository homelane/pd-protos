// Atom Simple: the checks. The split of a module (how it comes apart in 3D: test/apart.test.mjs); the whole catalogue (confirmed sections as decided, every other one a
// proposal); the category team's choices (kept with a name, reset, refused without one, the later of this app's and Atom's
// wins) and the one write route (this page only, JSON only, on a throwaway store); the structures and their facades; and
// that no answer carries a cost, margin, price or rupee, or the page an em or en dash.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import http from 'node:http';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'atom-simple-'));
process.env.SIMPLE_CHOICES = path.join(TMP, 'choices.json'); // never the real store
const { keysOf, labelsOf, NO_INTERNALS, sideOf } = await import('../src/split.mjs');
const { catalogueSummary, categoryRows, catalogueCsv, tierOf } = await import('../src/catalogue.mjs');
const { applyChoice, merged } = await import('../src/choices.mjs');
const { SECTIONS } = await import('../src/confirmed.mjs');
const { familyOfType, glassKind, chosenFamily, KIND_ORDER } = await import('../src/facades.mjs');
const { api, handle } = await import('../src/server.mjs');
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));

test('a drawer unit: each drawer counts whole with its front, on the facade; an internal drawer behind a shutter is inside', () => {
  const names = new Map([['DFB', { name: 'Drawer Fascia' }], ['PS', { name: 'Plain Shutter' }], ['IDF', { name: 'Internal Drawer Fascia' }]]);
  const m = { sig: 'abc', group: 'Base', boxDesc: 'flat top rails, back, on legs', frontSet: ['DFB', 'DFB'], innerSet: [], drawers: 2 };
  const k = keysOf(m, names), l = labelsOf(m, names);
  assert.equal(k.sf, 'abc|DFB + DFB');
  assert.equal(k.in, NO_INTERNALS, 'the drawer boxes are not internals: they go out with their fronts');
  assert.equal(l.facade, 'Drawer Fascia + Drawer Fascia');
  assert.equal(l.internals, 'No internals');
  assert.equal(keysOf({ sig: 'abc', frontSet: ['PS'], innerSet: [], drawers: 0 }).in, NO_INTERNALS);
  assert.equal(labelsOf({ frontSet: [], innerSet: ['2 x Fixed Shelf'], drawers: 1 }).internals, '2 x Fixed Shelf', "the records' drawer count is not used");
  const t = { sig: 'tall', frontSet: ['2 x IDF', 'Internal Tray Fascia', 'PS'], innerSet: ['Fixed Shelf'] };
  assert.equal(keysOf(t, names).sf, 'tall|PS');
  assert.equal(labelsOf(t, names).internals, 'Fixed Shelf + 2 x Internal Drawer Fascia + Internal Tray Fascia', 'an internal drawer or tray (by code or by name) sits inside');
});

test('hardware kinds: drawer systems and channels with the drawers on the box and fronts, the rest of the inside fittings with the internals', () => {
  for (const k of ['Baskets', 'Pull Outs', 'Insert', 'Fitting: Shelf']) assert.equal(sideOf(k), 'internals');
  for (const k of ['Hinges', 'Lift Up / Down', 'Fitting: Joinery', 'Sliding Systems', 'Drawer Systems', 'Channels']) assert.equal(sideOf(k), 'box');
  assert.equal(sideOf('Wall Rack'), 'other');
});

const ABC = {
  made: 'x', rule: 'r', homes: { HL: 100, DC: 50 },
  cats: [
    { id: 'handles', label: 'Handles', unit: 'pieces', note: 'From the 70% scenario.', rows: [{ k: 'handles|h1', n: 'Bar 160', h: [9, 1], u: [20, 2], p: ['A', null], w: ['why', ''] }] },
    { id: 'boards', label: 'Boards', unit: 'sq ft', rows: [
      { k: 'boards|six:a', n: 'Six A', h: [10, 5], u: [1, 2], p: ['A', 'A'], w: 'why' },
      { k: 'boards|x', n: 'Open board', h: [3, 0], u: [1, 0], p: [null, null], w: 'open' },
    ] },
    { id: 'lam-decorative', label: 'Laminates: decorative', unit: 'sq ft', note: 'From the laminate rule.', rows: [{ k: 'lam-decorative|z', n: 'Not yet', h: [1, 1], u: [1, 1], p: ['A', 'B'], w: ['a', 'b'] }] },
  ],
};

test('the whole catalogue: confirmed sections first as decided, every other one a proposal', () => {
  const s = catalogueSummary(ABC, {});
  assert.deepEqual(s.cats.map((c) => c.id), ['boards', 'handles', 'lam-decorative']);
  const st = Object.fromEntries(s.cats.map((c) => [c.id, c.status]));
  assert.equal(st.boards, SECTIONS.find((x) => x.id === 'boards').confirmed ? 'confirmed' : 'proposal');
  assert.equal(st['lam-decorative'], 'proposal', 'decorative laminates are not confirmed');
  assert.equal(st.handles, 'proposal');
  assert.ok(s.cats.find((c) => c.id === 'lam-decorative').waiting, 'a section waiting on PD says so');
  assert.deepEqual(s.cats.find((c) => c.id === 'boards').count, { HL: { A: 1, B: 0, none: 1 }, DC: { A: 1, B: 0, none: 1 } });
  const h = categoryRows(ABC, {}, 'handles').items[0];
  assert.deepEqual(h.tier, ['A', null]); assert.deepEqual(h.pre, ['A', null]); assert.deepEqual(h.changed, [null, null]);
});

test("choices: kept with the person's name, taken back to the pre-work, refused without a name or for a row not in the catalogue", () => {
  const keys = new Set(['handles|h1']);
  let c = applyChoice({}, { key: 'handles|h1', brand: 'DC', tier: 'B', as: 'A Person' }, keys, '2026-12-02T10:00:00Z');
  assert.deepEqual(c.rows['handles|h1'].DC, { t: 'B', by: 'A Person', at: '2026-12-02T10:00:00Z' });
  c = applyChoice(c, { key: 'handles|h1', brand: 'HL', tier: null, as: 'A Person' }, keys);
  assert.equal(c.rows['handles|h1'].HL.t, null, 'none is a choice too');
  c = applyChoice(c, { key: 'handles|h1', brand: 'DC', reset: true, as: 'A Person' }, keys);
  assert.equal(c.rows['handles|h1'].DC, undefined); assert.equal(c.log.length, 3);
  assert.throws(() => applyChoice(c, { key: 'handles|h1', brand: 'DC', tier: 'A', as: '' }, keys), /your name/);
  assert.throws(() => applyChoice(c, { key: 'nope', brand: 'DC', tier: 'A', as: 'X' }, keys), /no such row/);
  assert.throws(() => applyChoice(c, { key: 'handles|h1', brand: 'DC', tier: 'C', as: 'X' }, keys), /tier/);
  assert.throws(() => applyChoice(c, { key: 'handles|h1', brand: 'QP', tier: 'A', as: 'X' }, keys), /brand/);
});

test("the later choice wins between this app and Atom's own page", () => {
  const here = { rows: { 'boards|x': { DC: { t: 'B', by: 'Here', at: '2026-12-02T10:00:00Z' } } } };
  const atom = { rows: { 'boards|x': { DC: { t: 'A', by: 'Atom', at: '2026-12-02T11:00:00Z' }, HL: { t: 'B', by: 'Atom', at: '2026-12-01T09:00:00Z' } } } };
  const m = merged(here, atom);
  assert.deepEqual(m['boards|x'].DC, { t: 'A', by: 'Atom', at: '2026-12-02T11:00:00Z', src: 'atom' });
  assert.equal(m['boards|x'].HL.src, 'atom');
  const r = categoryRows(ABC, m, 'boards').items.find((x) => x.k === 'boards|x');
  assert.deepEqual(r.tier, ['B', 'A']); assert.equal(r.changed[1].by, 'Atom');
  assert.deepEqual(tierOf(ABC.cats[1].rows[0], m, 0), { t: 'A', pre: 'A' });
  assert.match(catalogueCsv(ABC, m).split('\n')[0], /^Category,Section,Item/);
});

const BUILT = fs.existsSync(path.join(ROOT, '.data/utilisation.json'));
const ABC_BUILT = fs.existsSync(path.resolve(ROOT, '../Catalogue Consolidation Alterego/.data/abc.json'));
test('the one write: only from this page, as JSON, kept with the name; GET shows it', { skip: !ABC_BUILT && "Atom's working catalogue is not built" }, async () => {
  const srv = http.createServer((q, s) => handle(q, s)); await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const [, cat] = api('/api/catalogue', new URLSearchParams('cat=handles')), key = cat.items[0].k;
    const post = (body, headers = { 'content-type': 'application/json' }) => fetch(`${base}/api/choice`, { method: 'POST', headers, body: JSON.stringify(body) });
    assert.equal((await post({ key, brand: 'DC', tier: 'A', as: 'Test' }, { 'content-type': 'text/plain' })).status, 403);
    assert.equal((await post({ key, brand: 'DC', tier: 'A', as: 'Test' }, { 'content-type': 'application/json', origin: 'https://elsewhere.example' })).status, 403);
    assert.equal((await post({ key, brand: 'DC', tier: 'A', as: '' })).status, 400);
    const ok = await post({ key, brand: 'DC', tier: 'A', as: 'Test' }), d = await ok.json();
    assert.equal(ok.status, 200); assert.equal(d.row.tier[1], 'A'); assert.equal(d.row.changed[1].by, 'Test');
    assert.ok(fs.existsSync(process.env.SIMPLE_CHOICES), 'kept in the throwaway store');
    const [, again] = api('/api/catalogue', new URLSearchParams('cat=handles'));
    assert.equal(again.items.find((x) => x.k === key).tier[1], 'A');
    assert.equal((await fetch(`${base}/api/catalogue.csv`)).headers.get('content-type'), 'text/csv; charset=utf-8');
    assert.equal((await fetch(`${base}/api/other`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 404);
  } finally { srv.close(); }
});

test('facades: finish families, glass kinds and the finishes homes chose read as they should', () => {
  assert.equal(familyOfType('Laminate 08 WIF'), 'Laminate'); assert.equal(familyOfType('Membrane-22'), 'Membrane'); assert.equal(familyOfType('PU OSL-18'), 'PU');
  assert.equal(familyOfType('Acrylic OSL-Glassenza'), 'Acrylic'); assert.equal(familyOfType('Veneer 12-DC'), 'Veneer'); assert.equal(familyOfType('Prelam Aqua Sheild-MDF-Clr-BSL'), 'Prelam');
  assert.equal(familyOfType('Aluminium Profile With Lipping With Handle'), 'Aluminium frame'); assert.equal(familyOfType('Skirting'), null);
  assert.equal(glassKind('Grey Tinted Glass', 'Glass'), 'Tinted'); assert.equal(glassKind('Frosted', 'Glass'), 'Frosted'); assert.equal(glassKind('Clear', 'Glass'), 'Clear');
  assert.equal(glassKind('Bronze tinted Fluted glass', 'Glass'), 'Fluted'); assert.equal(glassKind('Ar Beige', 'Armadio Lacquered Glass'), 'Lacquered'); assert.equal(glassKind('Brown Mirror', 'Profi Mirror'), 'Mirror');
  assert.equal(chosenFamily({ cat: 'laminates', sub: 'Carcass and liner laminate · U102SF' }), null, 'carcass laminate is inside the box');
  assert.equal(chosenFamily({ cat: 'fronts', sub: 'Acrylic · Solids' }), 'Acrylic');
  assert.equal(chosenFamily({ cat: 'glass', name: 'PLINTH LEG ROUND', sub: '100 mm' }), null);
});

test('structures: picked by the kit, every front of a known kind, glass only on glass and aluminium fronts', { skip: !BUILT && 'not built' }, () => {
  const [s, list] = api('/api/structures', new URLSearchParams('set=all'));
  assert.equal(s, 200); assert.ok(list.structures.length > 50);
  for (const x of list.structures.slice(0, 40)) {
    const [, one] = api('/api/structure', new URLSearchParams(`s=${x.s}`));
    for (const f of one.structure.fronts) {
      assert.ok(KIND_ORDER.includes(f.kind), f.kind);
      if (f.glass) assert.ok(['Glass shutters', 'Aluminium frame with glass', 'Lift up and flap down', 'Drawers', 'Shutters and drawers', 'Sliding shutters'].includes(f.kind), `${f.label}: glass on ${f.kind}`);
      assert.ok(f.modules.every((id) => one.mods[id]), 'every module named');
    }
  }
  assert.equal(api('/api/structure', new URLSearchParams('s=nope'))[0], 404);
});

const MONEY = /"(value|cost|costs|price|prices|rate|rmtrate|rmtcost|sp|base|order|orders|margin|markup|mrp)"\s*:|₹/i;
// money only where PD put it (2 Dec 2026: "add the pricing piece to the modules"): a module's own prices (price) and the
// price ranges in the module lists (pr); every other answer still carries no cost, margin, price or rupee
const noPrices = (o) => JSON.stringify(o, (k, v) => (k === 'price' || k === 'pr' ? undefined : v));
test('no answer carries a cost, margin, price or rupee outside the module prices', { skip: !BUILT && 'not built (npm run build)' }, () => {
  const urls = [['/api/overview', ''], ['/api/catalogue', ''], ['/api/catalogue', 'cat=cabinets'], ['/api/catalogue', 'cat=lam-decorative'], ['/api/structures', 'set=all']];
  for (const b of ['HL', 'DC']) {
    for (const p of ['/api/rooms', '/api/sizes', '/api/materials']) urls.push([p, `brand=${b}`]);
    for (const set of ['all', 'kitchen', 'wardrobes', 'other']) urls.push(['/api/kit', `brand=${b}&set=${set}`]);
  }
  urls.push(['/api/module/10002', 'brand=HL']);
  const [, list] = api('/api/structures', new URLSearchParams('set=all'));
  for (const x of list.structures.slice(0, 10)) urls.push(['/api/structure', `s=${x.s}`]);
  for (const [p, q] of urls) {
    const [status, body] = api(p, new URLSearchParams(q)), txt = noPrices(body);
    if (p.startsWith('/api/catalogue') && status === 503) continue;
    assert.equal(status, 200, `${p}?${q}: ${txt.slice(0, 200)}`);
    assert.ok(!MONEY.test(txt), `${p}?${q} carries money: ${txt.match(MONEY)?.[0]}`);
  }
  assert.ok(!MONEY.test(fs.readFileSync(path.join(ROOT, '.data/utilisation.json'), 'utf8')), 'the build carries no money');
  // the module prices: totals by size, seven numbers a row, and never a markup or a rate
  const [, mv] = api('/api/module/10002', new URLSearchParams('brand=HL'));
  if (mv.module.price) { assert.ok(mv.module.price.steps.every((r) => r.length === 7)); assert.deepEqual(Object.keys(mv.module.price).sort(), ['city', 'config', 'large', 'listed', 'small', 'steps', 'version']); }
});

test('the brands are apart: every module and material belongs to the brand asked for', { skip: !BUILT && 'not built' }, () => {
  const [, hl] = api('/api/overview', new URLSearchParams());
  assert.ok(hl.brands.HL.homes > 0 && hl.brands.DC.homes > 0);
  for (const b of ['HL', 'DC']) {
    const [, r] = api('/api/rooms', new URLSearchParams(`brand=${b}`));
    assert.ok(r.modules.length > 0);
    const [, k] = api('/api/kit', new URLSearchParams(`brand=${b}&set=all`));
    for (const g of k.internals) assert.notEqual(g.key, NO_INTERNALS);
    assert.ok(k.sf.every((g) => g.modules.every((id) => k.mods[id])), 'every module named');
  }
  assert.throws(() => api('/api/rooms', new URLSearchParams('brand=XX')));
});

test('no em or en dash in the pages and the config (names from the quotes and Nucleus are shown as they are)', () => {
  const files = ['web/app.js', 'web/index.html', 'web/split3d.js', 'web/style.css', 'src/confirmed.mjs', 'src/split.mjs', 'src/facades.mjs', 'src/choices.mjs', 'README.md'].map((f) => path.join(ROOT, f)).filter((f) => fs.existsSync(f));
  for (const f of files) assert.ok(!/[–—]/.test(fs.readFileSync(f, 'utf8')), `${path.basename(f)} has an em or en dash`);
});

test('the server listens on 127.0.0.1 only and writes one file: the choices', () => {
  const s = fs.readFileSync(path.join(ROOT, 'src/server.mjs'), 'utf8'), served = s.split('if (process.argv[1]')[0];
  assert.match(s, /const HOST = '127\.0\.0\.1'/);
  assert.ok(!/writeFileSync|renameSync|appendFileSync/.test(served), 'no direct file write in the request handling');
  assert.deepEqual([...served.matchAll(/writeStore\(([^,]+),/g)].map((m) => m[1].trim()), ['CHOICES']);
});

test("decorative laminates and fronts are tiered at the lines in force in Atom, the starting lines when none are saved", { skip: !ABC_BUILT && "Atom's working catalogue is not built" }, async () => {
  const ATOM = path.resolve(ROOT, '../Catalogue Consolidation Alterego');
  const { tierPrep, LAM_RULE } = await import(path.join(ATOM, 'src/laminates.mjs'));
  const abc = JSON.parse(fs.readFileSync(path.join(ATOM, '.data/abc.json'), 'utf8'));
  for (const c of abc.cats.filter((x) => x.prep)) {
    const byKey = new Map(c.rows.map((r) => [r.k, r])), start = tierPrep(c.prep, LAM_RULE.lines);
    const same = c.prep.items.every((x, n) => { const r = byKey.get(x.k); return !r || (r.p[0] === start.tiers[n].p[0] && r.p[1] === start.tiers[n].p[1]); });
    assert.ok(same, `${c.id}: the pre-work in abc.json is the starting lines`);
    const tight = tierPrep(c.prep, { HL: { A: 0.3, B: 0.5 }, DC: { A: 0.3, B: 0.5 } });
    assert.ok(tight.tiers.filter((t) => t.p[0] === 'A').length < start.tiers.filter((t) => t.p[0] === 'A').length, `${c.id}: tighter lines put fewer items in A`);
  }
  const [s, cat] = api('/api/catalogue', new URLSearchParams('cat=lam-decorative'));
  assert.equal(s, 200); assert.ok(!('prep' in cat), 'the inputs of the pre-work are not sent to the page');
});
