// Model check. Derives the four customers, asserts what each should show,
// and renders the derived state as plain HTML so it can be read and argued
// with. No React: this page exists to prove the platform layer alone.
import { createLedger } from './ledger.js'
import { deriveBook } from './derive.js'
import { evaluateMetrics } from './metrics.js'
import { redactState } from './redact.js'
import { PERMISSIONS, canEdit } from './permissions.js'
import { allowedEdits, checkEdit, EDIT_BY_ID } from './edits.js'
import { deriveOrder } from './derive.js'
import { customerView, customerEventsOf, CUSTOMER_FORBIDDEN } from './customer.js'
import { assistantReply, suggestedQuestions } from './assistant.js'
import { outlookFor } from './outlook.js'
import { quoteForCustomer } from './quoteview.js'
import { TASKS, PHASES, MODEL_TODAY, REASONS } from './vocab.js'
import { fmtD } from './rules.js'
import { CUSTOMERS, ANCHOR_IDS } from '../data/customers/index.js'
import { FAULT_AREAS, faultAreasFor } from './vocab.js'
import { cancelRisk, unansweredHours } from '../model/predict.js'
import { BK_CITIES, BK_STAFF } from '../data/book.js'
import { billFor, marginFor } from '../data/bill.js'
import { riskFor } from '../model/predict.js'
import { RATE_CARD } from '../data/rates.js'
import { nest, panelsOf, statedHardware, bomFor } from '../data/bom.js'
import { CATALOGUE, CATALOGUE_POLICY, FINISHES } from '../data/hl-catalogue.js'
import { LEGACY_MODULES, LEGACY_FINISHES, SKU_COSTS, finishOf, itemOf, compositionOf } from '../data/catalogue.js'
import { learnFrom, defaultApplied, guidanceFrom, guidanceFor } from './learn.js'

export function buildBook(todayStr) {
  const ledger = createLedger()
  for (const c of CUSTOMERS) ledger.appendAll(c.events, c.id)
  return { ledger, book: deriveBook(ledger, new Date((todayStr || MODEL_TODAY) + 'T09:00:00')) }
}

export function runAssertions(book, { planner = null } = {}) {
  const A = []
  const t = (name, ok, got) => A.push({ name, ok: !!ok, got })
  const [c1, c2, c3, c4] = ['Ben-T-3031000001', 'Ben-T-3031000002', 'Ben-T-3031000003', 'Ben-T-3031000004'].map((id) => book.byId[id])
  t('C1 status Order Booked', c1.status === 'order_booked', c1.status)
  t('C1 booking paid, 5%', c1.money.collectedPct === 5, c1.money.collectedPct)
  t(
    'C1 Google Space action for community manager',
    c1.actions.some((a) => a.obligationId === 'cm_google_space'),
    c1.actions.map((a) => a.obligationId).join(',')
  )
  t(
    'C1 on plan but measurement gate unpaid: a soon‑root, health risk',
    c1.handover.health === 'risk' &&
      c1.handover.daysToBreach === 0 &&
      c1.roots.some((r) => r.kind === 'payment' && r.id === 'a1' && r.soon),
    `${c1.handover.health} ${c1.handover.daysToBreach} ${c1.gates.site_measurement.blockers.join(';')}`
  )
  t(
    'C1 desk action to collect to 10%',
    c1.actions.some((a) => a.obligationId === 'desk_measurement_gate'),
    c1.actions.map((a) => a.obligationId).join(',')
  )
  t(
    'C1 four versions to book with voice capture',
    c1.iterations.versionsToBook === 4 && c1.iterations.voiceCaptured && !!c1.persona,
    `${c1.iterations.versionsToBook} ${c1.iterations.voiceCaptured}`
  )
  t(
    'C2 five versions to book, voice captured by the completion pass',
    c2.iterations.versionsToBook === 5 && c2.iterations.voiceCaptured,
    `${c2.iterations.versionsToBook}`
  )
  t('C3 five versions to book', c3.iterations.versionsToBook === 5, `${c3.iterations.versionsToBook}`)
  t(
    'C2 booked on v5, price version now v7',
    c2.iterations.versionsToBook === 5 && c2.quoteUsed === 7 && c2.value === 1098000,
    `${c2.iterations.versionsToBook} ${c2.quoteUsed} ${c2.value}`
  )
  t('Redaction scrubs transcripts', !JSON.stringify(redactState(c1).transcripts).includes('@'), '')
  t('C1 pre‑OB steps recorded', !!(c1.tasks.contacted.actual && c1.tasks.appointment_booked.actual && c1.tasks.ec_visit.actual), '')
  t(
    'C3 customisation decided and material deck accepted',
    c3.customisations[0] && c3.customisations[0].decided === 'permissible' && !!c3.materialDeckAcceptedAt,
    ''
  )
  t(
    'C3 has exactly one root: the balance the customer committed to pay on 15 Sep, moving handover 24 days; the ceiling is not an item',
    c3.roots.length === 1 &&
      c3.roots[0].kind === 'payment' &&
      c3.roots[0].owner === 'customer' &&
      c3.roots[0].known &&
      fmtD(c3.roots[0].date) === '15 Sep' &&
      c3.roots[0].movesHandover &&
      c3.roots[0].handoverDays === 24 &&
      !c3.attention.some((a) => ['service', 'gate', 'overdue', 'payment', 'customer_task'].includes(a.kind)),
    c3.attention.map((a) => a.kind).join(',')
  )
  t('C2 status Design In Progress', c2.status === 'design_in_progress', c2.status)
  t(
    'C2 two QC rejections',
    c2.artefacts.drawings.filter((d) => d.set === '2d' && d.status === 'rejected').length === 2,
    c2.artefacts.drawings.length
  )
  t(
    'C2 R2P expected 16 Sep: the set date cannot precede the sign‑offs it waits on',
    fmtD(c2.tasks.ready_to_produce.expected) === '16 Sep',
    fmtD(c2.tasks.ready_to_produce.expected)
  )
  t(
    'C2 designer QC action',
    c2.actions.some((a) => a.obligationId === 'designer_final_qc'),
    c2.actions.map((a) => a.obligationId).join(',')
  )
  t('C2 production gate blocked (pre‑production unpaid)', !c2.gates.production_start.cleared, c2.gates.production_start.blockers.join('; '))
  t('C2 handover cascades late', c2.handover.daysToBreach < 0, c2.handover.daysToBreach)
  t('C3 status In Production', c3.status === 'in_production', c3.status)
  t('C3 timeline ETC', c3.timeline.type === 'etc', c3.timeline.type)
  t('C3 dispatch gate blocked', !c3.gates.dispatch.cleared, c3.gates.dispatch.blockers.join('; '))
  t('C3 readiness complete: keys with security, customer scope done', c3.readiness.complete, c3.readiness.missing.join(','))
  t(
    'C3 desk collection action',
    c3.actions.some((a) => a.obligationId === 'desk_dispatch_gate'),
    c3.actions.map((a) => a.obligationId).join(',')
  )
  t('C3 no readiness action: readiness is complete', !c3.actions.some((a) => a.obligationId === 'pm_site_readiness'), '')
  t('C3 material 100%', c3.material.pct === 100, c3.material.pct)
  t('C3 handover expected 14 Oct', fmtD(c3.handover.expected) === '14 Oct', fmtD(c3.handover.expected))
  t('C4 status Installed', c4.status === 'installed', c4.status)
  t(
    'C4 fully collected',
    c4.money.outstanding === 0 && c4.money.paid === 843960,
    `${c4.money.paid} paid, ${c4.money.outstanding} outstanding`
  )
  t('C4 ten snags open', c4.snags.filter((x) => x.status === 'open').length === 10, c4.snags.length)
  t('C4 handover 7 days late', c4.handover.daysToBreach === -7, c4.handover.daysToBreach)
  t(
    'C4 IQC action for PM',
    c4.actions.some((a) => a.obligationId === 'pm_iqc_after_install'),
    c4.actions.map((a) => a.obligationId).join(',')
  )
  t(
    'C4 snags in attention, not yet for approval',
    c4.attention.some((a) => a.kind === 'snags'),
    c4.attention.map((a) => a.kind).join(',')
  )
  t('C4 three QC rejections', c4.artefacts.drawings.filter((d) => d.set === '2d' && d.status === 'rejected').length === 3, '')
  t('C4 ready for handover gate blocked by snags', !c4.gates.ready_for_handover.cleared, c4.gates.ready_for_handover.blockers.join('; '))
  const r = redactState(c4)
  t(
    'Redaction removes name, phone, address',
    !JSON.stringify(r).includes('Rohit') &&
      !JSON.stringify(r).includes('9800000004') &&
      !JSON.stringify(r).includes('Whitefield, Bengaluru'),
    ''
  )
  t('Redaction scrubs phone in readiness inspector', !JSON.stringify(r).includes('9800000005'), '')
  t('PM may edit installation in installation phase', canEdit('project_manager', 'installation', 'installation'), '')
  t('PM may not edit drawings', !canEdit('project_manager', 'drawings', 'design'), '')
  t('Designer may not edit design dates after design', !canEdit('designer', 'design_dates', 'production'), '')
  // ideal‑experience pass [PROPOSED]
  t(
    'C4 customer told 8 Oct, expected 15 Oct: the completion pass told them yesterday, promise no longer stale',
    !c4.promise.stale && c4.promise.revisions >= 1 && c4.trail.some((x) => x.obligationId === 'owner_tell_customer' && x.closedAt),
    `${c4.promise.stale} ${c4.promise.drift}`
  )
  t(
    'C4 customer was told by the PM under the SOP; no tell‑the‑customer ask is live',
    !c4.actions.some((a) => a.obligationId === 'owner_tell_customer') &&
      c4.trail.some((x) => x.obligationId === 'owner_tell_customer' && x.closedBy === 'project_manager'),
    c4.actions.map((a) => `${a.obligationId}:${a.role}`).join(',')
  )
  t(
    'C4 escalation ES1 open and on the PM queue',
    c4.escalations.length === 1 && !c4.escalations[0].resolvedAt && c4.actions.some((a) => a.obligationId === 'escalation_response'),
    ''
  )
  t(
    'C4 pulse frustrated, in attention as P1',
    c4.pulse.latest === 'frustrated' && c4.attention.some((a) => a.kind === 'pulse' && a.tier === 'P1'),
    c4.pulse.latest
  )
  t(
    'C4 griha pravesh 18 Oct: 3 days slack, P2',
    c4.dateDriver.slack === 3 && c4.attention.some((a) => a.kind === 'driver' && a.tier === 'P2'),
    `${c4.dateDriver.slack}`
  )
  t(
    'C4 one designer handoff recorded',
    c4.handoffs.length === 1 && c4.handoffs[0].role === 'designer_1' && c4.stakeholders.designer_1.name === 'S. Naidu',
    JSON.stringify(c4.handoffs)
  )
  t(
    'C4 kitchen shows snags, utility installed',
    c4.scopeStatus.find((x) => x.id === 'kitchen').state === 'snagged' &&
      c4.scopeStatus.find((x) => x.id === 'utility').state === 'installed',
    c4.scopeStatus.map((x) => `${x.id}:${x.state}`).join(',')
  )
  t(
    'C4 nothing waiting on the customer; a next touch is planned by the SOP',
    c4.customerActions.length === 0 && !!c4.touch.next && !c4.actions.some((a) => a.obligationId === 'owner_next_touch'),
    `${c4.customerActions.length} ${c4.touch.next}`
  )
  t(
    'C3 promise revised to 14 Oct, not stale',
    c3.promise.current.revised && !c3.promise.stale && c3.promise.revisions === 1,
    `${c3.promise.drift}`
  )
  t(
    'C3 two things waiting on the customer: the balance and the granite after the base units',
    c3.customerActions.length === 2 && c3.customerActions[0].kind === 'pay' && c3.customerActions[1].kind === 'site',
    c3.customerActions.map((a) => a.what).join(' | ')
  )
  t(
    'C3 change CH1 approved, +3 days attributed to Produced',
    c3.changes[0].status === 'approved' &&
      c3.delayLedger.rows.some((r) => r.taskId === 'produced' && r.reasons.some((x) => x.includes('CH1'))),
    c3.delayLedger.rows.map((r) => `${r.taskId}:${r.reasons.join('|')}`).join(';')
  )
  t('C3 value now 1256000 after CH1', c3.value === 1256000 && c3.quoteUsed === 7, `${c3.value} v${c3.quoteUsed}`)
  t('C3 next touch 13 Sep planned', !!c3.touch.next && fmtD(c3.touch.next.at) === '13 Sep', c3.touch.next && fmtD(c3.touch.next.at))
  t(
    'C3 customer line names the payment and their own work, never internal checks',
    /waits on the payment due/.test(c3.customerLine) &&
      /granite/.test(c3.customerLine) &&
      !/gate|milestone|readiness/i.test(c3.customerLine),
    c3.customerLine
  )
  t(
    'C2 handover moved 5 days; the community manager told the customer under the SOP',
    !c2.promise.stale && c2.trail.some((x) => x.obligationId === 'owner_tell_customer' && x.closedBy === 'community_manager'),
    `${c2.promise.drift} ${c2.actions.map((a) => `${a.obligationId}:${a.role}`).join(',')}`
  )
  t(
    'C2 lease ends 31 Oct: handover 1 Nov misses it by 2 days',
    c2.dateDriver && c2.dateDriver.slack === -2 && c2.attention.some((a) => a.kind === 'driver'),
    `${c2.dateDriver && c2.dateDriver.slack}`
  )
  t('C2 pulse anxious', c2.pulse.latest === 'anxious', c2.pulse.latest)
  t('C1 five decisions from the sessions', c1.decisions.length === 5 && c1.decisions.every((d) => d.reason), c1.decisions.length)
  t('C1 next touch is the measurement on 15 Sep', !!c1.touch.next && fmtD(c1.touch.next.at) === '15 Sep', '')
  t(
    'C1 waiting on the customer: pay to 10% and join the Space',
    c1.customerActions.map((a) => a.kind).join(',') === 'pay,join',
    c1.customerActions.map((a) => a.kind).join(',')
  )
  t(
    'C1 all scope items being designed',
    c1.scopeStatus.every((x) => x.state === 'designing'),
    c1.scopeStatus.map((x) => x.state).join(',')
  )
  const r4 = JSON.stringify(redactState(c4))
  t('Redaction scrubs handoff names and keeps moods', !r4.includes('Kolkur') && r4.includes('frustrated'), '')
  t(
    'Every metric evaluates without throwing',
    Object.values(evaluateMetrics(c3)).every((m) => m.value !== undefined),
    ''
  )
  // voice across the journey [PROPOSED]
  t(
    'C1 five sessions transcribed incl. the welcome call; pre‑OB capture true',
    c1.voice.captured === 5 && c1.iterations.voiceCaptured && c1.voice.byPhase.design === 1,
    `${c1.voice.captured} ${JSON.stringify(c1.voice.byPhase)}`
  )
  t(
    'C2 pre‑OB capture present and sessions since',
    c2.iterations.voiceCaptured && c2.voice.captured >= 4,
    `${c2.iterations.voiceCaptured} ${c2.voice.captured}`
  )
  t(
    'C2 designer said sign‑off 12 Sep; plan expects 16 Sep: commitment at risk, P1',
    c2.commitments[0].status === 'at_risk' &&
      c2.commitments[0].gapDays === 4 &&
      c2.attention.some((a) => a.kind === 'commitment' && a.tier === 'P1'),
    `${c2.commitments[0].status} ${c2.commitments[0].gapDays}`
  )
  t(
    'C2 crockery expectation reflected by a later decision; BR3 height reflected by quote v8',
    c2.expectations[0].status === 'reflected' && c2.expectations[1].status === 'reflected' && /v8/.test(c2.expectations[1].reflectedBy),
    c2.expectations.map((x) => `${x.id}:${x.status}:${x.reflectedBy}`).join(',')
  )
  t(
    'C1 study nook expectation open 2 days: attention P2',
    c1.expectations[0].status === 'open' && c1.attention.some((a) => a.kind === 'expectation'),
    `${c1.expectations[0].status} ${c1.expectations[0].openDays}`
  )
  t(
    'C3 dispatch and handover said on 6 Sep match the plan: on track',
    c3.commitments.filter((c) => c.taskId !== 'quote_sent').every((c) => c.status === 'on_track'),
    c3.commitments.map((c) => c.status).join(',')
  )
  t(
    'C3 dispatch expectation reflected by the plan change',
    c3.expectations.find((x) => /dispatch/i.test(x.topic)).status === 'reflected' &&
      c3.expectations.find((x) => /dispatch/i.test(x.topic)).reflectedBy === 'plan.expected_set',
    `${c3.expectations[0].status} ${c3.expectations[0].reflectedBy}`
  )
  t(
    'C4 PM said handover before 8 Oct at KOM; expected 15 Oct: at risk',
    c4.commitments.some((c) => c.taskId === 'handover' && c.status === 'at_risk' && c.gapDays === 7),
    c4.commitments.map((c) => `${c.taskId}:${c.status}:${c.gapDays}`).join(',')
  )
  t(
    'C4 IQC said for 12 Sep; expected 23 Sep: at risk',
    c4.commitments.some((c) => c.taskId === 'installation_quality_check' && c.status === 'at_risk'),
    ''
  )
  t('Transcript mood feeds pulse: C4 frustrated from the 11 Sep call', c4.pulse.latest === 'frustrated', c4.pulse.latest)
  t(
    'Redaction keeps transcripts free of names and phones',
    !/Naidu|Qadri|9800/.test(JSON.stringify(redactState(c2).transcripts) + JSON.stringify(redactState(c4).transcripts)),
    ''
  )
  // SpaceCraft as the design tool [PROPOSED]
  t(
    'C1 every quote version has a design version of the same number',
    c1.artefacts.quotes.every((q) => q.designVersion === q.version),
    c1.artefacts.quotes.map((q) => `q${q.version}:d${q.designVersion}`).join(',')
  )
  t('C1 latest design clears the no‑gloss persona', c1.designFit.length === 0, JSON.stringify(c1.designFit))
  t(
    'C2 nine quote versions, nine design versions',
    c2.artefacts.quotes.length === 9 && c2.design.versions === 9,
    `${c2.artefacts.quotes.length} ${c2.design.versions}`
  )
  t(
    'C3 BOM re‑exploded after CH1 traces to design v7 (quote v7); earlier BOMs to v6',
    c3.artefacts.boms.slice(-1)[0].designVersion === 7 && c3.artefacts.boms[0].designVersion === 6,
    c3.artefacts.boms.map((b) => b.designVersion).join(',')
  )
  t(
    'C4 ten quote versions, ten design versions',
    c4.artefacts.quotes.length === 10 && c4.design.versions === 10,
    `${c4.artefacts.quotes.length} ${c4.design.versions}`
  )
  // one catalogue (PD, 17 Oct 2026): Homebook reads only SKU Creator's, and older designs are read against it
  t('The catalogue is SKU Creator\'s: hundreds of live SKUs, each unit cost with its make and full cost, and the margin policy',
    Object.keys(CATALOGUE).length > 300 && Object.values(SKU_COSTS).length > 100 && Object.values(SKU_COSTS).every((c) => c.make > 0 && c.full >= c.make) && !!(CATALOGUE_POLICY && CATALOGUE_POLICY.margin),
    `${Object.keys(CATALOGUE).length} SKUs, ${Object.keys(SKU_COSTS).length} costed`)
  t('Every placeholder module and finish an older design names is a live catalogue SKU or finish',
    Object.values(LEGACY_MODULES).flat().every((c) => CATALOGUE[c] && CATALOGUE[c].state === 'live') && Object.values(LEGACY_FINISHES).every((f) => !!FINISHES[f]),
    Object.values(LEGACY_MODULES).flat().filter((c) => !CATALOGUE[c]).join(','))
  {
    const designed = { code: 'B2S-800', finish: { key: 'x', name: 'Ash Grey (High Gloss)', family: 'high-gloss', gloss: true } }
    const bare = { code: 'B2S-800' }
    const fd = finishOf(designed), fb = finishOf(bare), comp = compositionOf(bare)
    t('A unit\'s finish is the design\'s when SpaceCraft sends it, else the catalogue default, marked so; gloss is read from it',
      fd.from === 'design' && fd.gloss && fb.from === 'catalogue default' && !fb.gloss && finishOf({ module: 'tv_unit', finish: 'acrylic' }).gloss && !finishOf({ module: 'kit_base', finish: 'lam_matte' }).gloss,
      `${fd.label} (${fd.from}) · ${fb && fb.label} (${fb && fb.from})`)
    t('A unit is made of its SKU\'s own parts: boards and hardware from the catalogue',
      itemOf(bare).name.startsWith('Base Cabinet') && comp.material.length > 0 && comp.hardware.some((h) => /hinge/i.test(h)),
      JSON.stringify(comp).slice(0, 200))
  }
  t(
    'C3 composition names the walnut fluted panel',
    Object.keys(c3.design.composition.finish).some((k) => /fluted/.test(k)),
    Object.keys(c3.design.composition.finish).join(',')
  )
  // the edit layer as rules [PROPOSED]
  const pmC4 = allowedEdits('project_manager', c4),
    okIds = (rows) => rows.filter((r) => r.ok).map((r) => r.action.id)
  t(
    'PM on Bengaluru may revise the promise, raise a snag, record a contact',
    ['revise_promise', 'raise_snag', 'record_contact'].every((id) => okIds(pmC4).includes(id)),
    okIds(pmC4).join(',')
  )
  t('PM may not send a payment link or put on hold', !okIds(pmC4).includes('send_link') && !okIds(pmC4).includes('set_status'), '')
  t(
    'PM may not update readiness after dispatch (Bengaluru is installed)',
    pmC4.find((r) => r.action.id === 'update_readiness').ok === false,
    pmC4.find((r) => r.action.id === 'update_readiness').reason
  )
  t(
    'PM on Pune may update readiness (between production start and dispatch)',
    checkEdit('project_manager', 'update_readiness', c3).ok,
    checkEdit('project_manager', 'update_readiness', c3).reason
  )
  t(
    'Designer may set an expected date in Design on Hyderabad, not in Production on Pune',
    checkEdit('designer', 'set_expected', c2, { taskId: 'design_sign_off' }).ok &&
      !checkEdit('designer', 'set_expected', c3, { taskId: 'dispatch' }).ok,
    checkEdit('designer', 'set_expected', c3, { taskId: 'dispatch' }).reason
  )
  t(
    'Designer may send only the pre‑production link',
    checkEdit('designer', 'send_link', c2).ok && !checkEdit('designer', 'send_link', c3).ok,
    ''
  )
  t(
    'Leadership may record nothing but a snooze',
    okIds(allowedEdits('leadership', c4)).join(',') === 'snooze_action',
    okIds(allowedEdits('leadership', c4)).join(',')
  )
  t(
    'Install QC may raise and update snags, nothing on the customer side',
    okIds(allowedEdits('install_qc', c4)).includes('raise_snag') && !okIds(allowedEdits('install_qc', c4)).includes('record_contact'),
    okIds(allowedEdits('install_qc', c4)).join(',')
  )
  {
    // append one event and derive again: the promise revised clears the ask
    const l2 = createLedger()
    l2.appendAll(CUSTOMERS.find((c) => c.id === 'Ben-T-3031000004').events, 'Ben-T-3031000004')
    const raw = EDIT_BY_ID.revise_promise.build({ handover: '2026-10-15', channel: 'call', reason: 'test' }, c4, {
      role: 'project_manager',
    })
    raw.at = MODEL_TODAY + 'T18:00:00'
    raw.actor = 'role:project_manager'
    l2.append(raw, 'Ben-T-3031000004')
    const c4b = deriveOrder(l2.forOrder('Ben-T-3031000004'), new Date(MODEL_TODAY + 'T09:00:00'))
    t(
      'Appending promise.revised to 15 Oct keeps the promise current and adds a revision',
      !c4b.promise.stale &&
        !c4b.actions.some((a) => a.obligationId === 'owner_tell_customer') &&
        c4b.promise.revisions === c4.promise.revisions + 1,
      `${c4b.promise.drift} ${c4b.actions.map((a) => a.obligationId).join(',')}`
    )
    const raw2 = EDIT_BY_ID.snooze_action.build({ obligationId: 'pm_iqc_after_install', until: '2026-09-20', reason: 'waiting on IQC' })
    raw2.at = MODEL_TODAY + 'T18:01:00'
    raw2.actor = 'role:project_manager'
    l2.append(raw2, 'Ben-T-3031000004')
    const c4c = deriveOrder(l2.forOrder('Ben-T-3031000004'), new Date(MODEL_TODAY + 'T09:00:00'))
    t(
      'A snoozed ask stays on the order, marked, and leaves the book queue',
      c4c.actions.find((a) => a.obligationId === 'pm_iqc_after_install').snoozed && true,
      JSON.stringify(c4c.actions.find((a) => a.obligationId === 'pm_iqc_after_install').snoozed || null)
    )
  }
  {
    const l3 = createLedger()
    l3.append(
      {
        at: MODEL_TODAY,
        actor: 'sys:salesforce',
        type: 'order.created',
        data: {
          customerId: 'X-1',
          orderId: '1',
          brand: 'homelane',
          customer: { name: 'T' },
          site: { city: 'Chennai', config: '2 BHK' },
          lead: { source: 'Website', enquiryAt: MODEL_TODAY },
        },
      },
      'X-1'
    )
    const lead = deriveOrder(l3.forOrder('X-1'), new Date(MODEL_TODAY + 'T09:00:00'))
    t(
      'A bare lead from Salesforce derives cleanly: status lead, no asks, no attention, chapter pre_ob',
      lead.status === 'lead' && lead.actions.length === 0 && lead.attention.length === 0 && lead.chapter === 'pre_ob',
      `${lead.status} ${lead.actions.length} ${lead.attention.length} ${lead.chapter}`
    )
  }
  // the customer's projection [PROPOSED]
  {
    const v = customerView(c4),
      j = JSON.stringify(v).toLowerCase()
    const leaked = CUSTOMER_FORBIDDEN.filter((k) => new RegExp(`"${k}[a-z]*":`).test(j) || j.includes('9800000'))
    t('Customer payload carries no pulse, delay ledger, attention, asks or contact details', leaked.length === 0, leaked.join(','))
    t(
      'Customer payload tells the truth: told 15 Oct after the call, expected 15 Oct, not moved since',
      !v.handover.moved && v.handover.daysMoved === 0 && v.saidToYou.length >= 2,
      JSON.stringify(v.handover)
    )
    t(
      'Customer payload lists their own snags and their journey',
      v.snags.length === 10 && v.journey.filter((j2) => j2.done).length === 10,
      `${v.snags.length} ${v.journey.filter((j2) => j2.done).length}`
    )
    const v3 = customerView(c3)
    t(
      'Pune customer sees two things to do, the payment with an amount',
      v3.yourTurn.length === 2 && v3.yourTurn[0].amount > 0,
      JSON.stringify(v3.yourTurn.map((x) => x.kind))
    )
    t(
      'Customer may approve snags only when sent, may message, may not send payment links',
      !checkEdit('customer', 'customer_approve_snags', c4).ok &&
        checkEdit('customer', 'customer_message', c4).ok &&
        !checkEdit('customer', 'send_link', c3).ok,
      checkEdit('customer', 'customer_approve_snags', c4).reason
    )
  }
  // the customer's assistant: answers from the record, passes the rest to a person by name [PROPOSED]
  {
    const v = customerView(c4)
    const ho = assistantReply(v, 'When is my handover?')
    const hd = new Date(v.schedule.at)
    t(
      'Assistant answers the handover from the record: the date the customer was told, no hand-off',
      ho.intent === 'handover' && !ho.handoff && ho.text.includes(` ${hd.getDate()} `) && !/[–—]/.test(ho.text),
      ho.text
    )
    const ch = assistantReply(v, 'Can I change the kitchen shutters to a different colour?')
    t(
      'Assistant passes a change request to the person who answers the customer, by name, and the designer alongside',
      ch.intent === 'change' && ch.handoff && ch.handoff.role === v.answers.roleId && ch.handoff.with === 'designer_1' && ch.text.includes(v.answers.name),
      JSON.stringify(ch.handoff)
    )
    const other = assistantReply(v, 'What is the weather like at the site?')
    t('Assistant never guesses: an off-record question goes to a person', other.intent === 'other' && !!other.handoff, other.intent)
    t(
      'Every suggested question gets an answer, not a shrug',
      suggestedQuestions(v).every((q) => assistantReply(v, q).intent !== 'other'),
      suggestedQuestions(v)
        .map((q) => `${q}: ${assistantReply(v, q).intent}`)
        .join('; ')
    )
    // "where could we save?" before booking: answered from the quote room by room, the leaner option and where it is less
    const room = (key, name, price) => ({ key, name, price, lines: [] })
    const two = {
      ...v,
      booked: false,
      quote: { version: 6, payable: 3200000, rooms: [room('Kitchen-1', 'Kitchen', 750000), room('Living Cum Dining', 'Living and dining', 480000), room('services', 'Home decor services', 365000)] },
      options: [
        { option: 'Option B', version: 6, quote: { version: 6, payable: 3200000, rooms: [] } },
        { option: 'Option A', version: 5, quote: { version: 5, payable: 1343835, rooms: [room('Kitchen-1', 'Kitchen', 600000), room('services', 'Home decor services', 51000)] } },
      ],
    }
    two.options[0].quote.rooms = two.quote.rooms
    const sv = assistantReply(two, 'What does my quote include, and where could we save?')
    t(
      'Assistant on the quote: what it includes and where to save, from the rooms and the leaner option, every amount the quote\'s own',
      sv.intent === 'quote' && /^Option B comes to ₹32,00,000 all in\. Most of it is the kitchen at ₹7,50,000/.test(sv.text) &&
        /Option A comes to ₹13,43,835 all in, ₹18,56,165 less, most of it in the living and dining and the home decor services\./.test(sv.text) && sv.cards[0].to === 'design',
      sv.text
    )
    // the thread on the ledger: a question passed on stays unanswered until a person replies (read two days on)
    const later = new Date(new Date(MODEL_TODAY + 'T09:00:00').getTime() + 2 * 86400000)
    const l4 = createLedger()
    l4.appendAll(CUSTOMERS.find((c) => c.id === 'Ben-T-3031000004').events, 'Ben-T-3031000004')
    const ask = (text, hh) => {
      l4.append({ at: MODEL_TODAY + `T${hh}:00:00`, actor: 'customer', type: 'message', data: { speakerRole: 'customer', text, channel: 'customer_page' } }, 'Ben-T-3031000004')
      const r = assistantReply(customerView(deriveOrder(l4.forOrder('Ben-T-3031000004'), later)), text)
      l4.append(
        { at: MODEL_TODAY + `T${hh}:00:30`, actor: 'sys:assistant', type: 'message', data: { speakerRole: 'assistant', text: r.text, channel: 'customer_page', cards: r.cards, handoff: r.handoff } },
        'Ben-T-3031000004'
      )
      return deriveOrder(l4.forOrder('Ben-T-3031000004'), later)
    }
    const a1 = ask('When is my handover?', '10')
    const a2 = ask('The wardrobe door came scratched', '11')
    const cv = customerView(a2)
    t(
      'An answer from the record counts as answered; a hand-off waits for a person, and the customer sees who has it',
      unansweredHours(a1) === 0 && unansweredHours(a2) > 0 && !!cv.waitingOnTeam && cv.thread.filter((m) => m.from === 'assistant').length === 2,
      `${unansweredHours(a1)} ${unansweredHours(a2)} ${JSON.stringify(cv.waitingOnTeam)}`
    )
    t('The assistant is not a person: its answers never count as a touch', a2.touch.last && a2.touch.last.role !== 'assistant', a2.touch.last && a2.touch.last.role)
  }
  // the outlook: before the plan of record, every step to come gets a date from Timeline's planner, worked back
  // from the move-in date [PROPOSED]. Needs the planner (the Node test passes it; the bundle check has none).
  if (planner) {
    const lead = (moveIn) => {
      const lx = createLedger()
      lx.append({ at: MODEL_TODAY, actor: 'sys:salesforce', type: 'order.created', data: { customerId: 'X-2', orderId: '2', brand: 'homelane', customer: { name: 'T' }, site: { city: 'Bengaluru', config: '3 BHK' }, lead: { source: 'Website', enquiryAt: MODEL_TODAY } } }, 'X-2')
      lx.append({ at: MODEL_TODAY, actor: 'sys:website', type: 'lead.estimate', data: { config: '3 BHK', rooms: ['kitchen', 'wardrobes', 'living'], range: [700000, 1300000] } }, 'X-2')
      if (moveIn) lx.append({ at: MODEL_TODAY, actor: 'customer', type: 'order.date_driver_set', data: { kind: 'move_in', by: moveIn } }, 'X-2')
      const st = deriveOrder(lx.forOrder('X-2'), new Date(MODEL_TODAY + 'T12:00:00'))
      return customerView(st, { outlook: outlookFor(st, planner) })
    }
    const far = new Date(new Date(MODEL_TODAY + 'T09:00:00').getTime() + 200 * 86400000).toISOString().slice(0, 10)
    const near = new Date(new Date(MODEL_TODAY + 'T09:00:00').getTime() + 40 * 86400000).toISOString().slice(0, 10)
    const vf = lead(far),
      vn = lead(near),
      v0 = lead(null)
    const ahead = (v) => v.steps.filter((x) => !x.done)
    t(
      'Outlook: before any plan of record, every step to come has an estimated date, from a typical home of the estimate',
      ahead(vf).every((x) => x.at) && ahead(vf).filter((x) => x.estimated).length >= 10 && vf.schedule.estimated && vf.schedule.basis === 'typical',
      ahead(vf)
        .filter((x) => !x.at)
        .map((x) => x.id)
        .join(',')
    )
    t(
      'Outlook: a move-in date far enough out holds, with a book-by date before it and each step needed by a date',
      vf.schedule.tone === 'on' && vf.schedule.days === 0 && vf.schedule.bookBy && vf.schedule.bookBy < vf.target.at && ahead(vf).filter((x) => x.needBy).length >= 10,
      JSON.stringify({ tone: vf.schedule.tone, bookBy: vf.schedule.bookBy, target: vf.target })
    )
    t(
      'Outlook: a move-in date too soon is said plainly (delayed, by how many days) and the assistant passes it to a person',
      vn.schedule.days > 7 && vn.schedule.tone === 'behind' && !!assistantReply(vn, 'When could I move in?').handoff,
      JSON.stringify({ tone: vn.schedule.tone, days: vn.schedule.days })
    )
    t(
      'Outlook: with no move-in date the estimate stands alone, and the assistant asks for the date',
      v0.schedule.tone === 'estimate' && !v0.target && /date you want to move in/.test(assistantReply(v0, 'When could I move in?').text),
      v0.schedule.tone
    )
    t('Outlook: a home with a plan of record keeps its plan; no estimate is laid over it', outlookFor(c4, planner) === null, '')
  }
  // the move-in date of record: the customer's until booking, agreed from then, never earlier than the plan allows [PROPOSED]
  {
    const sd = EDIT_BY_ID.set_date_driver
    const ho = c4.tasks.handover.actual || c4.handover.expected
    const day = (d, n) => {
      const x = new Date(d)
      x.setDate(x.getDate() + n)
      return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
    }
    t(
      'Move-in: agreed at booking; the customer then asks the team to move it, and may not set it',
      !checkEdit('customer', 'set_date_driver', c4).ok && /agreed when you booked/.test(checkEdit('customer', 'set_date_driver', c4).reason),
      checkEdit('customer', 'set_date_driver', c4).reason
    )
    t(
      'Move-in: never earlier than the plan allows (handover plus Timeline\'s 3 days), never today or before; later is fine',
      !c4.tasks.handover.actual &&
        /earliest move-in/.test(sd.validate({ kind: 'move_in', by: day(ho, 1) }, c4) || '') &&
        /after today/.test(sd.validate({ kind: 'move_in', by: day(c4.today, 0) }, c4) || '') &&
        sd.validate({ kind: 'move_in', by: day(ho, 20) }, c4) === null,
      `${sd.validate({ kind: 'move_in', by: day(ho, 1) }, c4)} | ${sd.validate({ kind: 'move_in', by: day(ho, 20) }, c4)}`
    )
    const v4 = customerView(c4)
    t(
      'Move-in: the customer sees it agreed, not theirs to set, and the earliest the plan allows',
      v4.moveInRule && !v4.moveInRule.canSet && v4.moveInRule.agreed && v4.moveInRule.earliestFrom === 'plan' && new Date(v4.moveInRule.earliest) > new Date(ho),
      JSON.stringify(v4.moveInRule)
    )
    const ask = assistantReply(v4, 'Can we move our move-in date to later?')
    t('Move-in: asked to move it, the assistant says it is agreed and passes it to a person', ask.intent === 'movein' && !!ask.handoff, ask.intent)
    // a request to move it waits on the card until a person replies, in ledger order
    const l5 = createLedger()
    l5.appendAll(CUSTOMERS.find((c) => c.id === 'Ben-T-3031000004').events, 'Ben-T-3031000004')
    const say = (hh, data) => l5.append({ at: MODEL_TODAY + `T${hh}`, actor: 'customer', type: 'message', data: { channel: 'customer_page', ...data } }, 'Ben-T-3031000004')
    const at5 = () => customerView(deriveOrder(l5.forOrder('Ben-T-3031000004'), new Date(MODEL_TODAY + 'T18:00:00'))).moveInRule.request
    say('10:00:00', { speakerRole: 'assistant', text: 'Passed on.', handoff: { role: 'community_manager' }, request: { kind: 'move_in', from: null, to: day(ho, 10) } })
    const waiting = at5()
    say('11:00:00', { speakerRole: 'community_manager', text: 'We will look at it today.' })
    t(
      'Move-in: a request to move it shows as waiting until a person replies',
      !!waiting && waiting.to === day(ho, 10) && at5() === null,
      `${JSON.stringify(waiting)} | ${JSON.stringify(at5())}`
    )
  }
  // parts that came damaged or short at delivery: their own step under Installed, on the plan's date, said plainly [PROPOSED]
  {
    const id6 = 'Ben-T-3031000004'
    const l6 = createLedger()
    l6.appendAll(CUSTOMERS.find((c) => c.id === id6).events, id6)
    l6.append({ at: `${MODEL_TODAY}T10:00:00`, actor: 'project_manager', type: 'delivery.shortfall', data: { kind: 'transit_damage', items: ['2 shutters crushed'], damaged: 2, note: 'Logistics vendor debited' } }, id6)
    l6.append({ at: `${MODEL_TODAY}T11:00:00`, actor: 'sys:timeline', type: 'plan.set', data: { tasks: [], by: 'timeline', replacement: { found: MODEL_TODAY, due: '2026-09-19' } } }, id6)
    const step = (st) => customerView(st).steps.find((x) => x.id === 'replacement')
    const order6 = (st) => customerView(st).steps.filter((x) => ['replacement', 'installation_quality_check'].includes(x.id)).map((x) => x.id).join(',')
    const open6 = step(deriveOrder(l6.forOrder(id6), new Date(MODEL_TODAY + 'T18:00:00')))
    const before6 = order6(deriveOrder(l6.forOrder(id6), new Date(MODEL_TODAY + 'T18:00:00')))
    for (const hh of ['12', '13']) l6.append({ at: `${MODEL_TODAY}T${hh}:00:00`, actor: 'project_manager', type: 'delivery.shortfall_resolved', data: { how: 'fitted' } }, id6)
    const shut6 = step(deriveOrder(l6.forOrder(id6), new Date(MODEL_TODAY + 'T18:00:00')))
    t(
      'Replacement parts: a step under Installed, dated by the plan, in plain words (no delivery notes); done once the shortfall closes',
      !!open6 && open6.phase === 'install' && !open6.done && new Date(open6.at).toISOString().startsWith('2026-09-19') && !/vendor|debited|crushed/i.test(open6.note) && !!shut6 && shut6.done && (!before6.includes('installation_quality_check') || before6.startsWith('replacement')),
      JSON.stringify(open6)
    )
  }
  // the quote as the customer reads it: room by room, at what they pay [PROPOSED]
  {
    const it = (name, price, qty = 1) => ({ id: name, name, price, qty })
    const room = (name, type, groups) => ({
      name,
      type,
      total: groups.reduce((a, g) => a + g.items.reduce((b, i) => b + i.price, 0), 0),
      sections: [
        { kind: 'fitted', groups: groups.filter((g) => g.kind !== 'appliances').map((g) => ({ ...g, total: g.items.reduce((b, i) => b + i.price, 0) })) },
        { kind: 'appliances', groups: groups.filter((g) => g.kind === 'appliances').map((g) => ({ ...g, total: g.items.reduce((b, i) => b + i.price, 0) })) },
      ],
    })
    const q = {
      rooms: [
        room('Kitchen-1', 'kitchen', [
          { name: 'Base', items: [it('Gola Base Cabinet 2 Drawer, 600 wide', 30000), it('Gola Base Cabinet 2 Shutter, 800 wide', 30000)] },
          { name: 'Modules', items: [it('Counter top', 10000)] },
          { name: 'Appliances', kind: 'appliances', items: [it('Sink', 10000), it('Chimney', 20000)] },
        ]),
        room('M.. Bedroom', 'bedroom', [
          { name: 'Wardrobe', items: [it('Hinged Wardrobe With 2 Shutter, 1000 wide', 50000)] },
          { name: 'Modules', items: [it('Loft Frame and Shutter-1S, on tall units, made to width', 10000)] },
        ]),
        room('Toilet-1', 'bathroom', [{ name: 'Vanity', items: [it('Vanity Suspended Sink Module, 800 wide', 20000), it('Vanity Wall Aluminium Glass Shutter, 600 wide', 10000)] }]),
        room('Pow Rm.', 'other', [{ name: 'Vanity', items: [it('Vanity Suspended Sink Module, 800 wide', 20000), it('Vanity Wall Aluminium Glass Shutter, 600 wide', 10000)] }]),
      ],
      // the units list at ₹1,90,000 and pay 60% of it; the appliances ₹30,000 at 90%; the design fee ₹20,000
      summary: {
        payable: 114000 + 27000 + 20000,
        totalQuoteValue: 190000 + 30000 + 20000,
        totalDiscount: 76000 + 3000,
        categories: { modules: { list: 190000, payable: 114000 }, appliances: { list: 30000, payable: 27000 }, designFee: { list: 20000, payable: 20000 } },
      },
    }
    const v = quoteForCustomer(q)
    const k = v.rooms.find((r) => r.name === 'Kitchen')
    const mb = v.rooms.find((r) => r.name === 'Master bedroom')
    const baths = v.rooms.find((r) => r.kind === 'bath')
    t(
      'Quote, room by room: the rooms and the design fee add up to what the customer pays, all in, to the rupee',
      v.rooms.reduce((a, r) => a + r.price, 0) + v.designFee === v.payable,
      `${v.rooms.reduce((a, r) => a + r.price, 0)} + ${v.designFee} vs ${v.payable}`
    )
    t(
      'Quote, room by room: one line per thing, the parts that finish it ride on it (the counter top on the base units, the loft on the wardrobe)',
      k.lines.length === 2 && /counter top/.test(k.lines[0].title) && k.lines[0].detail === '1.4 m run' && /Sink and chimney/.test(k.lines[1].detail) && mb.lines.length === 1 && mb.lines[0].title === 'Wardrobe, with the loft',
      JSON.stringify([k.lines, mb.lines])
    )
    t(
      'Quote, room by room: rooms with the same things are one card, named for what they are',
      baths && baths.count === 2 && baths.name === 'A bathroom and the powder room' && baths.price === baths.each * 2 && v.rooms.length === 3,
      baths && baths.name
    )    // SpaceCraft's own summary with the quote (its SCQuote.rooms(), list prices): the room reads in its lines, at what
    // the customer pays, adding up to the room; the detailed lines stay with it
    const ov = {
      rooms: [
        { room: 'Kitchen-1', total: 100000, lines: [
          { title: 'Kitchen base units, with the counter top', size: 'Straight · 1.4 m long', price: 70000, parts: [{ name: 'Drawer units', count: 1, price: 35000 }, { name: 'Counter top', count: null, price: 35000 }] },
          { title: 'Kitchen appliances: sink, chimney', size: null, price: 30000, parts: [] },
        ] },
      ],
    }
    const w = quoteForCustomer(q, ov)
    const wk = w.rooms.find((r) => r.name === 'Kitchen')
    t(
      "Quote, room by room: SpaceCraft's summary leads, its lines at what the customer pays add up to the room, the detail kept",
      w.simple && wk.from === 'spacecraft' && wk.lines.length === 2 && /^Kitchen base units/.test(wk.lines[0].title) && wk.lines[0].size === 'Straight · 1.4 m long' &&
        wk.lines.reduce((a, l) => a + l.price, 0) === wk.price && wk.price === k.price && wk.detail.length === k.lines.length && w.rooms.find((r) => r.name === 'Master bedroom').lines[0].title === 'Wardrobe, with the loft',
      JSON.stringify(wk.lines)
    )
    // SpaceCraft's Send attaches SCQuote.rooms() as it is (a list, its parts named n): it reads the same
    const raw = ov.rooms.map((r) => ({ key: r.room, type: 'kitchen', total: r.total, lines: r.lines.map((L) => ({ ...L, asm: 'kBase', parts: L.parts.map((x) => ({ n: x.name, count: x.count || 1, counted: x.count != null, price: x.price })) })) }))
    const wr = quoteForCustomer(q, raw).rooms.find((r) => r.name === 'Kitchen')
    t(
      "Quote, room by room: SpaceCraft's summary as its Send attaches it (SCQuote.rooms() as is) reads the same as the design sync's",
      JSON.stringify(wr.lines) === JSON.stringify(wk.lines) && wr.from === 'spacecraft',
      JSON.stringify(wr.lines)
    )
    // a demo keeps an option from the customer (journey 02 sees only Option B): its versions, BOM and papers go from the
    // customer's copy, the other option's and everything else stay
    const ev02 = [
      { type: 'design.version', data: { version: 1, note: 'First layout' } },
      { type: 'file.stored', data: { name: 'Design v1, Option A (presentation).pdf', kind: 'presentation', about: { type: 'design', version: 1 } } },
      { type: 'design.version', data: { version: 2, note: 'TV wall simplified' } },
      { type: 'quote.version', data: { version: 2, designVersion: 2 } },
      { type: 'file.stored', data: { name: 'Quote v2, Option B.pdf', kind: 'quote', about: { type: 'quote', version: 2 } } },
      { type: 'design.version', data: { version: 8, note: 'Option A in SpaceCraft' } },
      { type: 'quote.version', data: { version: 8, designVersion: 8 } },
      { type: 'bom.version', data: { version: '8', designVersion: 8 } },
      { type: 'file.stored', data: { name: 'Design v8, Option A (3D, The kitchen).jpg', kind: 'render', about: { type: 'design', version: 8 } } },
      { type: 'message', data: { text: 'Option A is in your Design tab: the green kitchen. It comes to ₹11.1 lakh.', cards: [{ kind: 'file', name: 'Design v1, Option A (presentation)' }] } },
      { type: 'message', data: { text: 'Your whole home is in the Design tab. It comes to ₹31.9 lakh all in. Option A stays simpler at ₹13.4 lakh.', cards: [{ kind: 'go', to: 'design' }] } },
    ]
    const kept = customerEventsOf('Ben-T-3020000002', ev02)
    t(
      "Demo: journey 02's customer sees no Option A (its designs, quotes, BOM, papers, and what the conversation says of it), the rest as it was; other homes untouched",
      kept.length === 4 && kept.every((e) => !/Option A/.test(e.data.name || '') && ![1, 8].includes(e.data.version)) &&
        kept[3].data.text === 'Your whole home is in the Design tab. It comes to ₹31.9 lakh all in.' && kept[3].data.cards.length === 1 && ev02[10].data.text.includes('Option A') &&
        customerEventsOf('Ben-T-3020000004', ev02) === ev02,
      JSON.stringify(kept.map((e) => [e.type, e.data.version || e.data.name]))
    )
    // a budget fit sets the total and leaves the categories' savings as they were: the rooms share the difference
    const fq = quoteForCustomer({ ...q, summary: { ...q.summary, payable: q.summary.payable + 2500, finalQuoteValue: q.summary.payable + 2500 } }, ov)
    t(
      'Quote, room by room: when the total is not the sum of the categories (a budget fit), the rooms share the difference and add up to the rupee',
      fq.rooms.reduce((a, r) => a + r.price, 0) + fq.designFee === fq.payable && fq.rooms.every((r) => r.lines.reduce((a, l) => a + l.price, 0) === (r.each || r.price)),
      `${fq.rooms.reduce((a, r) => a + r.price, 0)} + ${fq.designFee} vs ${fq.payable}`
    )
    // curtains and blinds, a section of their own since 18 Oct: they get the furnishings' saving, not the woodwork's
    const cq = quoteForCustomer({
      rooms: [...q.rooms, { name: 'Bedroom-2', sections: [{ kind: 'furnishings', name: 'Furnishings', groups: [{ name: 'Curtains and blinds', total: 10000, items: [] }] }] }],
      summary: { ...q.summary, payable: q.summary.payable + 9000, finalQuoteValue: q.summary.payable + 9000, categories: { ...q.summary.categories, furnishings: { list: 10000, payable: 9000 } } },
    })
    const cb = cq.rooms.find((r) => r.name === 'Bedroom 2')
    t(
      'Quote, room by room: curtains and blinds get the furnishings saving, and everything still adds up',
      cb && cb.price === 9000 && cb.lines[0].title === 'Curtains and blinds' && cq.rooms.reduce((a, r) => a + r.price, 0) + cq.designFee === cq.payable,
      JSON.stringify(cb)
    )
    // the decor services: the quote files them under one room ("Living"); SpaceCraft's list makes them one card,
    // service by service, each with the rooms it is in ("Bedroom 2" and "Bedroom-2" are one room)
    const qs = {
      rooms: [
        ...q.rooms,
        { name: 'Living', sections: [{ kind: 'services', groups: [{ name: 'False Ceiling', total: 30000, items: [] }, { name: 'Painting', total: 10000, items: [] }] }] },
      ],
      summary: { ...q.summary, categories: { ...q.summary.categories, services: { list: 40000, payable: 36000 } } },
    }
    const sw = quoteForCustomer(qs, {
      ...ov,
      services: { total: 40000, lines: [
        { title: 'False ceiling', size: 'gypsum + cove · 2 rooms · 300 sq ft', price: 30000, parts: [{ name: 'Bedroom 2', price: 10000 }, { name: 'Bedroom-2', price: 5000 }, { name: 'Kitchen-1', price: 15000 }] },
        { title: 'Wall painting', size: '1 room', price: 10000, parts: [{ name: 'Kitchen-1', price: 10000 }] },
      ] },
    })
    const sv = sw.rooms.find((r) => r.kind === 'services')
    t(
      'Quote, room by room: the decor services are one card in SpaceCraft\'s lines, not a "Living room", at what the customer pays',
      sv && sv.name === 'Home decor services' && !sw.rooms.some((r) => r.name === 'Living room') && sv.price === 36000 && sv.lines.reduce((a, l) => a + l.price, 0) === 36000 &&
        sv.lines[0].parts.length === 2 && sv.lines[0].parts[0].name === 'Bedroom 2' && sv.lines[0].parts[0].price === 13500 && sw.rooms[sw.rooms.length - 1] === sv,
      JSON.stringify(sv)
    )
  }
  // Part D [PROPOSED]
  t(
    'C3 granite is a customer task after the base units, gating handover',
    c3.customerTasks.length === 1 && c3.customerTasks[0].gates === 'ready_for_handover' && c3.customerTasks[0].kind === 'granite',
    JSON.stringify(c3.customerTasks.map((x) => [x.id, x.gates, x.status]))
  )
  t(
    'C3 dispatch gate names the payment milestone only',
    c3.gates.dispatch.blockers.length === 1 && /Dispatch Payment Milestone/.test(c3.gates.dispatch.blockers[0]),
    c3.gates.dispatch.blockers.join('; ')
  )
  t(
    'C3 chimney is on its way from the vendor; the customer line says so',
    c3.scopeStatus.find((x) => x.id === 'chimney_hob').state === 'in_transit' && /on the way from the vendor/.test(c3.customerLine),
    c3.customerLine
  )
  t(
    'C3 customer to‑do includes the granite task',
    c3.customerActions.filter((a) => a.customerTaskId).length === 1,
    c3.customerActions.map((a) => a.what).join(' | ')
  )
  t(
    'C4 four delivery legs, rework RW1 open blocks Ready for Handover',
    c4.deliveryLegs.length === 4 && c4.rework.length === 3 && c4.gates.ready_for_handover.blockers.some((b) => /rework/.test(b)),
    c4.gates.ready_for_handover.blockers.join('; ')
  )
  t(
    'Notifications sent count as outbound touches and a metric',
    c1.notified.length === 2 && evaluateMetrics(c1).notifications_sent.value === 2 && c1.touch.count >= 6,
    `${c1.notified.length} ${c1.touch.count}`
  )
  t(
    'C4 delivery leg wording available for the customer line',
    typeof c4.deliveryLegs[3].leg === 'string' && c4.deliveryLegs[3].leg === 'at_site',
    c4.deliveryLegs.map((l) => l.leg).join(',')
  )
  {
    const r2 = redactState(c2)
    t(
      'Redacted state keeps events, scrubbed: ids and types present, no stakeholder names',
      r2.events.length === c2.events.length &&
        !JSON.stringify(r2.events).includes('Nayak') &&
        !JSON.stringify(r2.events).includes('9800000002'),
      `${r2.events.length}`
    )
  }
  // the reference book: twenty HomeLane homes, four authored and sixteen compiled [PROPOSED]
  {
    const all = book.orders.filter((o) => ANCHOR_IDS.has(o.id))
    t('Anchors: twenty HomeLane homes inspected one by one', all.length === 20 && all.every((o) => o.brand === 'homelane'), `${all.length}`)
    const meeras = all.filter((o) => /^Meera\b/.test(o.customer.name))
    t(
      'Four Meeras on the book, four different codes',
      meeras.length === 4 && new Set(meeras.map((o) => o.id)).size === 4,
      meeras.map((o) => o.id).join(',')
    )
    const statuses = new Set(all.map((o) => o.status))
    t(
      'Every stage represented on the book',
      ['lead', 'order_booked', 'design_in_progress', 'in_production', 'installed', 'handed_over'].every((x) => statuses.has(x)),
      [...statuses].join(',')
    )
    t('Codes are unique across the book', new Set(all.map((o) => o.id)).size === all.length, `${all.length}`)
    const ledgerOk = all.every((o) => o.events.every((e) => e.at instanceof Date && !Number.isNaN(e.at.getTime())))
    t('Every event has a valid date', ledgerOk, '')
  }
  // reasons and attribution [PROPOSED]
  t(
    'C3 balance gate slip deduced as customer payment held',
    c3.delayLedger.rows.some(
      (r) =>
        r.taskId === 'dispatch_payment_milestone' &&
        r.reason &&
        r.reason.id === 'customer.payment_held' &&
        r.reason.source === 'system' &&
        r.attribution === 'customer'
    ),
    JSON.stringify(c3.delayLedger.rows.map((r) => [r.taskId, r.reason && r.reason.id]))
  )
  t(
    'C3 approved change deduced as customer change of mind',
    c3.delayLedger.rows.some((r) => r.taskId === 'produced' && r.reason && r.reason.id === 'customer.change_of_mind'),
    ''
  )
  t(
    'C2 free‑text delay reason mapped to designer capacity',
    c2.reasonsRecorded.ready_to_produce &&
      c2.reasonsRecorded.ready_to_produce.id === 'design.designer_capacity' &&
      c2.reasonsRecorded.ready_to_produce.legacy,
    JSON.stringify(c2.reasonsRecorded.ready_to_produce)
  )
  t(
    'C2 QC rejection deduced on drawings quality check',
    c2.delayLedger.rows.some(
      (r) => r.taskId === 'drawings_quality_check' && r.reason && r.reason.family === 'design' && r.reason.source === 'system'
    ),
    c2.delayLedger.rows.map((r) => `${r.taskId}:${r.reason ? r.reason.id : '·'}`).join(',')
  )
  t(
    'Attribution totals sum to days added',
    [c2, c3, c4].every((c) => Object.values(c.delayLedger.byAttribution).reduce((a, b) => a + b, 0) === c.delayLedger.total),
    `${c4.delayLedger.total} vs ${JSON.stringify(c4.delayLedger.byAttribution)}`
  )
  t(
    'C4 slips were asked for and explained; only the slip that surfaced yesterday is still open',
    c4.delayLedger.unexplained.length <= 1 &&
      c4.trail.filter((x) => x.obligationId === 'record_reasons').length >= 3 &&
      c4.trail.every((x) => x.closedAt),
    c4.actions.map((a) => a.obligationId + ':' + a.role).join(',')
  )
  t(
    'C4 has no live ask for the installation manager: nothing is older than a day',
    !c4.actions.some((a) => a.obligationId === 'record_reasons_im'),
    c4.actions.map((a) => a.obligationId).join(',')
  )
  {
    const opts = (persona) =>
      EDIT_BY_ID.record_reason
        .fields(c4, persona)
        .find((f) => f.name === 'taskId')
        .options.map((o) => o.value)
    t(
      'Designer may explain design slips only; site inspector production and installation only',
      opts('designer').every((id) => TASKS.find((t) => t.id === id).phase === 'design') &&
        opts('site_inspector').every((id) => TASKS.find((t) => t.id === id).phase !== 'design') &&
        opts('site_inspector').length > 0,
      `${opts('designer').length} / ${opts('site_inspector').length}`
    )
  }
  {
    const l4 = createLedger()
    l4.appendAll(CUSTOMERS.find((c) => c.id === 'Ben-T-3031000004').events, 'Ben-T-3031000004')
    const raw = EDIT_BY_ID.record_reason.build({ taskId: 'hds_phase1_start', reasonId: 'factory.slot_moved', note: 'test' })
    raw.at = MODEL_TODAY + 'T18:00:00'
    raw.actor = 'role:project_manager'
    l4.append(raw, 'Ben-T-3031000004')
    const c4b = deriveOrder(l4.forOrder('Ben-T-3031000004'), new Date(MODEL_TODAY + 'T09:00:00'))
    t(
      'Recording a reason attributes the days to us and overrides the earlier one',
      (c4b.delayLedger.rows.find((r) => r.taskId === 'hds_phase1_start') || { attribution: 'us' }).attribution === 'us' &&
        c4b.reasonsRecorded.hds_phase1_start.id === 'factory.slot_moved',
      `${c4b.delayLedger.unexplained.length} vs ${c4.delayLedger.unexplained.length}`
    )
  }
  {
    const all = book.orders.filter((o) => ANCHOR_IDS.has(o.id))
    const explained = all.reduce((a, o) => a + o.delayLedger.rows.filter((r) => r.reason).length, 0),
      slips = all.reduce((a, o) => a + o.delayLedger.rows.length, 0)
    t(
      'Across the book, every slip carries a reason except the ones that surfaced yesterday',
      slips > 30 && slips - explained <= 2,
      `${explained}/${slips}`
    )
  }
  // site sequencing rules and realism [PROPOSED]
  {
    const all = book.orders.filter((o) => ANCHOR_IDS.has(o.id))
    const post = all.filter((o) => o.tasks.ready_to_produce.actual)
    t(
      'Every home is checked against the site rules',
      all.every((o) => Array.isArray(o.ruleChecks) && o.ruleChecks.length === 7),
      ''
    )
    const kept = post.reduce((a, o) => a + o.ruleChecks.filter((r) => r.status === 'kept').length, 0),
      broken = post.reduce((a, o) => a + o.violations.length, 0)
    t('Most post‑R2P homes keep the sequence; a few break it', kept > broken * 3 && broken > 0, `${kept} kept, ${broken} broken`)
    t(
      'Electrical rough‑in never comes after the ceiling on a generated home',
      !post.some((o) => o.violations.some((v) => v.id === 'electrical_before_ceiling')),
      ''
    )
    t(
      'Painting before plaster or the ceiling only on the one story where the customer’s painter jumped the sequence',
      post.filter((o) => o.violations.some((v) => v.id === 'civil_before_painting' || v.id === 'ceiling_before_painting')).length === 1,
      post
        .filter((o) => o.violations.some((v) => v.id === 'civil_before_painting' || v.id === 'ceiling_before_painting'))
        .map((o) => o.id)
        .join(',')
    )
    t(
      'Coordination gaps appear and surface as attention',
      post.some((o) => o.coordination && o.coordination.gapDays > 3 && o.attention.some((a) => a.kind === 'coordination')),
      ''
    )
    t(
      'C4 ceiling descoped after finalisation with no design revision is flagged',
      c4.unrevisedScope.length === 1 && c4.attention.some((a) => a.kind === 'scope_unrevised'),
      c4.attention.map((a) => a.kind).join(',')
    )
    {
      const SCOPE_TASKS = [
        'design_sign_off',
        'works_contract_sign_off',
        'ready_to_produce',
        'carcass_assembly',
        'shutter_assembly',
        'installation',
        'installation_quality_check',
      ]
      const cand = all
        .filter((o) => o.unrevisedScope.length)
        .flatMap((o) => o.delayLedger.rows.filter((r) => SCOPE_TASKS.includes(r.taskId) && !o.reasonsRecorded[r.taskId]))
      t(
        'Wherever scope went unrevised and a build task slipped, the system deduces the cause',
        cand.every((r) => r.reason && r.reason.id === 'design.scope_unrevised' && r.reason.source === 'system'),
        `${cand.length} rows`
      )
    }
    t(
      'C4 handover has no own slip; the quality check carries the recorded tool‑mismatch reason and the extra day sits on the rework root',
      !c4.delayLedger.rows.some((r) => r.taskId === 'handover') &&
        c4.delayLedger.rows.some((r) => r.taskId === 'installation_quality_check' && r.reason && r.reason.id === 'design.tool_mismatch') &&
        c4.roots.some((r) => r.kind === 'rework' && r.movesHandover),
      ''
    )
    t(
      'C4 SketchUp and SpaceCraft mismatch is rework with a recorded tool‑mismatch reason',
      c4.rework.some((r) => /superimposed/.test(r.what) && r.cause === 'design') &&
        c4.reasonsRecorded.installation_quality_check &&
        c4.reasonsRecorded.installation_quality_check.id === 'design.tool_mismatch',
      ''
    )
    t(
      'C4 short delivery is open and surfaces as attention',
      c4.shortfalls.length === 1 && c4.attention.some((a) => a.kind === 'shortfall'),
      ''
    )
    t(
      'C4 electrical rough‑in kept before the customer ceiling; fixtures wait for painting',
      c4.ruleChecks.find((r) => r.id === 'electrical_before_ceiling').status === 'kept' &&
        c4.ruleChecks.find((r) => r.id === 'ceiling_before_delivery').status === 'kept',
      JSON.stringify(c4.ruleChecks.map((r) => r.id + ':' + r.status))
    )
    t(
      'Short shipments appear and surface as attention',
      all.some((o) => o.shortfalls.length > 0 && o.attention.some((a) => a.kind === 'shortfall')),
      ''
    )
    const contacts = all.reduce((a, o) => a + o.contacts.length, 0),
      unrec = all.reduce((a, o) => a + o.voice.unrecorded, 0)
    t('Every call on the reference book is recorded', contacts > 80 && unrec === 0, `${unrec} of ${contacts}`)
    t(
      'Every recorded call has a transcript',
      all.every((o) => o.contacts.filter((c) => c.recorded).every((c) => o.transcripts.some((tr) => Math.abs(tr.at - c.at) < 86400000))),
      ''
    )
    t(
      'Sequence and scope causes reach the reason ledger by family',
      all.some((o) =>
        o.delayLedger.rows.some(
          (r) =>
            r.reason &&
            (r.reason.id === 'site.sequence_broken' || r.reason.id === 'site.coordination_gap' || r.reason.id === 'supply.short_shipment')
        )
      ),
      ''
    )
  }
  // completeness invariants: the SOP holds on every home [PROPOSED]
  {
    const all = book.orders.filter((o) => ANCHOR_IDS.has(o.id))
    const live = all.filter((o) => o.bookedAt && !o.tasks.handover.actual)
    const DAY = 86400000
    const yday = new Date(MODEL_TODAY + 'T09:00:00')
    yday.setDate(yday.getDate() - 1)
    t(
      'I1 every recorded call has a transcript the same day',
      all.every((o) => o.contacts.every((c) => !c.recorded || o.transcripts.some((tr) => Math.abs(tr.at - c.at) < DAY))),
      all
        .filter((o) => !o.contacts.every((c) => !c.recorded || o.transcripts.some((tr) => Math.abs(tr.at - c.at) < DAY)))
        .map((o) => o.id)
        .join(',')
    )
    t(
      'I1b no unrecorded calls on the reference book',
      all.every((o) => o.voice.unrecorded === 0),
      ''
    )
    t(
      'I2 every customer‑present session done has a transcript',
      all.every((o) =>
        [
          ['site_measurement', 'measurement'],
          ['site_masking', 'masking'],
          ['kom_task', 'kom'],
          ['installation_quality_check', 'iqc'],
          ['handover', 'handover'],
        ].every(([tid, kind]) => !o.tasks[tid].actual || o.transcripts.some((tr) => tr.kind === kind || tr.linkedTask === tid))
      ),
      all
        .filter(
          (o) =>
            ![
              ['site_measurement', 'measurement'],
              ['site_masking', 'masking'],
              ['kom_task', 'kom'],
              ['installation_quality_check', 'iqc'],
              ['handover', 'handover'],
            ].every(([tid, kind]) => !o.tasks[tid].actual || o.transcripts.some((tr) => tr.kind === kind || tr.linkedTask === tid))
        )
        .map((o) => o.id)
        .join(',')
    )
    const unexp = all.flatMap((o) =>
      o.delayLedger.unexplained
        .filter((r) => {
          const inh = Math.max(0, (r.totalSlip || 0) - r.days)
          const vis = new Date(o.tasks[r.taskId].planned.getTime() + inh * DAY)
          return vis < yday
        })
        .map((r) => `${o.id}:${r.taskId}`)
    )
    t('I5 every slip older than a day carries a reason, recorded or deduced', unexp.length === 0, unexp.join(' '))
    t(
      'I6 every recorded reason is in the vocabulary with a note',
      all.every((o) => Object.values(o.reasonsRecorded).every((r) => REASONS[r.id] && (r.note || r.legacy))),
      ''
    )
    const late = all.flatMap((o) => o.trail.filter((x) => x.closedAt && !x.withinSla && !x.escalatedAt).map((x) => `${o.id}:${x.id}`))
    t('I7 every ask answered late was escalated first; the rest were answered within the SOP hours', late.length === 0, late.join(' '))
    t(
      'I8 attribution sums to the days added on every home',
      all.every((o) => Object.values(o.delayLedger.byAttribution).reduce((a, b) => a + b, 0) === o.delayLedger.total),
      ''
    )
    t(
      'I9 the trail exists: asks were raised and closed on the book',
      all.reduce((a, o) => a + o.trail.length, 0) >= 30 && all.some((o) => o.trail.some((x) => x.obligationId === 'owner_tell_customer')),
      String(all.reduce((a, o) => a + o.trail.length, 0))
    )
    const esc = all.filter((o) => o.trail.some((x) => x.escalatedAt))
    t(
      'I10 exactly two homes exercised the escalation path, closed by the installation manager',
      esc.length === 2 &&
        esc.every((o) => o.trail.filter((x) => x.escalatedAt).every((x) => x.closedBy === 'installation_manager' && x.closedAt)),
      esc.map((o) => o.id).join(',')
    )
    const stale = all.flatMap((o) =>
      o.trail.filter((x) => !x.closedAt && yday - x.raisedAt > x.sla * 3600000).map((x) => `${o.id}:${x.id}`)
    )
    t('I11 no open ask is older than its SLA', stale.length === 0, stale.join(' '))
    t(
      'I12 no customer is owed a call: every moved handover was told, except where it moved yesterday',
      live.every((o) => !o.promise.stale || o.delayLedger.unexplained.length > 0),
      live
        .filter((o) => o.promise.stale && !o.delayLedger.unexplained.length)
        .map((o) => o.id)
        .join(',')
    )
    t(
      'I14 every live home has a next touch planned',
      live.every((o) => !!o.touch.next),
      live
        .filter((o) => !o.touch.next)
        .map((o) => o.id)
        .join(',')
    )
    const post = all.filter((o) => o.tasks.ready_to_produce.actual)
    t(
      'I15 every post‑R2P home has the service sequence and the rules evaluate',
      post.every((o) => o.services.some((x) => x.kind === 'electrical') && o.ruleChecks.some((r) => r.status !== 'not_applicable')),
      post
        .filter((o) => !o.services.some((x) => x.kind === 'electrical'))
        .map((o) => o.id)
        .join(',')
    )
    t(
      'I15b rules are kept except where a story breaks one on purpose',
      post.reduce((a, o) => a + o.violations.length, 0) >= 1 && post.reduce((a, o) => a + o.violations.length, 0) <= 5,
      String(post.reduce((a, o) => a + o.violations.length, 0))
    )
    t(
      'I17 every rework has a cause and a due date',
      all.every((o) => o.rework.every((r) => r.cause && r.dueBy)),
      ''
    )
    t(
      'I11b the live queue still has asks due today on a few anchor homes',
      all.filter((o) => o.actions.some((a) => a.obligationId === 'record_reasons')).length >= 1 &&
        all.filter((o) => o.actions.some((a) => a.obligationId === 'record_reasons')).length <= 4,
      String(all.filter((o) => o.actions.some((a) => a.obligationId === 'record_reasons')).length)
    )
    const arche = {
      descoped: all.some((o) => o.unrevisedScope.length),
      sketch: all.some((o) => o.rework.some((r) => /superimposed/.test(r.what))),
      short: all.some((o) => o.shortfalls.length),
      coord: all.some((o) => o.coordination && o.coordination.gapDays > 3),
      seq: all.some((o) => o.violations.some((v) => v.id === 'ceiling_before_delivery')),
      paint: all.some((o) => o.violations.some((v) => v.id === 'civil_before_painting')),
      society: all.some((o) => o.constraints && o.constraints.noWorkDays),
      vendor: all.some((o) => Object.values(o.vendorItems).some((v) => !v.deliveredAt && v.eta && v.eta < new Date(MODEL_TODAY))),
      addl: all.some((o) => o.changes.some((c) => c.status === 'approved')),
      meas: all.some((o) => Object.values(o.reasonsRecorded).some((r) => r.id === 'design.measurement_error')),
    }
    t('Field archetypes all present on the book', Object.values(arche).every(Boolean), JSON.stringify(arche))
  }
  // roots: the few things holding a home; consequences fold under them [PROPOSED]
  {
    const all = book.orders.filter((o) => ANCHOR_IDS.has(o.id))
    const live = all.filter((o) => o.bookedAt && !o.tasks.handover.actual)
    t(
      'R1 every home whose handover moved either has a live root moving it or explained history that accounts for the drift',
      live
        .filter((o) => o.handover.daysToBreach < 0)
        .every(
          (o) =>
            o.roots.some((r) => r.movesHandover) ||
            o.delayLedger.rows.filter((r) => r.reason).reduce((a, r) => a + r.days, 0) >= -o.handover.daysToBreach
        ),
      live
        .filter(
          (o) =>
            o.handover.daysToBreach < 0 &&
            !o.roots.some((r) => r.movesHandover) &&
            o.delayLedger.rows.filter((r) => r.reason).reduce((a, r) => a + r.days, 0) < -o.handover.daysToBreach
        )
        .map((o) => o.id)
        .join(',')
    )
    t(
      'R2 no consequence items anywhere: gate, overdue, service, payment, customer task, vendor kinds are gone from attention',
      !book.orders.some((o) =>
        o.attention.some((a) => ['gate', 'overdue', 'service', 'payment', 'customer_task', 'vendor'].includes(a.kind))
      ),
      ''
    )
    const bh = book.byId['Ben-H-3010500112']
    t(
      'R3 Bengaluru: the ceiling failed inspection; the vendor is the root, delivery carries the redo reason, the factory carries nothing',
      bh.roots.length === 1 &&
        bh.roots[0].kind === 'service' &&
        bh.roots[0].redo &&
        bh.roots[0].owner === 'vendor' &&
        bh.delayLedger.rows.every((r) => r.taskId !== 'produced' && r.taskId !== 'dispatch') &&
        bh.delayLedger.rows.some((r) => r.taskId === 'deliver_at_site' && r.reason && r.reason.id === 'supply.service_redo') &&
        (bh.delayLedger.byFamily.factory || 0) === 0,
      JSON.stringify(bh.roots.map((r) => r.kind + ':' + r.id + ':' + r.redo)) + ' ' + JSON.stringify(bh.delayLedger.byFamily)
    )
    t(
      'R4 material waiting is tracked on Pune and Bengaluru and attributed to nobody',
      c3.waiting.materialIdleDays >= 20 &&
        bh.waiting.materialIdleDays >= 1 &&
        !c3.delayLedger.rows.some((r) => r.reason && r.reason.family === 'factory' && r.taskId === 'dispatch'),
      `${c3.waiting.materialIdleDays} ${bh.waiting.materialIdleDays}`
    )
    const kh = book.byId['Kol-H-3010500113']
    t(
      'R5 Kolkata: the late chimney is not an open item yet (installation is weeks away) but the PM is asked for a new date; dispatch carries its recorded warehouse reason',
      !kh.roots.some((r) => r.kind === 'vendor') &&
        kh.actions.some((a) => a.obligationId === 'pm_vendor_new_date') &&
        kh.roots.some((r) => r.kind === 'self' && r.id === 'dispatch' && r.reason && r.reason.id === 'supply.warehouse_leg'),
      JSON.stringify(kh.roots.map((r) => r.kind + ':' + r.id)) + ' ' + kh.actions.map((a) => a.obligationId).join(',')
    )
    t(
      'R6 every live home has at most three roots',
      live.every((o) => o.roots.length <= 3),
      live
        .filter((o) => o.roots.length > 3)
        .map((o) => o.id + ':' + o.roots.length)
        .join(',')
    )
  }
  t(
    'Q1 on every home each quote version is generated from a design version of the same number',
    book.orders.every((o) =>
      o.artefacts.quotes.every((q) => q.designVersion === q.version && o.artefacts.designs.some((d) => d.version === q.version))
    ),
    book.orders
      .filter((o) => !o.artefacts.quotes.every((q) => q.designVersion === q.version))
      .map((o) => o.id)
      .join(',')
  )
  // the bill and the cost of what went wrong [PROPOSED, rate card assumed]
  {
    const b = billFor(c4)
    const m = marginFor(c4)
    t(
      'B1 Bengaluru carries a full bill that reconciles: rooms sum to the total, customer pays list minus discount plus fee plus GST',
      !!b &&
        b.rooms.reduce((a, r) => a + r.price, 0) === b.totals.price &&
        b.totals.payable === b.totals.price + b.totals.pdmf + b.totals.gst,
      b && JSON.stringify(b.totals)
    )
    t(
      'B2 the bill ex GST lands on the order value, with a sane planned margin',
      !!b && Math.abs(b.totals.subtotal - c4.value) / c4.value < 0.03 && b.totals.plannedMarginPct >= 28 && b.totals.plannedMarginPct <= 50,
      b && `${b.totals.subtotal} vs ${c4.value}, margin ${b.totals.plannedMarginPct}%`
    )
    t(
      'B3 every unplanned cost on Bengaluru traces to a reason and its attribution; none lands on the factory',
      c4.costs.length >= 4 &&
        c4.costs.every((c) => c.reasonId && c.attribution !== 'unexplained') &&
        !c4.costs.some((c) => c.family === 'factory'),
      c4.costs.map((c) => `${c.kind}:${c.family}`).join(',')
    )
    t(
      'B4 realised margin is planned margin less what went wrong, including waiting',
      !!m.bill && m.realisedMargin === m.bill.totals.plannedMargin - m.unplanned && m.unplanned > 0,
      m.bill && `${m.unplanned}`
    )
    t(
      'B5 waiting cost is priced on every home that waited; Pune’s bill is generated from its scope and calibrated to the order value',
      marginFor(c3).waitingCost > 0 && marginFor(c3).bill.generated && marginFor(c3).lines !== null,
      `${marginFor(c3).waitingCost}`
    )
    t(
      'B6 no figure or name from the shared quote survives on the book',
      !JSON.stringify(book.orders.map((o) => [o.value, o.artefacts.quotes.map((q) => q.value)])).includes('838664') &&
        !book.orders.some((o) => Object.values(o.stakeholders).some((p) => p && /Pasha|Vaitla|Nayak/.test(p.name))),
      ''
    )
  }
  // every home carries money; prediction is explainable and bounded [PROPOSED]
  {
    const all = book.orders.filter((o) => ANCHOR_IDS.has(o.id))
    const booked = all.filter((o) => o.bookedAt)
    t(
      'M1 every booked home carries a bill that reconciles, authored or generated from its scope',
      booked.every((o) => {
        const b = billFor(o)
        return (
          b &&
          b.rooms.reduce((a, r) => a + r.price, 0) === b.totals.price &&
          b.totals.payable === b.totals.price + b.totals.pdmf + b.totals.gst
        )
      }),
      booked
        .filter((o) => !billFor(o))
        .map((o) => o.id)
        .join(',')
    )
    t(
      'M2 generated bills are calibrated to the order value and keep a sane planned margin',
      booked
        .filter((o) => !['Ben-T-3031000004'].includes(o.id))
        .every((o) => {
          const b = billFor(o)
          return (
            Math.abs(b.totals.subtotal - o.value) / o.value < 0.02 && b.totals.plannedMarginPct >= 25 && b.totals.plannedMarginPct <= 55
          )
        }),
      booked
        .map((o) => {
          const b = billFor(o)
          return `${o.id.slice(0, 5)}:${Math.round(b.totals.subtotal / 1000)}k/${Math.round(o.value / 1000)}k:${b.totals.plannedMarginPct}%`
        })
        .join(' ')
    )
    t(
      'M3 implied costs trace every rework, short delivery and redo to a reason with attribution',
      booked.every((o) => marginFor(o).events.every((c) => c.reasonId && c.attribution !== 'unexplained')),
      ''
    )
    t(
      'M4 the money of time is priced on every late home',
      booked.filter((o) => o.handover.daysToBreach < 0).every((o) => marginFor(o).time.delayExposure > 0),
      ''
    )
    const risks = booked.filter((o) => !o.tasks.handover.actual).map((o) => ({ o, r: riskFor(o, RATE_CARD) }))
    t(
      'P1 every live home has a risk score with named drivers, bounded 0–100',
      risks.every(({ r }) => r.score >= 0 && r.score <= 100 && (r.level === 'none' || r.drivers.length > 0)),
      ''
    )
    t(
      'P2 high risk is rare and explained: between 2 and 8 of the live homes, each with 3 or more drivers',
      risks.filter(({ r }) => r.level === 'high').length >= 2 &&
        risks.filter(({ r }) => r.level === 'high').length <= 8 &&
        risks.filter(({ r }) => r.level === 'high').every(({ r }) => r.drivers.length >= 3),
      risks
        .filter(({ r }) => r.level === 'high')
        .map(({ o, r }) => `${o.id.slice(0, 5)}:${r.score}`)
        .join(',')
    )
    t(
      'P3 Bengaluru (rework open, scope unrevised, escalation, frustrated) scores high; a clean home scores none or low',
      riskFor(c4, RATE_CARD).level === 'high' && ['none', 'low'].includes(riskFor(book.byId['Mum-G-3010500105'], RATE_CARD).level),
      `${riskFor(c4, RATE_CARD).score} / ${riskFor(book.byId['Mum-G-3010500105'], RATE_CARD).score}`
    )
    t('P4 a handed‑over home has no risk', riskFor(book.byId['Hyd-J-3010500119'], RATE_CARD).level === 'none', '')
  }
  // the book at scale [PROPOSED]
  {
    const B = book.orders
    const live = B.filter((o) => o.bookedAt && !o.tasks.handover.actual && o.status !== 'cancelled')
    const closed = B.filter((o) => o.tasks.handover.actual || o.status === 'cancelled')
    t(
      'S1 the book is about 1,300 homes: roughly a thousand live, the rest closed in the last months',
      B.length >= 1150 && B.length <= 1400 && live.length >= 850 && live.length <= 1100,
      `${B.length} total, ${live.length} live, ${closed.length} closed`
    )
    const cancelled = B.filter((o) => o.status === 'cancelled')
    t(
      'S2 cancellations exist on the order book and none after R2P',
      cancelled.length >= 50 && cancelled.every((o) => !o.tasks.ready_to_produce.actual),
      `${cancelled.length}`
    )
    const byCity = live.reduce((m, o) => {
      m[o.site.city] = (m[o.site.city] || 0) + 1
      return m
    }, {})
    const top5 = Object.entries(byCity)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
    t(
      'S3 five cities carry most of the book and a long tail of towns carries the rest',
      top5.reduce((a, [, n]) => a + n, 0) / live.length > 0.55 && Object.keys(byCity).length >= 20,
      `${top5.map(([c, n]) => `${c} ${n}`).join(', ')} · ${Object.keys(byCity).length} cities`
    )
    const pms = new Set(live.map((o) => o.stakeholders.project_manager && o.stakeholders.project_manager.name).filter(Boolean))
    t(
      'S4 staff pools look real: well over a hundred project managers, not a round number',
      pms.size >= 120 && pms.size % 100 !== 0 && BK_STAFF.pm.length === 173 && BK_STAFF.designer.length === 338,
      `${pms.size} PMs on live homes`
    )
    const summaries = live.map((o) => ({
      ours: faultAreasFor(o).some((b) => FAULT_AREAS[b] && FAULT_AREAS[b].ours),
      cust: faultAreasFor(o).includes('customer'),
    }))
    t(
      'S5 issues sit more on our side than the customer’s',
      summaries.filter((x) => x.ours).length > summaries.filter((x) => x.cust).length,
      `${summaries.filter((x) => x.ours).length} ours vs ${summaries.filter((x) => x.cust).length} customer`
    )
    t(
      'S6 every fault area appears on the book',
      Object.keys(FAULT_AREAS).every((f) => live.some((o) => faultAreasFor(o).includes(f))),
      Object.keys(FAULT_AREAS)
        .filter((f) => !live.some((o) => faultAreasFor(o).includes(f)))
        .join(',')
    )
    const ob = live.filter((o) => !o.tasks.ready_to_produce.actual)
    const cr = ob.map((o) => cancelRisk(o))
    t(
      'S7 cancellation risk is scored on every order‑book home and is high on a meaningful minority',
      cr.every((c) => c.p >= 0 && c.p <= 0.9) &&
        cr.filter((c) => c.level === 'high').length / Math.max(1, cr.length) > 0.08 &&
        cr.filter((c) => c.level === 'high').length / Math.max(1, cr.length) < 0.5,
      `${cr.filter((c) => c.level === 'high').length} high of ${cr.length}`
    )
    {
      const yd = new Date(MODEL_TODAY + 'T09:00:00')
      yd.setDate(yd.getDate() - 1)
      const stale = (o) =>
        o.delayLedger.unexplained.filter((r) => {
          const inh = Math.max(0, (r.totalSlip || 0) - r.days)
          return new Date(o.tasks[r.taskId].planned.getTime() + inh * 86400000) < yd
        })
      t(
        'S8 no home is late without a reason on the ledger, at scale (a slip that surfaced yesterday may still be open)',
        live.every((o) => stale(o).length === 0),
        live
          .filter((o) => stale(o).length)
          .slice(0, 6)
          .map(
            (o) =>
              `${o.id}:${stale(o)
                .map((r) => r.taskId)
                .join('/')}`
          )
          .join(' ')
      )
    }
    t(
      'S9 every live home carries a bill and a risk score',
      live.every((o) => billFor(o) && riskFor(o, RATE_CARD).level),
      ''
    )
  }
  // ---- the cut list and the learning loop
  {
    const four = (w, d) => [{ L: w, W: d, n: 4 }]
    t(
      'B1 four 1200 × 590 parts nest on one 8 × 4 sheet; at 603 deep they need two',
      nest(four(1200, 590)).sheets === 1 && nest(four(1200, 603)).sheets === 2,
      `${nest(four(1200, 590)).sheets} / ${nest(four(1200, 603)).sheets}`
    )
    const base = {
      id: 'X',
      type: 'kitchen_base',
      label: 'Base Cabinet 2 Shutter, 800 wide',
      w: 800,
      h: 820,
      d: 603,
      qty: 1,
      materials:
        'Carcass: BWR Plywood, Frosty White · Fronts: Chalk Board · Soft-close concealed hinge with plate x4, Minifix cam + bolt 15 mm, Wooden dowel 8 x 30 mm x16, Shelf support pin 5 mm x4',
    }
    const ps = panelsOf(base)
    const hw = statedHardware(base)
    t(
      'B2 a two-shutter base cuts eight panels: two sides, top, bottom, a shelf, a back, two shutters',
      ps.reduce((a, p) => a + p.n, 0) === 8 && ps.find((p) => p.part === 'Shutter').n === 2,
      ps.map((p) => `${p.part}×${p.n}`).join(' ')
    )
    t(
      'B3 hardware is read as SpaceCraft states it',
      hw.hinge === 4 && hw.dowel === 16 && hw.shelf_pin === 4 && hw.minifix === 8,
      JSON.stringify(hw)
    )
    const bk = book.orders.filter((o) => o.bookedAt && o.status !== 'cancelled').slice(0, 40)
    const bs = bk.map((o) => bomFor(o)).filter(Boolean)
    t(
      'B4 every booked home gets a cut list, a cost and a margin that add up',
      bs.length === bk.length &&
        bs.every(
          (b) =>
            b.sheets > 0 &&
            b.cost.total === b.cost.modular + b.cost.services + b.cost.appliances + b.cost.furniture + b.cost.design &&
            b.margin.project.margin === b.revenue.total - b.cost.total
        ),
      `${bs.length} of ${bk.length}`
    )
    const v1 = learnFrom(bk)
    const v2 = learnFrom(bk, { prior: { version: v1.version, body: v1.body } })
    t(
      'B5 the loop writes a versioned context file whose lessons cite the homes that show them',
      v1.version === 1 &&
        v2.version === 2 &&
        v1.body.lessons.length > 0 &&
        v1.body.lessons.every((l) => l.evidence.length && l.evidence.every((id) => bk.some((o) => o.id === id))) &&
        /# Roster context, version 1/.test(v1.markdown),
      v1.body.lessons.map((l) => l.id).join(' ')
    )
    t(
      'B6 learning twice from the same homes changes no lesson',
      v2.body.lessons.every((l) => l.change === 'same') && !v2.body.dropped.length,
      v2.body.lessons
        .filter((l) => l.change !== 'same')
        .map((l) => l.id)
        .join(' ')
    )
    const low = v1.body.lessons.filter((l) => l.applies && l.confidence === 'low').map((l) => l.id)
    const g = guidanceFrom(v1.body, defaultApplied(v1.body))
    t(
      'B7 a lesson resting on one home is offered, not applied, unless a person ticks it',
      defaultApplied(v1.body).every((id) => !low.includes(id)),
      low.join(' ')
    )
    const gf = guidanceFor(bk[0], { version: 1, body: v1.body, guidance: g })
    t(
      'B8 a home that books gets the adopted lessons that apply to it',
      gf && gf.version === 1 && Array.isArray(gf.items),
      gf && gf.items.length
    )
    const none = guidanceFor(bk[0], { version: 1, body: v1.body, guidance: guidanceFrom(v1.body, []) })
    const ruleLessons = v1.body.lessons.filter(
      (l) => l.applies && (l.applies.timelineFloat || l.applies.slotLeadDays || l.applies.avoidVendors || l.applies.dispatchCheck)
    )
    t(
      'B9 a home is never told of a rule change nobody applied',
      none.items.every((x) => !/Timeline float|Production slot proposed|passes over|Dispatch checks/.test(x.text)),
      `${ruleLessons.length} rule lessons offered; claimed: ${none.items
        .map((x) => x.text)
        .filter((x) => /float|slot|passes|Dispatch/.test(x))
        .join(' | ')}`
    )
  }
  return A
}

const esc = (s) => String(s == null ? '' : s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
const inrChk = (n) => (n == null ? '' : '₹' + Number(n).toLocaleString('en-IN'))

export function renderModelCheck(root, todayStr) {
  const { book } = buildBook(todayStr)
  const asserts = runAssertions(book)
  const fails = asserts.filter((a) => !a.ok)
  let html = `<h1>Model check · today ${esc(todayStr || MODEL_TODAY)}</h1>`
  html += `<p class="${fails.length ? 'bad' : 'good'}">${asserts.length - fails.length} of ${asserts.length} assertions pass${fails.length ? `. Failing: ${fails.map((f) => `<b>${esc(f.name)}</b> (got ${esc(f.got)})`).join(', ')}` : '.'}</p>`
  const scale = book.orders.filter((o) => !ANCHOR_IDS.has(o.id))
  const liveN = scale.filter((o) => o.bookedAt && !o.tasks.handover.actual && o.status !== 'cancelled').length
  html += `<h2>The book at scale</h2><p>${book.orders.length} homes on the ledger: ${ANCHOR_IDS.size} anchors rendered below, ${scale.length} compiled from story shapes (${liveN} live, ${scale.filter((o) => o.status === 'cancelled').length} cancelled, ${scale.filter((o) => o.tasks.handover.actual).length} handed over) checked by the S invariants only.</p>`
  html += `<h2>Action queue, anchors</h2><table><tr><th>Role</th><th>Tier</th><th>Order</th><th>Action</th><th>Due</th><th>Reason</th></tr>${book.actions
    .filter((a) => ANCHOR_IDS.has(a.orderId))
    .sort((a, b) => a.role.localeCompare(b.role) || (a.tier > b.tier ? 1 : -1))
    .map(
      (a) =>
        `<tr><td>${esc(a.role)}</td><td>${esc(a.tier)}</td><td class="mono">${esc(a.orderId)}</td><td><b>${esc(a.title)}</b></td><td>${esc(fmtD(a.due))}</td><td class="muted">${esc(a.reason)}</td></tr>`
    )
    .join('')}</table>`
  for (const o of book.orders.filter((x) => ANCHOR_IDS.has(x.id))) {
    const m = evaluateMetrics(o)
    html += `<section><h2>${esc(o.id)} · ${esc(o.brand)} · <span class="chip ${esc(o.handover.health)}">${esc(o.statusLabel)}</span></h2>`
    html += `<p class="muted">Order ${esc(o.orderId)} · ${esc(o.site.config)} · ${esc(o.site.city)} · value ${inrChk(o.value)} (booked at ${inrChk(o.bookingValue)}, quote v${esc(o.quoteUsed)}) · collected ${o.money.collectedPct}% · outstanding ${inrChk(o.money.outstanding)} · timeline ${esc(o.timeline.type)} · handover planned ${fmtD(o.handover.planned)}, expected ${fmtD(o.handover.expected)}, <b>${o.handover.daysToBreach} days</b> · chapter ${esc(o.chapter)}</p>`
    html += `<div class="cols"><div><h3>Metrics</h3><table>${Object.entries(m)
      .map(([k, v]) => `<tr><td>${esc(v.label)}</td><td><b>${esc(v.value)}</b> <span class="muted">${esc(v.unit)}</span></td></tr>`)
      .join('')}</table>`
    html += `<h3>Gates</h3><table>${Object.values(o.gates)
      .map(
        (g) =>
          `<tr><td>${esc(g.taskId)}</td><td class="${g.cleared ? 'good' : 'bad'}">${g.cleared ? 'cleared' : esc(g.blockers.join('; '))}</td></tr>`
      )
      .join('')}</table>`
    html += `<h3>Milestones</h3><table><tr><th>Milestone</th><th>Due</th><th>Paid</th><th>Link</th></tr>${o.milestones.map((x) => `<tr><td>${esc(x.label)}</td><td>${inrChk(x.amountDue)}</td><td class="${x.paid ? 'good' : ''}">${x.paid ? inr(x.paidAmount) + ' · ' + fmtD(x.paidAt) : '·'}</td><td>${x.linkSentAt ? fmtD(x.linkSentAt) : '·'}</td></tr>`).join('')}</table>`
    html += `<h3>Delay ledger</h3><p class="muted">${o.delayLedger.total} days added · ${o.delayLedger.net} net late · ${o.delayLedger.absorbed} absorbed · ${o.delayLedger.cascadeCount} tasks cascade only</p><table>${o.delayLedger.rows.map((r) => `<tr><td>${esc(r.label)}</td><td><b>+${r.days}</b></td><td>${r.recoverable ? 'recoverable' : 'sunk'}</td><td class="muted">${esc(r.reasons.join(' · ') || 'no reason recorded')}</td></tr>`).join('') || '<tr><td class="muted">none</td></tr>'}</table>`
    html += `<h3>Attention</h3><ul>${o.attention.map((a) => `<li><b>${esc(a.tier)}</b> ${esc(a.text)}</li>`).join('') || '<li class="muted">nothing</li>'}</ul>`
    html += `<h3>The customer's side</h3><p><b>Told:</b> ${o.promise.current ? `${fmtD(o.promise.current.date)} (${o.promise.current.revised ? 'revised' : 'told'} ${fmtD(o.promise.current.at)})` : 'none'} · drift ${esc(o.promise.drift)} · <b>driver:</b> ${o.dateDriver ? `${esc(o.dateDriver.label)} ${fmtD(o.dateDriver.by)}, slack ${esc(o.dateDriver.slack)}` : 'none'} · <b>pulse:</b> ${esc(o.pulse.latest || '·')} (${esc(o.pulse.trend)}) · <b>last contact:</b> ${o.touch.last ? fmtD(o.touch.last.at) + ' ' + esc(o.touch.last.kind) : '·'} · <b>next:</b> ${o.touch.next ? fmtD(o.touch.next.at) + ' ' + esc(o.touch.next.about) : '<span class="bad">none</span>'} · <b>tags:</b> ${esc(o.tags.join(', ') || '·')}</p>`
    html += `<p><b>Waiting on the customer:</b> ${o.customerActions.map((a) => `${esc(a.what)}${a.unlocks ? ' → ' + esc(a.unlocks) : ''} (${fmtD(a.due)})`).join(' · ') || 'nothing'}</p><p><b>Customer sees:</b> <i>${esc(o.customerLine)}</i></p>`
    html += `<p><b>Voice:</b> ${o.voice.captured} of ${o.voice.sessions} sessions (${o.voice.coveragePct}%), pre‑OB ${o.voice.preOb} · <b>expectations:</b> ${o.expectations.map((x) => `${esc(x.topic)} → ${esc(x.now)} [${x.status}${x.reflectedBy ? ', ' + esc(x.reflectedBy) : ''}]`).join(' · ') || '·'} · <b>commitments heard:</b> ${o.commitments.map((c) => `${esc(c.byRole)} said ${fmtD(c.by)} for ${esc(c.taskId || c.what)} [<span class="${c.status === 'at_risk' || c.status === 'missed' ? 'bad' : 'good'}">${c.status}</span>]`).join(' · ') || '·'}</p>`
    html += `<p><b>Design:</b> ${
      o.design.version
        ? `v${o.design.version} of ${o.design.versions}, ${o.design.modulesPlaced} modules, catalogue ${esc(o.design.catalogueVersion)} · finishes ${esc(
            Object.entries(o.design.composition.finish || {})
              .map(([k, n]) => k + ' ×' + n)
              .join(', ')
          )} · chain ${o.design.chain.map((c) => `D${c.designVersion}→q${c.quotes.join('/') || '·'}${c.boms.length ? '→BOM ' + c.boms.join('/') : ''}`).join(' · ')}`
        : 'none'
    }${o.designFit.length ? ` · <span class="bad">fit: ${o.designFit.map((f) => esc(f.room + ' ' + f.issue)).join('; ')}</span>` : ''}</p>`
    html += `<p><b>Rooms:</b> ${o.rooms.map((r) => `${esc(r.room)}: ${r.items.map((it) => `${esc(it.label.replace(/,.*$/, ''))} <span class="chip ${it.state === 'snagged' ? 'breach' : it.state === 'customer' ? 'risk' : ''}">${esc(it.stateLabel)}</span>`).join(', ')}`).join(' · ')}</p>`
    html += `<p><b>Decisions:</b> ${o.decisions.map((d) => `${esc(d.topic)}: ${esc(d.chosen)} <span class="muted">(${esc(d.reason)})</span>`).join(' · ') || '·'}</p>${o.handoffs.length ? `<p><b>Handoffs:</b> ${o.handoffs.map((x) => `${esc(x.role)} ${esc(x.from)} → ${esc(x.to)} ${fmtD(x.at)}`).join(' · ')}</p>` : ''}${o.escalations.length ? `<p><b>Escalations:</b> ${o.escalations.map((x) => `${esc(x.id)} ${esc(x.level)} ${x.resolvedAt ? 'resolved' : '<span class="bad">open</span>'}: ${esc(x.about)}`).join(' · ')}</p>` : ''}${o.changes.length ? `<p><b>Changes:</b> ${o.changes.map((x) => `${esc(x.id)} ${esc(x.status)} +${x.daysDelta}d: ${esc(x.what)}`).join(' · ')}</p>` : ''}</div>`
    html += `<div><h3>Plan</h3><table><tr><th>Phase</th><th>Task</th><th>Planned</th><th>Expected</th><th>Actual</th><th>Δ</th><th>Reason</th></tr>${o.taskList
      .filter((t) => t.planned || t.actual)
      .map(
        (t) =>
          `<tr class="${esc(t.status)}"><td class="muted">${esc(t.phase)}</td><td>${esc(t.label)}</td><td>${fmtD(t.planned)}</td><td>${t.status === 'done' ? '' : fmtD(t.expected) + ' <span class="muted">' + esc(t.expectedSource || '') + '</span>'}</td><td>${fmtD(t.actual)}</td><td class="${t.delayDays > 0 ? 'bad' : ''}">${t.delayDays > 0 ? '+' + t.delayDays : t.delayDays || ''}</td><td class="muted">${esc(t.delayReason || '')}</td></tr>`
      )
      .join('')}</table></div></div>`
    html += `<details><summary>Artefacts, snags, messages, stakeholders</summary><div class="cols"><div><h4>Quotes</h4>${o.artefacts.quotes.map((q) => `v${q.version} ${inrChk(q.value)} ${esc(q.status)}${o.quoteUsed === q.version ? ' <b>used</b>' : ''}`).join('<br>')}<h4>Drawings</h4>${o.artefacts.drawings.map((d) => `${esc(d.set)} v${d.version} <span class="${d.status === 'rejected' ? 'bad' : d.status === 'approved' ? 'good' : ''}">${esc(d.status)}</span> ${esc(d.reason || '')}`).join('<br>') || '·'}<h4>BOM and files</h4>${o.artefacts.boms.map((b) => `BOM ${b.version} ${esc(b.source)} ${b.records} rec ${esc(b.fileStatus)} ${b.synced ? 'synced ' + fmtD(b.synced.at) : ''}`).join('<br>') || '·'}<br>${o.artefacts.factoryFiles.map((f) => esc(f.type)).join(', ')}</div><div><h4>Snags (${o.snags.length})</h4>${o.snags.map((x) => `${esc(x.module)} ${esc(x.product)}: ${esc(x.type)} · ${esc(x.room)}`).join('<br>') || '·'}<h4>Messages (${o.messages.length}, redacted view)</h4>${redactState(
      o
    )
      .messages.map((x) => `<div><span class="muted">${fmtD(new Date(x.at))} ${esc(x.speakerRole)}:</span> ${esc(x.text)}</div>`)
      .join('')}<h4>Stakeholders</h4>${Object.values(o.stakeholders)
      .map((x) => `${esc(x.role)}: ${esc(x.name)}`)
      .join(' · ')}</div></div></details></section>`
  }
  html += `<h2>Permissions</h2><table><tr><th>Persona</th>${Object.keys(PERMISSIONS.leadership)
    .map((g) => `<th>${esc(g)}</th>`)
    .join('')}</tr>${Object.entries(PERMISSIONS)
    .map(
      ([p, row]) =>
        `<tr><td><b>${esc(p)}</b></td>${Object.values(row)
          .map((v) => `<td class="perm-${v}">${v}</td>`)
          .join('')}</tr>`
    )
    .join('')}</table>`
  root.innerHTML = html
  return { book, asserts }
}
