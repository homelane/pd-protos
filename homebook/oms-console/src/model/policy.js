// Policy: how hard each reason gate is. Soft everywhere to start: a date may
// move without a reason and the system asks the same day. A gate flips to hard
// once its reasons are trustworthy; the flip is logged so the policy has a history.
const KEY = 'oms.policy.v1'
const DEFAULT = { gates: { design: 'soft', production: 'soft', installation: 'soft' }, log: [] }
export function loadPolicy() {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || 'null')
    return p && p.gates ? p : { ...DEFAULT, gates: { ...DEFAULT.gates } }
  } catch (e) {
    return { ...DEFAULT, gates: { ...DEFAULT.gates } }
  }
}
export function gateMode(phase) {
  return loadPolicy().gates[phase] || 'soft'
}
export function setGateMode(phase, mode, actor) {
  const p = loadPolicy()
  p.gates[phase] = mode
  p.log.unshift({ at: new Date().toISOString(), phase, mode, by: actor || 'leadership' })
  try {
    localStorage.setItem(KEY, JSON.stringify(p))
  } catch (e) {}
  return p
}
// Readiness of a gate's reasons for a hard mandate, from the scoped book.
export function gateReadiness(states, phase) {
  const rows = states.flatMap((s) => s.delayLedger.rows.filter((r) => r.phase === phase))
  const explained = rows.filter((r) => r.reason),
    within = rows.filter((r) => r.reason && r.reason.withinDay),
    other = rows.filter((r) => r.reason && r.reason.id === 'process.other'),
    overridden = rows.filter((r) => r.reason && r.reason.overrode)
  return {
    slips: rows.length,
    explainedPct: rows.length ? Math.round((explained.length / rows.length) * 100) : null,
    withinDayPct: explained.length ? Math.round((within.length / explained.length) * 100) : null,
    otherPct: explained.length ? Math.round((other.length / explained.length) * 100) : null,
    overridePct: explained.length ? Math.round((overridden.length / explained.length) * 100) : null,
  }
}
