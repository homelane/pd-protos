// Prices every SKU in a catalogue manifest from its sources and publishes it, so the
// catalogue feed (and anything exported from it) carries only live SKUs.
//   Price: the HomeLane quoted unit price where the quote sample has the same module at the
//   same width and height (a left- or right-hand unit with no line of its own takes its mirror twin's: the
//   same parts, handed the other way; a push-to-open unit with none takes its handle twin's, times what the quotes
//   charge for push to open over a handle at the same size); else the market-rate estimate scaled by the median
//   quote/estimate gap.
//   Evidence: cites the quote table or the rate card, with who asked for it to go live.
//
// Usage: npm run publish:catalogue -w server [-- <manifest.json>]   (API must be running; SKU_API overrides)
//   ACTOR (default "PD via Claude") is recorded on the confirmations and review events.
//   Maker-checker: versions are sent for Category check; CHECKER=<name on the Category team, not ACTOR> approves them too.

import fs from 'node:fs';
import path from 'node:path';
import { toDraft, upsertEv, type Sku, type VersionFull } from '@sku/core';
import { ACTOR, call } from './lib/api.js';

// maker-checker: a Category checker (CHECKER, never the maker) approves; without one, versions wait for Category check
const CHECKER = process.env.CHECKER;
const root = path.resolve(import.meta.dirname, '../../..');
const manifestPath = path.resolve(process.argv[2] ?? path.join(root, 'catalogues/starter.json'));
const QUOTES = 'catalogues/quote-prices-2026-04.csv';
// ONLY=CODE,CODE prices and sends just those SKUs; the estimate factor still comes from the whole manifest
const ONLY = new Set((process.env.ONLY ?? '').split(',').map((x) => x.trim()).filter(Boolean));

interface Item { sku_id: string; sku_code: string; module_id: number; module_code: string }
interface Bundle { sku: Sku; version: VersionFull; references: { id: string; title: string; source_path: string | null }[]; validation: { level: string; code: string; message: string }[] }

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
// the quote PDFs drop ligatures (tt, ti, ft, fi, fl), so names are compared with those letters removed
const norm = (s: string) => s.toLowerCase().replace(/[tfil]/g, '').replace(/[^a-z0-9]+/g, '');
// the same unit handed the other way ("... - Left" <-> "... - Right")
const mirrorOf = (s: string) => s.replace(/\b(left|right)\b/gi, (m) => ({ left: 'right', right: 'left' } as Record<string, string>)[m.toLowerCase()].replace(/^./, (c) => (m[0] === m[0].toUpperCase() ? c.toUpperCase() : c)));

const quotes = fs.readFileSync(path.join(root, QUOTES), 'utf8').split('\n').slice(2).filter(Boolean).map((l) => {
  const c = l.match(/("([^"]|"")*"|[^,]*)(,|$)/g)!.map((x) => x.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"'));
  return { quote: c[0], code: c[1], name: c[2], w: Number(c[4]), d: Number(c[5]), h: Number(c[6]), qty: Number(c[7]), price: Number(c[8]) };
});

// the same unit opening by a push instead of a handle ("Loft Frame and Shutter Pushed Open-2S" <-> "Loft Frame and Shutter-2S"),
// and what HomeLane's quotes charge for that: each push-open line over the handle line for the same unit at the same size
const PUSH_RE = /\s*\bpush(?:ed)?\s+(?:to\s+)?open\b/i;
const handleOf = (s: string) => s.replace(PUSH_RE, '').replace(/\s+/g, ' ').trim();
const sameAs = (name: string, w: number, h: number) => quotes.filter((q) => !PUSH_RE.test(q.name) && norm(q.name) === norm(name) && q.w === w && q.h === h);
const pushPairs = quotes.filter((q) => PUSH_RE.test(q.name)).flatMap((q) => {
  const h = sameAs(handleOf(q.name), q.w, q.h);
  return h.length ? [{ q, handle: Math.round(median(h.map((x) => x.price))), ratio: q.price / median(h.map((x) => x.price)) }] : [];
});
const pushRatio = pushPairs.length ? Math.round(median(pushPairs.map((p) => p.ratio)) * 1000) / 1000 : null;
const pushBasis = pushPairs.map((p) => `${p.q.quote} ${p.q.name} Rs ${p.q.price.toLocaleString('en-IN')} over the handle twin's Rs ${p.handle.toLocaleString('en-IN')}, ${p.q.w} x ${p.q.h}`).join('; ');

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as { items: Item[] };
const plan: { it: Item; b: Bundle; est: number; quoted: number | null; lines: typeof quotes; mirrored: boolean; pushed: boolean }[] = [];
for (const it of manifest.items) {
  const b = await call<Bundle>('GET', `/api/skus/${it.sku_id}`);
  const mod = await call<{ name: string }>('GET', `/api/modules/${it.module_id}`);
  const v = b.version;
  // compare the module's own size (its parameters), not the overall size, which includes legs and skirting
  const param = (k: string) => Number(v.parameters.find((p) => p.key === k)?.default_value ?? NaN);
  const W = param('width_mm'), H = param('height_mm');
  let lines = quotes.filter((q) => norm(q.name) === norm(mod.name) && q.w === W && q.h === H), mirrored = false, pushed = false;
  if (!lines.length && /\b(left|right)\b/i.test(mod.name)) {
    lines = quotes.filter((q) => norm(q.name) === norm(mirrorOf(mod.name)) && q.w === W && q.h === H);
    mirrored = lines.length > 0;
  }
  if (!lines.length && PUSH_RE.test(mod.name) && pushRatio) {
    lines = sameAs(handleOf(mod.name), W, H);
    pushed = lines.length > 0;
  }
  const est = (await call<{ mrp: number }>('GET', `/api/versions/${v.id}/costing.json`)).mrp;
  const base = lines.length ? median(lines.map((l) => l.price)) : null;
  plan.push({ it, b, est, quoted: base == null ? null : Math.round(pushed ? base * pushRatio! : base), lines, mirrored, pushed });
}
// the gap between quotes and estimates, from the units quoted themselves (a mirrored price is its twin's again)
const pairs = plan.filter((p) => p.quoted && !p.mirrored && !p.pushed).map((p) => p.quoted! / p.est);
const factor = Math.round(median(pairs) * 100) / 100;
console.log(`${plan.length} SKUs; ${pairs.length} priced from quotes; others = estimate x${factor}\n`);

const now = new Date().toISOString();
for (const p of plan) {
  const { it, est, quoted, lines, mirrored, pushed } = p;
  if (ONLY.size && !ONLY.has(it.sku_code)) continue;
  let b = p.b;
  const mrp = quoted ?? Math.round((est * factor) / 100) * 100;
  if (b.version.state === 'published') {
    // a live price that no longer matches its source gets a new version, not an edit
    if ((b.version.pricing as { mrp?: number }).mrp === mrp) { console.log(`${it.sku_code.padEnd(22)} live, unchanged`); continue; }
    b = await call<Bundle>('POST', `/api/skus/${b.sku.id}/new-version`, {});
  }
  const v = b.version;
  if (v.state !== 'draft') { console.log(`${it.sku_code.padEnd(22)} ${v.state}, skipped`); continue; }
  let refs = b.references;
  if (quoted && !refs.some((r) => r.source_path === QUOTES)) {
    refs = (await call<Bundle>('POST', `/api/skus/${b.sku.id}/references`, {
      ref_type: 'other', title: 'HomeLane quote samples, Apr 2026 price version', source_path: QUOTES,
      notes: 'Module lines from three sample quotes (customer details removed). Unit price = line price / qty, GST-inclusive list before discount.',
    })).references;
  }
  const quoteRef = refs.find((r) => r.source_path === QUOTES), rateRef = refs.find((r) => /rate card/i.test(r.title));
  const d = toDraft(b.sku, v);
  d.body.pricing_model = 'fixed';
  d.body.pricing = { mrp };
  upsertEv(d.body, quoted
    ? { field_path: 'pricing', value: { mrp }, reference_id: quoteRef!.id, method: 'manual', confidence: 'high',
        locator: `${lines.map((l) => l.quote).join(', ')}: ${lines[0].name}, ${lines[0].w} x ${lines[0].d} x ${lines[0].h}${mirrored ? ', its mirror twin (the same parts, handed the other way)' : ''}${pushed ? `, its handle twin, x${pushRatio} for push to open (${pushBasis})` : ''}`,
        quote: `Rs ${lines.map((l) => l.price.toLocaleString('en-IN')).join(' / ')} a unit${pushed ? ` with a handle; Rs ${mrp.toLocaleString('en-IN')} pushed open` : ''}`, confirmed_by: ACTOR, confirmed_at: now }
    : { field_path: 'pricing', value: { mrp }, reference_id: rateRef?.id ?? null, method: 'manual', confidence: 'medium',
        locator: `market-rate estimate Rs ${est.toLocaleString('en-IN')} x${factor} (median gap to ${pairs.length} quoted modules)`,
        quote: null, confirmed_by: ACTOR, confirmed_at: now });
  await call('PUT', `/api/versions/${v.id}`, { sku: d.sku, version: d.body });
  const basis = quoted ? `quoted${mirrored ? ' as its mirror twin' : pushed ? ` as its handle twin x${pushRatio} for push to open` : ''} (${lines.length} line${lines.length > 1 ? 's' : ''})` : `estimate x${factor}`;
  // HOLD=1 prices the draft and keeps it a draft (thumbnails first), for submit-drafts to send later
  if (process.env.HOLD === '1') { console.log(`${it.sku_code.padEnd(22)} priced, held v${v.version_no} Rs ${String(mrp.toLocaleString('en-IN')).padStart(9)}  ${basis}`); continue; }
  try {
    await call('POST', `/api/versions/${v.id}/submit`, { comment: `Starter catalogue: priced at Rs ${mrp.toLocaleString('en-IN')} (${basis})` });
    if (CHECKER) await call('POST', `/api/versions/${v.id}/publish`, { comment: 'Published for the SpaceCraft design plans' }, CHECKER);
    console.log(`${it.sku_code.padEnd(22)} ${CHECKER ? 'live' : 'to check'} v${v.version_no} Rs ${String(mrp.toLocaleString('en-IN')).padStart(9)}  ${basis}`);
  } catch (e) {
    console.log(`${it.sku_code.padEnd(22)} NOT published: ${(e as Error).message}`);
  }
}
