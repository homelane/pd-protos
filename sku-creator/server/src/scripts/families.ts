// One code per family (PD, 19 Oct 2026: "Let's drop the width from the code so that one code covers the entire range of
// the family ... whatever is duplicate needs to go back"). services/families.ts groups the library-module SKUs.
//   npm run families -w server                plan: each family's code, the SKU that carries it, the duplicates
//   npm run families -w server -- apply       re-code each family's SKU to its family code and name (old codes stay aliases)
//   npm run families -w server -- propose     propose closing each live duplicate to new designs (the Category team makes it)
//   npm run families -w server -- swap <FAMILY> <CODE>   move the family's code to another of its SKUs
// A draft or a SKU in review that duplicates a family is listed for the Category team to send back: only a checker can.
import { ACTOR, call } from './lib/api.js';

interface Member { id: string; code: string; name: string; status: string; state: string; width_mm: number | null; height_mm: number | null; depth_mm: number | null; price: number | null; quoted: number; ranges: Record<string, string | null> }
interface Family { code: string; name: string; module: string; primary: Member; others: Member[]; recode: boolean }

const what = process.argv[2] ?? 'plan';
const fams = await call<Family[]>('GET', '/api/families');
const size = (m: Member) => `${m.width_mm}x${m.height_mm}x${m.depth_mm}`;
const rs = (m: Member) => Object.values(m.ranges).filter(Boolean).join(', ');
if (what === 'plan') {
  for (const f of fams) {
    const mark = f.primary.code === f.code ? '  ' : '->';
    console.log(`${f.code.padEnd(26)} ${mark} ${f.primary.code.padEnd(26)} ${f.primary.status.padEnd(8)} ${rs(f.primary)}`);
    for (const o of f.others) console.log(`${''.padEnd(30)}duplicate ${o.code} (${o.status}, ${o.state.replace('_', ' ')}, ${size(o)}, ₹${o.price ?? '-'})`);
  }
  console.log(`${fams.length} families; ${fams.filter((f) => f.primary.code !== f.code).length} to re-code; ${fams.reduce((a, f) => a + f.others.length, 0)} duplicates`);
} else if (what === 'apply') {
  let n = 0;
  for (const f of fams.filter((x) => x.recode)) {
    try {
      const r = await call<{ code: string; name: string }>('POST', '/api/families/recode', { sku_id: f.primary.id, code: f.code, name: f.name, reason: 'one code per family (PD, 19 Oct 2026); its sizes are its ranges and steps' });
      n++; console.log(`${f.primary.code} -> ${r.code}  ${r.name}`);
    } catch (e) { console.log(`${f.primary.code}: ${(e as Error).message}`); }
  }
  console.log(`${n} re-coded as ${ACTOR}; old codes kept as aliases`);
} else if (what === 'propose') {
  for (const f of fams) for (const o of f.others) {
    if (o.status !== 'current') { console.log(`send back (Category team): ${o.code}, ${o.state.replace('_', ' ')}, duplicates ${f.code}`); continue; }
    try {
      const r = await call<{ id: number }>('POST', '/api/control/switches', { ref: `sku:${o.code}`, to: 'closed_new', source: 'sim',
        reason: `Duplicates ${f.code} (one code per family, PD 19 Oct 2026): ${f.code} covers ${rs(f.primary)}; this one is ${size(o)} at ₹${o.price ?? '-'} against ₹${f.primary.price ?? '-'}.` });
      console.log(`proposed no. ${r.id}: close ${o.code} to new designs (duplicates ${f.code})`);
    } catch (e) { console.log(`${o.code}: ${(e as Error).message}`); }
  }
} else if (what === 'swap') {
  const [family, carrier] = process.argv.slice(3);
  if (!family || !carrier) { console.error('Usage: families swap <FAMILY> <CODE>'); process.exit(2); }
  const r = await call<{ family: string; carrier: string; was?: { code: string }; unchanged?: boolean }>('POST', '/api/families/swap', { family, carrier });
  console.log(r.unchanged ? `${carrier} carries ${family} already` : `${family} is carried by ${carrier} now${r.was ? `; the SKU that had it is ${r.was.code} again` : ''}`);
} else { console.error('Usage: families [plan | apply | propose | swap <FAMILY> <CODE>]'); process.exit(2); }
