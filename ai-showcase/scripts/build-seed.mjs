// npm run seed: copy, once, what the showcases borrow from the rest of Protos, so nothing is read across folders while
// they run (the kitchen designer and the catalogue are the exceptions: they are SpaceCraft's own code, used in place).
//   seed/home.json          journey 10's home (Ben-T-3020000010, synthetic): timeline, payments, team, final design by room
//   seed/studio-visit.txt   the studio walkthrough transcript of that family (synthetic)
//   public/samples/         four HomeLane renders, as sample photos
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PROTOS = path.resolve(ROOT, '..')
const J10 = path.join(PROTOS, 'OMS Alterego/oms-console/server/scripts/fixtures/files/ben-t-3020000010')
const designs = JSON.parse(readFileSync(path.join(J10, 'designs.json'), 'utf8'))
const v4 = designs.versions[designs.versions.length - 1]

// the design as the customer bought it: rooms, units and loose items
const rooms = v4.rooms.map((r) => ({
  room: r.room,
  units: r.items.filter((i) => i.kind === 'module').map((i) => ({ code: i.code, name: i.name, w_mm: i.w, h_mm: i.h, d_mm: i.d, qty: i.qty || 1 })),
  other: r.items.filter((i) => i.kind !== 'module').map((i) => i.name),
})).filter((r) => r.units.length || r.other.length)

const ev = (date, kind, text, extra = {}) => ({ date, kind, text, ...extra })
const home = {
  id: 'Ben-T-3020000010',
  note: 'Synthetic test home (journey 10). The family and team are made up; the design is real HomeLane catalogue units.',
  home: { config: '3 BHK', area: '1,498 sq ft', locality: 'Sarjapur Road, Bengaluru', plan: 'Type B3' },
  household: 'The customer (works from home three days a week), her husband, their daughter (7) and his mother (72, walks with a stick).',
  looks: { kitchen: 'Steel Blue, handleless', master: 'Honey Oak frame with Greige shutters', daughter: 'Mallow Mauve with a mirror band', mother: 'Natural Oak with a mirror', tv: 'Smoked Walnut and Tangerine gloss' },
  order: { valueExGst: v4.totals.valueExGst, gst: v4.totals.gst, payableWithGst: v4.totals.payable, version: 'v4, finalised 15 Aug 2026', warrantyYears: 10 },
  team: [
    { role: 'Sales champ', name: 'R. Bhat' }, { role: 'Designer', name: 'A. Fernandes' }, { role: 'Design manager', name: 'S. Ghosh' },
    { role: 'Project manager', name: 'D. Pillai' }, { role: 'Installation manager', name: 'D. Patel' }, { role: 'Lead carpenter', name: 'R. Gowda' },
    { role: 'Community manager', name: 'P. Naidu' },
  ],
  payments: [
    { milestone: 'Booking (10%)', amount: null, // value removed for the public copy
      linkSent: '2026-07-22', paid: '2026-07-26', method: 'UPI' },
    { milestone: 'Masking (20%)', amount: null, // value removed for the public copy
      linkSent: '2026-08-19', paid: '2026-08-19', method: 'IMPS' },
    { milestone: 'Ready to produce (60%)', amount: null, // value removed for the public copy
      linkSent: '2026-08-24', paid: '2026-08-25', method: 'IMPS' },
    { milestone: 'Before dispatch (balance)', amount: null, // value removed for the public copy
      linkSent: '2026-09-14', paid: '2026-09-15', method: 'IMPS' },
  ],
  plan: {
    promisedHandover: '2026-10-26', moveIn: '2026-10-13',
    steps: [
      { step: 'Booking', planned: '2026-07-26', actual: '2026-07-26' },
      { step: 'Site measurement', planned: '2026-07-31', actual: '2026-07-31' },
      { step: 'Design final', planned: '2026-08-15', actual: '2026-08-15' },
      { step: 'Masking', planned: '2026-08-19', actual: '2026-08-19' },
      { step: 'Ready to produce', planned: '2026-08-25', actual: '2026-08-25' },
      { step: 'Factory', planned: '2026-09-14', actual: '2026-09-14' },
      { step: 'Dispatch', planned: '2026-09-15', actual: '2026-09-15' },
      { step: 'Delivery', planned: '2026-09-17', actual: '2026-09-17' },
      { step: 'Installation', planned: '2026-09-30', actual: '2026-09-30' },
      { step: 'Inspection', planned: '2026-10-01', actual: '2026-10-01' },
      { step: 'Handover', planned: '2026-10-10', actual: '2026-10-10' },
    ],
  },
  events: [
    ev('2026-06-24', 'update', 'Studio visit booked for Sat 27 Jun, 11:30, HomeLane HSR Layout.'),
    ev('2026-06-27', 'meeting', 'Studio visit with R. Bhat and A. Fernandes: kitchens and wardrobes; no all-white, warm and easy to wipe.'),
    ev('2026-07-04', 'design', 'First design (v1): ₹… with GST.'),
    ev('2026-07-12', 'design', 'v2 online: crockery and puja units added, ₹….'),
    ev('2026-07-18', 'design', 'v3: study table added in the master bedroom, ₹….'),
    ev('2026-07-26', 'payment', 'Booked: ₹… received (UPI). Welcome to HomeLane.'),
    ev('2026-07-31', 'meeting', 'Site measurement with S. Hegde: a 230 mm column in the dining wall, so the crockery unit becomes 450 wide.'),
    ev('2026-08-08', 'design', 'v4 after measurement: crockery 450 wide, a side table for his mother, the puja shelf raised: ₹….'),
    ev('2026-08-15', 'design', 'Design finalised (v4), with the final 3D and drawings.'),
    ev('2026-08-19', 'payment', 'Masking at the site with D. Pillai and A. Fernandes; ₹… received.'),
    ev('2026-08-25', 'payment', '₹… received: the order goes to the factory.'),
    ev('2026-08-26', 'update', 'D. Pillai (project manager) introduced: false ceiling and electrical from 2 Sep, furniture by mid-September.'),
    ev('2026-08-29', 'update', 'Production started at the factory.'),
    ev('2026-09-02', 'update', 'False ceiling and electrical started at the site.'),
    ev('2026-09-12', 'update', 'Dispatch on Tue 15 Sep; delivery Thu 17 Sep, 9 to 12, with D. Pillai on site.'),
    ev('2026-09-14', 'payment', 'Production complete; the balance link sent (₹…).'),
    ev('2026-09-15', 'payment', 'Balance received; the furniture left the factory.'),
    ev('2026-09-17', 'delivery', 'Delivered. 10 shutter panels were crushed at the corners in transit (7 kitchen fronts, 3 master wardrobe shutters) and 6 wardrobe handles were missing. Replacements on site by Tue 22 Sep; installation goes ahead around them. The transporter is charged; nothing to the customer.'),
    ev('2026-09-18', 'update', 'Installation started.'),
    ev('2026-09-22', 'update', 'The 10 replacement panels are fitted; the 6 handles go on with all the handles on Tue 29 Sep.'),
    ev('2026-09-26', 'meeting', 'Site visit: counter joint explained, dust in the puja corner goes with the deep clean, drawers checked for his mother.'),
    ev('2026-09-29', 'update', 'All handles fitted.'),
    ev('2026-09-30', 'update', 'Installation complete. Inspection on Thu 1 Oct, 11:00.'),
    ev('2026-10-01', 'snag', 'Inspection: two snags raised. S1: a master wardrobe drawer handle. S2: scuffs and a chip on the master bedroom skirting.'),
    ev('2026-10-03', 'snag', 'Both snags closed, with after photos.'),
    ev('2026-10-08', 'update', 'Deep clean done.'),
    ev('2026-10-10', 'handover', 'Handed over at 11:00. 10-year warranty starts today.'),
    ev('2026-10-13', 'update', 'Moving day.'),
  ],
  rooms,
}
mkdirSync(path.join(ROOT, 'seed'), { recursive: true })
writeFileSync(path.join(ROOT, 'seed', 'home.json'), JSON.stringify(home, null, 1) + '\n')
copyFileSync(path.join(J10, 'transcripts', '2026-06-27-ec_visit.txt'), path.join(ROOT, 'seed', 'studio-visit.txt'))

const renders = path.join(PROTOS, 'SpaceCraft Alterego/prototype-3/assets/renders')
mkdirSync(path.join(ROOT, 'public', 'samples'), { recursive: true })
const samples = [['HomeLane_TitleRender_Kitchen_NavyModern.jpg', 'kitchen-navy.jpg'], ['HomeLane_TitleRender_Kitchen_Eclectic.jpg', 'kitchen-eclectic.jpg'], ['HomeLane_TitleRender_Kitchen_LightContemporary.jpg', 'kitchen-light.jpg'], ['HomeLane_TitleRender_Bedroom_ModernNavy.jpg', 'bedroom-navy.jpg']]
for (const [from, to] of samples) if (existsSync(path.join(renders, from))) copyFileSync(path.join(renders, from), path.join(ROOT, 'public', 'samples', to))
console.log(`seed/home.json: ${rooms.length} rooms, ${rooms.reduce((a, r) => a + r.units.length, 0)} units, ${home.events.length} events · seed/studio-visit.txt · ${samples.length} sample photos`)
