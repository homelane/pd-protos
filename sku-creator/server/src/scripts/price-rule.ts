// Bring the catalogue onto the price rule (PD, 21 Oct 2026: "find market rates for all the pieces and build them together
// correctly ... take the input material costs, then put the markup on top of it ... Whatever has no board stated, let's
// please add the board"). Through the API only, as "PD via Claude"; what it changes goes to the Category check.
//
// For each live SKU open to new designs (and one waiting for check), in one version:
//   boards     every slot holding board parts with its board stated, by the board rule (core boards.ts statedBoards)
//   inputs     a piece not made from a cut list states its cost inputs: its own source's rate where it has one (a
//              partition maker's sq ft rate), else the rate card's recipe for what it is (core priceRule.ts)
//   bought     a branded product that is resold (a wallpaper roll at its MRP, the store's room dividers, fluted panels
//              and lacquered glass) says it is bought: its cost is what we pay for it, which procurement gives
//   swaps      a wardrobe's bay swaps at the bay rates now (BAY_RATES)
//   price      a price under the margin floor, or none, goes to the rule's price; one inside the window or over it is
//              kept (over it is listed for the Category team)
//   assumed    with --assume-buying, instead: a bought piece with no buying price takes an assumed one, delivered and
//              fitted (PD, 21 Oct 2026: from the margins applied, on the lower side: core priceRule.ts assumedBuying),
//              as its one cost input; its price is kept
//   npm run price:rule -w server -- [--dry] [--only CODE-PREFIX] [--assume-buying]

import { assumedBuying, BAY_RATES, buildGeometry, computePrice, cutList, cutListContext, defaultInputs, hasCutList, pricingAtRule, pricingFromInputs, statedBoards, toDraft, upsertEv,
  withBoardDefaults, type CostInput, type MaterialSlot, type RulePrice, type VersionFull } from '@sku/core';
import { rateCard } from '../services/rates.js';
import { call } from './lib/api.js';

const args = process.argv.slice(2), DRY = args.includes('--dry'), ASSUME = args.includes('--assume-buying'), ONLY = args[args.indexOf('--only') + 1] && args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const CARD = rateCard();
const BOARD = new Set(['carcass', 'front', 'back', 'shelf', 'drawer']);

interface Row { id: string; code: string; name: string; status: string; category_code: string; current_version_id: string | null; latest_version_id: string; latest_state: string; edited_by: string | null; maker: string | null }
interface Bundle { sku: { id: string; code: string; name: string; category_code: string; kind: string }; version: VersionFull; price_rule: RulePrice | null; validation: { code: string; level: string; message: string }[] }

// a piece whose own source gives what it costs us, ex GST (a maker's rate, not HomeLane's selling rate)
// rates: value removed for the public copy
const OWN: Record<string, CostInput[]> = {
  'WGP-DADO-CLEAR-1200': [{ label: 'Wood and glass partition, supplied and fixed', metric: 'area_sqft', rate: 0, source: 'its source: IndiaMART listing, read 15 Oct 2026' }],
  'WGP-FLUTED-WOOD-1200': [{ label: 'Fluted glass partition, supplied and fixed', metric: 'area_sqft', rate: 0, source: 'its source: IndiaMART listing, read 15 Oct 2026' }],
  'WGP-BLACKALU-WOOD-1200': [{ label: 'Slim-profile toughened glass partition, supplied and fixed', metric: 'area_sqft', rate: 0, source: 'https://www.indiamart.com/svbinterior/partition.html' }],
  'SW-ELEC-WIRE-1-5': [
    { label: 'Concealed wiring, a 5 m run, labour', metric: 'units', rate: 0, source: 'https://www.urbancompany.com/bangalore-electricians-banswadi' },
    { label: 'FR wire 1.5 sq mm, 5 m', metric: 'units', rate: 0, source: 'https://havells.com/home-electricals/flexible-cables/lifeline-fr.html' },
  ],
};

const inr = (x: number) => `₹${Math.round(x).toLocaleString('en-IN')}`;
const statedPrice = (v: VersionFull) => { try { return computePrice(v.pricing_model, v.pricing ?? {}, buildGeometry(v)?.metrics ?? {}).total; } catch { return 0; } };

const [rows, meta, closedList] = await Promise.all([
  call<Row[]>('GET', '/api/skus'), call<{ materials: { code: string; name: string }[]; shades: { code: string; name: string; finish_code: string }[]; finishes: { code: string; name: string }[]; hardware: { code: string; name: string }[] }>('GET', '/api/meta'),
  call<{ code: string }[]>('GET', '/api/control/closed'),
]);
const closed = new Set(closedList.map((c) => c.code));
const finishOf = Object.fromEntries(meta.shades.map((s) => [s.code, s.finish_code]));
const ours = (r: Row) => [r.edited_by, r.maker].some((x) => x === 'PD via Claude');
const tally: Record<string, number> = {};
const changed: string[] = [], over: string[] = [], noCost: string[] = [], skipped: string[] = [], failed: string[] = [];
const bump = (k: string) => { tally[k] = (tally[k] ?? 0) + 1; };

/** what this version needs, worked out before any draft is opened */
function needs(b: Bundle) {
  const v = b.version, out: string[] = [];
  const ir = (() => { try { return buildGeometry(withBoardDefaults(v, finishOf)); } catch { return null; } })();
  const made = !!ir && hasCutList(ir);
  let slots: MaterialSlot[] | null = null;
  if (made) {
    const cl = cutList(ir!, cutListContext(meta, withBoardDefaults(v, finishOf).slots, {}, v.hardware));
    if (cl.panels.some((p) => BOARD.has(p.group) && /not stated/i.test(p.material))) {
      slots = statedBoards(v.slots, { category: b.sku.category_code, name: b.sku.name, generator_key: v.generator_key, finishOf });
      out.push('boards');
    }
  }
  const pricing = (v.pricing ?? {}) as { inputs?: CostInput[]; bought?: boolean; swaps?: { metric: string; rate: number; label: string }[] };
  // a branded product resold (a wallpaper roll at its MRP; the store's own room dividers, E3 fluted panels and branded
  // lacquered glass, at the store's price): bought, not a market recipe
  const bought = (/^surfaces\.wallpaper/.test(b.sku.category_code) || /^(SW-RDP|E3-|LGP-)/.test(b.sku.code)) && !pricing.bought;
  if (bought) out.push('bought');
  let inputs: CostInput[] | null = null;
  if (!made && !pricing.inputs?.length && !bought && !pricing.bought && b.price_rule?.basis === 'inputs') {
    inputs = OWN[b.sku.code] ?? defaultInputs(CARD, { category_code: b.sku.category_code, generator_key: v.generator_key, name: b.sku.name, params: Object.fromEntries(v.parameters.map((p) => [p.key, p.default_value])) }).inputs;
    if (inputs.length) out.push('inputs');
  } else if (OWN[b.sku.code] && JSON.stringify(pricing.inputs) !== JSON.stringify(OWN[b.sku.code])) { inputs = OWN[b.sku.code]; out.push('inputs'); }
  const rate: Record<string, number> = { int_board_sqft_swap: BAY_RATES.board_sqft, int_rails_swap: BAY_RATES.rails, int_drawers_swap: BAY_RATES.drawers };
  const swaps = pricing.swaps?.some((s) => rate[s.metric] && s.rate !== rate[s.metric]) ? pricing.swaps.map((s) => (rate[s.metric] ? { ...s, rate: rate[s.metric] } : s)) : null;
  if (swaps) out.push('swaps');
  const w = b.price_rule?.window, price = statedPrice(v);
  // (a preset's price is the sum of its parts' approved prices: it follows them, it is not set here)
  const under = !!w && b.price_rule?.basis !== 'parts' && (!(price > 0) || price < w.low - 10);
  if (under) out.push('price');
  return { out, slots, inputs, bought, swaps, under };
}

// a bought piece's assumed buying price (its one cost input), its price kept
async function assume(r: Row) {
  let b = await call<Bundle>('GET', `/api/skus/${r.id}?version=${r.latest_version_id}`);
  const rule = b.price_rule;
  if (!rule || rule.basis !== 'bought' || rule.price != null) return;
  const v = b.version, m = (() => { try { return buildGeometry(v)?.metrics ?? {}; } catch { return {}; } })(), price = statedPrice(v);
  const [metric, qty] = v.pricing_model === 'per_area' ? ['area_sqft', m.area_sqft] : v.pricing_model === 'per_length' ? ['length_rft', m.length_rft] : ['units', 1];
  const inp = assumedBuying(CARD, rule.class as never, price, metric, qty);
  if (!inp) { skipped.push(`${r.code} (no price to work a buying price from)`); return; }
  bump(rule.class);
  if (DRY) { changed.push(`${r.code}: ${rule.class}, price ${inr(price)}, assumed buying ${inr(inp.rate * qty)}`); return; }
  try {
    let vid = v.id;
    if (v.state === 'in_review') await call('POST', `/api/versions/${vid}/recall`, { comment: 'Back to draft for its assumed buying price (the price rule): its price is kept' });
    else if (v.state === 'published') { const nb = await call<Bundle>('POST', `/api/skus/${r.id}/new-version`, {}); vid = nb.version.id; }
    b = await call<Bundle>('GET', `/api/skus/${r.id}?version=${vid}`);
    const d = toDraft(b.sku as never, b.version);
    d.body.pricing = { ...(d.body.pricing ?? {}), inputs: [inp] } as never;
    b = await call<Bundle>('PUT', `/api/versions/${vid}`, { sku: d.sku, version: d.body });
    await call('POST', `/api/versions/${vid}/submit`, { comment: `The price rule: an assumed buying price, ${inr(inp.rate * qty)} delivered and fitted, from its price at the ${rule.class} floor; its price kept at ${inr(price)}`.slice(0, 480) });
    changed.push(`${r.code}: ${inr(inp.rate * qty)}`);
  } catch (e) { failed.push(`${r.code}: ${(e as Error).message}`.slice(0, 300)); }
}

let seen = 0;
for (const r of rows) {
  if (r.status !== 'current' || (ONLY && !r.code.startsWith(ONLY))) continue;
  if (ASSUME) {
    if (closed.has(r.code)) { skipped.push(`${r.code} (closed to new designs)`); continue; }
    if (r.latest_version_id !== r.current_version_id && r.latest_state === 'draft' && !ours(r)) { skipped.push(`${r.code} (a draft someone has open)`); continue; }
    await assume(r);
    if (++seen % 200 === 0) console.log(`  ${seen} looked at, ${changed.length} ${DRY ? 'to assume' : 'assumed'}`);
    continue;
  }
  if (closed.has(r.code)) { skipped.push(`${r.code} (closed to new designs)`); continue; }
  const open = r.latest_version_id !== r.current_version_id;
  if (open && r.latest_state === 'draft' && !ours(r)) { skipped.push(`${r.code} (a draft someone has open)`); continue; }
  let b = await call<Bundle>('GET', `/api/skus/${r.id}?version=${r.latest_version_id}`);
  const n = needs(b);
  // a draft of ours an earlier run left (its check failed then) goes for check once nothing more is needed
  if (!n.out.length && b.version.state === 'draft' && ours(r) && !DRY) {
    try { await call('POST', `/api/versions/${b.version.id}/submit`, { comment: 'The price rule: boards stated; its price follows its parts once their new prices are approved' }); changed.push(`${r.code}: sent for check`); }
    catch (e) { failed.push(`${r.code}: ${(e as Error).message}`.slice(0, 300)); }
    continue;
  }
  const rule = b.price_rule;
  if (rule && rule.price == null) noCost.push(r.code);
  if (rule?.window && statedPrice(b.version) > rule.window.high + 10) over.push(`${r.code}: ${inr(statedPrice(b.version))}, the rule ${inr(rule.window.target)} (window to ${inr(rule.window.high)})`);
  if (!n.out.length) continue;
  for (const k of n.out) bump(k);
  if (DRY) { changed.push(`${r.code}: ${n.out.join(', ')}${n.under && rule?.window ? ` (${inr(statedPrice(b.version))} -> about ${inr(rule.window.target)})` : ''}`); continue; }
  try {
    // the version it goes into: one waiting for check back to draft, a draft of ours as it is, else a new one
    let vid = b.version.id;
    if (b.version.state === 'in_review') await call('POST', `/api/versions/${vid}/recall`, { comment: 'Back to draft for the price rule: boards stated, cost inputs, price by cost and markup' });
    else if (b.version.state === 'published') { const nb = await call<Bundle>('POST', `/api/skus/${r.id}/new-version`, {}); vid = nb.version.id; }
    b = await call<Bundle>('GET', `/api/skus/${r.id}?version=${vid}`);
    const d = toDraft(b.sku as never, b.version);
    if (n.slots) d.body.slots = statedBoards(d.body.slots, { category: b.sku.category_code, name: b.sku.name, generator_key: d.body.generator_key, finishOf });
    const pr = (d.body.pricing ?? {}) as Record<string, unknown>;
    if (n.bought) pr.bought = true;
    if (n.inputs) pr.inputs = n.inputs;
    if (n.swaps) pr.swaps = n.swaps;
    d.body.pricing = pr;
    b = await call<Bundle>('PUT', `/api/versions/${vid}`, { sku: d.sku, version: d.body });
    // the price, from the rule on the version as it now is
    const rr = b.price_rule, before = statedPrice(b.version);
    if (rr?.window && rr.price && (!(before > 0) || before < rr.window.low - 10)) {
      const d2 = toDraft(b.sku as never, b.version);
      const ins = ((d2.body.pricing ?? {}) as { inputs?: CostInput[] }).inputs;
      if (rr.basis === 'inputs' && ins?.length) { const p = pricingFromInputs(ins, rr.class, CARD); d2.body.pricing_model = p.pricing_model; d2.body.pricing = p.pricing as never; }
      else d2.body.pricing = pricingAtRule(d2.body.pricing_model, d2.body.pricing as Record<string, unknown>, rr.price, buildGeometry(d2.body as never)?.metrics ?? {}, before) as never;
      upsertEv(d2.body, { field_path: 'pricing', value: d2.body.pricing, reference_id: null,
        locator: `price rule (PD, 21 Oct 2026): what it costs us, made or bought, delivered and fitted, times its markup, on the ${CARD.title}`,
        quote: `Costs ${inr(rr.full!)}: ${rr.by_class.map((x) => `${x.class} ${inr(x.cost)} x ${x.markup}`).join(' + ')} = ${inr(rr.price)} (window ${inr(rr.window.low)} to ${inr(rr.window.high)}); was ${inr(before)}`,
        method: 'derived', confidence: 'medium', agent_run_id: null, confirmed_by: null, confirmed_at: null });
      b = await call<Bundle>('PUT', `/api/versions/${vid}`, { sku: d2.sku, version: d2.body });
    }
    const after = statedPrice(b.version);
    await call('POST', `/api/versions/${vid}/submit`, { comment: `The price rule: ${n.out.join(', ')}${after !== before ? `; ${inr(before)} to ${inr(after)} (cost ${inr(b.price_rule?.full ?? 0)} times its markup)` : ''}`.slice(0, 480) });
    changed.push(`${r.code}: ${n.out.join(', ')}${after !== before ? ` ${inr(before)} -> ${inr(after)}` : ''}`);
  } catch (e) { failed.push(`${r.code}: ${(e as Error).message}`.slice(0, 300)); }
}

console.log(`${DRY ? 'Would change' : 'Changed'} ${changed.length}: ${Object.entries(tally).map(([k, v]) => `${k} ${v}`).join(', ')}`);
for (const c of changed) console.log(`  ${c}`);
if (over.length) { console.log(`\nOver the ceiling, kept for the Category team (${over.length}):`); for (const o of over) console.log(`  ${o}`); }
console.log(`\nNo cost to price from (bought, waiting for a buying price): ${noCost.length}`);
if (skipped.length) console.log(`Skipped ${skipped.length}: ${skipped.slice(0, 30).join('; ')}`);
if (failed.length) { console.log(`\nFailed ${failed.length}:`); for (const f of failed) console.log(`  ${f}`); }
