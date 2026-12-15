// GATED price maths. Imported only by server endpoints under src/pages/api.
// Every number comes from designs SpaceCraft generated (src/server/gated/designs.json):
// the customer's rooms are priced against each SpaceCraft design for a home of the
// same size band and tier, and the range runs from the lowest to the highest.
import designsFile from './gated/designs.json';
import facts from '../content/data/facts.json';

export type Tier = 'essential' | 'comfort' | 'luxury';
export const TIERS: Tier[] = ['essential', 'comfort', 'luxury'];

export type Rooms = { kitchen: boolean; wardrobes: number; living: boolean; vanities: number };
export type EstimateInput = { bhk: number; rooms: Rooms; tier: Tier };

type Design = (typeof designsFile.designs)[number];
type RoomKey = 'kitchen' | 'wardrobe' | 'living' | 'vanity';
const LABEL: Record<RoomKey, string> = {
  kitchen: 'Kitchen',
  wardrobe: 'Wardrobe, per bedroom',
  living: 'Living, dining and entrance storage',
  vanity: 'Bathroom vanity, per bathroom',
};

const designs = designsFile.designs as Design[];
const band = (bhk: number) => (bhk <= 2 ? 'small' : 'large');
const inBand = (d: Design, b: string) => band(d.bhk) === b;

export function sanitise(body: any): EstimateInput | null {
  const bhk = Math.min(4, Math.max(1, Math.round(Number(body?.bhk) || 0)));
  const r = body?.rooms ?? {};
  const rooms: Rooms = {
    kitchen: Boolean(r.kitchen),
    wardrobes: Math.min(6, Math.max(0, Math.round(Number(r.wardrobes) || 0))),
    living: Boolean(r.living),
    vanities: Math.min(6, Math.max(0, Math.round(Number(r.vanities) || 0))),
  };
  const tier = TIERS.includes(body?.tier) ? (body.tier as Tier) : 'comfort';
  if (!bhk || (!rooms.kitchen && !rooms.wardrobes && !rooms.living && !rooms.vanities)) return null;
  return { bhk, rooms, tier };
}

const round = (n: number) => Math.round(n / 5000) * 5000;

function lines(rooms: Rooms): { key: RoomKey; qty: number }[] {
  const out: { key: RoomKey; qty: number }[] = [];
  if (rooms.kitchen) out.push({ key: 'kitchen', qty: 1 });
  if (rooms.wardrobes > 0) out.push({ key: 'wardrobe', qty: rooms.wardrobes });
  if (rooms.living) out.push({ key: 'living', qty: 1 });
  if (rooms.vanities > 0) out.push({ key: 'vanity', qty: rooms.vanities });
  return out;
}

/** A room's value in a design. Compact homes plan no living storage, so a request for it takes the middle value from same-tier homes that have it. */
function unitValue(d: Design, key: RoomKey, tier: Tier): number {
  const v = d.perUnit[key];
  if (v) return v;
  const others = designs.filter((x) => x.tier === tier && x.perUnit[key]).map((x) => x.perUnit[key] as number).sort((a, b) => a - b);
  return others.length ? others[Math.floor(others.length / 2)] : 0;
}

function rangeOf(values: number[]) {
  let lo = Math.min(...values), hi = Math.max(...values);
  if (hi - lo < lo * 0.15) { const mid = (lo + hi) / 2; lo = mid * 0.9; hi = mid * 1.1; }
  return { lo: round(lo), hi: round(hi) };
}

export function estimate(input: EstimateInput) {
  const b = band(input.bhk);
  const ls = lines(input.rooms);
  const pool = (tier: Tier) => designs.filter((d) => inBand(d, b) && d.tier === tier);
  const total = (d: Design, tier: Tier) => ls.reduce((s, l) => s + unitValue(d, l.key, tier) * l.qty, 0);

  const byTier = Object.fromEntries(TIERS.map((t) => [t, rangeOf(pool(t).map((d) => total(d, t)))])) as Record<Tier, { lo: number; hi: number }>;
  const chosen = byTier[input.tier];

  const split = ls.map((l) => {
    const r = rangeOf(pool(input.tier).map((d) => unitValue(d, l.key, input.tier) * l.qty));
    return { room: LABEL[l.key], qty: l.qty, ...r };
  });

  const mid = (chosen.lo + chosen.hi) / 2;
  const pct = (id: string) => Number((facts as any[]).find((f) => f.id === id)?.value ?? 0);
  // The estimate is made-to-measure units only, so decor shares drop out of the schedule.
  const schedule = [
    { step: 'Book your order', share: pct('pay_book') },
    { step: 'Finalise your design', share: pct('pay_design') },
    { step: 'Send designs to factory', share: pct('pay_factory') },
    { step: 'Kick off dispatch', share: pct('pay_dispatch') },
  ].map((s) => ({ ...s, amount: round((mid * s.share) / 100) }));

  // Designs like theirs: same size band, their tier first, two different homes.
  const ranked = designs
    .filter((d) => inBand(d, b))
    .sort((x, y) => Number(y.tier === input.tier) - Number(x.tier === input.tier) || Math.abs(x.bhk - input.bhk) - Math.abs(y.bhk - input.bhk));
  // Two cards that differ: another home and another brief where the pool allows it.
  const similar: Design[] = ranked.length ? [ranked[0]] : [];
  const second =
    ranked.find((d) => d.tier === input.tier && d.template !== similar[0]?.template && d.grade !== similar[0]?.grade) ??
    ranked.find((d) => d.template !== similar[0]?.template) ??
    ranked.find((d) => d !== similar[0]);
  if (second) similar.push(second);

  return {
    tier: input.tier,
    basis: pool(input.tier).length,
    byTier,
    split,
    schedule,
    // Only what the card shows: no template or building names leave the server.
    similar: similar.map((d: any) => ({
      id: d.id, bhk: d.bhk, sqft: Number((d.line.match(/([\d,]+)\s*sq/) ?? [, '0'])[1].replace(/,/g, '')),
      tier: d.tier, brief: d.brief, rooms: d.rooms, unitCount: d.unitCount, units: d.units, full: d.full, image: d.image,
    })),
    gst: pct('gst'),
  };
}
