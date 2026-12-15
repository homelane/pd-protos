/* Plan drawings: a whole home's rooms with its units (SpaceCraft's canvas). */
window.Plan = (() => {
  const esc = SC.esc
  function home(plan, { width = 520, palette = null } = {}) {
    const xs = plan.rooms.flatMap((r) => [r.x, r.x + r.w]), ys = plan.rooms.flatMap((r) => [r.y, r.y + r.h])
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
    const pad = 10, k = (width - pad * 2) / (x1 - x0), H = (y1 - y0) * k + pad * 2
    const X = (v) => pad + (v - x0) * k, Y = (v) => pad + (v - y0) * k
    const col = (palette && palette.base) || 'var(--accent)'
    return `<svg class="plan" viewBox="0 0 ${width} ${H}" role="img" aria-label="The home with its furniture">
      ${plan.rooms.map((r) => `<rect class="room" x="${X(r.x)}" y="${Y(r.y)}" width="${r.w * k}" height="${r.h * k}"/>${r.w * k > 60 ? `<text x="${X(r.x) + 5}" y="${Y(r.y) + 13}">${esc(r.label)}</text>` : ''}`).join('')}
      ${plan.units.map((u) => `<rect x="${X(u.x)}" y="${Y(u.y)}" width="${Math.max(1, u.w * k)}" height="${Math.max(1, u.h * k)}" fill="${col}" fill-opacity=".55" stroke="${col}" stroke-width=".8"><title>${esc(u.label)} · ${SC.inr(u.price)}</title></rect>`).join('')}
    </svg>`
  }
  return { home }
})()
