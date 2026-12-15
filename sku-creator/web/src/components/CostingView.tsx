// Indicative cost and price for the configured unit, from what it uses: the
// cut list's boards, faces and edge band, and the hardware its drilling calls
// for, at market rates with their sources. "Use as price" sets the SKU's rate
// (or MRP), cited to the rate card, for someone to confirm. Under it, the SKU's own price against the margin it must
// hold across the discounts SpaceCraft gives, on what it costs made, delivered and fitted.

import { computePrice, costSku, cutList, cutListContext, drilling, formatINR, MARKET_RATES, priceCheck, priceWindow, type GeometryIR, type HardwareLine, type MaterialSlot, type Rate, type RateCard, type Tier } from '@sku/core';
import { useMemo, useState } from 'react';
import { api, type Bundle } from '../lib/api';
import { useMeta } from '../lib/meta';
import { useRateCard } from '../lib/rates';

function rateAt(card: RateCard, key: string): Rate | undefined {
  const [group, a, b] = key.split('.');
  const c = card as unknown as Record<string, unknown>;
  if (group === 'boards') return card.boards[a]?.[Number(b)];
  if (group === 'liner') return card.liner;
  const g = c[group] as Record<string, Rate> | undefined;
  return g?.[a];
}

export function CostingView({ ir, slots, picks, hardware, bundle, editable, onBundle, notify }: {
  ir: GeometryIR; slots: MaterialSlot[]; picks: Record<string, string>; hardware: HardwareLine[];
  bundle?: Bundle; editable?: boolean; onBundle?: (b: Bundle) => void; notify?: (m: string, k?: 'error' | 'info') => void;
}) {
  const meta = useMeta();
  const RATES = useRateCard();
  const [tier, setTier] = useState<Tier>('typical');
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const c = useMemo(() => {
    const cl = cutList(ir, cutListContext(meta, slots, picks, hardware));
    return costSku(ir, cl, drilling(ir), RATES, { tier, mount: bundle?.version.mount });
  }, [ir, slots, picks, hardware, meta, tier, RATES, bundle?.version.mount]);

  const groups = [...new Set(c.lines.map((l) => l.group))];
  const perLength = bundle?.version.pricing_model === 'per_length';
  // the SKU's own price at this configuration, against the policy
  const policy = RATES.pricing.policy;
  const own = bundle ? computePrice(bundle.version.pricing_model, bundle.version.pricing ?? {}, ir.metrics).total : 0;
  const pc = policy && own > 0 ? priceCheck(own, c.full, policy, RATES.gst_pct) : null;
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const apply = async () => {
    if (!bundle) return;
    setBusy(true);
    try {
      await api.applyCosting(bundle.version.id, tier);
      onBundle?.(await api.bundle(bundle.sku.id, bundle.version.id));
      notify?.(perLength ? `Rate set to ${formatINR(c.per_rft ?? 0)}/rft. Confirm it in Pricing.` : `MRP set to ${formatINR(c.mrp)}. Confirm it in Pricing.`);
    } catch (e) { notify?.((e as Error).message, 'error'); }
    finally { setBusy(false); }
  };

  return (
    <div>
      <div className="cut-summary">
        <span className="metric">Material {formatINR(c.material)}</span>
        <span className="metric">Fabrication {formatINR(c.fabrication)}</span>
        <span className="metric">Delivery and fitting {formatINR(c.deliver)}</span>
        <span className="metric">x {c.multiplier}</span>
        <span className="metric"><b>MRP {formatINR(c.mrp)}</b></span>
        {c.per_rft != null && <span className="metric">{formatINR(c.per_rft)}/rft</span>}
        {c.check && <span className={`metric ${c.check.ok ? 'good' : 'warn'}`} title={c.check.label}>{c.check.ok ? 'In market range' : 'Outside market range'}</span>}
        <span className="spacer" />
        <div className="seg" role="group" aria-label="Rate tier">
          {(['low', 'typical', 'high'] as Tier[]).map((t) => <button key={t} className={`chip ${tier === t ? 'on' : ''}`} onClick={() => setTier(t)}>{t === 'low' ? 'Economy' : t === 'typical' ? 'Typical' : 'Premium'}</button>)}
        </div>
        {editable && bundle && <button className="btn small solid" disabled={busy} onClick={apply}>{busy ? 'Saving...' : perLength ? 'Use as rate per rft' : 'Use as MRP'}</button>}
      </div>
      {c.check && <p className="small muted" style={{ margin: '0 0 8px' }}>{c.check.label}: {c.check.detail}.</p>}
      <table className="tbl cut-table">
        <thead><tr><th>Item</th><th>Qty</th><th>Rate (ex GST)</th><th>Amount</th></tr></thead>
        <tbody>
          {groups.map((g) => [
            <tr key={`h-${g}`} className="board-row"><td colSpan={4}>{g} · {formatINR(c.lines.filter((l) => l.group === g).reduce((a, l) => a + l.amount, 0))}</td></tr>,
            ...c.lines.filter((l) => l.group === g).map((l, i) => {
              const r = rateAt(RATES, l.rate_key);
              const k = `${g}-${i}`;
              return [
                <tr key={k} className="cost-line" onClick={() => setOpen(open === k ? null : k)}>
                  <td>{l.item}</td><td>{l.qty} {l.unit}</td><td>{formatINR(l.rate)}/{l.unit}</td><td>{formatINR(l.amount)}</td>
                </tr>,
                open === k && r ? (
                  <tr key={`${k}-s`} className="cost-src"><td colSpan={4}>
                    <span className="small">{RATES.id === MARKET_RATES.id ? 'Market' : 'Rate card'} {formatINR(r.low)} to {formatINR(r.high)} a {r.unit}{r.assumed ? ' (assumed)' : ''}{r.gst_included ? ' (incl GST, shown net)' : ''}.{r.note ? ` ${r.note}.` : ''} Sources: </span>
                    {r.sources.map((s, j) => <a key={s} className="small" href={s} target="_blank" rel="noreferrer">[{j + 1}] </a>)}
                  </td></tr>
                ) : null,
              ];
            }),
          ])}
          <tr className="board-row"><td colSpan={3}>Cost to make (material + fabrication)</td><td>{formatINR(c.cost)}</td></tr>
          <tr><td colSpan={3}>Delivery and installation, {c.kind === 'piece' ? 'as a piece fitted with its run' : 'as a cabinet'}</td><td>{formatINR(c.deliver)}</td></tr>
          <tr className="board-row"><td colSpan={3}>Full cost, made, delivered and fitted</td><td>{formatINR(c.full)}</td></tr>
          <tr><td colSpan={3}>Price before GST (x {c.multiplier})</td><td>{formatINR(c.price_ex_gst)}</td></tr>
          <tr><td colSpan={3}>GST {RATES.gst_pct}%</td><td>{formatINR(c.gst)}</td></tr>
          <tr className="board-row"><td colSpan={3}>Indicative MRP</td><td>{formatINR(c.mrp)}</td></tr>
        </tbody>
      </table>
      {policy && (
        <div className={`readonly-note ${pc && pc.status === 'under' ? 'review' : ''}`} style={{ margin: '10px 0 0' }}>
          <b>Margin on its price</b>
          {pc ? (
            <p className="small" style={{ margin: '4px 0 0' }}>
              At {formatINR(own)}, on a full cost of {formatINR(c.full)}: <b>{pc.at_min ?? '·'}%</b> at {pct(policy.discount.min)} off,{' '}
              <b>{pc.at_mid ?? '·'}%</b> at {pct((policy.discount.min + policy.discount.max) / 2)} off, <b>{pc.at_max ?? '·'}%</b> at {pct(policy.discount.max)} off.{' '}
              <b className={pc.status === 'in' ? 'good' : 'warn'}>{pc.status === 'in' ? 'Inside its window.' : pc.status === 'under' ? 'Under its window:' : 'Over its window:'}</b>{' '}
              {pc.status === 'under' ? `it earns less than ${pct(policy.margin.floor)} at the deepest discount.` : pc.status === 'over' ? `it earns more than ${pct(policy.margin.ceiling)} even at the deepest discount.` : ''}
            </p>
          ) : (
            <p className="small" style={{ margin: '4px 0 0' }}>No price yet. {formatINR(c.hold_mrp ?? 0)} would hold {pct(policy.margin.floor)} at {pct(policy.discount.max)} off, about {pct(policy.margin.target)} at a third off and {pct(policy.margin.ceiling)} at {pct(policy.discount.min)} off.</p>
          )}
          <div className="price-window">
            <span>Its window at {pct(policy.discount.max)} off</span>
            <b>{formatINR(pc?.window.low ?? c.hold_mrp ?? 0)}</b><span className="muted">{pct(policy.margin.floor)}</span>
            <b>{formatINR(pc?.window.target ?? priceWindow(c.full, policy, RATES.gst_pct).target)}</b><span className="muted">{pct(policy.margin.target)} target</span>
            <b>{formatINR(pc?.window.high ?? priceWindow(c.full, policy, RATES.gst_pct).high)}</b><span className="muted">{pct(policy.margin.ceiling)}</span>
          </div>
          <p className="small muted" style={{ margin: '4px 0 0' }}>The permissible range is the margin at the deepest discount in the band SpaceCraft gives ({pct(policy.discount.min)} to {pct(policy.discount.max)}): {pct(policy.margin.floor)} to {pct(policy.margin.ceiling)}, ideally {pct(policy.margin.target)}. Margin is on the price after the discount, before GST, on the full cost made, delivered and fitted.</p>
        </div>
      )}
      {c.gaps.length > 0 && (
        <div className="readonly-note review" style={{ margin: '10px 0 0' }}>
          <b>Not priced</b>
          <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{c.gaps.map((g, i) => <li key={i} className="small">{g}</li>)}</ul>
        </div>
      )}
      <ul className="cut-notes">
        {c.assumptions.map((a, i) => <li key={i}>{a}</li>)}
        <li>{RATES.title}, {RATES.effective_from ? `in effect from ${RATES.effective_from}` : `compiled ${RATES.compiled}`}{RATES.id === MARKET_RATES.id ? ': market rates from dealer lists, marketplaces and company cost guides, not HomeLane procurement prices' : ''}. Each rate is in the unit the units-of-cost contract sets. Click a line for its sources.</li>
      </ul>
    </div>
  );
}
