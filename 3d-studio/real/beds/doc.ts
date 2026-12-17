// docs/bed-rules.md, written from the rulebook (rules.ts): the rules a person reads are the rules the code checks.
//   npm run rules:doc
import fs from 'node:fs';
import path from 'node:path';
import { BED, BED_RULES_VERSION, RULES } from './rules.ts';

export function bedRulesDoc(): string {
  const areas = [...new Set(RULES.map((r) => r.area))];
  const lines: string[] = [
    '# The bed rulebook',
    '',
    `*Written from \`real/beds/rules.ts\` by \`npm run rules:doc\`; change a rule there, never here. Rules ${BED_RULES_VERSION}.*`,
    '',
    'Every bed the 3D Studio dresses follows these rules, whoever or whatever makes it. The dressing',
    '(`real/beds/dress.ts`) takes every number from the rulebook, and each bed is checked against every rule before the',
    'studio keeps it. A bed that fails a **must** is marked failed, with the rule\'s words. A **should** is reported and',
    'the bed is kept.',
    '',
    '## How a bed is made',
    '',
    '1. **The frame** is the SKU\'s own design in SKU Creator V2, at its own settings, its bedding off. Every part is rebuilt',
    '   in detail: cushions rounded and puffed, tufted pads domed, posts turned.',
    '2. **The fabrics** are scans (Poly Haven, CC0), tinted to the SKU\'s colour at their real size.',
    '3. **The bedding** goes on the design\'s own mattress platform: mattress and fitted sheet, quilted comforter turned down,',
    '   sleeping pillows, cushions, a throw. Its colours come from the frame\'s.',
    '4. **The room\'s shading** is baked on and smoothed.',
    '5. **The file** is checked against the budget. Over it, the frame is drawn again at lower detail until it fits.',
    '6. **Every rule** is checked; the results go with the model.',
    '',
    '## The rules',
    '',
  ];
  for (const a of areas) {
    lines.push(`### ${a}`, '', '| Rule | | Why |', '|---|---|---|');
    for (const r of RULES.filter((x) => x.area === a)) lines.push(`| ${r.rule} | ${r.severity === 'must' ? '**must**' : 'should'} | ${r.why} |`);
    lines.push('');
  }
  lines.push('## The numbers', '', 'In millimetres unless said. `BED` in `real/beds/rules.ts`.', '', '```json', JSON.stringify(BED, null, 2), '```', '',
    '## Making a bed another way', '',
    '- **In the studio:** open it. The Real view dresses it by these rules and shows each result.',
    '- **A sweep:** `npm run real:check` dresses a sample of V2\'s live beds and lists every failure; `-- --all` takes every bed, `-- <code>` one.',
    '- **By hand or by an agent:** build it with `dressBed` (`real/beds/dress.ts`). A bed made any other way is measured',
    '  into `BedFacts` and passed to `checkBed`, and must pass every must.',
    '- **A new rule or number:** change `rules.ts`, run `npm run rules:doc`, `npm test`, and `npm run real:check`.', '');
  return lines.join('\n');
}

export const DOC = path.resolve(import.meta.dirname, '../../docs/bed-rules.md');
if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  fs.mkdirSync(path.dirname(DOC), { recursive: true });
  fs.writeFileSync(DOC, bedRulesDoc());
  console.log(`${path.relative(process.cwd(), DOC)}: ${RULES.length} rules, ${BED_RULES_VERSION}`);
}
