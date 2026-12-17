// Prices a version from what it uses, at market rates, and can set that
// price on a draft: cited to the rate card, low confidence, to be confirmed.

import { BOARD_ZONES, boardOptions, costSku, cutList, cutListContext, drilling, hasCutList, toDraft, upsertEv, buildGeometry, withBoardDefaults, type ParamValue, type Tier, type VersionFull } from '@sku/core';
import { one, rows } from '../db.js';
import { rateCard, rateCardPath } from './rates.js';
import { getBundle, getSku, HttpError, loadVersion, saveDraft } from './repo.js';

/** Material, shade, finish and brand names for cut lists. */
export async function vocab() {
  const [materials, shades, finishes, hardware] = await Promise.all([
    rows<{ code: string; name: string }>(`select code, name from material`),
    rows<{ code: string; name: string; finish_code: string }>(`select code, name, finish_code from shade`),
    rows<{ code: string; name: string }>(`select code, name from finish`),
    rows<{ code: string; name: string }>(`select code, name from hardware`),
  ]);
  return { materials, shades, finishes, hardware };
}

export async function costVersion(v0: VersionFull, overrides: Record<string, ParamValue> = {}, tier: Tier = 'typical') {
  // a board not chosen is costed as the rule makes it (std.board-default: BWR carcass, BWP in a wet zone; fronts by finish)
  const voc = await vocab();
  const v = withBoardDefaults(v0, Object.fromEntries(voc.shades.map((s) => [s.code, s.finish_code])));
  const ir = buildGeometry(v, overrides);
  if (!ir || !hasCutList(ir)) throw new HttpError(404, 'This SKU has no cut list to price. Costing comes from modular and internal generators.');
  const cl = cutList(ir, cutListContext(voc, v.slots, {}, v.hardware));
  return costSku(ir, cl, drilling(ir), rateCard(), { tier, mount: v.mount });
}

/** A library module on every board its zone allows (boards.ts): its price and make cost with each carcass board and
 *  each front board in turn, the other slot as it is made, so the configurator prices a unit by the board chosen. The
 *  boards it is made of (stated, else by rule) are the base; by_finish says which front boards each finish it offers
 *  takes and which one by rule. */
export async function boardCosts(v0: VersionFull, tier: Tier = 'typical') {
  const spec = (v0.geometry as { module?: { module_class?: string; name?: string; construction?: string } } | null)?.module;
  if (!spec) return null;
  const voc = await vocab(), finishOf = new Map(voc.shades.map((s) => [s.code, s.finish_code]));
  const sh = v0.slots.find((s) => s.slot_key === 'shutter'), cs = v0.slots.find((s) => s.slot_key === 'carcass');
  const finish = (sh?.default_shade_code ? finishOf.get(sh.default_shade_code) : undefined) ?? sh?.options[0]?.finish_code ?? null;
  const o = boardOptions({ moduleClass: spec.module_class ?? '', name: spec.name, construction: spec.construction, finish,
    finishes: [...new Set((sh?.options ?? []).map((x) => x.finish_code))], carcass: cs?.substrate_code });
  const v = withBoardDefaults(v0, Object.fromEntries(finishOf));
  const base = { carcass: v.slots.find((s) => s.slot_key === 'carcass')?.substrate_code ?? null, shutter: v.slots.find((s) => s.slot_key === 'shutter')?.substrate_code ?? null };
  const at = async (slot: string | null, board: string | null) => {
    const vv = slot ? { ...v, slots: v.slots.map((s) => (s.slot_key === slot ? { ...s, substrate_code: board } : s)) } : v;
    try { const c = await costVersion(vv, {}, tier); return { mrp: c.mrp, make: c.cost }; } catch { return null; }
  };
  const own = await at(null, null);
  if (!own) return null;
  const Z = BOARD_ZONES[o.zone];
  const table = async (slot: 'carcass' | 'shutter', boards: string[]) => {
    const cost: Record<string, number> = {}, make: Record<string, number> = {};
    for (const b of boards) {
      const c = b === base[slot] ? own : await at(slot, b);
      if (c) { cost[b] = c.mrp; make[b] = c.make; }
    }
    return { cost, make };
  };
  const by_finish = Object.fromEntries(Object.entries(o.shutter.by_finish).map(([f, opts]) => {
    const x = boardOptions({ moduleClass: spec.module_class ?? '', name: spec.name, construction: spec.construction, finish: f, carcass: base.carcass });
    return [f, opts === null ? null : { options: opts, default: x.shutter.default }];
  }));
  return {
    zone: o.zone, zone_label: Z.label, base, mrp: own.mrp, make: own.make,
    // each table holds the board it is made of too, even one its zone no longer allows (a wet unit still on BWR until
    // its BWP version is approved), so the configurator can price the move off it
    carcass: { options: Z.carcass, default: o.carcass.default, ...(cs ? await table('carcass', [...new Set([base.carcass, ...Z.carcass].filter((x): x is string => !!x))]) : { cost: {}, make: {} }) },
    shutter: sh ? { options: o.shutter.options, default: o.shutter.default, finish, by_finish, ...(await table('shutter', [...new Set([base.shutter, ...Z.shutter].filter((x): x is string => !!x))])) } : null,
  };
}

/** Set the estimate as the draft's price: rate per running foot for per-length SKUs, else MRP. */
export async function applyCosting(versionId: string, tier: Tier, actor: string) {
  const v = await loadVersion(versionId);
  if (v.state !== 'draft') throw new HttpError(422, 'Only a draft can take a new price.');
  const sku = await getSku(v.sku_id);
  const cost = await costVersion(v, {}, tier);
  const bundle = await getBundle(sku.id, versionId);
  const d = toDraft(bundle.sku, bundle.version);
  const perLength = d.body.pricing_model === 'per_length' && cost.per_rft;
  d.body.pricing = perLength ? { rate_per_rft: cost.per_rft! } : { mrp: cost.mrp };
  if (!perLength) d.body.pricing_model = 'fixed';
  const card = rateCard();
  let ref = bundle.references.find((r) => r.title === `Rate card: ${card.title}` || (card.id === 'market-2026-10' && r.title.startsWith('Market rate card')));
  if (!ref) {
    ref = (await one<{ id: string; title: string }>(`insert into reference_doc (sku_id, ref_type, title, source_path, notes, added_by) values ($1, 'other', $2, $3, $4, $5) returning id, title`,
      [sku.id, `Rate card: ${card.title}`, rateCardPath(card),
       `Compiled ${card.compiled}${card.effective_from ? `, in effect from ${card.effective_from}` : ''}. Every rate cites its sources (GET /api/rates).`, actor])) as typeof ref;
  }
  upsertEv(d.body, {
    field_path: 'pricing', value: d.body.pricing, reference_id: ref!.id, locator: `${tier} rates, x${cost.multiplier}`,
    quote: `Material ₹${cost.material.toLocaleString('en-IN')} + fabrication ₹${cost.fabrication.toLocaleString('en-IN')}; MRP ₹${cost.mrp.toLocaleString('en-IN')}${cost.per_rft ? ` (₹${cost.per_rft.toLocaleString('en-IN')}/rft)` : ''}${cost.check ? `; ${cost.check.detail}` : ''}`,
    method: 'heuristic', confidence: 'low', agent_run_id: null, confirmed_by: null, confirmed_at: null,
  });
  await saveDraft(versionId, d.sku, d.body, actor);
  return { pricing: d.body.pricing, cost };
}
