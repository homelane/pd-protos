// npm run er: the entity-relationship diagram of everything Protos stores (PD, 16 Oct 2026), written to ER.html at the
// root. Each database's schema is built in memory from its own SQL (AICore's migrations, SKU Creator's schema and
// migrations, Homebook's ledger tables), so the diagram is the code's, not a drawing of it; nothing is opened for
// writing. Homebook's entities are its event types folded the way deriveOrder folds them (src/model/vocab.js). The file
// stores (SpaceCraft, Timeline, the website) are shown by the keys of their newest file. Row counts come from AICore's
// store when no other process holds it, and from the sandbox ledger when it is up.
// Links a schema does not declare (a release by its number, a style by its id) are listed below with what they join;
// the AICore ones were checked against its data on 16 Oct 2026.
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import vm from 'node:vm'
import { P, SHARED_LEDGER, bold, dim, mark, probe, read, loadCatalogue } from './lib.mjs'

const req = createRequire(P('AICore', 'package.json'))
const { PGlite } = await import(pathToFileURL(req.resolve('@electric-sql/pglite')).href)
const AI = await import(pathToFileURL(P('AICore', 'src', 'db.mjs')).href)
const warn = []

// ---- schemas, from the code

/** Tables, views, columns, keys and comments of a Postgres database, from its catalogue. */
async function introspect(db) {
  const q = async (s) => (await db.query(s)).rows
  const rels = await q(`select c.relname as name, c.relkind as kind, obj_description(c.oid) as comment from pg_class c
    join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'v') order by c.relname`)
  const cols = await q(`select c.relname as t, a.attname as name, format_type(a.atttypid, a.atttypmod) as type, a.attnotnull as notnull,
      col_description(c.oid, a.attnum) as comment from pg_class c join pg_namespace n on n.oid = c.relnamespace
      join pg_attribute a on a.attrelid = c.oid where n.nspname = 'public' and c.relkind in ('r', 'v') and a.attnum > 0
      and not a.attisdropped order by c.relname, a.attnum`)
  const cons = await q(`select con.contype as type, c.relname as t, f.relname as ref,
      (select array_agg(a.attname order by k.i) from unnest(con.conkey) with ordinality k(n, i) join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.n) as cols,
      (select array_agg(a.attname order by k.i) from unnest(con.confkey) with ordinality k(n, i) join pg_attribute a on a.attrelid = con.confrelid and a.attnum = k.n) as ref_cols
      from pg_constraint con join pg_class c on c.oid = con.conrelid left join pg_class f on f.oid = con.confrelid
      join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and con.contype in ('p', 'f', 'u')`)
  const defs = Object.fromEntries((await q(`select viewname as name, definition from pg_views where schemaname = 'public'`)).map((v) => [v.name, v.definition]))
  const tables = {}
  for (const r of rels) tables[r.name] = { name: r.name, view: r.kind === 'v', comment: r.comment || null, columns: [], pk: [], uniques: [] }
  for (const c of cols) tables[c.t].columns.push({ name: c.name, type: shortType(c.type), notnull: c.notnull, comment: c.comment || null })
  const links = []
  for (const c of cons) {
    if (c.type === 'p') tables[c.t].pk = c.cols
    else if (c.type === 'u') tables[c.t].uniques.push(c.cols)
    else links.push({ from: c.t, fromCols: c.cols, to: c.ref, toCols: c.ref_cols, kind: 'fk' })
  }
  for (const [name, def] of Object.entries(defs)) {
    const reads = [...new Set([...def.matchAll(/\b(?:from|join)\s+([a-z_][a-z0-9_]*)/gi)].map((m) => m[1]).filter((t) => tables[t] && t !== name))]
    tables[name].reads = reads
    for (const t of reads) links.push({ from: t, fromCols: [], to: name, toCols: [], kind: 'view' })
  }
  return { tables, links }
}
const shortType = (t) =>
  t.replace('timestamp with time zone', 'timestamptz').replace('character varying', 'varchar').replace(/^numeric\(12,2\)$/, 'numeric').replace('double precision', 'float8')

async function aicoreSchema() {
  const db = await AI.open('memory://')
  try { return await introspect(db) } finally { await db.close() }
}
async function skuCreatorSchema() {
  const dir = P('SKU Creator Alterego', 'db')
  const db = new PGlite()
  await db.exec(readFileSync(`${dir}/schema.sql`, 'utf8'))
  // its migration log is made by the server (src/db.ts), not by the SQL
  for (const m of read('SKU Creator Alterego/server/src/db.ts').matchAll(/create table if not exists [\s\S]*?\)\s*(?=`)/g)) await db.exec(m[0])
  // a few migrations also insert rows that need its seed; foreign keys aren't checked while the schema is built
  await db.exec('set session_replication_role = replica')
  for (const f of readdirSync(`${dir}/migrations`).filter((f) => f.endsWith('.sql')).sort()) {
    try { await db.exec(readFileSync(`${dir}/migrations/${f}`, 'utf8')) } catch (e) { warn.push(`SKU Creator migration ${f} did not build: ${e.message}`) }
  }
  try { return await introspect(db) } finally { await db.close() }
}
async function homebookSchema() {
  const src = ['src/db.js', 'src/context.js'].map((f) => read(`OMS Alterego/oms-console/server/${f}`)).join('\n')
  const db = new PGlite()
  for (const m of src.matchAll(/create (?:table|index) if not exists[\s\S]*?\);/g)) await db.exec(m[0])
  try { return await introspect(db) } finally { await db.close() }
}

// SKU Creator V2's store: its own SQL (packages/store/src/schema.ts, read the way its server reads it, through tsx), built
// in memory, with what each table holds as its comment (the schema's own comments, shortened)
const V2_DIR = P('SKU Creator V2')
const V2_ABOUT = {
  kv: 'Small settings the store keeps (the Nucleus card it was seeded from, flags).',
  cost_rate: 'A cost: a key (a board, a fitting, an item’s own cost), its unit, city and value, from a date, with its source. Never edited: a change is a new row that replaces this one.',
  policy_row: 'A rule of the price policy, in its layer (general, class, channel, brand, order, rule, offer, nucleus, list). Never edited: a change is a new row that replaces this one.',
  price_version: 'A price version: the set of cost and policy rows it holds. One New (being changed) and one Latest (what everything prices on); the rest Old.',
  version_cost: 'Which cost rows a price version holds. Only New’s set changes (one exception: an item’s own cost joins Latest when it is published).',
  version_policy: 'Which policy rows a price version holds. Only New’s set changes.',
  version_check: 'The check of a price version before it is published: every live item priced on it, what got worse.',
  item: 'An item version: a SKU’s whole definition (size, slots, parameters, hardware, its generator) as JSON, content-hashed. A cost change never makes a new item version.',
  publication: 'Which version of each SKU is live, and from which price version it joined.',
  snapshot: 'What consumers are sent on publish: every live item priced, no cost and no margin. Kept whole or as its difference from the one before (base, depth).',
  proposal: 'A draft item version waiting for a person: who or which agent made it, its check, its risk grade and evidence, its approval and publish.',
  outbox: 'The feed: what consumers are told, in order (an item published, a price version, a change set). No cost, no margin.',
  consumer_cursor: 'How far each consumer (SpaceCraft) has read the feed.',
  change: 'Every change a person or agent made, with before, after, evidence and reason. An undo is a change of its own pointing at the one it takes back.',
  master_row: 'A master: a board material, finish, shade (with its look) or hardware make. Never edited: a change is a new row.',
  master_current: 'Which row of each master is current; an undo moves the pointer back.',
  agent_run: 'An agent’s run: what it was asked, its model, turns, tokens and cost, what it made.',
  agent_step: 'Each model call and tool call of a run, with its input, output, time and cost.',
  erp_mapping: 'An item’s SAP fields: from its code, the ERP mapper’s over them, a person’s approval.',
  sweep: 'The Checker’s sweep of the whole catalogue on Latest: counts and findings.',
  role: 'A role: a set of capabilities the server checks on every read of costs and every write, held to categories if set.',
  person: 'A person or an agent, with one role. A passcode is a salted hash; epoch ends their sessions.',
  master_request: 'A change to a master by someone whose role doesn’t approve their own: it waits for an approver.',
  change_set: 'One change over many items (bulk, retire a shade with its replacement, a shade card, withdraw, close), checked, approved and published once.',
  approval_rule: 'The approval policy: a rule once someone switched it or set its numbers (all start off).',
  project: 'A project’s profit: each design SpaceCraft priced through V2, its lines, revenue, cost and margin on Latest, its stage and whether it was cancelled.',
  cancel_stage: 'What a cancellation does at each stage: the share cancelled there, paid, refunded and cost spent (assumptions, labelled).',
  store_rev: 'A count per cached table, moved on by triggers, so every process knows in one read whether what it holds is still so.',
}
async function skuV2Schema() {
  const sql = execFileSync(process.execPath, ['--import', 'tsx', '-e', "import('./packages/store/src/schema.ts').then((m) => process.stdout.write(m.SCHEMA))"], { cwd: V2_DIR, encoding: 'utf8' })
  const db = new PGlite()
  await db.exec(sql)
  for (const [t, about] of Object.entries(V2_ABOUT)) await db.exec(`comment on table ${t} is '${about.replace(/'/g, "''")}'`)
  try { return await introspect(db) } finally { await db.close() }
}

// ---- what the stores hold today (optional)

async function aicoreCounts() {
  const held = AI.inUse()
  if (held) return { note: `AICore's store is held by process ${held}: no row counts` }
  if (!existsSync(AI.DATA_DIR)) return { note: 'AICore has no store yet: npm run rebuild in AICore' }
  const db = await AI.open(undefined, { migrate: false })
  try {
    const out = { rows: {}, sources: {} }
    const tabs = (await db.query(`select c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'`)).rows
    for (const { name } of tabs) {
      out.rows[name] = Number((await db.query(`select count(*) as n from "${name}"`)).rows[0].n)
      const hasSrc = (await db.query(`select 1 from information_schema.columns where table_name = $1 and column_name = 'src_system'`, [name])).rows.length
      if (hasSrc) out.sources[name] = (await db.query(`select src_system as s, count(*) as n from "${name}" group by 1 order by 2 desc`)).rows.map((r) => ({ system: r.s, rows: Number(r.n) }))
    }
    return out
  } finally { await db.close() }
}
async function homebookCounts() {
  const h = await probe(`${SHARED_LEDGER}/api/health`)
  if (!h || !h.json) return { note: 'the sandbox ledger is not up: no counts' }
  const by = {}
  const live = await probe(`${SHARED_LEDGER}/api/events/live?since=0`, 5000)
  for (const e of (live && live.json && (live.json.events || live.json)) || []) by[e.type] = (by[e.type] || 0) + 1
  return { rows: { events: h.json.live ? h.json.live.n : null, core_rows: h.json.core ?? null }, homes: h.json.homes, today: h.json.today, byType: by }
}

// V2's rows, read from its Postgres (counts only; its address and password stay in .data/pg.url and are never printed)
async function skuV2Counts() {
  const file = `${V2_DIR}/.data/pg.url`
  if (!existsSync(file)) return { note: 'V2 has no Postgres store here: no row counts' }
  const pg = createRequire(`${V2_DIR}/package.json`)('pg')
  const c = new pg.Client({ connectionString: readFileSync(file, 'utf8').trim(), connectionTimeoutMillis: 2000 })
  try {
    await c.connect()
    const out = { rows: {} }
    const tabs = (await c.query(`select table_name as name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'`)).rows
    for (const { name } of tabs) out.rows[name] = Number((await c.query(`select count(*) as n from "${name}"`)).rows[0].n)
    const live = (await c.query(`select count(*) as n from publication`)).rows[0].n, latest = (await c.query(`select id from price_version where state = 'latest'`)).rows[0]
    return { ...out, note: `${Number(live).toLocaleString('en-IN')} live items on ${latest ? latest.id : 'no Latest'}` }
  } catch { return { note: 'V2’s Postgres is not up (npm run pg in SKU Creator V2): no row counts' } } finally { await c.end().catch(() => {}) }
}

// ---- links the schemas don't declare

const L = (from, fromCols, to, toCols, label, kind = 'logical') => ({ from, fromCols, to, toCols, kind, label })
const AICORE_LOGICAL = [
  L('brief_style_pick', ['style_id'], 'style', ['id'], 'the look picked (all 39 match)'),
  L('design_unit', ['style_id'], 'style', ['id'], 'the look a unit wears (all 320 match)'),
  L('design_unit', ['design_version_id', 'room_label'], 'design_room', ['design_version_id', 'room_label'], 'its room in the version (562 of 967: units in rooms the version decorates)'),
  L('design_piece', ['design_version_id', 'room_label'], 'design_room', ['design_version_id', 'room_label'], 'its room in the version (all 357 match)'),
  L('design', ['plan_id', 'plan_version'], 'plan_version', ['plan_id', 'version'], 'the plan version it was laid out on (all 12 match)'),
  L('design_version', ['release_no'], 'catalogue_release', ['no'], 'the release it was priced on'),
  L('engine_price', ['release_no'], 'catalogue_release', ['no'], 'the release the engine priced on'),
  L('catalogue_release_log', ['no'], 'catalogue_release', ['no'], 'every release; the store keeps only the current one'),
  L('sku_version_state', ['sku_id'], 'sku', ['id'], 'the SKU (all match)'),
  L('sku_evidence', ['sku_id'], 'sku', ['id'], 'the SKU (all match)'),
  L('sku_review_event', ['sku_id'], 'sku', ['id'], 'the SKU (all match)'),
  L('engine_unit_price', ['module_id'], 'sku', ['module_id'], 'the catalogue module priced'),
  L('ledger_event', ['customer_code'], 'customer', ['code'], 'the customer (all match)'),
  L('timeline_plan', ['customer_code'], 'customer', ['code'], 'the customer'),
  L('brief_capture', ['meeting_ref'], 'ledger_event', ['id'], 'the conversation it was heard in (all match)'),
]
const SKU_LOGICAL = [
  L('sku', ['current_version_id'], 'sku_version', ['id'], 'the version in use'),
  L('nucleus_accessory_fit', ['accessory_id'], 'nucleus_accessory', ['id'], 'the accessory'),
  L('nucleus_accessory_fit', ['module_id'], 'nucleus_module', ['id'], 'the module it fits'),
  L('nucleus_front', ['combo'], 'nucleus_module', ['front_combo'], 'the fronts of a module'),
  L('agent_run', ['creator_session_id'], 'creator_session', ['id'], 'the chat it ran in'),
]
const V2_LOGICAL = [
  L('price_version', ['snapshot'], 'snapshot', ['id'], 'what Latest was last sent as'),
  L('proposal', ['run_id'], 'agent_run', ['id'], 'the agent run that made it'),
  L('erp_mapping', ['sku_id', 'version_id'], 'item', ['sku_id', 'version_id'], 'the item version mapped'),
  L('erp_mapping', ['run_id'], 'agent_run', ['id'], 'the ERP mapper’s run'),
  L('change', ['version_id'], 'price_version', ['id'], 'the price version changed'),
  L('change', ['undoes'], 'change', ['id'], 'the change it takes back'),
  L('master_request', ['applied'], 'master_row', ['id'], 'the master row it made, once approved'),
  L('sweep', ['version_id'], 'price_version', ['id'], 'the version swept'),
  L('project', ['price_version'], 'price_version', ['id'], 'the version its profit was worked out on'),
  L('project', ['stage'], 'cancel_stage', ['stage'], 'where it is, and what a cancellation there does'),
  L('agent_run', ['by'], 'person', ['name'], 'who asked for it'),
]
const HOMEBOOK_LOGICAL = [L('core_rows', ['order_id'], 'events', ['order_id'], 'the same home (OrderWise core rows are read as events)')]

// ---- Homebook's entities: its event types, folded per home (src/model/derive.js)

// lane, entity, the state deriveOrder keeps, and the event types that write it
const HB_LANES = [
  ['sales', 'Lead and customer', [
    ['Home (order)', 'id, brand, value, bookedAt, explicitStatus', ['order.created', 'order.booked', 'order.value_set', 'order.status_set']],
    ['Customer', 'customer, persona, tags, dateDriver, constraints, expectations', ['customer.persona_updated', 'order.tagged', 'order.date_driver_set', 'site.constraints_set', 'expectation.changed']],
    ['Lead', 'lead', ['lead.contacted', 'lead.estimate', 'appointment.booked']],
    ['Stakeholder', 'stakeholders[role], handoffs', ['stakeholder.assigned']],
    ['Scope item', 'scope, scopeChanges', ['scope.set', 'scope.changed']],
  ]],
  ['plan', 'Plan and tasks', [
    ['Plan of record', 'planOfRecord, timeline', ['plan.set', 'timeline.updated']],
    ['Task', 'tasks[id]: planned, expected, actual, delay', ['plan.expected_set', 'task.done', 'task.delayed', 'delay.reason_recorded']],
    ['Promise', 'promises (the handover date told)', ['promise.made', 'promise.revised']],
    ['Customer task', 'customerTasks', ['customer_task.set', 'customer_task.done']],
    ['Action', 'the asks of a role, snoozes', ['action.raised', 'action.escalated', 'action.closed', 'action.snoozed']],
    ['Proposal', 'proposals, factory', ['proposal.raised', 'proposal.confirmed', 'proposal.changed', 'factory.assigned']],
    ['Context lesson', 'contextApplied', ['context.applied']],
  ]],
  ['design', 'Design', [
    ['Design version', 'artefacts.designs, spacecraft', ['design.version']],
    ['Quote version', 'artefacts.quotes, quoteUsed', ['quote.version', 'quote.used']],
    ['Drawing', 'artefacts.drawings', ['drawing.version', 'drawing.status']],
    ['BOM', 'artefacts.boms', ['bom.version', 'bom.synced']],
    ['Customisation', 'customisations, materialDeckAcceptedAt', ['design.customisation_requested', 'design.customisation_decided', 'design.material_deck_accepted']],
    ['Change request', 'changes', ['change.requested', 'change.decided']],
    ['Decision', 'decisions', ['decision.recorded']],
  ]],
  ['money', 'Money', [
    ['Milestone schedule', 'milestoneSchedule', ['milestones.set']],
    ['Payment', 'payments, linksSent, payCommits', ['payment.link_sent', 'payment.received', 'payment.committed']],
    ['Cost', 'costs', ['cost.incurred']],
  ]],
  ['make', 'Production and delivery', [
    ['Factory file', 'artefacts.factoryFiles', ['factory_file.synced']],
    ['Material and POs', 'material, procurement', ['material.availability', 'po.status', 'procurement.ordered']],
    ['Vendor item', 'vendorItems, ratings', ['vendor.po_raised', 'vendor.dispatched', 'vendor.delivered', 'vendor.rated']],
    ['Delivery leg', 'deliveryLegs', ['delivery.leg']],
    ['Shortfall', 'shortfalls', ['delivery.shortfall', 'delivery.shortfall_resolved']],
    ['Item request', 'itemRequests', ['items.requested', 'items.status']],
    ['Readiness', 'readiness', ['readiness.updated']],
  ]],
  ['site', 'Site and handover', [
    ['Site service', 'services', ['service.ordered', 'service.assigned', 'service.scheduled', 'service.started', 'service.done']],
    ['Work order', 'workOrders (a vendor\u2019s side of a site service or the installation)', ['work_order.raised', 'work_order.accepted', 'work_order.crew_assigned', 'work_order.scheduled', 'work_order.day_logged', 'work_order.completed', 'work_order.checked', 'work_order.paid']],
    ['Site visit', 'visits, photos', ['site.visit', 'photos.uploaded']],
    ['Coordination', 'coordinations', ['coordination.confirmed']],
    ['Snag', 'snags', ['snag.raised', 'snag.status']],
    ['Rework', 'rework', ['rework.raised', 'rework.done']],
    ['Handover', 'after, handoverDone', ['handover.signed', 'handover.completed', 'warranty.issued']],
    ['NPS and feedback', 'after.nps, feedback', ['nps.received', 'feedback.received']],
  ]],
  ['talk', 'Conversations and memory', [
    ['Meeting', 'meetings', ['meeting.scheduled', 'meeting.done']],
    ['Transcript', 'transcripts', ['meeting.transcribed']],
    ['Message', 'messages', ['message']],
    ['Call or visit', 'contacts, touchPlans', ['customer.contacted', 'customer.touch_planned']],
    ['Notice', 'notifiedBy, notifications, notified', ['customer.notified', 'notification.raised', 'notification.cleared', 'notification.sent']],
    ['Commitment heard', 'commitments', ['commitment.heard']],
    ['Escalation', 'escalations', ['escalation.raised', 'escalation.resolved']],
    ['Episode', 'episodes (the customer’s memory)', ['memory.episode']],
    ['File', 'artefacts.files', ['file.stored']],
    ['Reveal audit', 'the trail of masked fields shown', ['reveal.audited']],
  ]],
]
const HB_RELATIONS = [
  ['Quote version', 'Design version', 'priced from'],
  ['BOM', 'Design version', 'exploded from, at R2P'],
  ['Drawing', 'Design version', 'drawn from'],
  ['Change request', 'Quote version', 'cost and days impact'],
  ['Payment', 'Milestone schedule', 'a tranche of'],
  ['Task', 'Plan of record', 'planned by'],
  ['Promise', 'Task', 'the handover date told'],
  ['Customer task', 'Task', 'gates'],
  ['Action', 'Task', 'asks a role to move'],
  ['Action', 'Stakeholder', 'owned by a role'],
  ['Proposal', 'Stakeholder', 'the assignment follows'],
  ['Meeting', 'Transcript', 'recorded as'],
  ['Transcript', 'File', 'its whole text'],
  ['Episode', 'Transcript', 'remembers'],
  ['Episode', 'Message', 'remembers'],
  ['Item request', 'Shortfall', 'raised from site'],
  ['Vendor item', 'Scope item', 'a direct-ship item'],
  ['Site service', 'Scope item', 'a site service'],
  ['Snag', 'Site visit', 'found on'],
]

async function homebookStore(schema, counts) {
  const V = await import(pathToFileURL(P('OMS Alterego/oms-console/src/model/vocab.js')).href)
  const types = V.EVENT_TYPES
  const used = new Set()
  const tables = { ...schema.tables }
  // the file store sits beside the tables: bytes by their SHA-256, named by a file.stored event
  tables.file_blob = {
    name: 'file_blob', view: false, onDisk: 'data/sandbox/files/<sha256>', pk: ['sha256'], uniques: [],
    comment: 'The bytes of every file kept with a home (a transcript, a quote, a drawing, a cut list), stored once by their SHA-256. A file.stored event names them: its data holds sha256, name, mime, bytes and what it is about.',
    columns: [{ name: 'sha256', type: 'text' }, { name: 'bytes', type: 'blob' }],
  }
  tables.events.comment = 'The ledger: every event of every home, append-only, in the order received. Everything in the lanes to the right is folded from these rows per home (deriveOrder in src/model/derive.js).'
  tables.core_rows.comment = 'OrderWise core rows (plan, payments, stakeholders, milestones), kept as written and read as events (src/core.js).'
  tables.context_versions.comment = 'The context file: lessons proposed from the book, adopted by a person, applied to homes as they book (context.applied).'
  tables.sync_state.comment = 'Small state the ledger keeps: the sandbox clock (key clock) and how far the core sync has read.'
  const lanes = [{ id: 'stored', title: 'Stored', note: 'The ledger’s own tables (PGlite) and its file store.', items: ['events', 'core_rows', 'context_versions', 'sync_state', 'file_blob'] }]
  const ent = (name) => `e:${name}`
  for (const [id, title, list] of HB_LANES) {
    const items = []
    for (const [name, state, evs] of list) {
      const known = evs.filter((t) => types[t])
      for (const t of evs) if (!types[t]) warn.push(`Homebook: ${t} is not an event type any more (tools/er.mjs HB_LANES)`)
      known.forEach((t) => used.add(t))
      tables[ent(name)] = {
        name: ent(name), label: name, entity: true, state, pk: [], uniques: [], comment: null,
        columns: known.map((t) => ({ name: t, type: (types[t].actors || []).join('/'), comment: types[t].sets || null, count: counts.byType ? counts.byType[t] || 0 : null })),
      }
      items.push(ent(name))
    }
    lanes.push({ id, title, note: null, items })
  }
  const other = Object.keys(types).filter((t) => !used.has(t))
  if (other.length) {
    warn.push(`Homebook: event types in no entity yet (add them to HB_LANES in tools/er.mjs): ${other.join(', ')}`)
    tables[ent('Other events')] = { name: ent('Other events'), label: 'Other events', entity: true, state: 'not placed yet', pk: [], uniques: [], columns: other.map((t) => ({ name: t, type: (types[t].actors || []).join('/'), comment: types[t].sets || null })) }
    lanes[lanes.length - 1].items.push(ent('Other events'))
  }
  const links = [
    ...schema.links,
    ...HOMEBOOK_LOGICAL,
    L('events', [], 'file_blob', ['sha256'], 'a file.stored event names the bytes by data.sha256'),
    ...['Task', 'Payment', 'Stakeholder', 'Milestone schedule'].map((e) => L('core_rows', ['table_name'], ent(e), [], 'core rows read as events', 'fold')),
    L('context_versions', ['version'], ent('Context lesson'), [], 'the version applied', 'fold'),
    L('file_blob', ['sha256'], ent('File'), [], 'its bytes', 'fold'),
    ...HB_RELATIONS.filter(([a, b]) => tables[ent(a)] && tables[ent(b)]).map(([a, b, label]) => L(ent(a), [], ent(b), [], label)),
  ]
  return {
    id: 'homebook', name: 'Homebook', kind: 'PGlite ledger, event-sourced', where: 'OMS Alterego/oms-console/server/data/sandbox/pg (and data/pg for the dev ledger)',
    blurb: `Every app writes events to Homebook and reads homes back. It stores ${Object.keys(types).length} event types in one append-only table; a home is what its events add up to. The lanes after "Stored" are those events folded into entities, with what each event sets.`,
    lanes, tables, links, counts: { rows: counts.rows || {}, note: counts.note || (counts.homes != null ? `${counts.homes} homes on ${counts.today}` : null) },
  }
}

// ---- lanes for the two relational stores

const AICORE_LANES = [
  ['web', 'Website', 'What visitors did and the lead steps. Anonymous until a phone number makes a Homebook home.', ['web_lead_event', 'web_event']],
  ['people', 'Customers, homes and the ledger', 'The customer, their home, every Homebook event and Timeline’s saved plans.', ['customer', 'home', 'ledger_event', 'timeline_plan']],
  ['brief', 'Brief', 'Each time a source heard the brief, and the current brief worked out from all of them.', ['brief_capture', 'brief_style_pick', 'brief']],
  ['plans', 'Floor plans', 'SpaceCraft’s plan libraries: every kept version, its rooms and openings, and what each plan learned.', ['floor_plan', 'plan_version', 'plan_room', 'plan_opening', 'plan_lesson']],
  ['design', 'Design', 'Designs (options), their versions (working, locked, sent), rooms, units and loose pieces.', ['design', 'design_version', 'design_room', 'design_unit', 'design_piece']],
  ['money', 'Price, quote and BOM', 'What the engine prices today, the quotes sent, and the cut list.', ['engine_price', 'engine_unit_price', 'quote', 'quote_line', 'bom', 'bom_panel']],
  ['catalogue', 'Catalogue', 'Releases, SKUs and their size and price in each release, the looks and their shades, the rate card.', ['catalogue_release', 'catalogue_release_log', 'sku', 'sku_release', 'style', 'style_shade', 'rate_card']],
  ['evidence', 'SKU evidence and review', 'SKU Creator’s evidence for every value, its approvals and version states.', ['sku_version_state', 'sku_evidence', 'sku_review_event']],
  ['core', 'Provenance and sync', 'Where every row came from: the source systems, each run, cross-system ids, how far sync has read.', ['tenant', 'source_system', 'ingest_run', 'ingest_stat', 'ingest_issue', 'external_ref', 'sync_state', 'schema_migration']],
]
const SKU_LANES = [
  ['taxonomy', 'Taxonomy and materials', 'Product lines, categories, materials, finishes and shades, hardware, interfaces, files.', ['product_line', 'category', 'material', 'finish', 'shade', 'hardware', 'interface_type', 'asset']],
  ['sku', 'SKUs and their versions', 'A SKU and its numbered versions: size, parameters, material slots and their options, hardware, interfaces, 3D.', ['sku', 'sku_version', 'sku_parameter', 'sku_material_slot', 'sku_slot_option', 'sku_hardware', 'sku_interface', 'sku_version_asset']],
  ['evidence', 'Evidence and approval', 'Where every value came from (a document, a quote, a Claude run) and who checked it.', ['reference_doc', 'agent_run', 'field_evidence', 'review_event', 'category_checker']],
  ['chat', 'Creator chat', 'The conversation that makes a SKU: messages, attachments, the SKUs it touched.', ['creator_session', 'creator_session_sku', 'creator_message', 'creator_attachment']],
  ['library', 'Module library (Nucleus import)', 'HomeLane’s module library as imported: modules, fronts, accessories, hardware rules.', ['nucleus_import', 'nucleus_module', 'nucleus_front', 'nucleus_accessory', 'nucleus_accessory_fit', 'nucleus_hardware', 'nucleus_shutter_hardware']],
  ['release', 'Releases and looks', 'Numbered catalogue releases, the asks raised on Homebook homes, and the kitchen, wardrobe and TV looks.', ['catalogue_release', 'catalogue_roster_action', 'kitchen_style']],
  ['control', 'Catalogue intelligence and control', 'What designers searched for and didn’t find, the team’s calls on what to build next and the themes’ weights, and every switch of an input or a SKU (closed to new designs, discontinued, live again) with its impact as checked.', ['catalogue_ask', 'catalogue_call', 'catalogue_theme_weight', 'catalogue_switch']],
  ['ops', 'Migrations', null, ['schema_migration']],
]
const V2_LANES = [
  ['prices', 'Price versions', 'Costs and the price policy as rows that are never edited; a price version is the set it holds. Only New changes; publishing it makes it Latest.', ['price_version', 'cost_rate', 'policy_row', 'version_cost', 'version_policy', 'version_check']],
  ['items', 'Items and what is live', 'Each item version as JSON, the one live per SKU, drafts waiting for a person, change sets over many items, and the snapshot consumers get.', ['item', 'publication', 'proposal', 'change_set', 'snapshot']],
  ['masters', 'Masters and SAP', 'Board materials, finishes, shades and hardware makes as rows with a current pointer; requests waiting for an approver; each item’s SAP fields.', ['master_row', 'master_current', 'master_request', 'erp_mapping']],
  ['feed', 'The feed', 'What consumers are told, in order, and how far each has read.', ['outbox', 'consumer_cursor']],
  ['people', 'People, roles and approval', 'Who may do what, checked on every read of costs and every write; the approval policy’s rules.', ['person', 'role', 'approval_rule']],
  ['agents', 'Agents', 'Each agent run and step, with what it cost; the Checker’s sweeps of the catalogue.', ['agent_run', 'agent_step', 'sweep']],
  ['audit', 'Activity', 'Every change, who made it, before and after; each can be undone.', ['change']],
  ['projects', 'Project profit', 'Each design SpaceCraft priced through V2 and the cancellation model.', ['project', 'cancel_stage']],
  ['ops', 'Store housekeeping', null, ['kv', 'store_rev']],
]
function laid(store, lanes, schema) {
  const placed = new Set()
  const out = lanes.map(([id, title, note, items]) => {
    const have = items.filter((t) => schema.tables[t])
    for (const t of items) if (!schema.tables[t]) warn.push(`${store}: ${t} is not a table any more (tools/er.mjs lanes)`)
    have.forEach((t) => placed.add(t))
    return { id, title, note, items: have }
  })
  const views = Object.values(schema.tables).filter((t) => t.view).map((t) => t.name)
  views.forEach((t) => placed.add(t))
  const rest = Object.keys(schema.tables).filter((t) => !placed.has(t))
  if (rest.length) {
    warn.push(`${store}: tables in no lane yet (add them in tools/er.mjs): ${rest.join(', ')}`)
    out.push({ id: 'rest', title: 'Not placed yet', note: 'New tables: give them a lane in tools/er.mjs.', items: rest })
  }
  if (views.length) out.push({ id: 'views', title: 'Views', note: 'Read-only, worked out from the tables. Dotted lines show what each reads.', items: views.sort() })
  return out
}
/** Provenance links: every AICore row says which source system and which run wrote it. */
const provenance = (tables) =>
  Object.values(tables).filter((t) => !t.view).flatMap((t) => [
    ...(t.columns.some((c) => c.name === 'src_system') && t.name !== 'source_system' ? [L(t.name, ['src_system'], 'source_system', ['id'], 'written by', 'prov')] : []),
    ...(t.columns.some((c) => c.name === 'run_id') && !['ingest_run', 'ingest_stat', 'ingest_issue'].includes(t.name) ? [L(t.name, ['run_id'], 'ingest_run', ['id'], 'in run', 'prov')] : []),
  ])

// ---- the file stores: keys of the newest file of each

function shape(o, depth = 0, max = 3) {
  if (Array.isArray(o)) {
    const first = o.find((x) => x && typeof x === 'object')
    return { t: 'list', n: o.length, of: first ? shape(first, depth, max) : o.length ? typeof o[0] : null }
  }
  if (o && typeof o === 'object') {
    if (depth >= max) return { t: 'object', n: Object.keys(o).length }
    return { t: 'object', keys: Object.entries(o).slice(0, 40).map(([k, v]) => [k, shape(v, depth + 1, max)]) }
  }
  return { t: o === null ? 'null' : typeof o }
}
function newest(dir, re = /\.json$/) {
  const d = P(dir)
  if (!existsSync(d)) return null
  const files = readdirSync(d).filter((f) => re.test(f)).map((f) => ({ f, at: statSync(`${d}/${f}`).mtimeMs }))
  if (!files.length) return null
  files.sort((a, b) => b.at - a.at)
  return { file: `${dir}/${files[0].f}`, count: files.length }
}
const jsonOf = (rel) => { try { return JSON.parse(read(rel)) } catch { return null } }
const windowOf = (rel, name) => { const win = {}; try { vm.runInNewContext(read(rel), { window: win, console: { log() {}, warn() {} } }) } catch {} return name ? win[name] : win }

function fileStores() {
  const doc = (lane, name, where, sample, value, aicore, homebook, note) => ({ lane, name, where, file: sample && sample.file, files: sample ? sample.count : value ? 1 : 0, shape: value ? shape(value) : null, aicore, homebook, note })
  const home = newest('SpaceCraft Alterego/spacecraft-homes'), plan = newest('SpaceCraft Alterego/spacecraft-plans'), drw = newest('SpaceCraft Alterego/spacecraft-drawings')
  const v4home = newest('SpaceCraft Alterego/prototype-4/.data/library/spacecraft-homes')
  const tl = 'Timeline Alterego/server/data'
  const personas = windowOf('SpaceCraft Alterego/prototype-3/data/personas.js')
  const ids = windowOf('SpaceCraft Alterego/prototype-3/data/roster_ids.js')
  const cat = (() => { try { return loadCatalogue() } catch { return null } })()
  const ev = (() => { try { const l = read('AEO Web Alterego/web/.data/events.jsonl').trim().split('\n'); return { n: l.length, last: JSON.parse(l[l.length - 1]) } } catch { return null } })()
  const leads = jsonOf('AEO Web Alterego/web/.data/leads.json')
  const blobs = (() => { try { return readdirSync(P('OMS Alterego/oms-console/server/data/sandbox/files')).length } catch { return 0 } })()
  return [
    doc('spacecraft', 'Saved home (v3)', 'SpaceCraft Alterego/spacecraft-homes/<id>.json', home, home && jsonOf(home.file),
      ['home', 'design', 'design_version', 'design_room', 'design_unit', 'design_piece', 'quote', 'brief_capture'], ['design.version', 'quote.version', 'quote.used', 'bom.version', 'file.stored'],
      'One file per home a designer opened: its project (the Homebook ID), the plan it is drawn on, each option with its design, quote and decor, every lock, a history of totals.'),
    doc('spacecraft', 'Saved home (v4)', 'SpaceCraft Alterego/prototype-4/.data/library/spacecraft-homes/<id>.json', v4home, v4home && jsonOf(v4home.file),
      ['home', 'design', 'design_version', 'design_unit', 'design_piece', 'quote'], [], 'The design agent’s own library, the same shape as v3’s.'),
    doc('spacecraft', 'Floor plan', 'SpaceCraft Alterego/spacecraft-plans/<id>.json', plan, plan && jsonOf(plan.file),
      ['floor_plan', 'plan_version', 'plan_room', 'plan_opening', 'plan_lesson'], [], 'A plan in the library: rooms and openings, every kept version, what it learned from homes designed on it.'),
    doc('spacecraft', 'Drawings and site measures', 'SpaceCraft Alterego/spacecraft-drawings/<home id>.json', drw, drw && jsonOf(drw.file),
      [], ['file.stored'], 'A home’s 2D drawing set and the site’s measured walls, under the home’s id. Not read by AICore; the drawings reach Homebook as files.'),
    doc('spacecraft', 'Sample briefs', 'SpaceCraft Alterego/prototype-3/data/personas.js, roster_ids.js', null, personas && { CUSTOMERS: personas.CUSTOMERS && Object.values(personas.CUSTOMERS)[0], ROSTER_IDS: ids.ROSTER_IDS, ROSTER_PLANS: ids.ROSTER_PLANS },
      ['customer', 'brief_capture', 'brief_style_pick', 'external_ref'], [], 'Demo customers and their briefs; ROSTER_IDS says which test home each stands for, ROSTER_PLANS the plan each test home is designed on.'),
    doc('catalogue', 'Catalogue release', 'SpaceCraft Alterego/prototype-3/data/hl_catalogue.js (SKU Creator export)', null, cat,
      ['catalogue_release', 'sku', 'sku_release', 'style', 'style_shade'], ['action.raised', 'action.closed'], 'What SKU Creator publishes to SpaceCraft: the live SKUs of one numbered release with sizes, prices and looks. Generated: re-export, never edit.'),
    doc('timeline', 'Saved plans', `${tl}/plans.json`, null, jsonOf(`${tl}/plans.json`), ['timeline_plan'], ['plan.set'], 'Plans a planner saved; the plan of record goes to Homebook as plan.set.'),
    doc('timeline', 'Rulebook and assumptions', `${tl}/rulebook.json, assumptions.default.json`, null, { rulebook: jsonOf(`${tl}/rulebook.json`), assumptions: jsonOf(`${tl}/assumptions.default.json`) }, [], [], 'How long each step takes and what it waits for (T&C, OMS or assumed). Not in AICore yet.'),
    doc('web', 'Lead steps', 'AEO Web Alterego/web/.data/leads.json (.data-dc for DesignCafe)', null, leads, ['web_lead_event'], ['order.created', 'lead.estimate', 'appointment.booked', 'customer.persona_updated'], 'A phone confirmed, an estimate seen, a visit booked. The last four digits only; the full number goes to Homebook.'),
    doc('web', 'Page events', 'AEO Web Alterego/web/.data/events.jsonl', ev ? { count: 1 } : null, ev && ev.last, ['web_event'], [], `Every page event of every visitor (${ev ? ev.n : 0} lines): the page, what they did, the persona read so far.`),
    doc('homebook', 'File store', 'OMS Alterego/oms-console/server/data/sandbox/files/<sha256>', null, null, [], ['file.stored'], `${blobs} files kept by their SHA-256: transcripts, quotes, drawings, cut lists, photos.`),
    doc('homebook', 'Context file', 'OMS Alterego/oms-console/server/data/sandbox/context/*.md', null, null, [], ['context.applied'], 'The adopted context, as markdown, written on adopt. Generated: adopt a new version, never edit.'),
  ]
}

// ---- how the apps hand off to each other (README "How they fit together")

const SYSTEMS = [
  { id: 'website', name: 'AEO website', store: 'JSON files', port: ':5201', tab: 'files' },
  { id: 'spacecraft', name: 'SpaceCraft v3, v4', store: 'JSON files', port: ':5199, :5210', tab: 'files' },
  { id: 'v5', name: 'SpaceCraft v5 plan lab', store: 'corrected plans (bench/lab-plans)', port: ':5220' },
  { id: 'engine', name: 'Design engine', store: 'reads files, writes nothing', port: 'in process' },
  { id: 'homebook', name: 'Homebook', store: 'PGlite ledger', port: ':5280', tab: 'homebook' },
  { id: 'timeline', name: 'Timeline', store: 'JSON files', port: ':5190', tab: 'files' },
  { id: 'sku', name: 'SKU Creator', store: 'PGlite', port: ':4100', tab: 'sku' },
  { id: 'skuv2', name: 'SKU Creator V2', store: 'Postgres 17', port: ':4192', tab: 'skuv2' },
  { id: 'aicore', name: 'AICore', store: 'PGlite, read-only copy', port: 'no server', tab: 'aicore' },
  { id: 'showcase', name: 'AI Showcase', store: 'seed files, writes none', port: ':5250' },
]
const FLOWS = [
  ['website', 'homebook', 'order.created, lead.estimate, appointment.booked, customer.persona_updated'],
  ['homebook', 'spacecraft', 'homes to design, their brief and shared floor plan'],
  ['spacecraft', 'homebook', 'design.version, quote.version, quote.used, bom.version, drawings'],
  ['homebook', 'timeline', 'customers, quotes, actual dates, the day'],
  ['timeline', 'homebook', 'plan.set (the plan of record)'],
  ['sku', 'spacecraft', 'catalogue release (hl_catalogue.js)'],
  ['sku', 'homebook', 'action.raised / closed for retired SKUs; unit costs'],
  ['spacecraft', 'website', 'template homes and plan images (at build)'],
  ['engine', 'spacecraft', 'one engine: quote maths and the canvas, headless'],
  ['engine', 'aicore', 'prices every stored design'],
  ['homebook', 'aicore', 'homes and every event (sync)'],
  ['spacecraft', 'aicore', 'saved homes, plans, sample briefs'],
  ['sku', 'aicore', 'release, evidence, approvals, rate card'],
  ['timeline', 'aicore', 'saved plans'],
  ['website', 'aicore', 'lead steps and page events'],
  ['showcase', 'homebook', 'journey 10: snag.raised, photos.uploaded, items.requested, file.stored'],
  ['v5', 'showcase', 'the catalogue and its looks, read in place'],
  ['engine', 'showcase', 'designs the copilot’s brief and the society’s unit types'],
  ['skuv2', 'spacecraft', 'when v3’s Catalogue menu is on V2: V2’s units priced by its engine, the feed, models'],
  ['spacecraft', 'skuv2', 'each design’s lines, for its profit (nothing with a cost comes back)'],
  ['sku', 'skuv2', 'its release as SpaceCraft has it, read only (each unit’s room, group, role and shade colours)'],
]
// the ids that join the apps (checked in the code and the data, 16 Oct 2026)
const KEYS = [
  ['Customer and home', 'Ben-T-30200000NN (Ben-P-… on a quote)', [['Homebook', 'events.order_id'], ['SpaceCraft', 'project.rosterId'], ['Timeline', 'customer code'], ['AICore', 'customer.code, home.code, ledger_event.customer_code']]],
  ['A SpaceCraft-only home', 'its file id (tmp-…)', [['SpaceCraft', 'home id'], ['AICore', 'home.id home:sc:<id>, external_ref']]],
  ['SKU', 'the SKU code (B2S-800)', [['SKU Creator', 'sku.code (sku.id is its own uuid)'], ['SKU Creator V2', 'item.code, publication.code (sku_id is its own uuid)'], ['SpaceCraft', 'module code'], ['Homebook', 'design.version item code'], ['AICore', 'sku.code, sku.sku_creator_id, quote_line.product_code']]],
  ['Catalogue release', 'its number', [['SKU Creator', 'catalogue_release.no'], ['SpaceCraft', 'catalogue.release'], ['AICore', 'catalogue_release.no, design_version.release_no']]],
  ['Floor plan', 'the plan library id', [['SpaceCraft', 'planId, plan file id'], ['AICore', 'floor_plan.plan_key']]],
  ['Design version', 'home, option, kind and content', [['SpaceCraft', 'option and lock'], ['Homebook', 'design.version data.version'], ['AICore', 'design_version.id dv:…, homebook_version']]],
  ['Quote', 'sc-<customer>-v<n>', [['SpaceCraft', 'quoteUuid (roster_link.js)'], ['Homebook', 'quote.version data'], ['Timeline', 'plan quoteUuid'], ['AICore', 'quote.quote_code, timeline_plan.quote_uuid']]],
  ['Event', 'the event id', [['Homebook', 'events.id'], ['AICore', 'ledger_event.id, brief_capture.meeting_ref, v_memory_episode.source_event']]],
]

// ---- build

const [aiS, skuS, hbS, v2S, aiN, hbN, v2N] = await Promise.all([aicoreSchema(), skuCreatorSchema(), homebookSchema(), skuV2Schema(), aicoreCounts(), homebookCounts(), skuV2Counts()])
const aicore = {
  id: 'aicore', name: 'AICore', kind: 'PGlite, a read-only copy of every app', where: 'AICore/.data/aicore',
  blurb: 'One structured store for briefs, designs, quotes, BOMs, floor plans, the catalogue and every Homebook event, filled read-only from the apps. Every row says which source and run wrote it (src_system, src_ref, src_hash, run_id, raw).',
  lanes: laid('AICore', AICORE_LANES, aiS), tables: aiS.tables, links: [...aiS.links, ...AICORE_LOGICAL, ...provenance(aiS.tables)],
  counts: { rows: aiN.rows || {}, sources: aiN.sources || {}, note: aiN.note || null },
}
const sku = {
  id: 'sku', name: 'SKU Creator', kind: 'PGlite', where: 'SKU Creator Alterego/server/.data/pglite (files in server/storage)',
  blurb: 'Turns a catalogue item into a standard SKU with evidence for every value and an approval. Publishes numbered releases to SpaceCraft; AICore reads its evidence, approvals and releases.',
  lanes: laid('SKU Creator', SKU_LANES, skuS), tables: skuS.tables, links: [...skuS.links, ...SKU_LOGICAL], counts: { rows: {}, note: 'row counts: the running server holds its store' },
}
const skuv2 = {
  id: 'skuv2', name: 'SKU Creator V2', kind: 'Postgres 17 (PGlite for copies and tests)', where: 'SKU Creator V2/.data/pg (127.0.0.1:4196)',
  blurb: 'The next catalogue engine, on this Mac: every item a versioned definition, priced on request by one engine from cost and policy rows held in price versions; people and agents propose, a person approves, publishing tells SpaceCraft through the feed. Nucleus’s modules and the HomeLane Store’s items are in it.',
  lanes: laid('SKU Creator V2', V2_LANES, v2S), tables: v2S.tables, links: [...v2S.links, ...V2_LOGICAL], counts: { rows: v2N.rows || {}, note: v2N.note || null },
}
const homebook = await homebookStore(hbS, hbN)
const files = fileStores()
for (const s of [aicore, sku, skuv2, homebook]) for (const l of s.links) if (!s.tables[l.from] || !s.tables[l.to]) warn.push(`${s.name}: a link names a missing table (${l.from} → ${l.to})`)
const relational = (s) => Object.values(s.tables).filter((t) => !t.view && !t.entity).length
const data = {
  generated: new Date().toISOString(),
  stores: { aicore, homebook, sku, skuv2 },
  files, systems: SYSTEMS, flows: FLOWS, keys: KEYS,
  totals: {
    tables: relational(aicore) + relational(sku) + relational(skuv2) + relational(homebook),
    databases: 4,
    views: Object.values(aicore.tables).filter((t) => t.view).length,
    entities: Object.values(homebook.tables).filter((t) => t.entity).length,
    links: [aicore, sku, skuv2, homebook].reduce((a, s) => a + s.links.filter((l) => l.kind === 'fk' || l.kind === 'logical').length, 0),
    events: Object.keys((await import(pathToFileURL(P('OMS Alterego/oms-console/src/model/vocab.js')).href)).EVENT_TYPES).length,
    files: files.length,
  },
}
const css = read('tools/er/er.css'), js = read('tools/er/er.js')
const json = JSON.stringify(data).replace(/</g, '\\u003c')
writeFileSync(P('ER.html'), `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Protos data model</title>
<meta name="generated" content="${data.generated}">
<style>
${css}
</style>
</head>
<body>
<div id="app"></div>
<script id="er-data" type="application/json">${json}</script>
<script>
${js}
</script>
</body>
</html>
`)
const T = data.totals
console.log(bold('Protos ER') + dim('  → ER.html'))
console.log(`  ${mark.pass} ${T.tables} tables, ${T.views} views and ${T.links} links in ${T.databases} databases; ${T.entities} Homebook entities from ${T.events} event types; ${T.files} file stores`)
console.log(`  ${aiN.rows ? mark.pass : mark.skip} AICore rows: ${aiN.note || 'counted'}`)
console.log(`  ${hbN.rows ? mark.pass : mark.skip} Homebook rows: ${hbN.note || `${hbN.rows.events} events on ${hbN.homes} homes`}`)
console.log(`  ${v2N.rows ? mark.pass : mark.skip} SKU Creator V2 rows: ${v2N.note}`)
for (const w of warn) console.log(`  ${mark.warn} ${w}`)
