// AICore's tests: the schema, the helpers that turn app data into rows, the current-brief rules on synthetic
// captures, and a re-run of the file-based sources (catalogue, samples, plans, homes) that must change nothing.
// Every test uses an in-memory store; the apps' files are only read.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { open } from '../src/db.mjs'
import { ingest } from '../src/pipeline.mjs'
import { Loader, idOf, stable, hash } from '../src/load.mjs'
import { consolidateBriefs } from '../src/consolidate.mjs'
import { readCatalogue, isWhiteStyle } from '../src/sources/catalogue.mjs'
import { mm } from '../src/sources/plans.mjs'
import { roomAt, styleOfFinish } from '../src/sources/homes.mjs'
import { redact, lakhs } from '../src/sources/homebook.mjs'
import { briefRecord } from '../src/records.mjs'

test('the schema applies and every table and view says what it is', async () => {
  const db = await open('memory://')
  const t = await db.query(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r','v') and c.relname <> 'schema_migration' and obj_description(c.oid) is null`)
  assert.deepEqual(t.rows.map((r) => r.relname), [], 'tables or views with no comment')
  await db.close()
})

test('helpers: ids, hashes, feet to mm, rooms, styles, budgets, personal data', () => {
  assert.equal(idOf('home', 'Ben-T-3020000002'), 'home:ben-t-3020000002')
  assert.equal(stable({ b: 1, a: [2, { d: 1, c: 2 }] }), '{"a":[2,{"c":2,"d":1}],"b":1}')
  assert.equal(hash({ a: 1, b: 2 }), hash({ b: 2, a: 1 }))
  assert.equal(mm(1), 304.8); assert.equal(mm(10), 3048); assert.equal(mm(2.6247), 800.01); assert.equal(mm(null), null)
  const rooms = [{ label: 'Living', x: 0, y: 0, w: 20, h: 15 }, { label: 'Kitchen', x: 12, y: 0, w: 8, h: 10 }]
  assert.equal(roomAt(rooms, 14, 4), 'Kitchen', 'the smaller room that holds the point')
  assert.equal(roomAt(rooms, 2, 12), 'Living')
  assert.equal(roomAt(rooms, 40, 40), null)
  assert.deepEqual(styleOfFinish('ks:ks_green_meadow:base'), ['ks_green_meadow', 'base'])
  assert.deepEqual(styleOfFinish('oak'), [null, null])
  assert.equal(lakhs('about ₹15 lakh, the kitchen protected'), 1500000)
  assert.equal(lakhs('₹7-8L, kitchen first'), 700000)
  assert.equal(lakhs('no number'), null)
  assert.deepEqual(redact({ customer: { name: 'x', phone: '9999999999', email: 'a@b.c' }, n: [{ mobile: 1, k: 2 }] }), { customer: { name: 'x' }, n: [{ k: 2 }] })
})

test('the no-white rule matches SpaceCraft: 9 kitchen, 14 wardrobe and 10 TV styles stay', () => {
  const C = readCatalogue()
  const ok = (list) => list.filter((s) => !isWhiteStyle(s)).length
  assert.equal(ok(C.kitchen_styles), 9); assert.equal(ok(C.wardrobe_styles), 14); assert.equal(ok(C.tv_styles), 10)
})

test('the current brief: later captures win, lists add up, white styles and a white finish are never taken', async () => {
  const db = await open('memory://')
  const run = (await db.query(`insert into ingest_run (sources) values ('[]') returning id`)).rows[0].id
  const L = new Loader(db, run, 'spacecraft-sample')
  for (const [id, white] of [['ks_green', false], ['ks_white', true], ['ws_ash', false]])
    await L.upsert('style', { id, tenant_id: 'homelane', code: id, room: id.startsWith('ws') ? 'wardrobe' : 'kitchen', name: id, moods: [], is_white: white, is_matte: true, src_ref: 't' })
  await L.upsert('customer', { id: 'customer:t-1', tenant_id: 'homelane', code: 'T-1', kind: 'test', src_ref: 't' })
  const cap = (id, by, at, extra, picks) => ({ row: { id, customer_id: 'customer:t-1', captured_by: by, captured_at: at, src_ref: 't', ...extra }, picks })
  const caps = [
    cap('c1', 'sample', null, { budget_inr: 1050000, finish: 'sage', style_words: ['warm'] }, [['kitchen', '*', 'ks_green'], ['wardrobe', '*', 'ws_ash']]),
    cap('c2', 'recorder', '2026-09-30T10:00:00Z', { budget_inr: 1500000, finish: 'white', style_words: ['light', 'warm'] }, [['kitchen', '*', 'ks_white']]),
    cap('c3', 'designer', '2026-10-15T10:00:00Z', { budget_inr: 1200000 }, []),
  ]
  for (const c of caps) {
    await L.upsert('brief_capture', c.row)
    await L.replaceChildren('brief_style_pick', 'capture_id', c.row.id, c.picks.map(([place, room_label, style_id]) => ({ capture_id: c.row.id, place, room_label, style_id, verdict: 'picked' })))
  }
  const B = new Loader(db, run, 'aicore')
  const note = await consolidateBriefs(B)
  assert.match(note, /1 white style pick not taken|1 current brief/)
  const b = (await db.query(`select * from brief where customer_id = 'customer:t-1'`)).rows[0]
  assert.equal(Number(b.budget_inr), 1200000, 'the latest budget')
  assert.equal(b.provenance.budget_inr, 'c3')
  assert.equal(b.finish, 'sage', 'a white finish is not taken')
  assert.deepEqual(b.styles, { kitchen: { '*': 'ks_green' }, wardrobe: { '*': 'ws_ash' } }, 'the white kitchen pick is not taken')
  assert.deepEqual(b.style_words, ['warm', 'light'])
  assert.deepEqual(b.provenance.style_words, ['c1', 'c2'])
  const rec = await briefRecord(db, 'T-1')
  assert.equal(rec.schema, 'aicore.brief.v1'); assert.equal(rec.captures.length, 3)
  await db.close()
})

test('the file-based sources load, and a second run changes nothing', async () => {
  const db = await open('memory://')
  const names = ['catalogue', 'samples', 'plans', 'homes', 'timeline', 'website']
  await ingest(db, names)
  const r2 = await ingest(db, names)
  const changed = (await db.query(`select source, tbl, inserted, updated from ingest_stat where run_id = $1 and (inserted > 0 or updated > 0)`, [r2.runId])).rows
  assert.deepEqual(changed.filter((r) => r.tbl !== 'brief'), [], 'rows written again on a second run')
  const n = async (t) => (await db.query(`select count(*)::int as n from ${t}`)).rows[0].n
  assert.ok((await n('sku')) > 100); assert.ok((await n('style')) >= 50); assert.ok((await n('floor_plan')) > 0); assert.ok((await n('design_unit')) > 0)
  const noRoom = (await db.query(`select count(*)::int as n from design_unit u join design_version dv on dv.id = u.design_version_id where dv.kind <> 'sent' and u.room_label is null`)).rows[0].n
  assert.equal(noRoom, 0, 'every SpaceCraft unit stands in a room')
  // the website's lead steps never keep a phone number or an email
  const personal = (await db.query(`select count(*)::int as n from web_lead_event where coalesce(detail::text, '') || coalesce(source::text, '') ~* '[0-9]{10}|phone|whatsapp|@[a-z0-9-]+[.]'`)).rows[0].n
  assert.equal(personal, 0, 'no phone number or email in the website rows')
  await db.close()
})

test('the single design engine prices a design from its record exactly as from SpaceCraft\'s own file', async () => {
  const { createEngine } = await import('../../SpaceCraft Alterego/engine/index.mjs')
  const fs = await import('node:fs'), path = await import('node:path')
  const { PROTOS } = await import('../src/db.mjs')
  const db = await open('memory://')
  await ingest(db, ['catalogue', 'samples', 'plans', 'homes'])
  const E = await createEngine(), dir = path.join(PROTOS, 'SpaceCraft Alterego/spacecraft-homes')
  let checked = 0
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const rec = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), key = f.replace(/\.json$/, '')
    const dv = (await db.query(`select dv.id from design_version dv join design d on d.id = dv.design_id where d.library = 'spacecraft-v3' and d.home_key = $1 and dv.kind = 'working' and d.is_active`, [key])).rows[0]
    if (!dv || !(rec.design && rec.design.modules && rec.design.modules.length)) continue
    await E.open(rec); const a = E.quote(), brief = E.run('JSON.parse(JSON.stringify({ name:currentCustomer && currentCustomer.name, signals:currentCustomer && currentCustomer.signals, persona:currentCustomer && currentCustomer.persona, decorRecommend:null }))')
    await E.openDesign(await designRecordOf(db, dv.id), { brief, budget: a.budget }); const b = E.quote()
    assert.equal(b.payable, a.payable, `${key}: payable from the record`); assert.equal(b.services, a.services, `${key}: services from the record`)
    checked++
  }
  assert.ok(checked >= 5, `checked ${checked} homes`)
  await db.close()
})
async function designRecordOf(db, id) { const { designRecord } = await import('../src/records.mjs'); return designRecord(db, id) }

test('a rebuild works out the current briefs before the engine prices the designs, as a later ingest has them', async () => {
  // 21 Oct 2026: on a rebuild the briefs were worked out only at the end, so the engine opened every design without its
  // customer, and a later ingest priced the same design with it
  const db = await open('memory://'), steps = []
  await ingest(db, ['catalogue', 'samples', 'engine'], { log: (l) => steps.push(l.trim().split(/\s+/)[0]) })
  assert.ok(steps.includes('briefs') && steps.indexOf('briefs') < steps.indexOf('engine'), `briefs before the engine: ${steps.join(', ')}`)
  assert.equal(steps[steps.length - 1], 'briefs', 'and again after the last source')
  await db.close()
})

test('the AI query only ever reads: writes, several statements and a write hidden in a WITH are refused', async () => {
  const { readOnly, schemaMap } = await import('../src/ask.mjs')
  const db = await open('memory://')
  assert.ok((await readOnly(db, 'insert into tenant (id, name) values (\'x\', \'x\')')).error, 'an insert')
  assert.ok((await readOnly(db, 'select 1; delete from tenant')).error, 'two statements')
  assert.ok((await readOnly(db, 'with gone as (delete from tenant returning *) select * from gone')).error, 'a delete inside a WITH')
  assert.ok((await db.query('select count(*)::int as n from tenant')).rows[0].n > 0, 'nothing was deleted')
  const ok = await readOnly(db, 'select id from tenant order by id')
  assert.ok(!ok.error && ok.rows.length > 0, 'a read answers')
  const map = await schemaMap(db)
  assert.ok(/table design_unit -- /.test(map) && /view v_reprice -- /.test(map), 'the map names tables and views with what they hold')
  await db.close()
})
