// AEO + gate checks on the built site. Run after `astro build`:
//   node scripts/check.mjs
// Fails (exit 1) on: a gated price in public output, internal notes (sources,
// approval status, prototype wording) on a customer page, a page without exactly
// one H1, broken JSON-LD, an FAQ answer in JSON-LD that the page does not show, a
// page over its speed budget (script up front, React before use, full-size remote photos),
// or machine-readable output that names a placeholder reviewer or the other brand.
import { readFile, readdir, writeFile, mkdir, stat } from 'node:fs/promises';
import { join, relative, extname } from 'node:path';

import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
// The same checks for each brand (src/brand.ts): BRAND=designcafe checks dist-dc and DesignCafe's content.
const BRAND = process.env.BRAND === 'designcafe' ? 'designcafe' : 'homelane';
const DC = BRAND === 'designcafe';
const NAME = DC ? 'DesignCafe' : 'HomeLane';
// CHECK_DIST checks another output folder (scripts/vercel-build.mjs points it at Vercel's static files).
const DIST = process.env.CHECK_DIST ?? join(ROOT, DC ? 'dist-dc/client' : 'dist/client');
const CONTENT = DC ? 'src/content/designcafe' : 'src/content';
const errors = [];
const warnings = [];
const rows = [];

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else out.push(p);
  }
  return out;
}

// 1. Gated values must never reach public output.
const rates = JSON.parse(await readFile(join(ROOT, 'src/server/gated/rates.json'), 'utf8'));
const designs = JSON.parse(await readFile(join(ROOT, 'src/server/gated/designs.json'), 'utf8'));
const gatedNums = new Set();
for (const room of Object.values(rates.rooms)) for (const band of ['small', 'large']) for (const t of ['essential', 'comfort', 'luxury']) (room[band][t] ?? []).forEach((n) => gatedNums.add(n));
for (const d of designs.designs) { gatedNums.add(d.units); gatedNums.add(d.full); Object.values(d.perUnit).forEach((n) => n && gatedNums.add(n)); }
const variants = (n) => {
  const v = [String(n), n.toLocaleString('en-IN')];
  if (n >= 1e5) {
    const l = Math.round((n / 1e5) * 10) / 10;
    v.push(`₹${l}L`, `₹${String(l).replace(/\.0$/, '')}L`);
  }
  return [...new Set(v)];
};
const needles = [...gatedNums].flatMap((n) => variants(n).map((s) => ({ n, s })));
// Short lakh forms like ₹3L also occur in honest copy only if a page types a price,
// so they are checked too; 5-digit raw numbers are checked only as whole tokens.

// HomeLane's own published ranges (approved facts, PD's decision of 11 Oct 2026) may round
// to the same lakh as a gated design. They are taken out before scanning, as exact phrases
// only; a gated value anywhere else still fails the build.
// DesignCafe's published ranges are public on designcafe.com whatever their approval state, and it has no gated rates.
// HomeLane's approved brand figures (55,000+ homes delivered) are public counts, not prices, and may equal a gated number.
const published = JSON.parse(await readFile(join(ROOT, CONTENT, 'data/facts.json'), 'utf8'))
  .filter((f) => ((f.status === 'approved' || DC) && ['Published prices', 'Payment terms'].includes(f.group)) || (f.status === 'approved' && f.group === 'Brand' && f.display))
  // DesignCafe's notes on its published prices quote designcafe.com too (the kitchen breakdown)
  .flatMap((f) => (DC && f.note ? [f.display, f.note.replace(/\.$/, '')] : [f.display]))
  .sort((a, b) => b.length - a.length);
const files = (await walk(DIST)).filter((f) => ['.html', '.js', '.css', '.txt', '.xml', '.json'].includes(extname(f)));
for (const f of files) {
  let body = await readFile(f, 'utf8');
  for (const p of published) body = body.split(p).join(' ');
  for (const { n, s } of needles) {
    const re = new RegExp(`(?<![\\d.,])${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\d,])`);
    if (re.test(body)) errors.push(`Gated value ${s} (from ${n}) found in public file ${relative(DIST, f)}`);
  }
  if (/"_about":\s*"GATED/.test(body)) errors.push(`Gated data file contents found in ${relative(DIST, f)}`);
}

// 2. Page structure and structured data, from the raw HTML (what crawlers get).
const pages = files.filter((f) => f.endsWith('.html'));
for (const f of pages) {
  const html = await readFile(f, 'utf8');
  const path = '/' + relative(DIST, f).replace(/index\.html$/, '').replace(/\/$/, '');
  const h1 = (html.match(/<h1[\s>]/g) ?? []).length;
  if (h1 !== 1) errors.push(`${path}: ${h1} H1 elements (expected 1)`);
  const ld = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => m[1]);
  let types = [];
  let faq = [];
  for (const raw of ld) {
    try {
      const j = JSON.parse(raw);
      for (const node of j['@graph'] ?? [j]) {
        types.push(node['@type']);
        if (node['@type'] === 'FAQPage') faq = node.mainEntity.map((q) => q.acceptedAnswer.text);
      }
    } catch (e) {
      errors.push(`${path}: JSON-LD does not parse (${e.message})`);
    }
  }
  const text = html
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ');
  for (const a of faq) if (!text.includes(a.slice(0, 80))) errors.push(`${path}: FAQ answer in JSON-LD not visible on the page: "${a.slice(0, 60)}..."`);
  const scripts = (html.match(/<script\b/g) ?? []).length;
  const islands = (html.match(/<astro-island/g) ?? []).length;
  const kb = Math.round(Buffer.byteLength(html) / 1024);
  const textPct = Math.round((100 * text.length) / html.length);
  const INTERNAL = [/awaiting/i, /PD approval/i, /\bPD's\b/, /\bSources?:/, /Timeline Alterego/i, /OMS template/i, /data-status=/, /to be confirmed/i, /prototype/i, /placeholder rate/i, /\/facts\b|\/internal\b/];
  // Scan what a customer or crawler reads: markup, text and island props, not framework scripts.
  const scan = html.replace(/<script[\s\S]*?<\/script>/g, '');
  const leaks = INTERNAL.filter((re) => re.test(scan)).map((re) => re.source);
  if (leaks.length) errors.push(`${path}: internal notes on a customer page (${leaks.join(', ')})`);
  const desc = /<meta name="description" content="[^"]{50,}/.test(html);
  if (!desc) warnings.push(`${path}: meta description missing or short`);
  if (kb > 120) warnings.push(`${path}: HTML is ${kb}KB (budget 120KB)`);
  // Speed budget: what a page costs before anyone taps anything.
  const srcs = [...html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g), ...html.matchAll(/<link rel="modulepreload" href="([^"]+)"/g)].map((m) => m[1]);
  let jsBytes = [...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g)].reduce((n, m) => n + Buffer.byteLength(m[1]), 0);
  for (const s of srcs) { try { jsBytes += (await stat(join(DIST, s))).size; } catch {} }
  const upfront = Math.round(jsBytes / 102.4) / 10;
  if (srcs.some((s) => /\/client\.[\w-]+\.js$/.test(s)) || /client="(load|idle|visible|media)"/.test(html)) errors.push(`${path}: React loads before anyone uses it (use client:assistant)`);
  if (jsBytes > 16 * 1024) errors.push(`${path}: ${upfront}KB of script up front (budget 16KB)`);
  const imgs = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
  for (const i of imgs) {
    if (/src="https?:\/\//.test(i)) errors.push(`${path}: remote photo served full size (use Photo.astro): ${i.slice(0, 80)}`);
    if (!/\bwidth=/.test(i) || !/\bheight=/.test(i)) warnings.push(`${path}: image without width and height (the page jumps as it loads)`);
  }
  rows.push({ path, kb, upfront, textPct, scripts, islands, types: [...new Set(types)].join(', '), faq: faq.length, internal: leaks.length, noindex: /noindex/.test(html) });
}

// 3. Made-up content stays local (PD, 13 Oct 2026). A made-up family's story page is never
// indexed; with DEPLOY=1 (a build meant to go online) any made-up story or placeholder
// reviewer fails the build.
const madeUp = [];
for (const f of (await walk(join(ROOT, CONTENT, 'stories')).catch(() => [])).filter((x) => x.endsWith('.yaml'))) {
  if (!/^placeholder:\s*true/m.test(await readFile(f, 'utf8'))) continue;
  const slug = f.split('/').pop().replace(/\.yaml$/, '');
  madeUp.push(`story ${slug}`);
  const page = await readFile(join(DIST, 'homes', slug, 'index.html'), 'utf8').catch(() => '');
  if (page && !/noindex/.test(page)) errors.push(`/homes/${slug}: a made-up family's story must not be indexed`);
}
for (const p of JSON.parse(await readFile(join(ROOT, CONTENT, 'data/people.json'), 'utf8'))) if (p.placeholder) madeUp.push(`reviewer ${p.id}`);
if (madeUp.length && process.env.DEPLOY) errors.push(`Made-up content can't go online; replace it with real, consented content first: ${madeUp.join(', ')}`);

// 3a. Facts PD has flagged as needing a fix must not appear in customer copy.
const factsData = JSON.parse(await readFile(join(ROOT, CONTENT, 'data/facts.json'), 'utf8'));
const flagged = factsData.filter((f) => f.status === 'needs-fix').map((f) => f.id);
for (const f of (await walk(join(ROOT, CONTENT, 'pages'))).filter((x) => x.endsWith('.yaml'))) {
  const src = await readFile(f, 'utf8');
  for (const id of flagged) if (src.includes(`{fact:${id}}`)) errors.push(`${relative(ROOT, f)}: uses fact "${id}", which PD flagged as needing a fix`);
}

// 3. Copy lint on the content source.
const content = (await walk(join(ROOT, CONTENT, 'pages'))).filter((f) => f.endsWith('.yaml'));
// DesignCafe's Creative Standards: words that never lead a headline, and CTAs outside its invitational voice
const DC_BANNED = /\b(free|easy|quick|fastest|lowest|save|discount|package|deal|emi|affordable|hurry|don't miss|made easy|best price|limited time|get a quote|get an estimate|book now)\b/i;
for (const f of content) {
  const src = await readFile(f, 'utf8');
  const lines = src.split('\n');
  lines.forEach((line, i) => {
    if (/^\s*(path|reviewedOn|bhk|image|href|title|canonical|facts|studiosIn|cities|featured)\b|href:/.test(line)) return; // ids, not copy
    if (/[—–]/.test(line)) errors.push(`${relative(ROOT, f)}:${i + 1}: em or en dash (banned in ${NAME} copy)`);
    if (DC && /^\s*-?\s*\{?\s*(heading|title|eyebrow|question|label|q):/.test(line) && DC_BANNED.test(line.replace(/\{fact:[a-z0-9_]+\}/g, ''))) errors.push(`${relative(ROOT, f)}:${i + 1}: a word DesignCafe never puts in a headline or CTA: ${line.trim().slice(0, 90)}`);
    const copy = line.replace(/\{fact:[a-z0-9_]+\}/g, '').replace(/\b\d\s?BHK\b|\b\dBHK\b|\b3D\b|\bPU\b/g, '');
    if (/\d/.test(copy) && !/^\s*-?\s*\{?\s*label:/.test(line)) warnings.push(`${relative(ROOT, f)}:${i + 1}: number typed into copy: ${line.trim().slice(0, 90)}`);
    if (/\b(best|leading|no\.? ?1|number one|cheapest|lowest|top-rated)\b/i.test(copy)) errors.push(`${relative(ROOT, f)}:${i + 1}: unsourced superlative`);
  });
}

// 3b. What machines read: the structured data, the sitemap, the answers feed, the markdown copies and the llms files.
// They never name a placeholder reviewer as if a real person stood behind the answers, and never name the other
// brand; on DesignCafe's build, llms.txt's links speak in its voice like its headlines and CTAs do.
const OTHER = DC ? 'HomeLane' : 'DesignCafe';
const notReal = JSON.parse(await readFile(join(ROOT, CONTENT, 'data/people.json'), 'utf8')).filter((p) => !(p.status === 'approved' && !p.placeholder)).map((p) => p.name);
const machine = (await walk(DIST)).filter((f) => /\.(md|xml)$/.test(f) || /(^|\/)(llms(-full)?\.txt|answers\.json|key-facts\.json)$/.test(f));
for (const f of [...machine, ...pages]) {
  const raw = await readFile(f, 'utf8');
  const html = f.endsWith('.html');
  const body = html ? [...raw.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => m[1]).join('\n') : raw;
  const where = html ? `${relative(DIST, f)} (structured data)` : relative(DIST, f);
  for (const n of notReal) if (body.includes(n)) errors.push(`${where}: names ${n}, a placeholder reviewer, as if real`);
  if ((html || /llms/.test(f)) && body.includes(OTHER)) errors.push(`${where}: names ${OTHER} in ${NAME}'s machine-readable output`);
}
if (DC) {
  const llms = await readFile(join(DIST, 'llms.txt'), 'utf8').catch(() => '');
  for (const m of llms.matchAll(/^- \[([^\]]+)\]/gm)) if (DC_BANNED.test(m[1])) errors.push(`llms.txt: a link DesignCafe never writes: "${m[1]}"`);
}

// Report
const md = [
  '# AEO and gate check',
  '',
  `Run ${new Date().toISOString()} on ${pages.length} pages and ${files.length} public files.`,
  '',
  `**${errors.length} errors, ${warnings.length} warnings.**`,
  '',
  '| Page | HTML KB | Script up front KB | Text % | Scripts | Islands | JSON-LD types | FAQ in LD | Internal notes | noindex |',
  '|---|---|---|---|---|---|---|---|---|---|',
  ...rows.sort((a, b) => a.path.localeCompare(b.path)).map((r) => `| ${r.path} | ${r.kb} | ${r.upfront} | ${r.textPct}% | ${r.scripts} | ${r.islands} | ${r.types} | ${r.faq} | ${r.internal} | ${r.noindex ? 'yes' : ''} |`),
  '',
  '## Errors',
  ...(errors.length ? errors.map((e) => `- ${e}`) : ['- None']),
  '',
  '## Warnings',
  ...(warnings.length ? warnings.map((w) => `- ${w}`) : ['- None']),
  '',
].join('\n');
await mkdir(join(ROOT, 'reports'), { recursive: true });
await writeFile(join(ROOT, DC ? 'reports/aeo-check-dc.md' : 'reports/aeo-check.md'), md);
console.log(md);
process.exit(errors.length ? 1 : 0);
