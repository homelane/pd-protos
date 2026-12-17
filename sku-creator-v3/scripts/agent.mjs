// SKU Creator V3: its Claude agents from the terminal (src/agents.mjs, on V2's key, V3's $250 cap).
//   npm run agent -- spend                    what V3's calls have spent, by use, against the cap
//   npm run agent -- build W4 ["brief"]       an agent builds loop W4 in a working copy (.data/agent-work/<run>)
//   npm run agent -- sheets Spitze ["brief"] [domain ...]   an agent reads a maker's sheets into a proposed profile
//   npm run agent -- ask "question"
//   npm run agent -- diff <run>               what a build run changed against V3
//   npm run agent -- apply <run>              a person takes a build run's change into V3 (never data/live.json)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [cmd, a, b, ...rest] = process.argv.slice(2);
const C = await import('../src/claude.mjs');
import crypto from 'node:crypto';
const sha = (f) => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex');
// what a build run changed: files whose copy differs from the baseline taken with the copy; a file V3 changed since then
// is a conflict, never overwritten (merge it by hand)
const changed = (run) => {
  const work = path.join(ROOT, '.data/agent-work', run); if (!fs.existsSync(work)) throw new Error(`no working copy for ${run}`);
  const bf = path.join(work, '.baseline.json'); if (!fs.existsSync(bf)) throw new Error('this run has no baseline (made before 11 Dec 2026): merge by hand');
  const base = JSON.parse(fs.readFileSync(bf, 'utf8')), files = [], conflicts = [];
  const walk = (d) => { for (const e of fs.readdirSync(path.join(work, d), { withFileTypes: true })) { const rel = path.join(d, e.name); if (e.isDirectory()) walk(rel); else { const now = sha(path.join(work, rel)); if (now === base[rel]) continue; const mine = path.join(ROOT, rel); if (/data[\\/]live\.json$/.test(rel)) continue; (fs.existsSync(mine) && base[rel] !== undefined && sha(mine) !== base[rel] ? conflicts : files).push(rel); } } };
  for (const d of ['src', 'data', 'test', 'scripts', 'docs', 'web']) if (fs.existsSync(path.join(work, d))) walk(d);
  for (const f of ['package.json', 'README.md']) if (sha(path.join(work, f)) !== base[f]) (sha(path.join(ROOT, f)) !== base[f] ? conflicts : files).push(f);
  return { work, files, conflicts };
};
if (cmd === 'spend') { const s = C.spent(); console.log(`V3 has spent $${s.usd.toFixed(2)} of $${C.CAP_USD} in ${s.calls} calls`, s.byUse); }
else if (cmd === 'build') { const A = await import('../src/agents.mjs'); const r = await A.build({ unit: a, brief: b ?? '' }); console.log(r.state, `$${r.cost.toFixed(2)}`, r.id); console.log(r.result?.summary ?? r.error); }
else if (cmd === 'sheets') { const A = await import('../src/agents.mjs'); const r = await A.sheets({ maker: a, brief: b ?? '', domains: rest }); console.log(r.state, `$${r.cost.toFixed(2)}`, r.id); console.log(r.result?.summary ?? r.error); if (r.result?.proposal) console.log(JSON.stringify(r.result.proposal, null, 1)); }
else if (cmd === 'ask') { const A = await import('../src/agents.mjs'); const r = await A.ask({ question: a }); console.log(r.answer, `\n($${r.cost.toFixed(3)})`); }
else if (cmd === 'diff') { const { work, files, conflicts } = changed(a); for (const f of files) { const mine = path.join(ROOT, f); console.log(spawnSync('diff', ['-u', fs.existsSync(mine) ? mine : '/dev/null', path.join(work, f)], { encoding: 'utf8' }).stdout); } console.log(`${files.length} files changed${conflicts.length ? `; changed in V3 too, merge by hand: ${conflicts.join(', ')}` : ''}`); }
else if (cmd === 'apply') { const { work, files, conflicts } = changed(a); for (const f of files) { fs.mkdirSync(path.dirname(path.join(ROOT, f)), { recursive: true }); fs.copyFileSync(path.join(work, f), path.join(ROOT, f)); console.log('took', f); } if (conflicts.length) console.log('not taken, V3 changed them since the copy (merge by hand):', conflicts.join(', ')); }
else console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 9).join('\n'));
