// Journey 02: Ben-T-3020000002, the demo home (OMS Alterego/sandbox-plan/Booking-to-Production.md, "02, rebuilt as the
// demo journey"). A 3 BHK on the open-kitchen plan; since 17 Oct 2026 (PD) a rich, luxurious home, warm and layered like
// a boutique hotel, every room finished: a handle-free Jet Black and Envy Lime kitchen (no room for an island), walnut,
// ink blue, curtains in their colours; since 18 Oct (PD) the brief and the transcripts follow the design as it stands.
// Played from the website to the factory by npm run play -- 02.
import { P } from '../lib.mjs'
import { conversation, spacecraft } from './lib.mjs'

const ID = 'Ben-T-3020000002'
const PHONE = '9990000002'
const PLAN = P('SpaceCraft Alterego/prototype-3/test-plans/WhatsApp Image 2026-04-21 at 23.34.03.jpeg')
const CUSTOMER_APP = `http://127.0.0.1:5280/customer#/${ID}`
const files = (s, kind) => (s.artefacts && s.artefacts.files ? s.artefacts.files.filter((f) => f.kind === kind) : [])

export default {
  id: ID,
  title: 'A 3 BHK on the Lakeside plan, from the website to the factory',
  steps: [
    // ---- the website: PD plays the customer
    {
      id: 'lead',
      act: 'Website',
      who: 'The customer',
      app: 'Website',
      title: 'Asks what a 3 BHK costs, says yes or no to looks, gets the estimate',
      live: {
        url: 'http://localhost:5201/',
        how: `Open the assistant, ask "What does a 3 BHK cost?", say yes or no to the looks, then share 98201 73881 and confirm with 1234.`,
      },
      done: (s) => !!(s.lead && s.lead.estimate),
      async play(ctx) {
        const r = await ctx.api('POST', '/api/homes', {
          source: 'website',
          phone: PHONE,
          whatsapp: true,
          page: '/',
          brief: { config: '3 BHK', situation: 'first-home', signals: { grade: 'comfort', mustHaves: [], wants: ['kitchen', 'wardrobes', 'living'] }, likedDesigns: [] },
        })
        if (!r.json.ok) throw new Error(r.json.reason || 'the sandbox refused the lead')
        if (r.json.id !== ID) throw new Error(`the website's lead became ${r.json.id}: reset 02 first (npm run play -- 02 reset)`)
        await ctx.event(
          'lead.estimate',
          { config: '3 BHK', tier: 'comfort', rooms: ['kitchen', 'wardrobes', 'living'], wardrobes: 3, vanities: 0, range: [1290000, 1830000], budgetBand: '₹12.9–18.3L' },
          { source: 'website' }
        )
      },
    },
    {
      id: 'plan',
      act: 'Website',
      who: 'The customer',
      app: 'Website',
      title: 'Shares the floor plan; it opens in 3D, and goes to the designer with the home',
      live: { url: 'http://localhost:5201/', how: `In the assistant, "See my home in 3D", then upload ${PLAN}` },
      done: (s) => files(s, 'floor_plan').length > 0,
      async play(ctx) {
        await ctx.file(PLAN, {
          name: `${ID} · Floor plan, WhatsApp Image 2026-04-21 at 23.34.03.jpeg`,
          kind: 'floor_plan',
          mime: 'image/jpeg',
          source: 'website',
          note: 'Shared by the customer on the website',
        })
      },
    },
    {
      id: 'visit',
      act: 'Website',
      who: 'The customer',
      app: 'Website',
      title: 'Books a studio visit',
      live: { url: 'http://localhost:5201/', how: 'In the assistant, "Book a studio visit": HSR Layout, the day after tomorrow, 11am.' },
      done: (s) => (s.meetings || []).some((m) => m.kind === 'ec_visit'),
      async play(ctx) {
        const day = await ctx.today()
        const d = new Date(`${day}T12:00:00Z`)
        d.setUTCDate(d.getUTCDate() + 2)
        await ctx.event(
          'appointment.booked',
          { at: `${d.toISOString().slice(0, 10)}T11:00:00`, mode: 'studio', studio: 'HomeLane HSR Layout', with: 'V. Sen', booked: 'website' },
          { source: 'website' }
        )
      },
    },
    // ---- the Recorder: the conversations, and the brief written from them
    {
      id: 'first_call',
      act: 'Recorder',
      who: 'Inside sales',
      app: 'Recorder',
      title: 'The first call: what they want, the budget, the visit confirmed',
      live: { url: 'http://127.0.0.1:5280/recorder', how: 'Record the first call on the Recorder (98201 73881, code 1234), meeting type First meeting (virtual).' },
      // Roster keeps a call as the lead contacted, with its transcript on file
      done: (s) => !!(s.tasks.contacted && s.tasks.contacted.actual) && files(s, 'transcript').length > 0,
      async play(ctx) {
        await ctx.event('stakeholder.assigned', { group: 'sales', role: 'inside_sales', name: 'P. Nair' }, { source: 'salesforce', at: '10:00' })
        await ctx.event('lead.contacted', { outcome: 'visit confirmed' }, { source: 'salesforce', actor: { kind: 'person', ref: 'inside_sales' }, at: '10:05' })
        await conversation(ctx, {
          kind: 'first_call',
          file: '02/transcripts/first_call.txt',
          at: '10:05',
          mode: 'call',
          participants: ['customer', 'inside_sales'],
          themes: ['visit', 'budget'],
          excerpt: 'Customer: We want every room finished, not just a kitchen and some wardrobes. Us: Noted, about thirty to thirty-two lakh all in, for the whole home finished.',
        })
      },
    },
    {
      id: 'design_session',
      act: 'Recorder',
      who: 'The designer',
      app: 'Recorder',
      title: 'The studio visit and design session: yes to Jet Black and Envy Lime; the brief from it',
      live: { url: 'http://127.0.0.1:5280/recorder', how: 'Record the design session on the Recorder, meeting type Design presentation.' },
      done: (s) => !!(s.persona && s.persona.styles && s.persona.styles.kitchen === 'ks_dark_envy'),
      async play(ctx) {
        // the visit day the website booked
        const s = await ctx.home()
        const visit = (s.meetings || []).find((m) => m.kind === 'ec_visit')
        if (visit && visit.scheduledFor) await ctx.dayTo(String(new Date(visit.scheduledFor).toISOString()).slice(0, 10))
        await ctx.event('meeting.done', { kind: 'pre_ob', stage: 'Pre Ob', durationMin: 120 }, { source: 'orderwise', actor: { kind: 'person', ref: 'designer_1' }, at: '13:00' })
        const m = await conversation(ctx, {
          kind: 'design_session',
          file: '02/transcripts/design_session.txt',
          at: '13:00',
          mode: 'in_person',
          minutes: 120,
          participants: ['customer', 'designer_1'],
          themes: ['kitchen', 'wardrobes', 'budget'],
          linkedTask: 'design_session',
          excerpt: "Customer: Yes, this one. That's the one. Let the kitchen be the bold room. Us: No island, there isn't room to walk round one.",
        })
        // the brief, written from the transcript: the looks they said yes and no to, by name, for SpaceCraft to follow, and
        // (PD, 17 Oct 2026) the rich home they chose: the budget, grade, finish, how they decide, the product photos they said
        // yes to (catalogue codes), the appliances, wardrobe internals and room finishing (SpaceCraft js/homes.js foldPersona;
        // the same brief as OMS server/scripts/showcase.js and SpaceCraft's data/personas.js mehta). No white anywhere
        await ctx.event(
          'customer.persona_updated',
          {
            from: 'recorder',
            meeting: m.id,
            style: 'warm and layered, like a boutique hotel: warm wood, soft light, brass; a bold, handle-free kitchen in black and lime; never white, nothing like a showroom',
            styles: { kitchen: 'ks_dark_envy', wardrobe: { '*': 'ws_w_grand_millennial_ash', 'Bedroom-3': 'ws_w_grand_millennial_kids' }, tv: 'ts_tv_attis' },
            liked: ['Jet Black and Envy Lime (kitchen)', "Weathered Ash (the parents' wardrobe)", "Driftwood Grey (Bedroom 3, the toddler's room)", 'Ocean blue and aqua lacquered glass (the dressing room)', 'the beaded TV wall with a cove glow'],
            maybe: ['Meadow Green and Blonde Wood (kitchen): calm, drafted first to compare'],
            disliked: ['All White, floor to ceiling: too plain', 'Warm Teak and Matte Black: too brown and quiet for the kitchen'],
            avoid: ['white anywhere', 'anything that looks like a showroom', 'sharp corners'],
            mustHave: ['storage everywhere they reach', 'every room finished', 'a pooja with its own light', 'rounded edges for the toddler', 'long hanging for the sarees', 'a desk in the master bedroom'],
            household: 'two adults and a toddler; grandparents who stay often; family over every month',
            budget: '₹32 lakh all in, done properly once',
            budgetInr: 3200000, grade: 'luxe', finish: 'walnut', counter: 'granite',
            mix: { visionary: 0.5, analyst: 0.3, sprinter: 0.1, saver: 0.1 },
            products: ['HL-SOFA-REGAL-3S-LOUNGER-L', 'LF-OTT-BENCH', 'LF-CT-NEST-ROUND-ONYX', 'LF-CON-SIDEBOARD', 'LF-DIN-6-WOOD', 'LF-TV-65-FRAME', 'HL-BED-OAKLYN-K', 'LF-BED-WALL-QUEEN', 'HL-BED-ARDENWOOD-Q', 'PRE-TVWALL-BEADED-2600'],
            appliances: ['hob5', 'chimneyCurved90', 'otg60', 'fridgeSxS'],
            internals: ['longHang', 'drawers', 'hanging', 'shelves'],
            decor: {
              wallpaper: ['Bedroom-2', 'Bedroom-3'], falseCeiling: ['living', 'bed', 'kitchen', 'vestibule'], lighting: ['living', 'bed', 'dress'],
              curtains: ['living', 'bed', 'kitchen'], pelmet: ['living', 'master'],
              curtainLook: { living: { look: 'sheer', colour: '#acbdb5' }, master: { look: 'blackout', colour: '#27324a' }, 'Bedroom-2': { look: 'pleat', colour: '#5f6b4e' }, 'Bedroom-3': { look: 'roman', colour: '#a07a52' }, kitchen: { look: 'roller', colour: '#7a6a55' } },
              panelling: [{ room: 'living', wall: 'tv', look: 'fluted' }, { room: 'master', wall: 'bed', look: 'mouldings' }, { room: 'living', wall: 'dining', look: 'glass' }, { room: 'vestibule', wall: 'entry', look: 'dado' }],
              partition: [{ between: 'foyer-living', look: 'storage' }],
            },
            moveIn: 'before the festival season',
          },
          { source: 'recorder', actor: 'sys:asr', at: '15:01' }
        )
        const next = new Date(`${await ctx.today()}T12:00:00Z`)
        next.setUTCDate(next.getUTCDate() + 1)
        await ctx.event('commitment.heard', { by: next.toISOString().slice(0, 10), kind: 'design_session', what: 'First quote by tomorrow evening', byRole: 'designer_1', taskId: 'quote_sent' }, { source: 'recorder', actor: 'sys:asr', at: '15:02' })
      },
    },
    // ---- SpaceCraft: the plan traced, the design revealed, three options, one locked
    {
      id: 'trace',
      act: 'SpaceCraft',
      who: 'The designer',
      app: 'SpaceCraft',
      title: 'Opens 02, traces the plan the customer shared, Design reveal in the brief: v1, Option A',
      live: { url: 'http://localhost:5199/editor.html', how: 'Start box: Ben-T-3020000002. The shared plan traces on screen; use the confirmed plan, Design reveal, Send to Roster.' },
      done: (s) => (s.artefacts.designs || []).length >= 1,
      async play(ctx) {
        await ctx.daysOn(1)
        const o = await spacecraft('open', { id: ID })
        if (o.needs === 'trace') {
          await spacecraft('trace')
          await spacecraft('confirmPlan')
        }
        if (o.needs === 'trace' || o.needs === 'reveal') await spacecraft('reveal')
        await spacecraft('send', { option: 'Option A' })
      },
    },
    {
      id: 'options',
      act: 'SpaceCraft',
      who: 'The designer',
      app: 'SpaceCraft',
      title: 'Two more options, sent as v2 and v3, then shown to the customer in SpaceCraft: Sky Blue with Navy wardrobes, Warm Teak and Matte Black with Natural Oak',
      live: {
        url: 'http://localhost:5199/editor.html',
        how: 'Options: B = Sky Blue kitchen, Navy with a Sand loft wardrobes; C = Warm Teak and Matte Black kitchen, Natural Oak wardrobes. Send each to Roster.',
      },
      done: (s) => (s.artefacts.quotes || []).length >= 3 && !!(s.tasks.design_session && s.tasks.design_session.actual),
      async play(ctx) {
        await ctx.daysOn(2)
        await spacecraft('options', {
          list: [
            // never a white look (PD, 15 Oct 2026): was White lacquered glass (B) and Imperial Blue (C, its tall units white)
            { name: 'Option B', kitchen: 'ks_sky_blue', wardrobe: 'ws_w_classic_blue_wood' },
            { name: 'Option C', kitchen: 'ks_moody_modish', wardrobe: 'ws_w_tinge_of_earth' },
          ],
        })
        await spacecraft('send', { option: 'Option B' })
        await spacecraft('send', { option: 'Option C' })
        // the design session in SpaceCraft: the designer walks them through the three options
        await ctx.event('meeting.done', { kind: 'pre_ob', stage: 'Pre Ob', durationMin: 60 }, { source: 'orderwise', actor: { kind: 'person', ref: 'designer_1' }, at: '17:00' })
      },
    },
    {
      id: 'alignment',
      act: 'Recorder',
      who: 'The designer',
      app: 'Recorder',
      title: 'The alignment session: the customer picks Option A',
      live: { url: 'http://127.0.0.1:5280/recorder', how: 'Record the alignment session on the Recorder, meeting type Design finalisation.' },
      // Roster counts design meetings in order: the studio visit, the design session in SpaceCraft, the alignment
      done: (s) => !!(s.tasks.alignment && s.tasks.alignment.actual),
      async play(ctx) {
        await ctx.daysOn(2)
        await ctx.event('meeting.done', { kind: 'pre_ob', stage: 'Pre Ob', durationMin: 40 }, { source: 'orderwise', actor: { kind: 'person', ref: 'designer_1' }, at: '12:00' })
        let meeting = null
        if (ctx.has('02/transcripts/alignment.txt'))
          meeting = await conversation(ctx, {
            kind: 'alignment',
            file: '02/transcripts/alignment.txt',
            at: '12:00',
            mode: 'in_person',
            minutes: 40,
            participants: ['customer', 'designer_1'],
            themes: ['options', 'quote'],
            linkedTask: 'alignment',
            excerpt: 'Customer: the black and lime one, Option A. The blue is lovely but the bold kitchen is us. Us: then I lock A and send you the booking link.',
          })
        await ctx.event(
          'customer.persona_updated',
          { from: 'recorder', ...(meeting ? { meeting: meeting.id } : {}), leaning: 'Option A', liked: ['Option A: Jet Black and Envy Lime, with Weathered Ash wardrobes'], maybe: ['Option B: Sky Blue, with Navy wardrobes'] },
          { source: 'recorder', actor: 'sys:asr', at: '12:45' }
        )
      },
    },
    {
      id: 'lock',
      act: 'SpaceCraft',
      who: 'The designer',
      app: 'SpaceCraft',
      title: 'Locks Option A and sends it to Roster as the final design (v4); the customer is asked to book',
      live: { url: 'http://localhost:5199/editor.html', how: 'Option A, Lock quote, Send to Roster.' },
      done: (s) => !!s.quoteUsed && (s.customerActions || []).some((a) => a.kind === 'pay'),
      async play(ctx) {
        await spacecraft('pick', { option: 'Option A' })
        await spacecraft('lock')
        await spacecraft('send', { option: 'Option A' })
      },
    },
    // ---- booking: the customer app
    {
      id: 'book',
      act: 'Booking',
      who: 'The customer',
      app: 'Customer app',
      title: 'Pays 10% to book (test mode); booked, and the team is named',
      live: { url: CUSTOMER_APP, how: 'Home: "Pay the booking amount", Pay, UPI.' },
      done: (s) => !!s.bookedAt,
      async play(ctx) {
        const s = await ctx.home()
        const m = (s.milestones || []).find((x) => x.id === 'booking')
        if (!m) throw new Error('no booking link yet: the quote has to be locked and sent first')
        await ctx.edit('customer_pay', { milestoneId: 'booking', amount: String(m.amountDue), method: 'UPI' }, { persona: 'customer', role: 'customer', name: ID }, 'customer')
      },
    },
  ],
}
