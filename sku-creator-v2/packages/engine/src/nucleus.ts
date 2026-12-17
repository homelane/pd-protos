// Nucleus's own way of pricing a module, in the engine's terms, so the two can be compared line by line.
// Per panel: (core + top laminate + bottom laminate base, per sq ft) x markup x finished sq ft, plus edge band per metre
// (stored already marked up) and a process fee; per hardware line: qty x unit price, no markup (Nucleus BOQ System doc,
// Detail_Pricing.csv). In v2 each of those is a quantity and a rate; the markup is a class stated outright.
import type { PriceVersion, Quantity, RateRow } from './types.ts';

/** sq ft from mm²: Nucleus (as v1) converts m² x 10.7639, not mm² / 92,903.04; the two differ in the 4th decimal and
 *  only 10.7639 reproduces Nucleus's panel prices to the paisa (all 7 of the B1S sample's) */
export const SQFT_PER_SQM = 10.7639;
export const sqftOf = (lengthMm: number, widthMm: number) => (lengthMm * widthMm) / 1e6 * SQFT_PER_SQM;

export interface NucleusPanel { part: string; length: number; width: number; cmrid: number; cm: number; tlid: number; tl: number; blid: number; bl: number; markup: number; ebid: number; eb_rate: number; eb_length: number; process_fee: number }
export interface NucleusHardware { sub: number; id: number; name: string; qty: number; unit_price: number }

/** A Nucleus BOQ as v2 quantities and a one-off price version holding its base prices and its markup. */
export function fromNucleus(panels: NucleusPanel[], hardware: (NucleusHardware & { charged_qty?: number })[], o: { id?: string } = {}): { quantities: Quantity[]; version: PriceVersion } {
  const rows = new Map<string, RateRow>();
  const row = (key: string, unit: string, value: number, label: string) => rows.set(key, { key, unit, value, city: '*', from: 'nucleus', source: `Nucleus price version (${key})`, label });
  const qs: Quantity[] = [];
  const markups = new Set(panels.map((p) => p.markup));
  if (markups.size > 1) throw new Error('one markup per BOQ in this sample; more need a class each');
  for (const p of panels) {
    const sqft = sqftOf(p.length, p.width);
    const add = (key: string, qty: number, unit: string, item: string, cls: string) => qs.push({ key, qty, unit, group: 'Panel', item, class: cls, part: p.part });
    row(`nucleus.core.${p.cmrid}`, 'sqft', p.cm, `core ${p.cmrid}`);
    add(`nucleus.core.${p.cmrid}`, sqft, 'sqft', `${p.part}: core`, 'nucleus.panel');
    if (p.tl > 0) { row(`nucleus.face.${p.tlid}`, 'sqft', p.tl, `laminate ${p.tlid}`); add(`nucleus.face.${p.tlid}`, sqft, 'sqft', `${p.part}: top laminate`, 'nucleus.panel'); }
    if (p.bl > 0) { row(`nucleus.face.${p.blid}`, 'sqft', p.bl, `laminate ${p.blid}`); add(`nucleus.face.${p.blid}`, sqft, 'sqft', `${p.part}: bottom laminate`, 'nucleus.panel'); }
    if (p.eb_rate > 0 && p.eb_length > 0) { row(`nucleus.eb.${p.ebid}`, 'm', p.eb_rate, `edge band ${p.ebid}`); add(`nucleus.eb.${p.ebid}`, p.eb_length, 'm', `${p.part}: edge band`, 'nucleus.flat'); }
    if (p.process_fee > 0) { row(`nucleus.fee.${p.part}`, 'piece', p.process_fee, 'process fee'); add(`nucleus.fee.${p.part}`, 1, 'piece', `${p.part}: process fee`, 'nucleus.flat'); }
  }
  for (const h of hardware) {
    row(`nucleus.hw.${h.id}`, 'piece', h.unit_price, h.name);
    qs.push({ key: `nucleus.hw.${h.id}`, qty: h.charged_qty ?? h.qty, unit: 'piece', group: 'Hardware', item: h.name, class: 'nucleus.flat', part: `hardware ${h.sub}` });
  }
  const version: PriceVersion = {
    id: o.id ?? 'nucleus-sample', state: 'old', created: new Date().toISOString(), engine: 'nucleus scheme', rates: [...rows.values()],
    policy: { gst_pct: 0, classes: { 'nucleus.panel': { markup: [...markups][0] ?? 1, decided: 'Nucleus markup table' }, 'nucleus.flat': { markup: 1, decided: 'Nucleus: edge band stored marked up; hardware unmarked' } }, channels: { customer: 1 }, round_to: 0, round_parts: 0.01 },
    source: 'Nucleus BOQ sample',
  };
  return { quantities: qs, version };
}
