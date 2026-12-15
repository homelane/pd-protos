// The quote source: the one place that knows where quotes and customer progress come from.
// Today: a mock backend (seeded from the sample PDFs + data/mock-oms.json) and PDF uploads held in memory.
// Later: replace mockBackend with the SpaceCraft quote API and the OMS; nothing else changes.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parseQuotePdf } from '../parse/quotePdf.js';

export function createQuoteSource(dataDir) {
  const seedDir = join(dataDir, 'seed', 'quotes');
  const quotes = new Map();
  if (existsSync(seedDir)) {
    for (const f of readdirSync(seedDir).filter((x) => x.endsWith('.json'))) {
      const q = JSON.parse(readFileSync(join(seedDir, f), 'utf8'));
      quotes.set(q.quoteUuid, q);
    }
  }
  const oms = JSON.parse(readFileSync(join(dataDir, 'mock-oms.json'), 'utf8'));
  const customers = new Map(oms.customers.map((c) => [c.customerId.toLowerCase(), c]));
  const uploads = new Map(); // quoteUuid → quote, for this server session only

  const quoteMeta = (c, uuid) => c?.quotes.find((x) => x.quoteUuid === uuid) ?? null;

  function withMeta(q) {
    const c = customers.get(String(q.customerId).toLowerCase());
    const meta = quoteMeta(c, q.quoteUuid);
    return { ...q, versionLabel: meta?.versionLabel ?? q.versionLabel ?? null, createdAt: meta?.createdAt ?? q.createdAt ?? null };
  }

  function customerRecord(c) {
    const listed = c.quotes.map((m) => quotes.get(m.quoteUuid)).filter(Boolean);
    const uploaded = [...uploads.values()].filter((q) => q.customerId.toLowerCase() === c.customerId.toLowerCase() && !c.quotes.some((m) => m.quoteUuid === q.quoteUuid));
    const all = [...listed, ...uploaded].map(withMeta);
    const first = all[0];
    return {
      customerId: c.customerId,
      name: first?.customerName ?? null,
      property: first?.property ?? null,
      stage: c.stage,
      stageLabel: c.stageLabel,
      moveInDate: c.moveInDate ?? null,
      moveInReason: c.moveInReason ?? null,
      bookedQuoteUuid: c.bookedQuoteUuid,
      actuals: c.actuals ?? {},
      comparisonOpen: !c.actuals?.r2p,
      quotes: all.map((q) => ({
        quoteUuid: q.quoteUuid, versionLabel: q.versionLabel, createdAt: q.createdAt, source: q.source?.kind,
        finalQuoteValue: q.summary?.finalQuoteValue, priceVersion: q.priceVersion, validTill: q.validTill,
        rooms: q.rooms.length, booked: q.quoteUuid === c.bookedQuoteUuid,
      })),
    };
  }

  return {
    searchCustomers(query = '') {
      const s = String(query).trim().toLowerCase();
      return [...customers.values()].map(customerRecord).filter((c) => !s ||
        c.customerId.toLowerCase().includes(s) || (c.name || '').toLowerCase().includes(s) || (c.property?.name || '').toLowerCase().includes(s))
        .map(({ actuals, quotes: qs, ...rest }) => ({ ...rest, quoteCount: qs.length }));
    },
    getCustomer(customerId) {
      const c = customers.get(String(customerId).toLowerCase());
      if (c) return customerRecord(c);
      // A customer known only from an uploaded PDF: no OMS history.
      const up = [...uploads.values()].filter((q) => q.customerId.toLowerCase() === String(customerId).toLowerCase());
      if (!up.length) return null;
      return customerRecord({ customerId: up[0].customerId, stage: 'unknown', stageLabel: 'Not in the OMS (uploaded quote)', actuals: {}, bookedQuoteUuid: null, quotes: [] });
    },
    getQuote(quoteUuid) {
      const q = quotes.get(quoteUuid) ?? uploads.get(quoteUuid);
      return q ? withMeta(q) : null;
    },
    async addUpload(buffer, fileName) {
      const q = await parseQuotePdf(buffer, { fileName });
      q.source = { ...q.source, kind: 'upload', fileName };
      if (!q.quoteUuid) q.quoteUuid = `upload-${Date.now().toString(36)}`;
      q.versionLabel = q.versionLabel ?? `Uploaded: ${fileName}`;
      q.createdAt = q.createdAt ?? new Date().toISOString();
      uploads.set(q.quoteUuid, q);
      return withMeta(q);
    },
    rememberQuote(q) { if (q?.quoteUuid && !quotes.has(q.quoteUuid)) uploads.set(q.quoteUuid, q); },
  };
}
