// The model never sees PII. Two layers: structured fields are removed by tag;
// free text is scrubbed by pattern. Reveal happens in the app, by id, role
// checked and audited, never through this module.
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
const PHONE = /(\+91[\s-]?)?[6-9]\d{9}\b/g
const PAN = /\b[A-Z]{5}\d{4}[A-Z]\b/g
const ACCOUNT = /\b\d{9,18}\b/g
export function redactText(text) {
  if (!text) return text
  return String(text)
    .replace(EMAIL, '[email]')
    .replace(PHONE, '[phone]')
    .replace(PAN, '[pan]')
    .replace(ACCOUNT, (m) => (m.length >= 11 ? '[ref]' : m))
}
export function redactState(s) {
  const c = JSON.parse(JSON.stringify(s, (k, v) => (k === 'events' ? undefined : v)))
  const scrub = (v) =>
    typeof v === 'string'
      ? redactText(v)
      : Array.isArray(v)
        ? v.map(scrub)
        : v && typeof v === 'object'
          ? Object.fromEntries(
              Object.entries(v)
                .filter(
                  ([k]) =>
                    ![
                      'name',
                      'phone',
                      'email',
                      'pan',
                      'gst',
                      'address',
                      'bank',
                      'upi',
                      'with',
                      'replaces',
                      'inspector',
                      'customer',
                    ].includes(k)
                )
                .map(([k, v2]) => [k, scrub(v2)])
            )
          : v
  c.events = (s.events || []).map((e) => ({
    id: e.id,
    at: e.at,
    type: e.type,
    actor: { kind: e.actor.kind, ref: e.actor.ref },
    data: scrub(e.data || {}),
    reason: redactText(e.reason),
  }))
  c.customer = { ref: s.id, config: (s.site || {}).config, city: (s.site || {}).city }
  if (c.site) {
    delete c.site.address
    delete c.site.project
  }
  if (c.readiness && c.readiness.fields) delete c.readiness.fields.inspector
  for (const k of Object.keys(c.stakeholders || {}))
    c.stakeholders[k] = { role: c.stakeholders[k].role, group: c.stakeholders[k].group, name: '[person]' }
  c.payments = (c.payments || []).map((p) => ({ milestoneId: p.milestoneId, amount: p.amount, at: p.at }))
  c.messages = (c.messages || []).map((m) => ({ ...m, text: redactText(m.text) }))
  c.snags = (c.snags || []).map((x) => ({ ...x, note: redactText(x.note) }))
  c.actions = (c.actions || []).map((a) => ({ ...a, reason: redactText(a.reason) }))
  c.transcripts = (c.transcripts || []).map((t) => ({ ...t, excerpt: redactText(t.excerpt) }))
  c.expectations = (c.expectations || []).map((x) => ({ ...x, was: redactText(x.was), now: redactText(x.now) }))
  c.commitments = (c.commitments || []).map((x) => ({ ...x, what: redactText(x.what) }))
  if (c.persona) for (const k of Object.keys(c.persona)) if (typeof c.persona[k] === 'string') c.persona[k] = redactText(c.persona[k])
  c.contacts = (c.contacts || []).map((x) => ({ ...x, summary: redactText(x.summary) }))
  c.decisions = (c.decisions || []).map((x) => ({ ...x, reason: redactText(x.reason), chosen: redactText(x.chosen) }))
  c.escalations = (c.escalations || []).map((x) => ({ ...x, about: redactText(x.about), resolution: redactText(x.resolution) }))
  c.feedback = (c.feedback || []).map((x) => ({ ...x, comment: redactText(x.comment) }))
  c.touchPlans = (c.touchPlans || []).map((x) => ({ ...x, about: redactText(x.about) }))
  c.changes = (c.changes || []).map((x) => ({ ...x, what: redactText(x.what) }))
  if (c.dateDriver) c.dateDriver.note = redactText(c.dateDriver.note)
  c.rework = (c.rework || []).map((x) => ({ ...x, what: redactText(x.what) }))
  c.notified = (c.notified || []).map((x) => ({ ...x, about: redactText(x.about) }))
  c.handoffs = (c.handoffs || []).map((x) => ({ ...x, from: '[person]', to: '[person]' }))
  c.meetings = (c.meetings || []).map((m) => ({ ...m, with: m.with ? '[person]' : null }))
  if (c.touch && c.touch.next && c.touch.next.byRole && !/^[a-z_0-9]+$/.test(c.touch.next.byRole)) c.touch.next.byRole = '[person]'
  return c
}
