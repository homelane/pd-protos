// The test set: four customer journeys, known only by customer ID. Between them they cover the whole flow,
// and they differ where it matters: home size, tier and cost. Journey 1 starts live on the website in the
// sandbox (in the development ledger it is seeded as that website lead); the others are seeded where their
// story stands on 12 Sep 2026. SpaceCraft's demo customer for each is in data/roster_ids.js there.
export const TESTSET = [
  {
    n: 1,
    id: 'Ben-T-3020000001',
    journey: 'From the website to handover',
    stage: 'Starts on the website',
    home: '2 BHK apartment, 1,180 sq ft',
    tier: 'Comfort',
    spacecraft: 'menon',
    covers:
      'The whole flow, played live: answer page, looks, estimate, visit, recorded calls, design, booking, payments, production, site, handover.',
  },
  {
    n: 2,
    id: 'Ben-T-3020000002',
    journey: 'Two options for an open kitchen',
    stage: 'Designing, not booked',
    home: '3 BHK apartment with an open kitchen, 1,620 sq ft',
    tier: 'Comfort',
    spacecraft: 'mehta',
    covers:
      'SpaceCraft’s open‑kitchen home: Option A in Meadow Green and Blonde Wood and Option B in Warm Teak and Matte Black as quotes v1 and v2, compared against a move‑in date in Timeline; the locked quotation sent from SpaceCraft; a wardrobe sized in SKU Creator; booking and the first payment.',
  },
  {
    n: 3,
    id: 'Ben-T-3020000003',
    journey: 'A large order in production',
    stage: 'In production',
    home: '3 BHK apartment, 2,037 sq ft',
    tier: 'Luxury',
    spacecraft: 'kapoor',
    covers:
      'A Gola kitchen, glass and sliding shutters, three site services; the longer delivery window; Control Tower moved the slot; HDS chose vendors.',
  },
  {
    n: 4,
    id: 'Ben-T-3020000004',
    journey: 'A small home at site',
    stage: 'Installing',
    home: '1 BHK apartment, 640 sq ft',
    tier: 'Essential',
    spacecraft: 'rahul',
    covers: 'Delivery came short and the project manager raised items from site; thin margin on small modules; installation to handover.',
  },
  {
    n: 10,
    id: 'Ben-T-3020000010',
    journey: 'One home, every conversation',
    stage: 'Handed over',
    home: '3 BHK apartment, Type B3, 1,498 sq ft',
    tier: 'Comfort',
    spacecraft: null,
    covers:
      'The whole journey as conversations, lead to handover: the bot, the ISA and sales champ calls, the studio walkthrough, three design sessions (one online), WhatsApp ideas, payments, measurement, masking, R2P, the PM from intro to fortnightly check-ins, damaged panels replaced, the customer at site, inspection, snags and the handover ceremony. Feeds the customer’s episodic memory and the team’s performance cards.',
  },
]
export const TESTSET_IDS = TESTSET.map((t) => t.id)
export const TEST_SERIES = /^Ben-T-30200000\d\d$/
export const isTestHome = (id) => TEST_SERIES.test(String(id))
export const nextTestId = (taken) => {
  for (let n = 1; n < 100; n++) {
    const id = `Ben-T-30200000${String(n).padStart(2, '0')}`
    if (!taken.includes(id)) return id
  }
  return null
}
