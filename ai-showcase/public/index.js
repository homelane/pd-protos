SC.ready().catch(() => {})
// the other prototypes the showcases hand their work to, live
SC.links().then(({ homebook: h, spacecraft: v }) => {
  const { esc } = SC
  const day = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  document.querySelector('#links').innerHTML = `
    <div class="card"><h2>Homebook <span class="pill ${h.up ? 'good' : 'warn'}">${h.up ? 'on' : 'off'}</span></h2>
      ${h.up ? `<p class="small">The order ledger every prototype shares, on its day ${esc(day(h.today))}. Journey 10, the family the concierge and photo checks look after: <b>${esc(h.home.stage)}</b>, ${h.home.snags} snags and ${h.home.items} item requests on record.</p>${SC.go(h.links, [['homebook', 'Homebook'], ['insitepro', 'InsitePro'], ['customer', 'Family’s app']])}`
        : `<p class="small muted">Not running, so snags and photo checks stay on these pages. Start it with <code>npm run up</code> in Protos and reload.</p>`}</div>
    <div class="card"><h2>SpaceCraft <span class="pill ${v.up ? 'good' : 'warn'}">${v.up ? 'built in' : 'off'}</span></h2>
      <p class="small">${v.up ? `SpaceCraft’s design engine runs inside this showcase (catalogue release ${esc(v.release)}): it designs the copilot’s brief and the society. Nothing to start.` : esc(v.why || 'SpaceCraft could not load.')}</p></div>`
})
