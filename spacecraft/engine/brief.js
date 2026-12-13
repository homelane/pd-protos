/* ===================== engine/brief.js =====================
   The brief in the one format the apps hand each other (AICore's aicore.brief.v1, AICore/contracts), and SpaceCraft's
   own customer (data/personas.js shape: signals, persona, salesCall…). PD's consolidation, 16 Oct 2026.
     toRecord(customer, { code, by, at, isWhite })   SpaceCraft's customer → a brief record (white style picks left out)
     fromRecord(record)                              a brief record → SpaceCraft's customer: what deriveParams, the
                                                     kitchen styles and the decor read; what the brief doesn't say is left out
   Plain data in, plain data out. Works in the browser (window.SCBrief) and in Node (require). */
(function (root, make) {
  const api = make()
  if (typeof module === 'object' && module.exports) module.exports = api
  else root.SCBrief = api
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const list = (a) => (Array.isArray(a) ? a.filter((x) => x !== null && x !== undefined && x !== '').map(String) : a ? [String(a)] : [])
  const some = (a) => (a && a.length ? a : undefined)

  /** { kitchen: 'ks_x', wardrobe: { '*': 'ws_y', 'Bedroom 3': 'ws_z' } } → every place as a map of room → style id */
  function stylesOut(styles, isWhite) {
    if (!styles || typeof styles !== 'object') return null
    const out = {}
    for (const [place, v] of Object.entries(styles)) {
      const m = typeof v === 'string' ? { '*': v } : v && typeof v === 'object' ? v : null
      if (!m) continue
      const keep = Object.fromEntries(Object.entries(m).filter(([, id]) => id && !(isWhite && isWhite(id))))
      if (Object.keys(keep).length) out[place] = keep
    }
    return Object.keys(out).length ? out : null
  }

  function toRecord(c, opt) {
    c = c || {}; opt = opt || {}
    const s = c.signals || {}, sc = c.salesCall || {}, ro = c.roster || {}
    const code = opt.code || c.rosterId || ro.id || c.id || c.name || 'customer'
    const at = opt.at || null
    return {
      schema: 'aicore.brief.v1', id: 'brief:' + String(code).toLowerCase(),
      customer: { code: String(code), kind: /^Ben-T-/i.test(String(code)) ? 'test' : 'customer' },
      home_id: null,
      budget: { inr: Number(s.budgetPeak) > 0 ? Math.round(Number(s.budgetPeak)) : null, said: sc.budget || null },
      household: sc.occupants || null,
      dates: { move_in: typeof ro.moveIn === 'string' ? ro.moveIn.slice(0, 10) : null, keys: null },
      situation: null,
      look: { words: list(s.stylePrefs), styles: stylesOut(s.styles, opt.isWhite), finish: s.finish && !/^(white|ivory|acrylic)$/i.test(s.finish) ? s.finish : null,
        counter: s.counter || null, liked: list(s.liked), disliked: list(s.disliked), avoid: list(s.avoid) },
      needs: { must_haves: list(s.mustHaves), wants: list(s.wants), appliances: list(s.appliances), internals: list(s.internals) },   // appliances, internals: 17 Oct 2026
      grade: s.grade || null,
      decor: s.decor || null,
      decor_recommend: s.decorRecommend || null,
      persona_mix: c.persona && typeof c.persona === 'object' ? c.persona : null,
      sections: c.brief && typeof c.brief === 'object' ? c.brief : null,
      scope: null,
      provenance: { by: opt.by || 'designer', system: opt.system || 'spacecraft' },
      captures: [{ id: 'capture:' + String(code).toLowerCase() + (at ? ':' + at : ''), by: opt.by || 'designer', at, system: opt.system || 'spacecraft' }],
      updated_at: at,
    }
  }

  function fromRecord(b) {
    b = b || {}
    const look = b.look || {}, needs = b.needs || {}, styles = {}
    for (const [place, m] of Object.entries(look.styles || {})) {   // { kitchen: { '*': id } } → { kitchen: id }; per-room picks stay a map
      const keys = Object.keys(m || {}); if (!keys.length) continue
      styles[place] = keys.length === 1 && keys[0] === '*' ? m['*'] : m }
    const signals = { budgetPeak: (b.budget && b.budget.inr) || 0, grade: b.grade || undefined, finish: look.finish || undefined, counter: look.counter || undefined,
      stylePrefs: some(look.words), avoid: some(look.avoid), liked: some(look.liked), disliked: some(look.disliked), mustHaves: some(needs.must_haves), wants: some(needs.wants), appliances: some(list(needs.appliances)), internals: some(list(needs.internals)),
      styles: Object.keys(styles).length ? styles : undefined, decor: b.decor || undefined, decorRecommend: b.decor_recommend || undefined }
    Object.keys(signals).forEach((k) => signals[k] === undefined && delete signals[k])
    const code = (b.customer && b.customer.code) || b.id || 'brief'
    const c = { id: code, name: code, persona: b.persona_mix || null, signals }
    if (b.sections) c.brief = b.sections
    if (b.budget && b.budget.said || b.household) c.salesCall = { budget: (b.budget && b.budget.said) || undefined, occupants: b.household || undefined }
    return c
  }

  return { toRecord, fromRecord, SCHEMA: 'aicore.brief.v1' }
})
