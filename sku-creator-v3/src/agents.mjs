// SKU Creator V3: its four Claude uses (PD, 11 Dec 2026), each on src/claude.mjs (V2's key, V3's ledger, $250 cap):
//   ask      Ask V3 beside the 3D: answers from the rulebook, the makers and the loops' results, and may propose a
//            configuration to open. Reads only.
//   build    An agent that builds a loop's unit from the rulebook, in a working copy of V3 (.data/agent-work/<run>), runs
//            the loop's checks there, and leaves the change for a person to look at and take (npm run agent -- apply <run>).
//   sheets   An agent that reads a maker's published sheets (its site and PDFs, by web search and fetch) into a proposed
//            profile, every number with its source; a person decides what goes in.
//   review   Claude looks at pictures of a unit or part (sent by the page) and says what looks wrong.
// None of them approves anything, changes the live rules or makes a loop live.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runAgent, call } from './claude.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const V2DOCS = path.resolve(ROOT, '../SKU Creator V2/docs');
const WORK = path.join(ROOT, '.data/agent-work');
// what an agent may read: V3's code, rules, data and docs, and V2's construction research and docs (read only)
const READABLE = (p) => { const r = path.resolve(p); return (r.startsWith(ROOT + path.sep) && !r.includes(`${path.sep}.data${path.sep}claude`) && !r.includes(`${path.sep}node_modules${path.sep}`)) || r.startsWith(V2DOCS + path.sep); };
const within = (base, rel) => { const r = path.resolve(base, rel); if (!r.startsWith(base + path.sep) && r !== base) throw new Error(`outside ${path.basename(base)}: ${rel}`); return r; };

// ---------- tools
const readTools = (base = ROOT) => [
  { name: 'list_files', description: "List a folder of SKU Creator V3 (paths relative to V3's root, e.g. 'src/loops' or 'src/rules'), or of '../SKU Creator V2/docs' for V2's construction research.", input_schema: { type: 'object', properties: { dir: { type: 'string' } }, required: ['dir'] },
    run: ({ dir }) => { const d = path.resolve(dir.startsWith('../') ? ROOT : base, dir); if (!READABLE(d) && !d.startsWith(base)) throw new Error('not readable'); return fs.readdirSync(d, { withFileTypes: true }).map((e) => (e.isDirectory() ? `${e.name}/` : e.name)).join('\n'); } },
  { name: 'read_file', description: "Read a text file of SKU Creator V3 (path relative to its root) or V2's docs ('../SKU Creator V2/docs/...'). Long files come in parts: pass from (a line number).", input_schema: { type: 'object', properties: { path: { type: 'string' }, from: { type: 'integer' } }, required: ['path'] },
    run: ({ path: p, from = 1 }) => { const f = path.resolve(p.startsWith('../') ? ROOT : base, p); if (!(READABLE(f) || f.startsWith(base + path.sep))) throw new Error('not readable'); const L = fs.readFileSync(f, 'utf8').split('\n'); const part = L.slice(from - 1, from - 1 + 600); return `${part.map((l, i) => `${from + i}\t${l}`).join('\n')}${from - 1 + 600 < L.length ? `\n... ${L.length} lines in all; read on from ${from + 600}` : ''}`; } },
  { name: 'search', description: 'Search V3 for a word or regular expression (grep), in src, web, docs, data or test.', input_schema: { type: 'object', properties: { pattern: { type: 'string' }, dir: { type: 'string' } }, required: ['pattern'] },
    run: ({ pattern, dir = 'src' }) => { const r = spawnSync('grep', ['-rnE', '--include=*.mjs', '--include=*.js', '--include=*.md', '--include=*.json', pattern, within(base, dir)], { encoding: 'utf8', maxBuffer: 1 << 24 }); return (r.stdout || 'no match').split('\n').slice(0, 120).map((l) => l.replace(base + path.sep, '').slice(0, 300)).join('\n'); } },
];
// a working copy's processes read Atom, V2 and three where V3 itself does (its own relative paths point nowhere)
const COPY_ENV = { ...process.env, V3_ATOM: process.env.V3_ATOM ?? path.resolve(ROOT, '../Catalogue Consolidation Alterego/.data'), V3_V2: process.env.V3_V2 ?? path.resolve(ROOT, '../SKU Creator V2'), V3_THREE: process.env.V3_THREE ?? path.resolve(ROOT, '../SKU Creator V2/node_modules/three') };
// never send a cost, price, rate or margin to the model: lines that carry one are dropped from what a run shows it
const noMoney = (s) => String(s).split('\n').filter((l) => !/cost|price|rate|margin|markup|₹|rupee|inr\b/i.test(l)).join('\n');
const loopResult = (cwd, id) => { const r = spawnSync(process.execPath, ['--no-warnings', 'src/loop.mjs', id], { cwd, env: COPY_ENV, encoding: 'utf8', timeout: 20 * 60 * 1000, maxBuffer: 1 << 26 }); return noMoney(`${(r.stdout || '').split('\n').filter((l) => /configurations|fail|regression|error|Error|must/i.test(l)).slice(0, 80).join('\n')}${r.stderr ? `\n${r.stderr.slice(-3000)}` : ''}`); };

// ---------- ask
const ASK_SYSTEM = `You are Ask V3, beside the 3D view of SKU Creator V3: HomeLane's catalogue built from a few standard boxes, the fronts and fittings on them, the hardware makers' profiles and one rulebook, every module worked out at runtime and checked in loops (K1 to K13 kitchen, W1, W2, WI, W3, WF wardrobes). Answer the person's question from the code and data, which you can read with your tools (src/rules/*.mjs is the rulebook, src/makers.mjs the makers, src/loops/*.mjs the loops, docs/units.md the plan, docs/hardware.md the hardware, .data/loops/<id>.json each loop's last run). Say where each number comes from (the file, and whether the rulebook marks it published, PD's, or assumed); never present an assumed number as fact. Plain words, short. You only read: you never change a rule, approve anything or make a loop live. If a configuration on the page would answer the question better, end with one line: OPEN <hash> where <hash> is the page's address after the #, in the form LOOP/LAYOUT/OPENING/MAKER/H/W (for example K1/[D/D/D]g/Handle/hettich-avantech/848/600).`;
export async function ask({ question, history = [], page = '' }) {
  const content = [{ type: 'text', text: `${page ? `The page shows: ${page}\n\n` : ''}${history.length ? `Earlier in this conversation:\n${history.map((h) => `${h.who}: ${h.text}`).join('\n')}\n\n` : ''}Question: ${question}` }];
  const r = await runAgent({ name: 'ask', system: ASK_SYSTEM, content, tools: readTools(), maxTurns: 14, effort: 'medium' });
  return { id: r.id, state: r.state, answer: r.result?.summary ?? r.error ?? '', cost: r.cost, error: r.error };
}

// ---------- build a loop in a working copy
const BUILD_SYSTEM = `You build one loop of SKU Creator V3, in a working copy of it (every path is inside that copy). V3 is HomeLane's catalogue built from a few standard boxes, the fronts and fittings on them, the makers' profiles and one rulebook; each kind of unit is a loop: a rules file (src/rules/), a builder, checks, a loop module (src/loops/<id>.mjs, registered in src/loop.mjs) and its configurations, run by node src/loop.mjs <id>. Atom's and V2's data are read by V3's scripts (scripts/*-layouts.mjs, scripts/module-map.py, .data/module-map.json), never by you directly: write or run a script with run_script and look at the sizes and layouts it prints. Read docs/units.md for the order and what the next unit is, README.md for the method and PD's decisions, and the nearest built loops (for wardrobes, src/loops/w2.mjs, w3.mjs, wi.mjs, w1.mjs; for kitchens k1 to k13) as the pattern to follow. Rules:
- Every number goes in the rulebook with its source: the maker's published figure, PD's decision, or marked assumed. Never present an assumed number as fact.
- Follow the existing loop contract exactly (id, title, construct, box, rulesVersion, options, layouts, configKey, build, check, configs, coverage).
- Run the loop with run_loop until every configuration holds every must, and the regression of the other loops stays unchanged (run_loop runs them when asked with 'all').
- Do not touch data/live.json, never run --live, and do not change other loops' rules unless the unit needs a shared fix (then say so).
- Finish with a summary for PD: what the unit is, what it is built against, the configurations and their result, every assumed number, and what a person should look at in 3D.`;
export async function build({ unit, brief = '' }) {
  const id = `${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}-build-${String(unit).replace(/[^A-Za-z0-9]/g, '')}`;
  const work = path.join(WORK, id);
  fs.mkdirSync(work, { recursive: true });
  for (const d of ['src', 'data', 'test', 'scripts', 'docs', 'web']) fs.cpSync(path.join(ROOT, d), path.join(work, d), { recursive: true });
  for (const f of ['package.json', 'README.md']) fs.copyFileSync(path.join(ROOT, f), path.join(work, f));
  fs.mkdirSync(path.join(work, '.data/loops'), { recursive: true });
  // what V3 was when the copy was taken: apply takes only what the agent changed, and refuses a file V3 changed since
  { const crypto = await import('node:crypto'); const base = {}; const walk = (d) => { for (const e of fs.readdirSync(path.join(work, d), { withFileTypes: true })) { const rel = path.join(d, e.name); if (e.isDirectory()) walk(rel); else base[rel] = crypto.createHash('sha1').update(fs.readFileSync(path.join(work, rel))).digest('hex'); } }; for (const d of ['src', 'data', 'test', 'scripts', 'docs', 'web']) walk(d); for (const f of ['package.json', 'README.md']) base[f] = crypto.createHash('sha1').update(fs.readFileSync(path.join(work, f))).digest('hex'); fs.writeFileSync(path.join(work, '.baseline.json'), JSON.stringify(base)); }
  for (const f of ['module-map.json', 'module-map.csv']) if (fs.existsSync(path.join(ROOT, '.data', f))) fs.copyFileSync(path.join(ROOT, '.data', f), path.join(work, '.data', f));
  for (const f of fs.existsSync(path.join(ROOT, '.data/loops')) ? fs.readdirSync(path.join(ROOT, '.data/loops')) : []) fs.copyFileSync(path.join(ROOT, '.data/loops', f), path.join(work, '.data/loops', f));
  const tools = [
    ...readTools(work),
    { name: 'write_file', description: 'Write a whole file in the working copy (create or replace). Paths relative to its root; not data/live.json.', input_schema: { type: 'object', properties: { path: { type: 'string' }, content: { type: 'string' } }, required: ['path', 'content'] },
      run: ({ path: p, content }) => { const f = within(work, p); if (/data[\\/]live\.json$/.test(f)) throw new Error('live.json is a person\'s'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, content); return `wrote ${p} (${content.split('\n').length} lines)`; } },
    { name: 'edit_file', description: 'Replace one exact piece of text in a file of the working copy (it must occur once).', input_schema: { type: 'object', properties: { path: { type: 'string' }, old: { type: 'string' }, new: { type: 'string' } }, required: ['path', 'old', 'new'] },
      run: ({ path: p, old, new: nw }) => { const f = within(work, p); if (/data[\\/]live\.json$/.test(f)) throw new Error('live.json is a person\'s'); const s = fs.readFileSync(f, 'utf8'); const n = s.split(old).length - 1; if (n !== 1) throw new Error(`found ${n} times`); fs.writeFileSync(f, s.replace(old, nw)); return 'edited'; } },
    { name: 'run_loop', description: "Run a loop's checks in the working copy (node src/loop.mjs <id>, never --live): every configuration and its regression. Pass 'all' to run every loop.", input_schema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      run: ({ id: L }) => (L === 'all' ? ['K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7', 'K8', 'K9', 'K10', 'K11', 'K12', 'K13', 'W1', 'W2', 'WI', 'W3', 'WF', 'W4'].map((x) => `${x}: ${loopResult(work, x).split('\n')[0]}`).join('\n') : loopResult(work, L)) },
    { name: 'run_script', description: "Run a script of the working copy (node scripts/<name>.mjs, or python3 -I scripts/<name>.py) with arguments; it reads Atom's and V2's data where V3 does (V3_ATOM, V3_V2 are set). Output is cut to 200 lines, and any line naming a cost, price, rate or margin is dropped: write scripts that print sizes, layouts and counts.", input_schema: { type: 'object', properties: { script: { type: 'string' }, args: { type: 'array', items: { type: 'string' } } }, required: ['script'] },
      run: ({ script, args = [] }) => { const f = within(path.join(work, 'scripts'), script.replace(/^scripts\//, '')); const py = f.endsWith('.py'); const r = spawnSync(py ? 'python3' : process.execPath, py ? ['-I', f, ...args] : ['--no-warnings', f, ...args], { cwd: work, env: COPY_ENV, encoding: 'utf8', timeout: 10 * 60 * 1000, maxBuffer: 1 << 26 }); return noMoney(`${r.stdout ?? ''}${r.stderr ? `\n${r.stderr.slice(-3000)}` : ''}`).split('\n').slice(0, 200).join('\n') || `exit ${r.status}`; } },
    { name: 'run_tests', description: "Run V3's tests in the working copy (node --test).", input_schema: { type: 'object', properties: {} },
      run: () => { const r = spawnSync(process.execPath, ['--no-warnings', '--test', ...fs.readdirSync(path.join(work, 'test')).filter((f) => f.endsWith('.test.mjs')).map((f) => `test/${f}`)], { cwd: work, env: COPY_ENV, encoding: 'utf8', timeout: 10 * 60 * 1000, maxBuffer: 1 << 26 }); return (r.stdout + r.stderr).split('\n').filter((l) => /^not ok|ℹ (pass|fail)|Error/.test(l)).slice(0, 60).join('\n'); } },
  ];
  return runAgent({ id, name: 'build', use: 'build', system: BUILD_SYSTEM, content: [{ type: 'text', text: `Build loop ${unit}.${brief ? ` PD's brief: ${brief}` : ''} Work in the copy; a person takes the change.` }], tools, maxTurns: 120, effort: 'high' });
}

// ---------- read a maker's sheets
const SHEETS_SYSTEM = `You read a hardware maker's published material (its website, catalogues and installation sheets, found by web search and read by web fetch) into a proposed profile for SKU Creator V3. Read V3's src/makers.mjs, src/rules/ and docs/hardware.md first to see the shape a profile takes and what is already known. Every number you propose carries the URL it came from and the exact wording or table it was read from; anything you could not find is listed as not published, never guessed. Say which products HomeLane's Nucleus already lists when the brief gives them. Finish with the proposal as JSON in finish's proposal: { maker, products: [ { name, code, numbers: { ... }, sources: [url] } ], notPublished: [...], notes }. You only propose: a person decides what goes into V3.`;
export async function sheets({ maker, brief = '', domains = [] }) {
  const serverTools = [
    { type: 'web_search_20260209', name: 'web_search', max_uses: 25, ...(domains.length ? { allowed_domains: domains } : {}) },
    { type: 'web_fetch_20260209', name: 'web_fetch', max_uses: 40, ...(domains.length ? { allowed_domains: domains } : {}) },
  ];
  return runAgent({ name: `sheets-${String(maker).toLowerCase().replace(/[^a-z0-9]/g, '')}`, use: 'sheets', system: SHEETS_SYSTEM, content: [{ type: 'text', text: `Maker: ${maker}. ${brief}` }], tools: readTools(), serverTools, maxTurns: 40, effort: 'high' });
}

// ---------- review pictures
const REVIEW_SYSTEM = `You review pictures of SKU Creator V3's 3D: a modular unit or a maker's part drawn from its CAD. Say plainly what looks wrong or unlike the real thing (parts through each other, floating, missing, wrong way round, broken or spiky surfaces, a hinge or runner that could not work as drawn), each with where in the picture. Do not praise; if nothing is wrong, say so in one line. Answer as JSON: { "findings": [ { "what": "...", "where": "...", "severity": "must|should|look" } ], "summary": "..." }.`;
export async function review({ images = [], about = '' }) {
  const content = [...images.slice(0, 8).map((d) => ({ type: 'image', source: { type: 'base64', media_type: d.startsWith('data:image/jpeg') ? 'image/jpeg' : 'image/png', data: d.replace(/^data:image\/\w+;base64,/, '') } })), { type: 'text', text: `What these show: ${about}` }];
  const { msg, usage } = await call({ system: REVIEW_SYSTEM, messages: [{ role: 'user', content }], max_tokens: 8000, output_config: { effort: 'medium' } }, { use: 'review' });
  const text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  let out; try { out = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch { out = { summary: text, findings: [] }; }
  return { ...out, cost: usage.cost };
}
