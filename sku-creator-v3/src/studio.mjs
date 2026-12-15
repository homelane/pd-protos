// SKU Creator V3: the CAD studio (PD, 11 Dec 2026: "build tools using Claude, where you can upload the CAD files and it
// builds out the details completely. All you have to do is ingest it."). A person drops in a maker's file and approves at
// the end; between, the studio does the work:
//   1 ingest   code: a zip opened, the 3D file found and meshed (Hettich's ACIS DXF by src/cad/acis.mjs; STEP, IGES and
//              BREP by OpenCascade, src/cad/occt.mjs). A drawing or photo (no CAD published, e.g. Spitze) goes to step 2.
//   2 read     Claude: the maker's page and sheets, the mesh's facts and pictures of it, into the part's spec: what it is,
//              its numbers with sources, how it sits in a V3 unit (its axes to V3's), where it fixes, how it moves. From a
//              drawing it also proposes the part's shape as boxes and cylinders, marked drawn from the drawing.
//   3 check    code: the spec against the mesh (a true rotation, its sizes, a handle's pitch against the holes, the moving
//              part neither empty nor all); then Claude's review of the page's pictures of it closed and open.
//   4 approve  a person, by name: the part goes into the parts library (data/hardware/), which the Hardware page and the
//              units draw from. Claude never approves.
// Each job lives in .data/studio/<id>/. Every Claude call is on V3's ledger and cap (src/claude.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runAgent, call } from './claude.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, '.data/studio'), LIB = path.join(ROOT, 'data/hardware');
const jobDir = (id) => { if (!/^[a-z0-9-]+$/.test(id)) throw new Error('bad job id'); return path.join(DIR, id); };
const rd = (id, f, d = null) => { const p = path.join(jobDir(id), f); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : d; };
const wr = (id, f, x) => fs.writeFileSync(path.join(jobDir(id), f), JSON.stringify(x, null, f === 'mesh.json' ? 0 : 1));
const r2 = (x) => Math.round(x * 100) / 100;
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'part';

export const KINDS = ['hinge', 'mounting-plate', 'drawer-side', 'runner', 'handle', 'knob', 'profile', 'lift', 'fitting', 'other'];

// ---------- jobs
export function list() {
  if (!fs.existsSync(DIR)) return [];
  return fs.readdirSync(DIR).filter((d) => fs.existsSync(path.join(DIR, d, 'job.json'))).sort().reverse().map((id) => ({ ...rd(id, 'job.json'), spec: rd(id, 'spec.json') ? { name: rd(id, 'spec.json').name, kind: rd(id, 'spec.json').kind } : null }));
}
export function get(id) {
  return { ...rd(id, 'job.json'), facts: rd(id, 'facts.json'), spec: rd(id, 'spec.json'), checks: rd(id, 'checks.json'), review: rd(id, 'review.json'), hasMesh: fs.existsSync(path.join(jobDir(id), 'mesh.json')) };
}
export const meshFile = (id) => path.join(jobDir(id), 'mesh.json');
const setJob = (id, patch) => { const j = { ...rd(id, 'job.json'), ...patch, updated: new Date().toISOString() }; wr(id, 'job.json', j); return j; };

/** a new job from uploaded files ({ name, data: base64 }), with the maker's page if the person has it */
export async function create({ files = [], url = '', note = '', by = '' }) {
  if (!files.length) throw new Error('no file');
  const id = `${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}-${slug(files[0].name.replace(/\.[^.]+$/, ''))}`;
  const d = jobDir(id), src = path.join(d, 'source');
  fs.mkdirSync(src, { recursive: true });
  for (const f of files) {
    const name = path.basename(f.name).replace(/[^\w.\- ]/g, '_');
    fs.writeFileSync(path.join(src, name), Buffer.from(f.data, 'base64'));
    // a zip opens into its own folder (untrusted: unzip only extracts, nothing in it runs)
    if (/\.zip$/i.test(name)) spawnSync('unzip', ['-o', '-q', name, '-d', `${name}.d`], { cwd: src });
  }
  setJob(id, { id, created: new Date().toISOString(), url: String(url).slice(0, 500), note: String(note).slice(0, 2000), by: String(by).slice(0, 80), state: 'uploaded', files: files.map((f) => f.name) });
  await ingest(id);
  return get(id);
}

// ---------- 1 ingest
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
function pick(id) {
  const all = walk(path.join(jobDir(id), 'source')), rel = (f) => path.relative(path.join(jobDir(id), 'source'), f);
  const by = (re) => all.filter((f) => re.test(f));
  const acis = by(/\.dxf$/i).filter((f) => fs.readFileSync(f, 'latin1').includes('AcDbModelerGeometry')).sort((a, b) => /3d/i.test(b) - /3d/i.test(a));
  const step = by(/\.(stp|step)$/i), iges = by(/\.(igs|iges)$/i), brep = by(/\.brep$/i);
  const pictures = by(/\.(png|jpe?g|webp)$/i), pdfs = by(/\.pdf$/i);
  if (step[0]) return { kind: 'step', file: step[0], rel: rel(step[0]) };
  if (iges[0]) return { kind: 'iges', file: iges[0], rel: rel(iges[0]) };
  if (brep[0]) return { kind: 'brep', file: brep[0], rel: rel(brep[0]) };
  if (acis[0]) return { kind: 'acis', file: acis[0], rel: rel(acis[0]) };
  if (pictures.length || pdfs.length) return { kind: 'drawing', pictures: pictures.map(rel), pdfs: pdfs.map(rel) };
  return { kind: 'none', found: all.map(rel) };
}

/** the mesh's facts, for Claude and the checks: size, solids, round faces grouped (holes, a handle's legs) */
export function factsOf(m) {
  const P = m.positions, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i + k]); hi[k] = Math.max(hi[k], P[i + k]); }
  // round faces: same radius and parallel axis, centres apart along the part (a handle's two legs: its pitch)
  const groups = [];
  for (const c of m.cylinders ?? []) {
    const g = groups.find((x) => Math.abs(x.r - c.r) < 0.05 && Math.abs(Math.abs(x.axis[0] * c.axis[0] + x.axis[1] * c.axis[1] + x.axis[2] * c.axis[2]) - 1) < 1e-3);
    if (g) { if (!g.centres.some((p) => Math.hypot(...p.map((v, k) => v - c.center[k]) .map((d, k) => d * (1 - Math.abs(g.axis[k])))) < 0.5)) g.centres.push(c.center); } else groups.push({ r: c.r, axis: c.axis, centres: [c.center] });
  }
  for (const g of groups) { g.spans = []; for (let i = 0; i < g.centres.length; i++) for (let j = i + 1; j < g.centres.length; j++) g.spans.push(r2(Math.hypot(...g.centres[i].map((v, k) => (v - g.centres[j][k]) * (1 - Math.abs(g.axis[k])))))); g.spans = [...new Set(g.spans)].sort((a, b) => a - b).slice(0, 12); }
  return { bbox: [lo.map(r2), hi.map(r2)], size: hi.map((v, k) => r2(v - lo[k])), solids: m.solids, faces: m.faces, triangles: m.indices.length / 3, round: groups.filter((g) => g.r > 0.4).sort((a, b) => b.centres.length - a.centres.length).slice(0, 12) };
}

export async function ingest(id) {
  const p = pick(id);
  let m = null;
  try {
    if (p.kind === 'acis') { const { meshAcisDxf } = await import('./cad/acis.mjs'); m = meshAcisDxf(fs.readFileSync(p.file, 'latin1')); }
    else if (['step', 'iges', 'brep'].includes(p.kind)) { const { meshOcct } = await import('./cad/occt.mjs'); m = await meshOcct(fs.readFileSync(p.file), p.kind); }
  } catch (e) { return setJob(id, { state: 'failed', error: `ingest: ${e.message}`, source: p }); }
  if (m) {
    wr(id, 'mesh.json', { positions: m.positions.map(r2), indices: m.indices, from: p.rel });
    wr(id, 'facts.json', factsOf(m));
    return setJob(id, { state: 'meshed', source: { kind: p.kind, rel: p.rel } });
  }
  if (p.kind === 'drawing') return setJob(id, { state: 'drawing', source: p });
  return setJob(id, { state: 'failed', error: `no 3D file, drawing or picture in it (${(p.found ?? []).slice(0, 8).join(', ')})`, source: p });
}

// ---------- 2 read (Claude)
const SPEC_SHAPE = `{
  "kind": one of ${JSON.stringify(KINDS)},
  "name": "maker's own name for the part", "maker": "...", "article": "the article number sold (and the CAD's, if another)",
  "numbers": { "<what>": { "value": number or text, "unit": "mm|kg|deg|...", "source": "url or 'the CAD' or 'the drawing'", "quote": "the wording it was read from" } },
  "notPublished": ["what V3 would want that the maker does not say"],
  "frame": { "right": [x,y,z], "up": [x,y,z], "front": [x,y,z] },   // each a unit vector IN THE MAKER'S FILE's axes, saying which of its directions is V3's right (+x), up (+y) and towards the front of the unit (+z), seen from the front of a cabinet with the part fitted in its usual place (a hinge on the LEFT side panel; a drawer side, runner or handle on its own; a handle level, legs into the front)
  "origin": [x,y,z],          // in the file's axes: the point V3 places the part by (a hinge's cup centre on the door's back face; a plate's screw line on the side; a runner's front end at the cabinet's front edge; a handle's mid-point between its holes on the front's face; a drawer side's front bottom corner)
  "mounts": [ { "what": "screw|cup|hole|clip|...", "at": [x,y,z], "normal": [x,y,z], "d": hole diameter mm or null } ],
  "motion": null or { "type": "rotate|slide", "axis": [x,y,z], "point": [x,y,z], "range": [from, to] (deg or mm), "moving": { "axis": "x|y|z", "side": "<" or ">", "value": number } },  // the moving part as the triangles on one side of a plane in the file's axes (a hinge's cup and flange; a runner's inner members)
  "pitch": a handle's hole centres in mm, or null,
  "use": "which V3 slot this part fills and on which units, in one line",
  "shape": only for a drawing: [ { "type": "box", "min": [x,y,z], "max": [x,y,z] } | { "type": "cyl", "a": [x,y,z], "b": [x,y,z], "r": mm } ] in mm, V3's axes (x right, y up, z front), the part's own origin at its "origin"; leave out for a CAD file
}`;
const READ_SYSTEM = `You are SKU Creator V3's CAD studio reader. A person has given a maker's part: a 3D CAD file already meshed by code (you get its facts and pictures of it from three sides with its axes drawn: x red, y green, z blue), or only a drawing or photo when the maker publishes no CAD. Work out the part's spec for V3: what it is, its numbers each with its source (the maker's page and sheets: use web search and fetch; the CAD itself; the drawing), how it sits in a V3 unit and how it moves. Read V3's docs/hardware.md and src/makers.mjs first for what V3 already knows and how it names things. Never present a number you did not read as published: say 'the CAD' when it is measured from the mesh, and list what is not published. Check your frame against the facts: the sizes you state must match the mesh's size along the axes you map them to. Finish with the spec as JSON in finish's proposal, in this shape:\n${SPEC_SHAPE}\nYou only propose: a person approves.`;

export async function read(id, { images = [] } = {}) {
  const j = rd(id, 'job.json'), facts = rd(id, 'facts.json');
  setJob(id, { state: 'reading' });
  const content = [];
  for (const d of images.slice(0, 6)) content.push({ type: 'image', source: { type: 'base64', media_type: d.startsWith('data:image/jpeg') ? 'image/jpeg' : 'image/png', data: d.replace(/^data:image\/\w+;base64,/, '') } });
  if (j.source?.kind === 'drawing') {
    for (const p of (j.source.pictures ?? []).slice(0, 4)) { const b = fs.readFileSync(path.join(jobDir(id), 'source', p)); if (b.length < 4.5e6) content.push({ type: 'image', source: { type: 'base64', media_type: /\.png$/i.test(p) ? 'image/png' : /\.webp$/i.test(p) ? 'image/webp' : 'image/jpeg', data: b.toString('base64') } }); }
    for (const p of (j.source.pdfs ?? []).slice(0, 1)) { const b = fs.readFileSync(path.join(jobDir(id), 'source', p)); if (b.length < 20e6) content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: b.toString('base64') } }); }
  }
  content.push({ type: 'text', text: `Part: ${j.files.join(', ')}${j.url ? `\nThe maker's page: ${j.url}` : ''}${j.note ? `\nThe person's note: ${j.note}` : ''}\n${facts ? `The mesh's facts (the file's own axes, mm): ${JSON.stringify(facts)}` : 'No CAD: only the drawing or photo above. Propose the shape too.'}` });
  const tools = [
    { name: 'read_v3', description: "Read a text file of SKU Creator V3 (docs/hardware.md, src/makers.mjs, src/rules/*.mjs).", input_schema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] },
      run: ({ path: p }) => { const f = path.resolve(ROOT, p); if (!f.startsWith(path.join(ROOT, 'src')) && !f.startsWith(path.join(ROOT, 'docs'))) throw new Error('only src and docs'); return fs.readFileSync(f, 'utf8').slice(0, 60000); } },
    { name: 'check_spec', description: "Run V3's code checks on a draft spec against the mesh (sizes along your frame, the rotation, the pitch against the holes, the moving part). Use it before finishing.", input_schema: { type: 'object', properties: { spec: { type: 'object' } }, required: ['spec'] },
      run: ({ spec }) => JSON.stringify(checkSpec(id, spec).map((c) => `${c.ok ? 'ok' : c.severity === 'must' ? 'FAILS' : 'warn'} ${c.rule}: ${c.says}`)) },
  ];
  const serverTools = [{ type: 'web_search_20260209', name: 'web_search', max_uses: 8 }, { type: 'web_fetch_20260209', name: 'web_fetch', max_uses: 12 }];
  const r = await runAgent({ name: `studio-${id.slice(15, 40)}`, use: 'studio', system: READ_SYSTEM, content, tools, serverTools, maxTurns: 30, effort: 'high' });
  const spec = r.result?.proposal ?? null;
  if (spec) { spec.read = { run: r.id, cost: r.cost, at: new Date().toISOString(), summary: r.result.summary }; wr(id, 'spec.json', spec); }
  if (spec?.shape && !fs.existsSync(meshFile(id))) { const m = shapeMesh(spec.shape); wr(id, 'mesh.json', { positions: m.positions, indices: m.indices, from: 'drawn from the drawing (Claude, checked by a person)', v3frame: true }); wr(id, 'facts.json', factsOf({ ...m, solids: spec.shape.length, faces: 0 })); }
  if (spec) wr(id, 'checks.json', checkSpec(id, spec));
  setJob(id, { state: spec ? 'read' : 'failed', error: spec ? null : r.error ?? 'no spec', cost: (j.cost ?? 0) + r.cost });
  return get(id);
}

// a drawing's proposed shape (V3's axes) to triangles: boxes and cylinders
export function shapeMesh(shape) {
  const positions = [], indices = [];
  const quad = (a, b, c, d) => { const k = positions.length / 3; positions.push(...a, ...b, ...c, ...d); indices.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  for (const s of shape) {
    if (s.type === 'box') {
      const [x0, y0, z0] = s.min, [x1, y1, z1] = s.max;
      quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]); quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
      quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]); quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
      quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]); quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
    } else if (s.type === 'cyl') {
      const a = s.a, b = s.b, d = b.map((v, k) => v - a[k]), L = Math.hypot(...d), n = d.map((v) => v / L);
      const t = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], u0 = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]], ul = Math.hypot(...u0), u = u0.map((v) => v / ul);
      const w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]], N = 24;
      const at = (o, i) => { const th = (i / N) * Math.PI * 2; return o.map((v, k) => v + s.r * (Math.cos(th) * u[k] + Math.sin(th) * w[k])); };
      for (let i = 0; i < N; i++) { quad(at(a, i), at(a, i + 1), at(b, i + 1), at(b, i)); const k = positions.length / 3; positions.push(...a, ...at(a, i + 1), ...at(a, i), ...b, ...at(b, i), ...at(b, i + 1)); indices.push(k, k + 1, k + 2, k + 3, k + 4, k + 5); }
    }
  }
  return { positions: positions.map(r2), indices, cylinders: shape.filter((s) => s.type === 'cyl').map((s) => { const d = s.b.map((v, k) => v - s.a[k]), L = Math.hypot(...d); return { center: s.a, axis: d.map((v) => r2(v / L)), r: s.r }; }) };
}

// ---------- 3 check (code)
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export function checkSpec(id, spec) {
  const out = [], add = (rule, ok, says, severity = 'must') => out.push({ rule, ok: !!ok, severity, says });
  const m = fs.existsSync(meshFile(id)) ? JSON.parse(fs.readFileSync(meshFile(id), 'utf8')) : null, facts = rd(id, 'facts.json');
  add('studio.kind', KINDS.includes(spec?.kind), `kind is one of V3's: ${spec?.kind}`);
  add('studio.sources', Object.values(spec?.numbers ?? {}).every((n) => n && n.source), 'every number says where it is from');
  const F = spec?.frame;
  const v3 = m?.v3frame || spec?.shape;
  if (!v3) {
    const ok = F && [F.right, F.up, F.front].every((v) => Array.isArray(v) && Math.abs(Math.hypot(...v) - 1) < 0.02);
    add('studio.frame.unit', ok, 'right, up and front are unit vectors');
    if (ok) {
      add('studio.frame.square', Math.abs(dot(F.right, F.up)) < 0.02 && Math.abs(dot(F.right, F.front)) < 0.02 && Math.abs(dot(F.up, F.front)) < 0.02, 'right, up and front are square to each other');
      add('studio.frame.handed', dot(cross(F.right, F.up), F.front) > 0.98, 'right x up = front (a turn, not a mirror)');
    }
    add('studio.origin', Array.isArray(spec?.origin) && spec.origin.length === 3, 'it says the point it is placed by');
  }
  // sizes the spec states against the mesh, along the axes it maps them to
  if (m && facts) {
    const size = (dir) => { if (v3) return facts.size[dir === 'right' ? 0 : dir === 'up' ? 1 : 2]; const v = F?.[dir]; if (!v) return null; let lo = Infinity, hi = -Infinity; for (let i = 0; i < m.positions.length; i += 3) { const s = m.positions[i] * v[0] + m.positions[i + 1] * v[1] + m.positions[i + 2] * v[2]; lo = Math.min(lo, s); hi = Math.max(hi, s); } return r2(hi - lo); };
    const want = { width: 'right', length: 'right', height: 'up', depth: 'front' };
    for (const [k, n] of Object.entries(spec?.numbers ?? {})) {
      const dir = Object.entries(want).find(([w]) => new RegExp(`^(overall[ _-]?)?${w}$|^${w}[ _-]?mm$`, 'i').test(k))?.[1];
      if (!dir || typeof n.value !== 'number' || n.unit !== 'mm') continue;
      const got = size(dir); if (got == null) continue;
      add(`studio.size.${k}`, Math.abs(got - n.value) <= Math.max(2, n.value * 0.03), `${k} ${n.value} mm stated, the mesh measures ${got} along ${dir}`, 'should');
    }
    if (spec?.pitch) {
      const spans = (facts.round ?? []).flatMap((g) => g.spans);
      add('studio.pitch', !spans.length || spans.some((s) => Math.abs(s - spec.pitch) <= 1), spans.length ? `pitch ${spec.pitch} mm against the round faces' spacings ${spans.slice(0, 8).join(', ')}` : `pitch ${spec.pitch} mm: no round faces to check it against`, spans.length ? 'must' : 'should');
    }
    if (spec?.motion) {
      const mv = spec.motion.moving, k = { x: 0, y: 1, z: 2 }[mv?.axis];
      let a = 0, n = 0; if (k != null) for (let i = 0; i < m.indices.length; i += 3) { n++; const c = [0, 1, 2].map((t) => m.indices[i + t]).reduce((s, v) => s + m.positions[v * 3 + k], 0) / 3; if (mv.side === '<' ? c < mv.value : c > mv.value) a++; }
      add('studio.motion.split', k != null && a > 0 && a < n, `the moving part is ${a} of ${n} triangles (neither none nor all)`);
      add('studio.motion.range', Array.isArray(spec.motion.range) && spec.motion.range.length === 2, `moves ${spec.motion.range?.join(' to ')} ${spec.motion.type === 'rotate' ? 'deg' : 'mm'}`);
    }
  }
  return out;
}

// ---------- the review (Claude on the page's pictures) and the approval (a person)
export async function review(id, { images = [] }) {
  const spec = rd(id, 'spec.json');
  const A = await import('./agents.mjs');
  const r = await A.review({ images, about: `the CAD studio's part "${spec?.name}" (${spec?.kind}, ${spec?.maker} ${spec?.article}), placed by its spec in V3's axes (x right, y up, z to the front; a handle or knob in front of an 18 mm board whose face is z = 0, other kinds on their own), shut and moved through its motion (${JSON.stringify(spec?.motion ?? 'none')}). Is it the right way round, on its mounting face, and does it move as the real part does?` });
  wr(id, 'review.json', { ...r, at: new Date().toISOString() });
  setJob(id, { state: 'reviewed', cost: (rd(id, 'job.json').cost ?? 0) + (r.cost ?? 0) });
  return get(id);
}

export function approve(id, { by }) {
  if (!by || !String(by).trim()) throw new Error('a person approves by name');
  if (/claude|agent/i.test(by)) throw new Error('Claude never approves a part');
  const j = rd(id, 'job.json'), spec = rd(id, 'spec.json'), checks = rd(id, 'checks.json') ?? [];
  if (!spec) throw new Error('no spec yet');
  const failing = checks.filter((c) => !c.ok && c.severity === 'must');
  if (failing.length) throw new Error(`musts failing: ${failing.map((c) => c.rule).join(', ')}`);
  const m = JSON.parse(fs.readFileSync(meshFile(id), 'utf8'));
  const pid = slug(`${spec.maker ?? ''} ${spec.name ?? ''} ${spec.article ?? ''}`);
  fs.mkdirSync(LIB, { recursive: true });
  const source = `${spec.maker ?? ''} ${spec.name ?? ''}, article ${spec.article ?? 'n/a'}${j.url ? `, ${j.url}` : ''}; ${m.v3frame ? 'drawn from the drawing' : `the maker's CAD (${m.from})`}; read in the CAD studio (${id})`;
  fs.writeFileSync(path.join(LIB, `${pid}.json`), JSON.stringify({ source, file: m.from, made: new Date().toISOString().slice(0, 10), studio: id, positions: m.positions, indices: m.indices, bbox: rd(id, 'facts.json')?.bbox }));
  fs.writeFileSync(path.join(LIB, `${pid}.spec.json`), JSON.stringify({ ...spec, approved: { by: String(by).trim(), at: new Date().toISOString() }, drawn: !!m.v3frame }, null, 1));
  const ixf = path.join(LIB, 'index.json'), ix = fs.existsSync(ixf) ? JSON.parse(fs.readFileSync(ixf, 'utf8')) : [];
  const row = { id: pid, kind: spec.kind, name: `${spec.maker ?? ''} ${spec.name ?? ''}`.trim(), note: `article ${spec.article ?? 'n/a'}${m.v3frame ? ', drawn from the drawing' : ''}`, pitch: spec.pitch ?? null, approvedBy: String(by).trim() };
  fs.writeFileSync(ixf, JSON.stringify([...ix.filter((x) => x.id !== pid), row], null, 1));
  setJob(id, { state: 'approved', approved: { by: String(by).trim(), at: new Date().toISOString(), part: pid } });
  return get(id);
}
