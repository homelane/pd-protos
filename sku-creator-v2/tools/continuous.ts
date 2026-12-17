// One round of continuous testing (PD, 5 Nov 2026: "run one round of continuous testing to figure out whether it is
// working as intended"): every phase's own test end to end, then what must always hold of v2's real store, checked on a
// copy. Each step is timed and kept; the round is red if any step fails. Steps that need what is not here (v1's copy on
// :4191, SpaceCraft on :5199, V2's Claude key) are said to be skipped, with why, never counted as passed.
//   npm run continuous        the phases and the checks, on copies of its store (its Postgres cloned while its server runs)
//   npm run continuous -- --no-claude      without the real agents' run, which spends from the $20
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { makeSnapshot, checkVersion, sweepCatalogue } from '@v2/store';
import { hasKey, spent } from '@v2/agents';
import { copyStore, ROOT } from '../phase2/scripts/lib.ts';

const PROTOS = path.resolve(ROOT, '..');
type Step = { step: string; what: string; ok: boolean | null; seconds: number; detail: string };
const steps: Step[] = [];
const up = async (u: string) => fetch(u).then((r) => r.ok).catch(() => false);

function run(step: string, what: string, cmd: string, args: string[], o: { cwd?: string; ok?: (out: string) => boolean; detail?: (out: string) => string } = {}) {
  const t0 = performance.now();
  const r = spawnSync(cmd, args, { cwd: o.cwd ?? ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, FORCE_COLOR: '0' } });
  const out = `${r.stdout ?? ''}\n${r.stderr ?? ''}`;
  const ok = r.status === 0 && (o.ok ? o.ok(out) : true);
  const s: Step = { step, what, ok, seconds: +((performance.now() - t0) / 1000).toFixed(1), detail: (o.detail ? o.detail(out) : out.trim().split('\n').slice(-3).join(' | ')).slice(0, 600) };
  steps.push(s);
  console.log(`${ok ? 'pass' : 'FAIL'}  ${step.padEnd(22)} ${String(s.seconds).padStart(6)} s  ${s.detail.slice(0, 160)}`);
  return out;
}
function skip(step: string, what: string, why: string) { steps.push({ step, what, ok: null, seconds: 0, detail: why }); console.log(`skip  ${step.padEnd(22)}          ${why}`); }
const json = (out: string, key: string) => { const m = out.match(new RegExp(`"${key}":\\s*(true|false|[0-9.]+)`)); return m?.[1]; };

const t0 = performance.now();
run('typecheck', 'the server, store, engine, agents and screens type-check', 'npm', ['run', 'typecheck']);
run('unit tests', 'engine, store, server and agents, offline', 'npm', ['test'], { detail: (o) => (o.match(/ℹ tests \d+[\s\S]*?ℹ fail \d+/)?.[0] ?? '').replace(/\s+/g, ' ') });
if (await up('http://127.0.0.1:4191/api/meta')) run('phase 1 parity', "every live SKU against v1's own price rule, on v1's copy", 'npm', ['run', 'phase1:parity']);
else skip('phase 1 parity', "every live SKU against v1's own price rule", "v1's copy is not up on :4191 (npm run phase0:clone)");
run('phase 2 exit', 'a laminate change makes a new version with its difference, no SKU re-versioned, locks hold', 'npm', ['run', 'phase2:exit'], { ok: (o) => json(o, 'passed') !== 'false' });
const sc = await up('http://localhost:5199/editor.html');
if (sc) run('phase 3 exit', 'an approved item is in SpaceCraft within a minute', 'npm', ['run', 'phase3:exit'], { ok: (o) => json(o, 'passed') === 'true', detail: (o) => `approved to in SpaceCraft ${json(o, 'approved_to_in_spacecraft')} s, same price ${json(o, 'same')}` });
else skip('phase 3 exit', 'an approved item is in SpaceCraft within a minute', 'SpaceCraft is not up on :5199 (npm run up)');
run('phase 4 exit', 'every layer changed by a person on its screen and undone from Activity', 'npm', ['run', 'phase4:exit'], { ok: (o) => json(o, 'passed') === 'true', detail: (o) => `${(o.match(/"restored": true/g) ?? []).length} of 7 layers back as they were` });
if (sc) run('phase 5 exit, scripted', 'the 10 real cases from draft to SpaceCraft, with canned agents', 'npm', ['run', 'phase5:exit', '--', '--scripted'], { ok: (o) => json(o, 'all_passed') === 'true', detail: (o) => `${o.match(/"passed": (\d+),/)?.[1] ?? 0} of 10 in SpaceCraft, median ${o.match(/"median": ([0-9.]+)/)?.[1]} s, spent $${json(o, 'spent_usd')}` });
else skip('phase 5 exit, scripted', 'the 10 real cases from draft to SpaceCraft', 'SpaceCraft is not up on :5199');
// --no-claude: the round without the real agents' run (it spends from V2's $20 for phase 5, about $2 to $3 a run)
if (process.argv.includes('--no-claude')) skip('phase 5 exit, Claude', 'the 10 real cases on Claude Opus 5.5, timed and scored', 'left out of this round (--no-claude): it spends from the $20');
else if (sc && hasKey()) run('phase 5 exit, Claude', 'the 10 real cases on Claude Opus 5.5, timed and scored', 'npm', ['run', 'phase5:exit'], { ok: (o) => json(o, 'all_passed') === 'true' });
else skip('phase 5 exit, Claude', 'the 10 real cases on Claude Opus 5.5, timed and scored', hasKey() ? 'SpaceCraft is not up on :5199' : "no Claude key for V2's agents yet (~/.protos/sku-creator-v2.env)");
run('phase 6 Nucleus', "every live module against Nucleus's own definitions; every module's cut list, DXF and SAP lines", 'npm', ['run', 'phase6:nucleus'], {
  ok: (o) => /"failed": \[\]/.test(o) && /"wall": "(\d+)\/\1"/.test(o), detail: (o) => `${json(o, 'joined')} joined; flags ${o.match(/"wall": "([^"]+)"/)?.[1]}; built ${json(o, 'built')} of ${json(o, 'modules')}; SAP coded ${json(o, 'sap_coded')} of ${json(o, 'sap_lines')}`,
});

// what must always hold of the real store, checked on a copy of it
const t1 = performance.now();
const inv: { what: string; ok: boolean; detail: string }[] = [];
const say = (what: string, ok: boolean, detail: string) => { inv.push({ what, ok, detail }); console.log(`${ok ? 'pass' : 'FAIL'}  ${'  holds'.padEnd(22)}          ${what}: ${detail}`); };
const store = await copyStore(path.join(ROOT, 'tools/.continuous/store'));
try {
  const latest = (await store.latestId())!, rec = await store.record(latest);
  const snap = await makeSnapshot(store, latest);
  say("Latest's snapshot is what the store makes now", snap.id === rec.snapshot, `${rec.snapshot?.slice(7, 19)} stored, ${snap.id.slice(7, 19)} made`);
  const ck = await checkVersion(store, latest);
  say("Latest's own check passes", ck.ok, `${ck.items} items, ${ck.priced.after} priced, ${ck.lost_price.length} lose a price, ${ck.selling_differs.length} selling prices off`);
  const frozen = await store.db.query(`update cost_rate set value = value where id = (select min(id) from cost_rate)`).then(() => false, () => true);
  const frozenP = await store.db.query(`delete from policy_row where id = (select min(id) from policy_row)`).then(() => false, () => true);
  say('cost and policy rows are never edited', frozen && frozenP, frozen && frozenP ? 'the database refuses an update and a delete' : 'a row could be changed in place');
  const bad = (await store.db.query<{ n: number }>(`select count(*)::int as n from change where who like 'agent:%' and who <> 'agent:checker' and (action in ('item.approve', 'item.publish', 'version.publish', 'erp.approve', 'item.fold', 'erp.hsn') or undoes is not null)`)).rows[0].n;
  say('no agent approved, published, folded or undid anything', bad === 0, `${bad} such changes by an agent`);
  const ev = (await store.db.query<{ id: number }>(`select id from outbox order by id`)).rows.map((r) => r.id);
  const cur = (await store.db.query<{ consumer: string; last_id: number }>(`select * from consumer_cursor`)).rows;
  say('the feed is in order, and no consumer is past it', ev.every((x, i) => i === 0 || x > ev[i - 1]) && cur.every((c) => c.last_id <= (ev.at(-1) ?? 0)), `${ev.length} events, ${cur.length} consumers`);
  const sp = spent();
  say("V2's key has spent within PD's cap", sp.total <= 20, `$${sp.total.toFixed(4)} of $20 in ${sp.calls} calls`);
  const sw = await sweepCatalogue(store, 'continuous test');
  const priced = sw.items - (sw.counts.no_price ?? 0);
  say('the sweep prices the catalogue', priced > 0.95 * sw.items, `${priced} of ${sw.items} priced in ${sw.ms} ms; ${sw.counts.no_price ?? 0} with no price, ${sw.counts.rule_broken ?? 0} break a must-have, ${sw.counts.under_floor ?? 0} under the floor`);
  const pubs = (await store.db.query<{ n: number }>(`select count(*)::int as n from publication p left join item i on i.sku_id = p.sku_id and i.version_id = p.version_id where i.sku_id is null`)).rows[0].n;
  say('every live item has its version in the store', pubs === 0, `${pubs} publications with no item`);
  // roles and people (5 Nov 2026): the store gets them on its first open by the server; once it has them, someone can
  // always manage them, and no agent's role holds a person's capability
  const hasRoles = (await store.db.query<{ n: number }>(`select count(*)::int as n from role`)).rows[0].n > 0;
  if (hasRoles) {
    const admins = (await store.db.query<{ n: number }>(`select count(*)::int as n from person p join role r on r.key = p.role where p.kind = 'person' and p.state = 'active' and r.state = 'live' and r.caps ? 'people.manage' and r.caps ? 'roles.manage'`)).rows[0].n;
    const agentOver = (await store.db.query<{ name: string }>(`select p.name from person p join role r on r.key = p.role where p.kind = 'agent' and (r.caps ?| array['items.approve', 'items.publish', 'masters.approve', 'prices.publish', 'erp.approve', 'approve.own', 'undo.own', 'undo.any', 'people.manage', 'roles.manage', 'agents.run'])`)).rows;
    say('someone can manage people and roles, and no agent holds a person\'s capability', admins > 0 && !agentOver.length, `${admins} active people can; ${agentOver.length ? `${agentOver.map((x) => x.name).join(', ')} hold too much` : 'agents within theirs'}`);
  }
} finally {
  await store.close();
  fs.rmSync(path.join(ROOT, 'tools/.continuous'), { recursive: true, force: true });
}
steps.push({ step: 'invariants', what: 'what must always hold of the real store, on a copy', ok: inv.every((x) => x.ok), seconds: +((performance.now() - t1) / 1000).toFixed(1), detail: `${inv.filter((x) => x.ok).length} of ${inv.length} hold` });

// the Protos-wide checks this reaches
run('Protos doctor', "the files and settings Protos' apps share", 'npm', ['run', 'doctor'], { cwd: PROTOS, detail: (o) => o.match(/\d+ passed, \d+ to look at, \d+ failed/)?.[0] ?? '' });
run('Protos story', 'website to Homebook to SpaceCraft to Timeline, on throwaway copies', 'npm', ['run', 'test:story'], { cwd: PROTOS, detail: (o) => o.match(/\d+ passed[^\n]*/)?.[0] ?? '' });

const failed = steps.filter((s) => s.ok === false), skipped = steps.filter((s) => s.ok === null);
const out = { at: new Date().toISOString(), seconds: +((performance.now() - t0) / 1000).toFixed(0), green: failed.length === 0, passed: steps.filter((s) => s.ok).length, failed: failed.length, skipped: skipped.length, steps, invariants: inv };
fs.mkdirSync(path.join(ROOT, 'continuous'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'continuous/last.json'), JSON.stringify(out, null, 1));
fs.writeFileSync(path.join(ROOT, `continuous/round-${out.at.replace(/[:.]/g, '-')}.json`), JSON.stringify(out, null, 1));
console.log(`\n${out.green ? 'GREEN' : 'RED'}: ${out.passed} passed, ${out.failed} failed, ${out.skipped} skipped, ${out.seconds} s`);
if (!out.green) process.exitCode = 1;
