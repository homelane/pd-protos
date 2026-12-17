// Each page as markdown (/estimate.md, /index.md ...), for AI readers: the same answers,
// tables and facts the page shows, without layout. Built from the same blocks, so the
// two cannot drift. llms-full.txt is all of them in one file.
import { getCollection, getEntry, type CollectionEntry } from 'astro:content';
import { fact, plain, tierFacts } from './facts';
import { anchor } from './anchor';
import { abs } from './schema';
import { BRAND } from '../brand';
import { studiosIn, citiesByCount, hoursText, areasIn, NETWORK, CITY_PAGES } from './studios';
import { reviewerReal } from './shared';

const md = async (t: string | undefined) => (t ? (await plain(t)).replace(/\s+/g, ' ').trim() : '');
const cell = (s: string) => s.replace(/\|/g, '\\|');
const table = (head: string[], rows: string[][]) => [`| ${head.map(cell).join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`)].join('\n');

/** The tools run in the assistant; in markdown they point at the page that opens it. */
const TOOL: Record<string, { path: string; what: string }> = {
  estimator: { path: '/estimate', what: BRAND.estimates ? 'Find the tier that fits, then see an estimate for a home like yours after sharing a phone number.' : `Find the tier that fits and what homes like yours cost, from ${BRAND.name}'s published ranges; your ${BRAND.person} turns the brief into an itemised proposal.` },
  gate: { path: '/estimate', what: 'See an estimate for a home like yours after sharing a phone number.' },
  answerFirst: { path: '/plan-your-move-in', what: 'Get dates for design, installation and handover from your keys and move-in dates.' },
  lookPicker: { path: BRAND.id === 'homelane' ? '/option-c' : '/', what: `Say yes or no to photos of ${BRAND.name} homes; the picks are matched to a tier.` },
  planner: { path: '/plan-your-move-in', what: 'Work back from a move-in date: when to visit a studio, when to book, when the keys are needed.' },
  readiness: { path: '/is-my-home-ready', what: 'Five questions give a to-do list for the home, with deadlines from your dates.' },
  paymentCalendar: { path: '/what-do-i-pay-and-when', what: 'Each of the four payments put on a date from your plan.' },
  studioVisit: { path: '/studio-visit', what: `Book a studio visit or a video call with a ${BRAND.person}.` },
  dollhouse: { path: '/see-your-home-in-3d', what: `A floor plan our ${BRAND.person}s have traced, shown as a 3D dollhouse with every door and window.` },
};

async function block(b: any): Promise<string> {
  switch (b.type) {
    case 'hero':
      return `${await md(b.sub)}\n\n[${b.cta.label}](${abs(b.cta.href)})`;
    case 'pageHead':
      return await md(b.lede);
    case 'answer': {
      const out = [`## ${await md(b.question)}`, '', await md(b.answer)];
      if (b.points) out.push('', ...(await Promise.all(b.points.map(async (p: string) => `- ${await md(p)}`))));
      if (b.table) out.push('', `${b.table.caption}:`, '', table(b.table.head, await Promise.all(b.table.rows.map((r: string[]) => Promise.all(r.map(md))))));
      return out.join('\n');
    }
    case 'faq':
      return [`## ${await md(b.heading)}`, ...(await Promise.all(b.items.map(async (it: any) => `\n### ${await md(it.q)}\n\n${await md(it.a)}`)))].join('\n');
    case 'compare': {
      const out = [`## ${await md(b.heading)}`];
      if (b.intro) out.push('', await md(b.intro));
      out.push('', table(b.head, await Promise.all(b.rows.map((r: string[]) => Promise.all(r.map(md))))));
      if (b.verdict) out.push('', await md(b.verdict));
      return out.join('\n');
    }
    case 'prose':
      return [b.heading ? `## ${await md(b.heading)}\n` : '', ...(await Promise.all(b.body.map(md)))].filter(Boolean).join('\n\n');
    case 'links':
      return [`## ${await md(b.heading)}`, '', ...b.items.map((l: any) => `- [${l.label}](${abs(l.href)})${l.note ? `: ${l.note}` : ''}`)].join('\n');
    case 'cta':
      return `## ${await md(b.heading)}\n\n${await md(b.body)} [${b.cta.label}](${abs(b.cta.href)})`;
    case 'notice':
      return `> ${await md(b.body)}`;
    case 'tiers': {
      const tiers = await tierFacts();
      return [`## ${await md(b.heading)}`, b.intro ? `\n${await md(b.intro)}` : '', ...tiers.map((t) => `\n### ${t.name}: ${t.line}\n\n${t.detail.map((d) => `- ${d}`).join('\n')}`)].join('\n');
    }
    case 'notIncluded': {
      const f = await fact('not_included');
      return `## ${await md(b.heading)}\n\n${f.display}. ${f.note ?? ''}\n\n${(f.detail ?? []).map((d) => `- ${d}`).join('\n')}`;
    }
    case 'timeline': {
      const ids = ['visit_lead_days', 'design_days', 'after_keys_days', 'delivery_days', 'delivery_days_b', 'civil_extra_days', 'handover_days', 'move_in_buffer_days'];
      const f = await Promise.all(ids.map(fact));
      const names = ['Studio visit, before booking', 'Design', 'Design steps that need the keys', 'Make and install', 'Longer items', 'Wall or plumbing changes (extra)', 'Handover', 'Move in'];
      return `## ${await md(b.heading)}\n\n${table(['Stage', 'How long', 'What happens'], f.map((x, i) => [names[i], x.display, x.note ?? '']))}`;
    }
    case 'steps': {
      const [book, design, factory, dispatch] = await Promise.all(['pay_book', 'pay_design', 'pay_factory', 'pay_dispatch'].map(fact));
      // designcafe.com/how-it-works
      if (BRAND.id === 'designcafe') return [`## ${await md(b.heading)}`, '',
        `1. **Meet a designer.** Talk about your needs, dreams and budget, at an Experience Centre or on a video call (about 7 days). Book by paying ${book.display}.`,
        `2. **Let's start designing.** Our team measures and assesses your home; you work on the design with your designer (21 to 28 days). Pay ${design.display}.`,
        `3. **View designs in 3D.** Sign off on the designs when you are happy (7 to 14 days). Pay ${factory.display}.`,
        `4. **Production begins at our factory.** Ready to ship in 45 days, after 51 quality checks. Pay ${dispatch.display} before shipping.`,
        '5. **Move in.** Our team brings your home to life in 15 days, with a 30-year warranty.'].join('\n');
      const steps = [
        ['Meet your designer', 'Share how you live and your floor plan, at a studio or on a video call. You get 3D designs and a quote.', ''],
        ['Book your order', 'Confirm the design direction you want to take forward.', `Pay ${book.display}`],
        ['Finalise your design', 'Measure, mask the site and lock the design.', `Pay the next ${design.display}`],
        ['Send designs to factory', 'Production starts in our factory.', `Pay ${factory.display}`],
        ['Kick off dispatch', 'Everything ships to your home and installation begins.', `Pay ${dispatch.display}`],
        ['Installation and handover', 'Our team installs, runs final checks and hands over your home.', ''],
      ];
      return `## ${await md(b.heading)}\n\n${steps.map(([t, d, pay], i) => `${i + 1}. **${t}.** ${d}${pay ? ` ${pay}.` : ''}`).join('\n')}`;
    }
    case 'payments': {
      const f = await Promise.all(['pay_book', 'pay_design', 'pay_factory', 'pay_dispatch'].map(fact));
      return `## ${await md(b.heading)}\n\n${table(['Step', 'You pay', 'What it starts'], f.map((x) => [x.label, x.display, x.note ?? '']))}`;
    }
    case 'proof': {
      const f = await Promise.all((b.facts as string[]).map(fact));
      return f.map((x) => `- ${x.label}: ${x.display}`).join('\n');
    }
    case 'glance': {
      const f = await Promise.all((b.facts as string[]).map(fact));
      const n = (b.studiosIn as string[]).length ? studiosIn(b.studiosIn).length : 0;
      return [...(n ? [`- ${b.studiosLabel ?? 'Studios'}: ${n}`] : []), ...f.map((x) => `- ${x.label}: ${x.display}`)].join('\n');
    }
    case 'cityStudios': {
      const list = studiosIn(b.cities);
      return [`## ${await md(b.heading)}`, '', ...(b.sub ? [await md(b.sub), ''] : []), ...list.map((x) => `- **${x.name}**: ${x.address}. ${hoursText(x)}.${x.phone ? ` Call ${x.phoneDisplay}.` : ''} Map: ${x.maps}`), '', `Book a visit: ${abs('/studio-visit')}`].join('\n');
    }
    case 'areas':
      return [`## ${await md(b.heading)}`, '', ...(b.intro ? [await md(b.intro), ''] : []), areasIn(b.cities).join(', ') + '.'].join('\n');
    case 'studioNetwork': {
      const cities = citiesByCount();
      return [
        `## ${await md(b.heading)}`, '', await md(b.sub), '',
        `${NETWORK.count} studios in ${NETWORK.cityCount} cities:`, '',
        ...cities.map((c) => `- ${c.name} (${c.studios.length}): ${c.studios.map((x) => x.area).join(', ')}`), '',
        ...Object.values(CITY_PAGES).map((c) => `- Home interiors in ${c.label}: ${abs(c.path)}`),
      ].join('\n');
    }
    case 'gallery': {
      const looks = (await getCollection('looks')).filter((l) => l.data.room === b.room);
      return [`## ${await md(b.heading)}`, '', ...looks.map((l) => `- [${l.data.name}](${l.data.pageUrl})`)].join('\n');
    }
    case 'studio': {
      const s = (await getEntry('studios', b.studio))!.data;
      const phone = await fact(s.phoneFact);
      return [
        `## ${b.heading ? await md(b.heading) : s.name}`,
        '',
        `- Address: ${s.street}, ${s.city} ${s.postalCode}, ${s.region}`,
        `- Open: ${s.hours.days}, ${s.hours.opens} to ${s.hours.closes}`,
        `- Call: ${phone.display}`,
        `- Close to: ${s.nearby.join(', ')}`,
        `- Book a visit: ${abs('/studio-visit')}`,
        '',
        'What happens in a visit:',
        ...s.visit.map((v) => `- ${v}`),
      ].join('\n');
    }
    default: {
      const t = TOOL[b.type];
      if (!t) return '';
      const head = b.heading ? `## ${await md(b.heading)}\n\n` : '';
      const sub = b.sub ?? b.body;
      return `${head}${sub ? `${await md(sub)}\n\n` : ''}Tool: ${t.what} ${abs(t.path)}`;
    }
  }
}

export async function pageMarkdown(p: CollectionEntry<'pages'>): Promise<string> {
  const d = p.data;
  const reviewer = (await getEntry(d.reviewedBy))!;
  const shown = reviewerReal(reviewer.data);   // the markdown copy is for machines: a placeholder reviewer is never named
  const head = [
    `# ${(await plain(d.title)).split(' | ')[0]}`,
    '',
    `> ${await md(d.description)}`,
    '',
    `URL: ${abs(d.path)}`,
    `Updated: ${d.reviewedOn}${shown ? `. Reviewed by ${reviewer.data.name}, ${reviewer.data.role} (${abs(`/reviewers/${reviewer.id}`)})` : ''}`,
  ];
  const body = (await Promise.all(d.blocks.map(block))).filter(Boolean);
  // The page's H1 sits in its first block; in markdown the title already says it.
  return [...head, '', ...body.flatMap((x) => [x, ''])].join('\n').replace(/\n{3,}/g, '\n\n');
}

/** Every question the pages answer, with a link straight to it. */
export async function answers() {
  const pages = (await getCollection('pages')).filter((p) => p.data.indexable);
  const out: { question: string; raw: string; answer: string; rawAnswer: string; path: string; url: string; page: string; updated: string; reviewer: string }[] = [];
  for (const p of pages) {
    const page = (await plain(p.data.title)).split(' | ')[0];
    for (const b of p.data.blocks as any[]) {
      const pairs = b.type === 'answer' ? [{ q: b.question, a: b.answer }] : b.type === 'faq' ? b.items : [];
      for (const x of pairs) out.push({ question: await md(x.q), raw: x.q, answer: await md(x.a), rawAnswer: x.a, path: p.data.path, url: `${abs(p.data.path)}#${anchor(x.q)}`, page, updated: p.data.reviewedOn, reviewer: p.data.reviewedBy.id });
    }
  }
  return out;
}

/** Path of a page's markdown copy. */
export const mdPath = (path: string) => (path === '/' ? '/index.md' : `${path}.md`);
