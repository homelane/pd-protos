// The factory planner's server (127.0.0.1 only): its forms (stock, factories and machines, rules, a project's priority),
// today's plan, the batches and their files, and the push to Homebook.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { pushBatch, type Batch } from './batch.ts';
import { optimise } from './optimise.ts';
import { attachBom, dropBom, listRuns, makeFileRun, projectsIn, readUpload, runsDir, runZip, saveUpload } from './filerun.ts';
import { SAMPLE } from './sample.ts';
import { catalogue, pullCatalogue } from './catalogue.ts';
import * as hb from './homebook.ts';
import { LEDGER, PORT, ROOT } from './paths.ts';
import { plan as planDay } from './planner.ts';
import { forecast } from './schedule.ts';
import { batchDir, dayCapacity, DEFAULT_SAW, load, makeDays, save, STAGE_UNIT, STAGES, typeOf, type Factory, type Machine, type MachineType, type Override, type Rules, type SawSettings, type SheetSize, type StockRow } from './store.ts';
import { zip } from '../../SKU Creator V2/packages/server/src/zip.ts';

type J = Record<string, any>;
const json = (res: http.ServerResponse, status: number, body: unknown) => { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
const body = async (req: http.IncomingMessage): Promise<J> => { let s = ''; for await (const c of req) s += c; return s ? JSON.parse(s) : {}; };
const num = (x: unknown, d = 0) => (x === '' || x == null || Number.isNaN(Number(x)) ? d : Number(x));
const MAKES = ['homag', 'biesse', 'kdt', 'other'];
const slugOf = (x: string) => String(x).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function walk(dir: string, rel = ''): string[] {
  return fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(dir, path.join(rel, e.name)) : [path.join(rel, e.name)]);
}

/** The plan without its parts (a few thousand panels): what the screens show. */
const lean = (p: ReturnType<typeof planDay>) => ({ date: p.date, decisions: p.decisions, loads: p.loads, stages: p.stages, purchases: p.purchases });

export async function handle(req: http.IncomingMessage, res: http.ServerResponse) {
  const url = new URL(req.url ?? '/', 'http://x'), p = url.pathname, m = req.method ?? 'GET';
  try {
    if (p === '/' || p === '/index.html') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(fs.readFileSync(path.join(ROOT, 'web/index.html'))); return; }
    if (p === '/api/health') return json(res, 200, { ok: true, ledger: LEDGER(), catalogue: catalogue().id });
    if (p === '/api/state' && m === 'GET') {
      const st = load(), cat = catalogue();
      return json(res, 200, { ...st, ledger: LEDGER(), today: await hb.today().catch(() => null), catalogue: { id: cat.id, source: cat.source, pulled_at: cat.pulled_at, modules: Object.keys(cat.modules).length } });
    }
    if (p === '/api/catalogue/pull' && m === 'POST') { const c = await pullCatalogue(); return json(res, 200, { id: c.id, modules: Object.keys(c.modules).length }); }

    // ---- forms
    if (p === '/api/stock' && m === 'POST') {
      const b = await body(req), st = load();
      if (!b.board || String(b.board).split('|').length !== 3) return json(res, 400, { error: 'A board is material|thickness|finish, as the cut list names it.' });
      if (!['msl', 'jit'].includes(b.kind)) return json(res, 400, { error: 'A board is MSL (held in stock) or JIT (bought for the projects).' });
      const old = st.stock.find((x) => x.board === b.board);
      const row: StockRow = { board: b.board, sap: b.sap || null, kind: b.kind, on_hand: num(b.on_hand), msl: num(b.msl), max: num(b.max, num(b.msl)), lead_days: num(b.lead_days, st.rules.default_lead_days), arrivals: old?.arrivals ?? [] };
      if (row.kind === 'msl' && row.max < row.msl) return json(res, 400, { error: 'A top-up fills to at least the minimum stock level.' });
      st.stock = [...st.stock.filter((x) => x.board !== b.board), row].sort((a, c) => a.board.localeCompare(c.board));
      save(st); return json(res, 200, row);
    }
    // boards stocked at a size other than 2440 x 1220: the whole list, replaced
    if (p === '/api/sheet-sizes' && m === 'POST') {
      const b = await body(req), st = load(), list = Array.isArray(b.sizes) ? b.sizes : [];
      const sizes: SheetSize[] = [];
      for (const x of list) {
        const material = String(x.material ?? '').trim(), length = num(x.length), width = num(x.width), t = x.thickness === '' || x.thickness == null ? null : num(x.thickness);
        if (!material) continue;
        if (!(length >= 500 && length <= 6000 && width >= 300 && width <= 3000)) return json(res, 400, { error: `${material}: a sheet from 500 to 6000 mm long and 300 to 3000 mm wide.` });
        if (t != null && !(t > 0)) return json(res, 400, { error: `${material}: a thickness above 0, or blank for every thickness.` });
        sizes.push({ material, thickness: t, length, width, note: String(x.note ?? '') });
      }
      st.sheetSizes = sizes; save(st); return json(res, 200, sizes);
    }
    if (p === '/api/stock/arrival' && m === 'POST') {
      const b = await body(req), st = load(), row = st.stock.find((x) => x.board === b.board);
      if (!row) return json(res, 404, { error: 'No stock row for that board: add it first.' });
      if (!(num(b.sheets) > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(String(b.on))) return json(res, 400, { error: 'Sheets and a date (YYYY-MM-DD) are needed.' });
      row.arrivals.push({ sheets: num(b.sheets), on: b.on, ref: String(b.ref ?? '') });
      save(st); return json(res, 200, row);
    }
    // ---- configuration: machine types, factories (working pattern, route), machines
    if (p === '/api/config' && m === 'GET') {
      const st = load();
      return json(res, 200, { stages: STAGES, units: STAGE_UNIT, machineTypes: st.machineTypes, factories: st.factories.map((f) => ({ ...f, make_days: makeDays(f, st.rules),
        machines: f.machines.map((x) => ({ ...x, stage: typeOf(st, x)?.stage ?? null, per_day: dayCapacity(f, x) })),
        stages: f.route.map((r) => { const ms = f.machines.filter((x) => x.active && typeOf(st, x)?.stage === r.stage); return { ...r, unit: STAGE_UNIT[r.stage], per_day: ms.reduce((n, x) => n + dayCapacity(f, x), 0), machines: ms.map((x) => x.name) }; }) })) });
    }
    if (p === '/api/machine-types' && m === 'POST') {
      const b = await body(req), st = load();
      if (!b.name || !STAGES.includes(b.stage)) return json(res, 400, { error: `A machine type needs a name and a stage (${STAGES.join(', ')}).` });
      if (b.stage === 'cutting' && !['nest', 'saw'].includes(b.cut)) return json(res, 400, { error: 'A cutting machine nests whole sheets or cuts on a saw.' });
      const id = b.id || slugOf(b.name);
      const t: MachineType = { id, name: b.name, stage: b.stage, does: String(b.does ?? ''), ...(b.stage === 'cutting' ? { cut: b.cut } : {}), programs: b.programs === true || b.programs === 'true', per_hour: num(b.per_hour) };
      st.machineTypes = [...st.machineTypes.filter((x) => x.id !== id), t];
      save(st); return json(res, 200, t);
    }
    if (p === '/api/factories' && m === 'POST') {
      const b = await body(req), st = load();
      if (!b.name) return json(res, 400, { error: 'A factory needs a name.' });
      const id = b.id || slugOf(b.name);
      const old = st.factories.find((x) => x.id === id);
      const working = { days_per_week: num(b.days_per_week, old?.working.days_per_week ?? 6), shifts: num(b.shifts, old?.working.shifts ?? 1), hours_per_shift: num(b.hours_per_shift, old?.working.hours_per_shift ?? 8) };
      if (working.shifts < 1 || working.shifts > 3 || working.hours_per_shift <= 0 || working.hours_per_shift > 12 || working.days_per_week < 1 || working.days_per_week > 7) return json(res, 400, { error: 'Shifts 1 to 3, a shift up to 12 hours, 1 to 7 days a week.' });
      // "Chennai: 1, Hyderabad: 2": cities it can reach beyond its own, with the extra days on the road
      const reach = b.reach === undefined ? old?.reach ?? [] : String(b.reach).split(',').map((x) => x.trim()).filter(Boolean).map((x) => { const [city, n] = x.split(':').map((y) => y.trim()); return { city, extra_days: num(n, NaN) }; });
      if (reach.some((r) => !r.city || !(r.extra_days >= 1 && r.extra_days <= 10))) return json(res, 400, { error: 'Reach is cities with their extra days on the road, 1 to 10: "Chennai: 1, Hyderabad: 2".' });
      const f: Factory = { id, name: b.name, city: b.city || old?.city || 'Bengaluru', region: String(b.region || old?.region || 'South'), reach, serves: String(b.serves ?? old?.serves.join(', ') ?? b.city ?? '').split(',').map((x) => x.trim()).filter(Boolean), active: b.active === undefined ? old?.active ?? true : b.active === true || b.active === 'true', machines: old?.machines ?? [], note: b.note ?? old?.note ?? '', working, route: old?.route ?? STAGES.map((stage) => ({ stage, lead_days: 1, note: '' })) };
      st.factories = [...st.factories.filter((x) => x.id !== id), f];
      save(st); return json(res, 200, f);
    }
    const rt = p.match(/^\/api\/factories\/([^/]+)\/route$/);
    if (rt && m === 'POST') {
      const b = await body(req), st = load(), f = st.factories.find((x) => x.id === rt[1]);
      if (!f) return json(res, 404, { error: 'No such factory.' });
      const route = ((b.route ?? []) as J[]).filter((x) => x.on !== false && x.on !== 'false').map((x) => ({ stage: x.stage, lead_days: num(x.lead_days), note: String(x.note ?? '') }));
      if (!route.length || route.some((x) => !STAGES.includes(x.stage))) return json(res, 400, { error: `A route is stages from ${STAGES.join(', ')}.` });
      if (route[0].stage !== 'cutting') return json(res, 400, { error: 'A route starts with cutting.' });
      if (route.some((x) => x.lead_days < 0 || x.lead_days > 10)) return json(res, 400, { error: 'A stage adds 0 to 10 days.' });
      // stages run in their own order, never twice
      f.route = STAGES.filter((s0) => route.some((x) => x.stage === s0)).map((s0) => route.find((x) => x.stage === s0)!);
      save(st); return json(res, 200, f.route);
    }
    // a machine down for some days (a breakdown, maintenance), or back up
    const dm = p.match(/^\/api\/factories\/([^/]+)\/machines\/([^/]+)\/down$/);
    if (dm && m === 'POST') {
      const b = await body(req), st = load(), mc = st.factories.find((x) => x.id === dm[1])?.machines.find((x) => x.id === dm[2]);
      if (!mc) return json(res, 404, { error: 'No such machine.' });
      if (b.clear) { mc.down = []; save(st); return json(res, 200, mc); }
      const ok = (d: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(String(d));
      if (!ok(b.from) || !ok(b.to) || b.to < b.from) return json(res, 400, { error: 'Down from and to, dates (YYYY-MM-DD), to on or after from.' });
      mc.down = [...(mc.down ?? []), { from: b.from, to: b.to, note: String(b.note ?? '') }];
      save(st); return json(res, 200, mc);
    }
    const fm = p.match(/^\/api\/factories\/([^/]+)\/machines(?:\/([^/]+)\/remove)?$/);
    if (fm && m === 'POST') {
      const b = await body(req), st = load(), f = st.factories.find((x) => x.id === fm[1]);
      if (!f) return json(res, 404, { error: 'No such factory.' });
      if (fm[2]) { f.machines = f.machines.filter((x) => x.id !== fm[2]); save(st); return json(res, 200, { removed: fm[2] }); }
      const t = st.machineTypes.find((x) => x.id === b.type);
      if (!b.name || !t || !MAKES.includes(b.make)) return json(res, 400, { error: `A machine needs a name, a machine type and a make (${MAKES.join(', ')}).` });
      const format = t.programs ? (t.cut === 'saw' ? 'ptx' : (b.format || (b.make === 'biesse' ? 'cix' : 'mpr'))) : null;
      if (format && !(t.cut === 'saw' ? ['ptx'] : ['mpr', 'cix']).includes(format)) return json(res, 400, { error: t.cut === 'saw' ? 'A beam saw reads a PTX pattern file.' : 'Programs are MPR (Homag, KDT) or CIX (Biesse, KDT).' });
      if (b.make === 'homag' && format === 'cix') return json(res, 400, { error: 'A Homag machine reads MPR.' });
      if (b.make === 'biesse' && format === 'mpr') return json(res, 400, { error: 'A Biesse machine reads CIX.' });
      const eff = num(b.efficiency_pct, 85), rate = num(b.per_hour, t.per_hour);
      if (eff <= 0 || eff > 100 || rate <= 0) return json(res, 400, { error: 'A rate above 0 an hour, and efficiency from 1 to 100%.' });
      const id = b.id || `${f.id.slice(0, 2)}-${t.id}-${f.machines.filter((x) => x.type === t.id).length + 1}`;
      const prev = f.machines.find((x) => x.id === id);
      // a beam saw: its blade, trims, narrowest strip and cutting height, as its optimiser is set
      let saw: SawSettings | undefined;
      if (t.cut === 'saw') {
        const was = prev?.saw ?? DEFAULT_SAW;
        saw = { kerf_mm: num(b.kerf_mm, was.kerf_mm), trim_mm: num(b.trim_mm, was.trim_mm), min_strip_mm: num(b.min_strip_mm, was.min_strip_mm), book_mm: num(b.book_mm, was.book_mm), phases: num(b.phases, was.phases ?? 4), note: b.saw_note != null ? String(b.saw_note) : was.note };
        if (!(saw.kerf_mm > 0 && saw.kerf_mm <= 10) || !(saw.trim_mm >= saw.kerf_mm && saw.trim_mm <= 50) || !(saw.min_strip_mm >= 0 && saw.min_strip_mm <= 300) || !(saw.book_mm >= 1 && saw.book_mm <= 200) || ![3, 4].includes(saw.phases ?? 4)) return json(res, 400, { error: 'A blade above 0 and up to 10 mm; trims at least the blade, up to 50 mm; narrowest strip 0 to 300 mm; cutting height 1 to 200 mm; a cut depth of 3 or 4 phases.' });
      }
      const mc: Machine = { id, name: b.name, type: t.id, make: b.make, format, per_hour: rate, efficiency_pct: eff, shifts: b.shifts ? num(b.shifts) : null, active: b.active !== false && b.active !== 'false', down: prev?.down ?? [], ...(saw ? { saw } : {}) };
      f.machines = [...f.machines.filter((x) => x.id !== id), mc];
      save(st); return json(res, 200, { ...mc, per_day: dayCapacity(f, mc) });
    }
    if (p === '/api/rules' && m === 'POST') {
      const b = await body(req), st = load();
      const flat = Object.fromEntries(Object.entries(b).filter(([k]) => k in st.rules && !['weights', 'programme', 'buffer', 'nest_by'].includes(k)).map(([k, v]) => [k, num(v)]));
      const r: Rules = { ...st.rules, ...flat, weights: { ...st.rules.weights, ...Object.fromEntries(Object.entries(b.weights ?? {}).map(([k, v]) => [k, num(v)])) }, programme: { ...st.rules.programme, ...Object.fromEntries(Object.entries(b.programme ?? {}).map(([k, v]) => [k, num(v)])) } };
      if (!(r.programme.short <= r.programme.standard && r.programme.standard <= r.programme.long)) return json(res, 400, { error: 'The programmes run short to long: 45, 55, 75.' });
      const bf = b.buffer ?? {};
      r.buffer = { ...st.rules.buffer, ...Object.fromEntries(['horizon_days', 'wait_days', 'min_gain_days', 'max_extra_days'].filter((k) => k in bf).map((k) => [k, num(bf[k])])),
        ...(bf.cross_region ? { cross_region: bf.cross_region } : {}), ...('reserve_for_urgent' in bf ? { reserve_for_urgent: bf.reserve_for_urgent === true || bf.reserve_for_urgent === 'true' } : {}) };
      if (!['never', 'late only', 'always'].includes(r.buffer.cross_region)) return json(res, 400, { error: 'Another region: never, late only or always.' });
      if (b.nest_by != null) { if (!['rules', 'agent'].includes(b.nest_by)) return json(res, 400, { error: 'Nest by the platform (rules) or the nesting agent (agent).' }); r.nest_by = b.nest_by; }
      if (r.buffer.horizon_days < 1 || r.buffer.horizon_days > 60 || r.buffer.wait_days < 0 || r.buffer.min_gain_days < 0 || r.buffer.max_extra_days < 0) return json(res, 400, { error: 'A horizon of 1 to 60 days; waiting, gain and extra days 0 or more.' });
      st.rules = r; save(st); return json(res, 200, r);
    }
    const om = p.match(/^\/api\/projects\/([^/]+)\/priority$/);
    if (om && m === 'POST') {
      const b = await body(req), st = load();
      if (!['normal', 'escalated', 'hold'].includes(b.priority)) return json(res, 400, { error: 'Priority is normal, escalated or hold.' });
      if (b.priority !== 'normal' && !b.by && b.priority) return json(res, 400, { error: 'Say who escalated or held it.' });
      const programme = b.programme ? num(b.programme) : null;
      if (programme && ![st.rules.programme.short, st.rules.programme.standard, st.rules.programme.long].includes(programme)) return json(res, 400, { error: `A programme is ${st.rules.programme.short}, ${st.rules.programme.standard} or ${st.rules.programme.long} days.` });
      if (programme && !b.by) return json(res, 400, { error: 'Say who set the programme.' });
      const o: Override = { priority: b.priority, note: String(b.note ?? ''), by: String(b.by ?? ''), at: new Date().toISOString(), programme };
      if (b.priority === 'normal' && !programme) delete st.overrides[om[1]]; else st.overrides[om[1]] = o;
      save(st); return json(res, 200, o);
    }

    // ---- the day
    if (p === '/api/plan' && (m === 'GET' || m === 'POST')) {
      const b = m === 'POST' ? await body(req) : {}, st = load();
      const date = b.date || url.searchParams.get('date') || await hb.today();
      const ps = await hb.projects(), fc = forecast(ps, st, date);
      return json(res, 200, { ...lean(fc.today), forecast: { from: fc.from, horizon: fc.horizon, slots: fc.slots }, projects: ps.map((x) => ({ id: x.id, city: x.city, status: x.status, r2p: x.r2p, moveIn: x.moveIn, dispatchDue: x.dispatchDue, factory: x.factory, lines: x.lines.length, bomVersion: x.bomVersion, promised: x.promised ?? null, escalations: x.escalations ?? [] })) });
    }
    // optimise: the system picks the day's projects, or plans only those given; then the batch (optimise.ts)
    if (p === '/api/optimise' && m === 'POST') {
      const b = await body(req), st = load();
      const date = b.date || await hb.today();
      const only = Array.isArray(b.projects) ? b.projects.map(String) : typeof b.projects === 'string' ? b.projects.split(',').map((x: string) => x.trim()) : undefined;
      const r = await optimise(st, await hb.projects(), { date, only, push: !!b.push, ledger: LEDGER() });
      if (!r.batch) return json(res, 409, { error: only?.length ? 'None of those projects can go to production today.' : 'Nothing can go to production today.', left: r.left, plan: lean(r.plan) });
      const { boms: _b, ...rest } = r.batch;
      return json(res, 200, { batch: rest, left: r.left, plan: lean(r.plan) });
    }
    // a run from a cut list: upload one (or take the sample), pick its projects and a saw, get the files (filerun.ts)
    if ((p === '/api/upload' || p === '/api/sample') && m === 'POST') {
      const b = p === '/api/upload' ? await body(req) : {};
      const u = p === '/api/upload' ? { ...saveUpload(String(b.name || 'cut list'), String(b.text ?? '')), name: String(b.name || 'cut list') } : { id: 'sample', ...readUpload('sample', SAMPLE) };
      return json(res, 200, { upload: u.id, name: u.name, parts: u.imp.parts.length, not_cut: u.imp.notCut.length, projects: projectsIn(u.imp) });
    }
    // a BOM beside the uploaded cut list (optional): written back with the counted sheets (bom.ts); clear: true drops it
    if (p === '/api/upload/bom' && m === 'POST') {
      const b = await body(req), id = String(b.upload ?? '');
      if (b.clear === true) { dropBom(id); return json(res, 200, { bom: null }); }
      return json(res, 200, { bom: attachBom(id, String(b.name || 'BOM'), String(b.text ?? '')) });
    }
    if (p === '/api/runs' && m === 'POST') {
      const b = await body(req), st = load();
      return json(res, 200, await makeFileRun(st, readUpload(String(b.upload ?? ''), SAMPLE), { projects: Array.isArray(b.projects) ? b.projects.map(String) : undefined, machine: String(b.machine ?? ''), agent: b.agent === true }));
    }
    if (p === '/api/runs' && m === 'GET') return json(res, 200, listRuns());
    const rn = p.match(/^\/api\/runs\/([A-Za-z0-9-]+)(\.zip|\/files\/(.+))?$/);
    if (rn && m === 'GET') {
      const dir = path.join(runsDir(), rn[1]);
      if (!fs.existsSync(path.join(dir, 'run.json'))) return json(res, 404, { error: 'No such run.' });
      if (rn[2] === '.zip') { res.writeHead(200, { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="${rn[1]}.zip"` }); res.end(runZip(rn[1])); return; }
      if (!rn[3]) return json(res, 200, JSON.parse(fs.readFileSync(path.join(dir, 'run.json'), 'utf8')));
      const f = path.resolve(dir, rn[3]);
      if (!f.startsWith(dir + path.sep) || !fs.existsSync(f)) return json(res, 404, { error: 'No such file.' });
      const type = f.endsWith('.pdf') ? 'application/pdf' : f.endsWith('.html') ? 'text/html; charset=utf-8' : f.endsWith('.json') ? 'application/json' : 'text/plain; charset=utf-8';
      res.writeHead(200, { 'content-type': type, ...(f.endsWith('.pdf') || f.endsWith('.html') || f.endsWith('.json') ? {} : { 'content-disposition': `attachment; filename="${path.basename(f)}"` }) }); res.end(fs.readFileSync(f)); return;
    }
    if (p === '/api/batches' && m === 'GET') return json(res, 200, load().batches);
    const bm = p.match(/^\/api\/batches\/([A-Za-z0-9-]+)(\/push|\.zip|\/files\/(.+))?$/);
    if (bm) {
      const dir = batchDir(bm[1]), meta = path.join(dir, 'batch.json');
      if (!fs.existsSync(meta)) return json(res, 404, { error: 'No such batch.' });
      const b = JSON.parse(fs.readFileSync(meta, 'utf8')) as Batch;
      if (bm[2] === '/push' && m === 'POST') {
        const st = load(), ps = await Promise.all(b.projects.map((x) => hb.project(x.id)));
        const r = await pushBatch(b, ps, st, LEDGER()); save(st); return json(res, 200, r);
      }
      if (bm[2] === '.zip') {
        res.writeHead(200, { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="${b.id}.zip"` });
        res.end(zip(walk(dir).map((f) => ({ name: f, text: fs.readFileSync(path.join(dir, f), 'utf8') })))); return;
      }
      if (bm[3]) {
        const f = path.resolve(dir, bm[3]);
        if (!f.startsWith(dir + path.sep) || !fs.existsSync(f)) return json(res, 404, { error: 'No such file.' });
        res.writeHead(200, { 'content-type': f.endsWith('.json') ? 'application/json' : f.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/plain; charset=utf-8' }); res.end(fs.readFileSync(f)); return;
      }
      return json(res, 200, { ...b, files: walk(dir).sort() });
    }
    return json(res, 404, { error: 'Not found.' });
  } catch (e) {
    return json(res, 500, { error: String((e as Error).message ?? e) });
  }
}

export function serve(port = PORT): Promise<http.Server> {
  const s = http.createServer((q, r) => { void handle(q, r); });
  return new Promise((ok, no) => { s.once('error', no); s.listen(port, '127.0.0.1', () => ok(s)); });
}

// run as the main file (npm start): compare as URLs, since the folder's name has a space (%20 in import.meta.url)
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = await serve();
  const a = s.address() as { port: number };
  console.log(`Factory planner on http://127.0.0.1:${a.port}/ (Homebook ${LEDGER()}, catalogue ${catalogue().source})`);
}
