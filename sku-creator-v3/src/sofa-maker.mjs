// SKU Creator V3, loop L1's sofa maker (PD, 12 Dec 2026: "anybody can pass any configuration or details of a sofa. The
// system should be able to take multiple passes through it, build a mesh around it, and actually build the final unit
// using the APIs"). A job is one sofa: its photos, its sizes if known, and a person's name.
//   propose  Claude reads the photos into a configuration of L1's kinds (src/rules/sofa.mjs) with numbers tuned off them,
//            says which camera each photo was taken from, and what the kinds can't show
//   pass     the sofa is built (src/sofa.mjs) and drawn (web/sofa3d.js) in a headless Chrome on this Mac, from each photo's
//            camera; Claude compares each pair and answers with number changes only; the changes are kept only if every
//            must rule still holds (a refused change is recorded, never forced)
//   approve  a named person takes the last pass: the GLB is made and kept with the job and in data/sofa/models
// Claude proposes and reviews; it never approves. Every call is on V3's key and ledger (src/claude.mjs), the job's own
// spend capped (default $6, never above V3's cap). Jobs live in .data/sofa/maker/<id>/ (not in git): photos, renders, job.
//   node src/sofa-maker.mjs pass <id>      what the server starts for a pass (minutes)
//   node src/sofa-maker.mjs glb <id>       what approve starts
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildSofa, checkSofa, normalise } from './sofa.mjs';
import { SOFA, FABRICS, ACCENTS, LEG_FINISHES, MODELS, RULES, L1_RULES_VERSION, SCOPE } from './rules/sofa.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROTOS = path.resolve(ROOT, '..');
export const DIR = path.join(ROOT, '.data/sofa/maker');
export const CAMERAS = ['front', 'quarter-left', 'quarter-right', 'side-left', 'side-right', 'arm-left', 'top'];
const JOB_CAP_USD = 6;   // a job's Claude spend (Claude's pick, PD's to change)
const MAX_PASSES = 8;

const jobDir = (id) => { if (!/^[a-z0-9-]{6,40}$/.test(id)) throw new Error('no such job'); return path.join(DIR, id); };
const jobFile = (id) => path.join(jobDir(id), 'job.json');
export function get(id) { const f = jobFile(id); if (!fs.existsSync(f)) throw new Error('no such job'); return JSON.parse(fs.readFileSync(f, 'utf8')); }
const save = (j) => { fs.mkdirSync(jobDir(j.id), { recursive: true }); j.updated = new Date().toISOString(); fs.writeFileSync(jobFile(j.id), JSON.stringify(j, null, 1)); return j; };
export const list = () => (fs.existsSync(DIR) ? fs.readdirSync(DIR) : []).filter((d) => fs.existsSync(path.join(DIR, d, 'job.json')))
  .map((d) => { const j = get(d); return { id: j.id, name: j.name, by: j.by, state: j.state, passes: j.passes.length, score: j.passes.at(-1)?.score ?? null, spent: spentOn(j.id), approved: j.approved ?? null, updated: j.updated }; })
  .sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
/** a person's name: never Claude's or an agent's */
const person = (by) => { const n = String(by ?? '').trim().slice(0, 60); if (!n || /claude|agent|\bai\b|bot/i.test(n)) throw new Error('a person, by name'); return n; };

/** what this job's Claude calls have cost, from V3's ledger */
export function spentOn(id) {
  const f = path.join(ROOT, '.data/claude-spend.jsonl');
  if (!fs.existsSync(f)) return 0;
  let usd = 0; for (const l of fs.readFileSync(f, 'utf8').split('\n')) { if (!l.includes(id)) continue; try { const r = JSON.parse(l); if (r.run === id) usd += r.cost ?? 0; } catch {} }
  return Math.round(usd * 1000) / 1000;
}

/** a new job: a sofa's photos (jpeg or png, data URLs or base64), what is known of its size, a note, who starts it */
export function create({ name, by, photos = [], dims = {}, notes = '' } = {}) {
  const who = person(by);
  if (SCOPE.paused) throw new Error(SCOPE.paused.text);
  if (!photos.length || photos.length > 10) throw new Error('one to ten photos');
  const id = `${String(name ?? 'sofa').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'sofa'}-${Date.now().toString(36)}`;
  const dir = jobDir(id); fs.mkdirSync(path.join(dir, 'photos'), { recursive: true });
  const kept = photos.map((p, i) => {
    const m = /^data:image\/(jpeg|jpg|png);base64,(.*)$/s.exec(p.data ?? '') ?? [null, /png$/i.test(p.name ?? '') ? 'png' : 'jpeg', p.data ?? ''];
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length < 1000 || buf.length > 15 << 20) throw new Error(`photo ${i + 1}: not an image of a usable size`);
    const ext = m[1] === 'png' ? 'png' : 'jpg', f = path.join(dir, 'photos', `p${i + 1}.${ext}`);
    fs.writeFileSync(f, buf);
    try { execFileSync('sips', ['-Z', '1400', f], { stdio: 'ignore' }); } catch {}   // Claude reads ~1,400 px at most
    return { file: `p${i + 1}.${ext}`, name: String(p.name ?? '').slice(0, 80) };
  });
  const num = (v, a, b) => (v === '' || v == null || !Number.isFinite(+v) ? null : Math.max(a, Math.min(b, Math.round(+v))));
  const d = { seats: num(dims.seats, 1, 3), W: num(dims.W, 500, 3500), D: num(dims.D, 500, 1500), H: num(dims.H, 500, 1400), seatH: num(dims.seatH, 300, 600) };
  return save({ id, name: String(name ?? '').slice(0, 120) || 'A sofa', by: who, created: new Date().toISOString(), photos: kept, dims: d, notes: String(notes).slice(0, 2000),
    state: 'new', capUsd: JOB_CAP_USD, rulesVersion: L1_RULES_VERSION, proposal: null, config: null, passes: [], log: [] });
}

// what Claude is told L1 can build: every kind with its numbers, the covers, the trims, the sizes and the rules
function rulebook() {
  const strip = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'src' && !/Src$/.test(k)));
  return {
    sizesBySeats: Object.fromEntries([1, 2, 3].map((n) => [n, { W: SOFA.size[n].W, D: SOFA.size[n].D, H: SOFA.size[n].H }])), seatH: SOFA.seatH, seatPerPersonMin: SOFA.seatPerPerson.min, seatDepth: SOFA.seatDepth,
    arm: Object.fromEntries(Object.entries(SOFA.arm).map(([k, v]) => [k, strip(v)])), seat: Object.fromEntries(Object.entries(SOFA.seat).map(([k, v]) => [k, strip(v)])),
    back: Object.fromEntries(Object.entries(SOFA.back).map(([k, v]) => [k, strip(v)])), legs: Object.fromEntries(Object.entries(SOFA.legs).map(([k, v]) => [k, strip(v)])),
    fabrics: Object.fromEntries(Object.entries(FABRICS).map(([k, v]) => [k, { label: v.label, kind: v.kind, shades: v.shades }])),
    accents: Object.fromEntries(Object.entries(ACCENTS).map(([k, v]) => [k, v.label])), legFinishes: Object.fromEntries(Object.entries(LEG_FINISHES).map(([k, v]) => [k, v.colour])),
    throws: Object.keys(SOFA.throws).filter((k) => k !== 'src'), models: MODELS, rules: RULES.map((r) => `${r.must ? 'must' : 'good'}: ${r.text}`),
  };
}
const GUIDE = `L1 builds a sofa from kinds: an arm, a seat, a back, legs, a cover (fabric and shade), a trim (accent) and throw cushions, at a size. Each soft part's puffiness is numbers in its kind: radius (edge rounding, mm), crown {x,y,z} (how far each face swells at its middle, mm), plateau {m,q} (the swell's profile (1-u^m)^q: m 2 a dome, m 3 to 4 full and flat-topped), wrinkle (mm of soft unevenness), creases (mm deep, folds from each corner), and for arms w, h, flare (lean out at the top, mm). A configuration picks one kind of each and may tune any number of its kinds (the tune object: {arm:{...}, seat:{...}, back:{...}, legs:{...}}, same keys as the kind, nested one level for crown, plateau and a pillow arm's top), each held to 0.4 to 2.5 times the rulebook's. A shade is one of the fabric's named shades or a colour "#rrggbb". Sizes in mm. Never invent a kind, a key or a trim the rulebook doesn't have: say what can't be shown under gaps.`;
const img = (f) => ({ type: 'image', source: { type: 'base64', media_type: f.endsWith('png') ? 'image/png' : 'image/jpeg', data: fs.readFileSync(f).toString('base64') } });
const parseJSON = (t) => JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));

async function claude(j, content, use) {
  const { call, spent, CAP_USD } = await import('./claude.mjs');
  if (spentOn(j.id) + 0.4 > j.capUsd) throw new Error(`this job's cap: $${spentOn(j.id).toFixed(2)} of $${j.capUsd} spent`);
  if (spent().usd + 0.4 > CAP_USD) throw new Error('V3 is at its Claude cap');
  const { msg, usage } = await call({ max_tokens: 16000, thinking: { type: 'adaptive' }, output_config: { effort: 'medium' }, messages: [{ role: 'user', content }] }, { use, run: j.id });
  return { text: msg.content.filter((b) => b.type === 'text').map((b) => b.text).join(''), cost: usage.cost };
}
/** a configuration from Claude's answer, normalised and checked: {config, checks, must} */
function settle(base, change = {}) {
  const tune = { ...(base.tune ?? {}) };
  for (const [g, t] of Object.entries(change.tune ?? {})) tune[g] = { ...(tune[g] ?? {}), ...Object.fromEntries(Object.entries(t ?? {}).map(([k, v]) => [k, v && typeof v === 'object' && tune[g]?.[k] && typeof tune[g][k] === 'object' ? { ...tune[g][k], ...v } : v])) };
  const config = normalise({ ...base, ...(change.config ?? {}), model: MODELS[change.base] ? change.base : base.model, tune });
  const checks = checkSofa(buildSofa(config));
  return { config, checks, must: checks.filter((r) => r.must && !r.ok).map((r) => `${r.id} (${r.got})`) };
}

/** Claude reads the photos into a first configuration (about a minute) */
export async function propose(id) {
  let j = get(id);
  j.state = 'proposing'; save(j);
  try {
    const content = [{ type: 'text', text: `${GUIDE}\n\nThe rulebook, with the four sofas it was read from as models:\n${JSON.stringify(rulebook())}` }];
    j.photos.forEach((p, i) => content.push({ type: 'text', text: `Photo ${i + 1}${p.name ? ` (${p.name})` : ''}:` }, img(path.join(jobDir(id), 'photos', p.file))));
    content.push({ type: 'text', text: `The sofa: ${j.name}. Sizes known (mm, null where not): ${JSON.stringify(j.dims)}. Notes: ${j.notes || 'none'}.

First: if this sofa's look comes from draped, quilted or slouchy upholstery (a cover that hangs over the frame, folds in layers or slumps, not a shape that holds), L1 does not build it; answer only {"out": "<what in the photos makes it so>"}.

Otherwise, read the photos into the configuration that will look most like this sofa. Pick the base model closest to it, then every choice, then tune the numbers that make its shape and puffiness match (how full the cushions are, how round the edges, how the cover creases). Use the known sizes as given; estimate the rest from the photos at that scale, keeping inside the sizes sofas of its seats are sold at. For each photo say which of our cameras is closest (${CAMERAS.join(', ')}) or "skip" for a swatch, a sheet or a room shot.

Answer only with JSON: {"base": "<model id>", "config": {"seats":n,"cushions":n,"W":mm,"D":mm,"H":mm,"seatH":mm,"arm":"","seat":"","back":"","legs":"","legFinish":"","fabric":"","shade":"","accent":"","throws":""}, "tune": {...}, "views": [{"photo": 1, "camera": "", "why": ""}], "sources": {"<key>": "given|photo|assumed"}, "gaps": ["..."], "notes": "..."}` });
    const { text, cost } = await claude(j, content, 'sofa-maker-propose');
    const a = parseJSON(text);
    if (a.out) { j = get(id); j.state = 'out'; j.proposal = { at: new Date().toISOString(), out: String(a.out).slice(0, 500), cost };
      j.log.push({ at: new Date().toISOString(), what: `out of what L1 builds: ${j.proposal.out}. ${SCOPE.outText}`, cost }); return save(j); }
    const s = settle({ model: MODELS[a.base] ? a.base : 'capria', ...(j.dims.seats ? { seats: j.dims.seats } : {}) }, a);
    j = get(id);
    j.proposal = { at: new Date().toISOString(), base: a.base, views: (a.views ?? []).filter((v) => j.photos[v.photo - 1] && CAMERAS.includes(v.camera)), sources: a.sources ?? {}, gaps: a.gaps ?? [], notes: a.notes ?? '', cost, raw: a, must: s.must };
    j.config = s.config; j.state = s.must.length ? 'proposed-with-problems' : 'proposed';
    j.log.push({ at: new Date().toISOString(), what: `proposed${s.must.length ? `; must rules not met: ${s.must.join(', ')}` : ''}`, cost });
    return save(j);
  } catch (e) { j = get(id); j.state = 'failed'; j.log.push({ at: new Date().toISOString(), what: `proposal failed: ${e.message}` }); save(j); throw e; }
}

/** start a pass in its own process (minutes): the page follows the job */
export function startPass(id) {
  const j = get(id);
  if (j.state === 'out') throw new Error(SCOPE.outText);
  if (!j.config) throw new Error('propose first');
  if (j.running) throw new Error('a pass is running');
  if (j.passes.length >= MAX_PASSES) throw new Error(`${MAX_PASSES} passes is the most a job takes`);
  if (j.approved) throw new Error('approved: start a new job to change it');
  j.running = { what: 'pass', since: new Date().toISOString() }; save(j);
  spawn(process.execPath, [fileURLToPath(import.meta.url), 'pass', id], { cwd: ROOT, detached: true, stdio: 'ignore' }).unref();
  return j;
}
export function approve(id, { by } = {}) {
  const who = person(by), j = get(id);
  if (!j.passes.length) throw new Error('run at least one pass first');
  if (j.running) throw new Error('a pass is running');
  j.approved = { by: who, at: new Date().toISOString(), pass: j.passes.length, config: j.config }; j.running = { what: 'glb', since: new Date().toISOString() }; j.state = 'approved';
  j.log.push({ at: j.approved.at, what: `approved by ${who} at pass ${j.passes.length}; making its GLB` }); save(j);
  spawn(process.execPath, [fileURLToPath(import.meta.url), 'glb', id], { cwd: ROOT, detached: true, stdio: 'ignore' }).unref();
  return j;
}
export const fileOf = (id, rel) => { if (!/^(photos\/p\d+\.(jpg|png)|renders\/pass-\d+\/[a-z-]+\.png|model\.glb)$/.test(rel)) throw new Error('not a job file'); return path.join(jobDir(id), rel); };

/* ---------------- what runs in its own process ---------------- */
const b64url = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function withPage(config, fn) {
  const { server } = await import('./server.mjs');
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { launch } = await import(path.join(PROTOS, 'tools/release/chrome.mjs'));
  const page = await launch({ profile: path.join(ROOT, '.data/sofa/chrome-maker-' + process.pid), width: 1000, height: 1000 });
  try {
    await page.go(`http://127.0.0.1:${server.address().port}/sofa.html?bare=1&cfg=${b64url(config)}`);
    await page.until('window.SOFA && window.SOFA.ready', { timeoutMs: 120000 });
    await page.eval('window.SOFA.ready', { timeoutMs: 300000 });
    return await fn(page);
  } finally { await page.close(); server.close(); fs.rmSync(path.join(ROOT, '.data/sofa/chrome-maker-' + process.pid), { recursive: true, force: true }); }
}
const views = (j) => { const v = j.proposal?.views ?? []; return v.length ? v : [{ photo: 1, camera: 'quarter-left' }]; };

async function runPass(id) {
  let j = get(id);
  const n = j.passes.length + 1, out = path.join(jobDir(id), 'renders', `pass-${n}`), used = j.config;
  fs.mkdirSync(out, { recursive: true });
  try {
    const cams = [...new Set(views(j).map((v) => v.camera))];
    await withPage(used, async (page) => {
      for (const c of cams) { await page.eval(`window.SOFA.camera(${JSON.stringify(c)})`); await new Promise((r) => setTimeout(r, 300)); await page.eval('window.SOFA.frame()'); await page.shot(path.join(out, `${c}.png`)); }
    });
    const content = [{ type: 'text', text: `${GUIDE}\n\nThe rulebook:\n${JSON.stringify(rulebook())}\n\nThe configuration drawn now:\n${JSON.stringify(used)}` }];
    for (const v of views(j)) content.push({ type: 'text', text: `Photo ${v.photo} of the real sofa:` }, img(path.join(jobDir(id), 'photos', j.photos[v.photo - 1].file)), { type: 'text', text: `Our render from the ${v.camera} camera:` }, img(path.join(out, `${v.camera}.png`)));
    content.push({ type: 'text', text: `The sofa: ${j.name}. Sizes known: ${JSON.stringify(j.dims)}. ${n > 1 ? `Earlier passes' scores: ${j.passes.map((p) => p.score).join(', ')}.` : ''}

Compare each render with its photo. Ignore the background, captions and framing. Then change the configuration so the next render looks more like the sofa: its proportions, how full and soft each part is, the cover's colour and the trims. Only the rulebook's kinds and keys; at most 8 changes, the most visible first, each something you can see in a photo. Leave a known size as given.

Answer only with JSON: {"score": <0 to 10, how like the sofa and how photoreal the renders are>, "changes": [{"what": "", "why": ""}], "config": {<only the choices or sizes that change>}, "tune": {<only the numbers that change>}, "gaps": ["what the kinds can't show"]}` });
    const { text, cost } = await claude(j, content, 'sofa-maker-pass');
    const a = parseJSON(text);
    for (const k of ['W', 'D', 'H', 'seatH', 'seats']) if (j.dims[k] != null && a.config) delete a.config[k];   // a known size stays
    const s = settle(used, a);
    j = get(id);
    const kept = !s.must.length;
    j.passes.push({ n, at: new Date().toISOString(), config: used, cameras: cams, score: a.score ?? null, changes: a.changes ?? [], gaps: a.gaps ?? [], cost, kept, refused: kept ? null : s.must });
    if (kept) j.config = s.config;
    j.state = 'ready'; delete j.running;
    j.log.push({ at: new Date().toISOString(), what: `pass ${n}: score ${a.score ?? '?'}; ${kept ? `${(a.changes ?? []).length} changes kept` : `changes refused, must rules: ${s.must.join(', ')}`}`, cost });
    save(j);
  } catch (e) { j = get(id); delete j.running; j.state = 'ready'; j.log.push({ at: new Date().toISOString(), what: `pass ${n} failed: ${e.message}` }); save(j); throw e; }
}
async function makeGlb(id) {
  let j = get(id);
  try {
    const b64 = await withPage(j.approved.config, (page) => page.eval('window.SOFA.glb()', { timeoutMs: 300000 }));
    const f = path.join(jobDir(id), 'model.glb'); fs.writeFileSync(f, Buffer.from(b64, 'base64'));
    const lib = path.join(ROOT, 'data/sofa/models', `maker-${id}.glb`); fs.mkdirSync(path.dirname(lib), { recursive: true }); fs.copyFileSync(f, lib);
    j = get(id); delete j.running; j.glb = { file: 'model.glb', library: path.relative(ROOT, lib), mb: Math.round(fs.statSync(f).size / 1e5) / 10 };
    j.log.push({ at: new Date().toISOString(), what: `GLB made: ${j.glb.library}, ${j.glb.mb} MB` }); save(j);
  } catch (e) { j = get(id); delete j.running; j.log.push({ at: new Date().toISOString(), what: `GLB failed: ${e.message}` }); save(j); throw e; }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, id] = process.argv.slice(2);
  try {
    if (cmd === 'pass') await runPass(id);
    else if (cmd === 'glb') await makeGlb(id);
    else if (cmd === 'propose') console.log(JSON.stringify((await propose(id)).proposal, null, 1));
    else if (cmd === 'list') console.table(list());
    else { console.log('node src/sofa-maker.mjs pass|glb|propose <id> | list'); process.exitCode = 1; }
  } catch (e) { console.error(e.message); process.exitCode = 1; }
  process.exit();
}
