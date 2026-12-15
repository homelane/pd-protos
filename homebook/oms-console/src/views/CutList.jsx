import { useState } from 'react'
import { bomFor, optimisedFor, hardwareLabel, SHEET } from '../data/bom.js'
import { RATE_CARD } from '../data/rates.js'
import { inr } from '../lib/format.js'

// The cut list and the margin for one home: panels nested onto sheets for the factory, and what the home costs us
// unit by unit (each unit's own cost, made, delivered and fitted) against what the quote sells it for, held to the
// band (PD, 13 Oct 2026; values not in this public copy).
const signed = (n) => (n < 0 ? `−${inr(-n)}` : inr(n))
// against the band: under the floor amber (red when it loses money), inside it green
const bandCls = (p, band) => (p == null ? 'muted' : p < 0 ? 't-breach' : p < band.floor * 100 ? 't-risk' : p <= band.ceiling * 100 ? 't-ok' : '')
const pc = (x) => `${Math.round(x * 100)}%`

// the cut for this home (data/optimise.js): its boards by shade, the stock sizes and nesting that suit its own panels,
// against the generic plan, and what that is worth
function OptimisedCard({ s }) {
  const o = optimisedFor(s)
  if (!o || !o.groups.length) return null
  return (
    <section className="card pad">
      <div className="eyebrow" style={{ marginBottom: 8 }}>
        Cut for this home · optimised on its own panels, on 8 × 6 sheets
      </div>
      <div className="cust-grid">
        <div>
          <div className="eyebrow">Generic plan</div>
          <b className="num" style={{ fontSize: 22 }}>
            {o.genericSheets} sheets
          </b>
          <div className="small muted">{inr(o.genericCost)} · a plain nest on the same 8 × 6 sheets, a sheet per shade</div>
        </div>
        <div>
          <div className="eyebrow">Optimised for this home</div>
          <b className="num" style={{ fontSize: 22 }}>
            {o.sheets} sheets
          </b>
          <div className="small muted">
            {inr(o.cost)} · the best of {o.groups.length > 1 ? 'several methods' : 'the methods tried'} per board and shade
          </div>
        </div>
        <div>
          <div className="eyebrow">Saved</div>
          <b className={`num ${o.saved > 0 ? 't-ok' : ''}`} style={{ fontSize: 22 }}>
            {inr(o.saved)}
          </b>
          <div className="small muted">{o.genericSheets - o.sheets} sheets fewer</div>
        </div>
        <div>
          <div className="eyebrow">Gross margin</div>
          <b className="num" style={{ fontSize: 22 }}>
            {o.marginPctBefore}% → {o.marginPct}%
          </b>
          <div className="small muted">the whole home, with what this cut saves</div>
        </div>
      </div>
      <div style={{ marginTop: 10, overflowX: 'auto' }}>
        <table className="dist">
          <thead>
            <tr>
              <th>Board</th>
              <th>Shade</th>
              <th className="r">Pieces</th>
              <th className="r">Generic</th>
              <th className="r">Optimised</th>
              <th>Stock</th>
              <th className="r">Board used</th>
            </tr>
          </thead>
          <tbody>
            {o.groups.map((g) => (
              <tr key={g.mat + g.shade}>
                <td>{g.label}</td>
                <td>
                  {g.shade}
                  {g.grain ? ' · grain kept' : ''}
                </td>
                <td className="r num">{g.pieces}</td>
                <td className="r num">{g.generic.sheets}</td>
                <td className="r num">{g.sheets}</td>
                <td className="small">{g.stock.map((x) => `${x.n} × ${x.size}`).join(' + ')}</td>
                <td className="r num">{g.yieldPct}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {o.advice && o.advice.length ? (
        <ul className="small" style={{ margin: '8px 0 0', paddingLeft: 18 }}>
          {o.advice.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      ) : null}
      <p className="small muted" style={{ marginTop: 8 }}>
        Shades cannot share a sheet and wood-grain fronts keep their grain along their length. Pieces longer than a sheet are cut in two and
        joined. Roster's count above lets shades share sheets ({o.rosterCount.sheets} sheets); the cutting plan for every sheet is filed
        with the BOM at ready to produce.
      </p>
    </section>
  )
}

export function CutList({ s }) {
  const [showCut, setShowCut] = useState(false)
  const b = bomFor(s)
  if (!b) return <span className="none">No design with sizes yet, so there is nothing to cut.</span>
  const R = RATE_CARD
  const M = b.margin
  const B = b.band
  const H = b.headroom
  const rows = [
    ['Board', b.cost.board, `each unit's cut list, 15% for nesting · the nest above cuts ${b.sheets} sheets`],
    ['Laminate and finish', b.cost.finish, 'outer face of the fronts, liner inside'],
    ['Edge band', b.cost.edge, `${b.edgeBand.frontMetres} m on fronts, ${b.edgeBand.carcassMetres} m on carcass`],
    ['Hardware', b.cost.hardware, 'hinges, channels, handles, fittings, as each unit calls for'],
    b.cost.profile ? ['Profiles', b.cost.profile, 'handleless channels and aluminium frames'] : null,
    b.cost.glass ? ['Glass', b.cost.glass, 'glass and mirror by area'] : null,
    ['Factory fabrication', b.cost.fabrication, 'cutting, edge banding, boring'],
    ['Packing', b.cost.packing, `${inr(R.packingPerModule)} a cabinet, ${inr(R.piece.packing)} a piece`],
    ['Transport', b.cost.transport, 'two legs, by packed volume'],
    ['Installation', b.cost.install, `${inr(R.installPerModule)} a cabinet, ${inr(R.piece.install)} a piece`],
    ['Site consumables', b.cost.consumables, `${inr(R.consumablesPerModule)} a cabinet, ${inr(R.piece.consumables)} a piece`],
  ].filter(Boolean)
  const from = Object.entries(b.costFrom)
    .map(([k, n]) => `${n} ${k === "Roster's estimate" ? "by Roster's estimate" : k === 'its price' ? 'read off their price' : k === 'a top by its area' ? 'tops by their area' : `from ${k}`}`)
    .join(', ')
  const thin = [...b.perModule].filter((m) => m.pct != null).sort((a, c) => a.pct - c.pct)
  const parts = Object.values(
    b.cutList.reduce((acc, p) => {
      const k = `${p.unit}|${p.part}|${p.L}|${p.W}|${p.mat}`
      acc[k] = acc[k] || { ...p, n: 0 }
      acc[k].n += p.n
      return acc
    }, {})
  )
  return (
    <div className="tabpanel">
      <section className="card pad">
        <div className="eyebrow" style={{ marginBottom: 8 }}>
          Cut list and margin · {b.source === 'design' ? `SpaceCraft design v${b.designVersion}` : 'the bill, at typical sizes'}
          {b.quoteVersion ? `, quote v${b.quoteVersion}` : ''} · sheet and hardware rates are assumed until finance sets them
        </div>
        <div className="cust-grid">
          <div>
            <div className="eyebrow">Boards</div>
            <b className="num" style={{ fontSize: 22 }}>
              {b.sheets} sheets
            </b>
            <div className="small muted">
              {b.panels} panels from {b.modules} modules · {b.yieldPct}% of the board used
            </div>
          </div>
          <div>
            <div className="eyebrow">Our cost</div>
            <b className="num" style={{ fontSize: 22 }}>
              {inr(b.cost.total)}
            </b>
            <div className="small muted">
              woodwork {inr(b.cost.modular)} ({inr(b.cost.make)} to make, {inr(b.cost.deliver)} to deliver and fit) · services, appliances and
              design {inr(b.cost.total - b.cost.modular)}
            </div>
          </div>
          <div>
            <div className="eyebrow">Sells for</div>
            <b className="num" style={{ fontSize: 22 }}>
              {inr(b.revenue.total)}
            </b>
            <div className="small muted">
              ex GST{b.priced ? `, quote v${b.quoteVersion} by category` : ', the order value'}
              {b.headroom.discountGiven != null ? ` · ${b.headroom.discountGiven}% off the modules already` : ''}
            </div>
          </div>
          <div>
            <div className="eyebrow">Gross margin, woodwork</div>
            <b className={`num ${bandCls(M.modular.pct, B)}`} style={{ fontSize: 22 }}>
              {M.modular.pct}%
            </b>
            <div className="small muted">
              we hold {pc(B.floor)} to {pc(B.ceiling)}, {pc(B.target)} ideal · the whole home {M.project.pct}%, {signed(M.project.margin)}
              {M.services.revenue ? ` · services ${M.services.pct}%` : ''}
            </div>
          </div>
        </div>
        <div className="small" style={{ marginTop: 12 }}>
          {H.rupees >= 0 ? (
            <>
              The woodwork can take <b>{inr(H.rupees)}</b> more off and still earn <b>{pc(B.floor)}</b>, about <b>{H.pctOfModules}%</b> of what the
              modules sell for.
              {H.deepestDiscount != null ? (
                <>
                  {' '}
                  The deepest modular discount that holds {pc(B.floor)} is <b>{H.deepestDiscount}%</b>; {pc(B.target)} sits at {H.targetDiscount}% (it
                  got {H.discountGiven}%).
                </>
              ) : null}
            </>
          ) : (
            <span className="t-breach">
              The woodwork is {inr(-H.rupees)} under {pc(B.floor)} at {H.discountGiven}% off.{' '}
              {H.deepestDiscount == null
                ? `It needs ${inr(H.floorPrice)} ex GST to earn ${pc(B.floor)}.`
                : H.deepestDiscount > 0
                  ? `At these list prices the deepest modular discount that holds ${pc(B.floor)} is ${H.deepestDiscount}%${H.targetDiscount > 0 ? `, and ${pc(B.target)} needs ${H.targetDiscount}%` : ''}.`
                  : `No discount holds ${pc(B.floor)} at these list prices: its units are listed under what they cost to make, deliver and fit. The units below show which, and the list price that would hold the band.`}
            </span>
          )}
        </div>
      </section>
      <OptimisedCard s={s} />

      <div className="why__grid">
        <section className="card pad">
          <div className="eyebrow" style={{ marginBottom: 8 }}>
            Sheets, material by material
          </div>
          <table className="dist">
            <thead>
              <tr>
                <th>Material</th>
                <th className="r">Sheets</th>
                <th className="r">Used</th>
                <th className="r">A sheet</th>
                <th className="r">Cost</th>
              </tr>
            </thead>
            <tbody>
              {[...b.boards, ...b.laminate].map((x) => (
                <tr key={x.key}>
                  <td>{x.label}</td>
                  <td className="r num">{x.sheets}</td>
                  <td className={`r num ${x.yieldPct < 70 ? 't-risk' : ''}`}>{x.yieldPct}%</td>
                  <td className="r num">{inr(x.sheetPrice)}</td>
                  <td className="r num">{inr(x.cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="small muted" style={{ marginTop: 8 }}>
            Nested {SHEET.L} × {SHEET.W} with a 4 mm kerf and 10 mm trim. Parts deeper than 600 mm leave one strip across a sheet, which is
            most of the waste.
          </div>
        </section>
        <section className="card pad">
          <div className="eyebrow" style={{ marginBottom: 8 }}>
            Hardware, as stated
          </div>
          <div className="small">
            {Object.entries(b.hardwareItems)
              .filter(([, n]) => n > 0)
              .sort((a, c) => c[1] - a[1])
              .map(([k, n]) => (
                <div key={k} className="doc">
                  <span>{hardwareLabel(k)}</span>
                  <b className="num">{Number.isInteger(n) ? n : n.toFixed(1)}</b>
                </div>
              ))}
          </div>
        </section>
      </div>

      <section className="card pad">
        <div className="eyebrow" style={{ marginBottom: 8 }}>
          What it costs us, line by line
        </div>
        <div className="small muted" style={{ marginBottom: 8 }}>
          The woodwork is costed unit by unit: {from}. Delivery and fitting are assumed until finance sets them.
        </div>
        <table className="dist">
          <thead>
            <tr>
              <th>Cost</th>
              <th>How it is worked out</th>
              <th className="r">Rupees</th>
              <th className="r">Share</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([k, v, how]) => (
              <tr key={k}>
                <td>{k}</td>
                <td className="small muted">{how}</td>
                <td className="r num">{inr(v)}</td>
                <td className="r num muted">{Math.round((v / b.cost.total) * 100)}%</td>
              </tr>
            ))}
            <tr>
              <td>
                <b>Woodwork</b>
              </td>
              <td className="small muted">sells for {inr(b.revenue.modules)}</td>
              <td className="r num">
                <b>{inr(b.cost.modular)}</b>
              </td>
              <td className={`r num ${bandCls(M.modular.pct, B)}`}>{M.modular.pct}% margin</td>
            </tr>
            {b.revenue.services > 0 && (
              <tr>
                <td>Services</td>
                <td className="small muted">
                  read back from the price until vendor rates are on the ledger · sells for {inr(b.revenue.services)}
                </td>
                <td className="r num">{inr(b.cost.services)}</td>
                <td className="r num muted">{M.services.pct}% margin</td>
              </tr>
            )}
            {b.revenue.appliances > 0 && (
              <tr>
                <td>Appliances</td>
                <td className="small muted">read back from the price · sells for {inr(b.revenue.appliances)}</td>
                <td className="r num">{inr(b.cost.appliances)}</td>
                <td className="r num muted">{M.appliances.pct}% margin</td>
              </tr>
            )}
            <tr>
              <td>Design</td>
              <td className="small muted">
                {R.designHours} hours at ₹{R.designerHour} · the design fee brings {inr(b.revenue.designFee)}
              </td>
              <td className="r num">{inr(b.cost.design)}</td>
              <td className="r num muted" />
            </tr>
          </tbody>
        </table>
      </section>

      <section className="card pad">
        <div className="eyebrow" style={{ marginBottom: 8 }}>
          Unit by unit, thinnest margin first
          {thin.length ? ` · ${thin.filter((m) => m.band === 'under').length} of ${thin.length} under ${pc(B.floor)}` : ''}
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="dist">
            <thead>
              <tr>
                <th>Unit</th>
                <th>Size, mm</th>
                <th className="r">To make</th>
                <th className="r">To deliver and fit</th>
                <th className="r">List</th>
                <th className="r">Sells for</th>
                <th className="r">Margin</th>
                <th className="r">List that holds {pc(B.floor)} to {pc(B.ceiling)}</th>
              </tr>
            </thead>
            <tbody>
              {(thin.length ? thin : b.perModule).map((m) => (
                <tr key={m.id}>
                  <td>
                    <b>{m.label.replace(/,\s*\d+ wide.*$/, '')}</b>{' '}
                    <span className="muted small">
                      {m.room} · {m.sku || m.code || m.id}
                      {m.qty > 1 ? ` · ×${m.qty}` : ''} · {m.kind === 'piece' ? 'a piece' : 'a cabinet'}, cost {m.from === "Roster's estimate" ? "by Roster's estimate" : m.from === 'its price' ? 'read off its price' : m.from === 'a top by its area' ? 'by its area' : `from ${m.from}`}
                    </span>
                  </td>
                  <td className="num small">
                    {m.w} × {m.h} × {m.d}
                  </td>
                  <td className="r num">{inr(m.make)}</td>
                  <td className="r num">{inr(m.deliver)}</td>
                  <td className="r num">{m.list != null ? inr(m.list) : '·'}</td>
                  <td className="r num">{m.revenue != null ? inr(m.revenue) : '·'}</td>
                  <td className={`r num ${bandCls(m.pct, B)}`}>{m.pct != null ? `${m.pct}%` : '·'}</td>
                  <td className={`r num ${m.list != null && m.holdPrice > m.list ? 't-risk' : 'muted'}`}>{inr(m.holdPrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="small muted" style={{ marginTop: 8 }}>
          Sells for is the list less the home's modular discount ({H.discountGiven != null ? `${H.discountGiven}%` : 'none yet'}), before GST. The
          list that holds the band earns {pc(B.floor)} at {pc(R.discountBand.max)} off and {pc(B.ceiling)} at {pc(R.discountBand.min)} off, the
          discounts SpaceCraft gives. A cabinet carries ₹{(R.packingPerModule + R.installPerModule + R.consumablesPerModule).toLocaleString('en-IN')} of
          packing, fitting and consumables, so small cabinets feel it most.
        </div>
      </section>

      <section className="card pad">
        <button type="button" className="linkbtn" onClick={() => setShowCut((x) => !x)}>
          {showCut ? 'Hide the cut list' : `Show the cut list · ${b.panels} panels`}
        </button>
        {showCut && (
          <table className="dist" style={{ marginTop: 8 }}>
            <thead>
              <tr>
                <th>Module</th>
                <th>Part</th>
                <th className="r">Length</th>
                <th className="r">Width</th>
                <th>Board</th>
                <th>Edge</th>
                <th className="r">Pieces</th>
              </tr>
            </thead>
            <tbody>
              {parts.map((p, i) => (
                <tr key={i}>
                  <td className="small">{p.unit}</td>
                  <td>{p.part}</td>
                  <td className="r num">{p.L}</td>
                  <td className="r num">{p.W}</td>
                  <td className="small">{(R.sheets[p.mat] || { label: p.mat === 'glass_alu' ? 'Glass in aluminium' : p.mat }).label}</td>
                  <td className="small muted">
                    {p.edge === 'front' ? 'all four, 2 mm' : p.edge === 'carcass' ? 'front edge, 0.8 mm' : 'none'}
                  </td>
                  <td className="r num">{p.n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}
