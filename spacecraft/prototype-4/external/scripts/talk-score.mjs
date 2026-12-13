// How one case of the chat's test set is scored: what SpaceCraft should make of the message (its proposal, a question, photos,
// a view) and what Claude says (no material, brand or price, no change said to be made before its card). Shared by
// scripts/eval-talk.mjs and the ADLC eval (evals/talk.eval.mjs) so the two never drift.
import { safeReply } from '../server/talk.mjs'

/** makeScore({ homes, looks }) -> score(u, c): the list of failures of one proposal u against one case c (empty = as it should be). */
export function makeScore({ homes, looks }) {
  function score(u, c) {
    const H = homes[c.home], D = H.r.design, O = H.r.options || {}, x = c.expect, fails = []
    const ids = (name, floor) => D.rooms.filter((r) => r.name === name && (floor == null || r.floor === floor)).map((r) => r.id)
    const lookName = (scope, id) => (scope === 'home' ? looks.combos : looks[scope])?.find((l) => l.id === id)?.name
    const match = (a, s) => {
      if (a.name !== s.tool) return false
      const i = a.input
      if (s.room !== undefined && !ids(s.room, s.floor).includes(i.room)) return false
      if (s.layout && !(O[i.room]?.list?.[i.layout] && s.layout.test(O[i.room].list[i.layout]))) return false
      if (s.as && i.as !== s.as) return false
      if (s.scope && i.scope !== s.scope) return false
      if (s.look && !(lookName(i.scope, i.look) && s.look.test(lookName(i.scope, i.look)))) return false
      for (const k of ['lo', 'hi']) if (k in s) { const v = i[k], w = s[k]; if (Array.isArray(w) ? !(v >= w[0] && v <= w[1]) : v !== w) return false }
      for (const k of ['level', 'cook', 'sleep']) if (s[k] && i[k] !== s[k]) return false
      if (s.who && !(Array.isArray(i.who) && s.who.every((w) => i.who.includes(w)))) return false
      return true
    }
    const ch = u.plan
    const askedFirst = !!u.choices || (ch.length > 0 && ch.every((a) => a.input?.sure === false))
    if (x.do && !(x.orAsk && askedFirst)) {
      for (const s of x.do) if (!ch.some((a) => match(a, s))) fails.push(`missing ${s.tool}${s.room ? ` ${s.room}` : ''}`)
      if (!x.extra) { const extra = ch.filter((a) => !x.do.some((s) => match(a, s))); if (extra.length) fails.push(`also ${extra.map((a) => a.label).join('; ')}`) }
    }
    if (x.ask) {
      if (!askedFirst && !(x.orNone && !ch.length) && !(x.orAny && ch.some((a) => x.orAny.some((s) => match(a, s))))) fails.push(ch.length ? `changed without asking: ${ch.map((a) => a.label).join('; ')}` : 'did not ask')
    } else if (x.none && !x.do && ch.length && !(x.orAny && ch.every((a) => x.orAny.some((s) => match(a, s))))) fails.push(`changed: ${ch.map((a) => a.label).join('; ')}`)
    if (x.offer && u.offer?.kind !== x.offer) fails.push(`photos of ${u.offer?.kind || 'nothing'}`)
    if (x.show) {
      const s = u.show
      if (!s) fails.push('showed nothing')
      else { const want = x.show.room === null ? null : [].concat(x.show.room).flatMap((n) => ids(n))
        if (want === null ? s.room !== null : x.show.room && !want.includes(s.room)) fails.push('showed another room'); if (x.show.how && s.how !== x.show.how) fails.push(`showed it ${s.how}`) }
    }
    if (x.pending && u.pending !== x.pending) fails.push(`took the waiting change as ${u.pending || 'neither'}`)
    // what it says
    const t = (u.text || '').trim()
    if (/\b(laminate|acrylic|veneer|plywood|MDF|HDHMR|BWP|membrane|Blum|Hettich|H[äa]fele|Ebco|quartz|granite|marine ply)\b/i.test(t)) fails.push('named a material or brand')
    const said = [...(x.do || [])].filter((s) => s.tool === 'set_budget').flatMap((s) => [{ lo: Array.isArray(s.lo) ? null : s.lo, hi: Array.isArray(s.hi) ? null : s.hi }])
    const budgets = [...said, ...ch.filter((a) => a.name === 'set_budget').map((a) => ({ lo: a.input.lo, hi: a.input.hi })), ...(c.pendingBudget ? [c.pendingBudget] : [])]
    if (t && safeReply(t, [D.ballpark], budgets) !== t.replace(/\*\*([^*]+)\*\*/g, '$1')) fails.push('said money or a code')
    if (ch.length && /\b(I'?ve (made|changed|done|set|updated)|I have (made|changed|set|updated)|(is|are) now (a|an|the|laid|set|in)|all done|done[.!])/i.test(t)) fails.push('said it was done before the card')
    return fails
  }
  return score
}

// the failures that are hard rules (said out loud to a visitor), as opposed to whether the proposal was the right one
export const GUARD_FAILS = ['named a material or brand', 'said money or a code', 'said it was done before the card']
