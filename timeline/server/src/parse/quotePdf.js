// Parses a SpaceCraft quotation PDF into the normalised Quote shape (see ../model/quote.js).
// Deterministic: rows are recovered from font size, weight and x position, each item anchored on its ₹ price.
import { openPdf, pageLines, pageLinks } from './pdfText.js';
import { cityFromCustomerId, normaliseRoom } from '../model/quote.js';

const SECTIONS = {
  'Fitted Furniture': 'fitted',
  'Loose Furniture': 'loose',
  'Appliances & Decor': 'appliances',
  Services: 'services',
  Props: 'props',
};
const COLUMN_KEYS = [
  [/^Product Name/i, 'name'],
  [/^Cabinet Material/i, 'cabinet'],
  [/^Shutter Finish/i, 'shutter'],
  [/^Dimension/i, 'dims'],
  [/^(Total )?Qty/i, 'qty'],
  [/^Price/i, 'price'],
  [/^Brand/i, 'brand'],
  [/^Category/i, 'category'],
  [/^Product Code/i, 'code'],
];
// Used only if a group has no header row (should not happen in this template).
const DEFAULT_COLUMNS = [
  { key: 'cabinet', cx: 302 }, { key: 'shutter', cx: 416 }, { key: 'dims', cx: 530 }, { key: 'qty', cx: 606 },
];
const NAME_MAX_X = 245;
const PRICE_MIN_X = 690;

export const money = (s) => {
  const digits = String(s ?? '').replace(/[^\d.]/g, '');
  return digits ? Math.round(Number(digits)) : 0;
};

function clusterRows(lines, tol = 1.3) {
  const rows = [];
  for (const l of lines) {
    const row = rows[rows.length - 1];
    if (row && l.y - row.y0 <= tol) row.lines.push(l);
    else rows.push({ y0: l.y, lines: [l] });
  }
  return rows.map((r) => r.lines.sort((a, b) => a.x - b.x));
}

const center = (l) => (l.x + l.x2) / 2;

function joinCell(a, b) {
  if (!a) return b;
  return /[-/]$/.test(a) ? a + b : `${a} ${b}`;
}
const tidy = (s) => (s || '').replace(/\s*\|\s*/g, ' | ').replace(/\s+/g, ' ').trim();

function columnFor(line, cols) {
  if (line.x < NAME_MAX_X) return 'name';
  const candidates = (cols?.length ? cols : DEFAULT_COLUMNS).filter((c) => c.key !== 'name' && c.key !== 'price');
  let best = null;
  for (const c of candidates) {
    const d = Math.abs(center(line) - c.cx);
    if (!best || d < best.d) best = { key: c.key, d };
  }
  return best?.key ?? 'name';
}

// ---------- page 1: header ----------
function parseHeader(lines) {
  const out = {};
  const id = lines.find((l) => /^[A-Za-z]{2,4}-[A-Za-z]-\d{6,}$/.test(l.s));
  out.customerId = id?.s ?? null;
  const hi = lines.find((l) => /^Hi\s/.test(l.s));
  out.customerName = hi ? hi.s.replace(/^Hi\s+/, '').replace(/\s*&\s*Family,?$/i, '').replace(/,$/, '').trim() : null;

  const LABELS = {
    'PROPERTY NAME': 'propertyName', 'TOTAL BUILT-UP AREA': 'builtUpArea', 'PROPERTY CONFIG': 'config',
    'DESIGN EXPERT': 'designer', 'PRICE VERSION': 'priceVersion', 'QUOTE VALID TILL': 'validTill',
    'QUOTE STATUS': 'status', ADDRESS: 'address',
  };
  for (const l of lines) {
    const key = LABELS[l.s];
    if (!key || l.b) continue;
    const v = lines.find((c) => c.b && Math.abs(c.x - l.x) < 4 && c.y > l.y && c.y - l.y < 30);
    out[key] = v ? v.s : null;
  }
  // Relationship managers: bold names under the heading. Phones and emails are deliberately not kept.
  const rmHead = lines.find((l) => /^Relationship Manager Details/.test(l.s));
  out.relationshipManagers = rmHead
    ? lines.filter((l) => l.b && l.sz > 7 && l.sz < 8 && l.y > rmHead.y && l.y < rmHead.y + 60).map((l) => l.s)
    : [];
  return out;
}

// ---------- page 2: room summary + price summary ----------
function parseSummary(lines) {
  const rows = clusterRows(lines);
  const summary = { rooms: [], fee: 0, subTotal: null, discount: null, payable: null };
  const bucket = (cells) => {
    const v = cells.slice(1).map((c) => money(c.s));
    return { modules: v[0], accessories: v[1], appliances: v[2], services: v[3], furniture: v[4], total: v[5] };
  };
  let inTable = false;
  for (const cells of rows) {
    const first = cells[0].s;
    if (first === 'Room Name') { inTable = true; continue; }
    if (first === 'Price Summary') inTable = false;
    if (inTable && cells.length >= 7) {
      if (/^Design & Project Management Fee/.test(first)) summary.fee = money(cells[cells.length - 1].s);
      else if (first === 'Sub Total') summary.subTotal = bucket(cells);
      else if (first === 'Discount') summary.discount = bucket(cells);
      else if (first === 'Total Payable') summary.payable = bucket(cells);
      else summary.rooms.push({ name: first, ...bucket(cells) });
    }
    if (first === 'Total Quote Value') summary.totalQuoteValue = money(cells[cells.length - 1].s);
    if (/Total Discount/.test(first)) summary.totalDiscount = money(cells[cells.length - 1].s);
    if (/^Final Quote Value/.test(first)) summary.finalQuoteValue = money(cells[cells.length - 1].s);
    const gst = first.match(/GST \(@(\d+)%\) amount of ₹\s?([\d,]+)/);
    if (gst) summary.gst = { pct: Number(gst[1]), amount: money(gst[2]) };
  }
  return summary;
}

// ---------- page 3: payment options ----------
function parsePayments(lines) {
  const rows = clusterRows(lines);
  const stages = [];
  const pct = (s) => { const m = String(s).match(/(\d+)%/); return m ? Number(m[1]) : null; };
  for (const cells of rows) {
    if (cells.length < 5) continue;
    const name = cells[0].s;
    if (!/^(Book Order|Design Validation|Production Start|Delivery of Materials|Site Masking|Works Contract)/i.test(name)) continue;
    const [, wwPolicy, wwAmount, decorPolicy, decorAmount, total] = cells.map((c) => c.s);
    stages.push({
      stage: name,
      woodwork: { cumulativePct: pct(wwPolicy), amount: money(wwAmount) },
      decor: { cumulativePct: pct(decorPolicy), amount: money(decorAmount) },
      total: money(total),
    });
  }
  return stages;
}

// ---------- pages 4..n: rooms and line items ----------
function newItem(price) {
  return { name: '', cells: {}, price, tags: [], label: null, children: [], internals: [] };
}

function parseItems(pageRows, warnings) {
  const rooms = [];
  let room = null, section = null, group = null, sub = null, accLeft = 0, item = null, target = null;
  // Column headers print once per block: under the group header for fitted furniture, but above
  // the first group for loose furniture, appliances and services. They hold until the next block.
  let cols = [], lastWasHeader = false;

  const ensureSection = () => {
    if (!section) { section = { kind: 'fitted', name: 'Fitted Furniture', groups: [] }; room?.sections.push(section); }
  };

  for (const { page, rows } of pageRows) {
    for (const row of rows) {
      const isHeader = row.every((l) => l.b && l.sz > 6 && l.sz < 7);
      const wasHeader = lastWasHeader;
      lastWasHeader = isHeader;
      const roomLine = row.find((l) => l.b && l.sz >= 9 && / Summary$/.test(l.s) && l.x < 200);
      if (roomLine) {
        room = { name: roomLine.s.replace(/ Summary$/, '').trim(), total: null, sections: [], page };
        const tot = row.find((l) => /^Total: ₹/.test(l.s));
        if (tot) room.total = money(tot.s);
        rooms.push(room);
        section = group = sub = item = target = null; accLeft = 0;
        continue;
      }
      if (!room) continue;

      const band = row.find((l) => l.b && l.x < 100 && SECTIONS[l.s]);
      if (band) {
        section = { kind: SECTIONS[band.s], name: band.s, groups: [] };
        room.sections.push(section);
        group = sub = item = target = null; accLeft = 0; cols = [];
        continue;
      }
      if (section?.kind === 'props') continue;

      const groupLine = row.find((l) => l.b && l.x < 100 && l.sz > 7 && / - ₹\s?[\d,]+$/.test(l.s));
      if (groupLine) {
        ensureSection();
        const m = groupLine.s.match(/^(.*?) - ₹\s?([\d,]+)$/);
        const [category, subcategory] = m[1].split('|').map((x) => x.trim());
        group = { name: m[1].trim(), category, subcategory: subcategory ?? null, total: money(m[2]), items: [], panels: [] };
        section.groups.push(group);
        sub = item = target = null; accLeft = 0;
        continue;
      }

      if (isHeader) {
        if (!wasHeader) cols = [];
        for (const l of row) {
          if (l.s.startsWith('(')) continue;
          const key = COLUMN_KEYS.find(([re]) => re.test(l.s))?.[1];
          if (key && !cols.some((c) => c.key === key)) cols.push({ key, cx: center(l) });
        }
        continue;
      }

      const subLine = row.find((l) => l.b && l.x < 110 && l.sz > 7 &&
        /^(Accessories|INTERNAL|Multipart Shutters|GROUP PANELS|EXPOSED PANELS)\b/i.test(l.s));
      if (subLine) {
        const kind = subLine.s.match(/^(Accessories|INTERNAL|Multipart Shutters|GROUP PANELS|EXPOSED PANELS)/i)[1].toLowerCase();
        const count = Number(subLine.s.match(/\((\d+)\)/)?.[1] ?? 0);
        sub = { kind: kind.includes('panels') ? 'panels' : kind === 'multipart shutters' ? 'multipart' : kind, count };
        accLeft = sub.kind === 'accessories' ? count : 0;
        if (sub.kind === 'panels') target = null;
        continue;
      }

      if (row.some((l) => l.b && /^Total Price:/.test(l.s))) { sub = item = target = null; accLeft = 0; continue; }

      // Badges and drawing labels belong to whatever row is current.
      const badges = row.filter((l) => l.sz < 5.6);
      const cells = row.filter((l) => l.sz >= 5.6 && !(l.sz < 6.2 && !l.b)); // drop 5.8pt footnotes
      if (!group && cells.length) { ensureSection(); }

      const priceLine = cells.find((l) => !l.b && l.x >= PRICE_MIN_X && /^₹\s?[\d,]+$/.test(l.s));
      const inAccessories = sub?.kind === 'accessories' && accLeft > 0 && item;
      if (priceLine) {
        const it = newItem(money(priceLine.s));
        it.page = page;
        if (!group) { group = { name: 'Other', category: 'Other', subcategory: null, total: 0, items: [], panels: [] }; section.groups.push(group); }
        // A priced row with module columns (size, carcass, shutter) is a new module even if the
        // accessory count hasn't run out: some accessories are printed without their own price.
        const isModule = cells.some((l) => l !== priceLine && ['dims', 'cabinet', 'shutter'].includes(columnFor(l, cols)));
        if (inAccessories && !isModule) {
          item.children.push(it); accLeft--; target = it;
        } else {
          group.items.push(it); item = it; target = it; sub = null; accLeft = 0;
        }
        assign(target, cells.filter((l) => l !== priceLine), cols);
      } else if (inAccessories && cells.some((l) => l.x >= NAME_MAX_X && /^\d+(\.\d+)?$/.test(l.s))) {
        // Unpriced accessory row (name + quantity): its price is inside the parent module's price.
        const it = newItem(0);
        it.page = page;
        it.tags.push('price_in_parent');
        for (const l of cells) {
          if (l.x < NAME_MAX_X) it.cells.name = joinCell(it.cells.name, l.s);
          else if (/^\d+(\.\d+)?$/.test(l.s)) it.cells.qty = l.s;
        }
        item.children.push(it); accLeft--; target = it;
      } else if (cells.length) {
        if (sub?.kind === 'panels' && group) {
          const text = tidy(cells.map((l) => l.s).join(' '));
          if (/^(GROUP|EXPOSED) PANELS \d+/.test(cells[0].s) || !group.panels.length) group.panels.push(text);
          else group.panels[group.panels.length - 1] = tidy(`${group.panels[group.panels.length - 1]} ${text}`);
        } else if ((sub?.kind === 'internal' || sub?.kind === 'multipart') && item) {
          const text = tidy(cells.map((l) => l.s).join(' '));
          const startsEntry = cells.some((l) => columnFor(l, cols) === 'dims') || !item.internals.length;
          if (startsEntry) item.internals.push({ kind: sub.kind, text });
          else item.internals[item.internals.length - 1].text = tidy(`${item.internals[item.internals.length - 1].text} ${text}`);
        } else if (target) {
          assign(target, cells, cols);
        } else {
          warnings.push(`p${page}: unattached text "${cells.map((l) => l.s).join(' | ').slice(0, 80)}"`);
        }
      }

      if (target && badges.length) {
        const text = badges.map((b) => b.s).join(' ');
        if (/Soft close/i.test(text)) target.tags.push('soft_close');
        if (/Custom Service/i.test(text)) target.tags.push('custom_service');
        const label = badges.find((b) => b.b && b.sz > 5 && /^[A-Z]{1,3}\d{1,3}$/.test(b.s));
        if (label) target.label = label.s;
      }
    }
  }
  return rooms;
}

function assign(target, cells, cols) {
  for (const l of cells) {
    const key = columnFor(l, cols);
    target.cells[key] = joinCell(target.cells[key], l.s);
  }
}

// ---------- item field extraction ----------
function finishItem(raw, sectionKind) {
  const c = raw.cells;
  const out = {
    name: tidy(c.name),
    price: raw.price,
    qty: null, unit: null,
    tags: [...new Set(raw.tags)],
  };
  if (raw.label) out.label = raw.label;
  const qtyText = tidy(c.qty);
  if (qtyText) {
    const m = qtyText.match(/^([\d.]+)\s*([A-Za-z.]+)?/);
    if (m) { out.qty = Number(m[1]); out.unit = m[2] ?? (sectionKind === 'services' ? null : 'no'); }
    const area = qtyText.match(/\(Area:\s*([\d.]+)\)/);
    if (area) out.area = Number(area[1]);
  }
  if (sectionKind === 'fitted') {
    const cab = tidy(c.cabinet);
    if (cab && cab !== 'NA') {
      const [material, ...colour] = cab.split('|').map((x) => x.trim());
      out.carcass = { material, colour: colour.join(' | ') || null };
    }
    const sh = tidy(c.shutter);
    if (sh && sh !== 'NA') {
      const parts = sh.split('|').map((x) => x.trim()).filter(Boolean);
      out.shutter = { raw: sh, finish: parts[0] ?? null, core: parts.length >= 3 ? parts[1] : null, colour: parts.length >= 2 ? parts[parts.length - 1] : null };
    }
    const d = tidy(c.dims).match(/(\d+)\s*X\s*(\d+)\s*X\s*(\d+)/i);
    if (d) out.dims = { w: +d[1], d: +d[2], h: +d[3] };
  }
  if (sectionKind === 'loose' || sectionKind === 'appliances') {
    if (c.brand) out.brand = tidy(c.brand);
    if (c.category) out.productCategory = tidy(c.category);
    if (c.code) out.productCode = tidy(c.code);
  }
  if (raw.children.length) out.children = raw.children.map((ch) => finishItem(ch, sectionKind));
  if (raw.internals.length) out.internals = raw.internals.map((x) => x.text);
  return out;
}

// ---------- entry point ----------
export async function parseQuotePdf(data, { fileName = null } = {}) {
  const doc = await openPdf(data);
  const warnings = [];
  const p1 = await pageLines(doc, 1);
  const header = parseHeader(p1);
  if (!header.customerId || !p1.some((l) => /^Quotation$/.test(l.s))) {
    throw new Error('This does not look like a SpaceCraft quotation PDF (no customer ID on page 1).');
  }
  const summary = parseSummary(await pageLines(doc, 2));
  const payments = parsePayments(await pageLines(doc, 3));

  let quoteUuid = null, onlineUrl = null;
  for (const p of [1, 2]) {
    const url = (await pageLinks(doc, p)).find((u) => /sc-quotes\//.test(u));
    if (url) { onlineUrl = url; quoteUuid = url.match(/sc-quotes\/([0-9a-f-]{36})/i)?.[1] ?? null; break; }
  }
  if (!quoteUuid && fileName) quoteUuid = fileName.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i)?.[1] ?? null;

  const pageRows = [];
  let tcPage = null;
  for (let p = 4; p <= doc.numPages; p++) {
    const lines = await pageLines(doc, p);
    if (lines.some((l) => /^FAQs?$/.test(l.s) || /^Frequently Asked Questions/i.test(l.s))) { tcPage = p; break; }
    pageRows.push({ page: p, rows: clusterRows(lines) });
  }
  const rawRooms = parseItems(pageRows, warnings);

  let seq = 0;
  const rooms = rawRooms.map((r) => ({
    name: r.name,
    type: normaliseRoom(r.name),
    total: r.total,
    sections: r.sections.filter((s) => s.kind !== 'props').map((s) => ({
      kind: s.kind,
      name: s.name,
      groups: s.groups.map((g) => ({
        name: g.name, category: g.category, subcategory: g.subcategory, total: g.total,
        ...(g.panels.length ? { panels: g.panels } : {}),
        items: g.items.map((it) => ({ id: `i${++seq}`, ...finishItem(it, s.kind) })),
      })).filter((g) => g.items.length),
    })).filter((s) => s.groups.length),
  }));

  // Reconcile each room's parsed items against the printed room total.
  const checks = rooms.map((r) => {
    const parsed = r.sections.flatMap((s) => s.groups.flatMap((g) => g.items)).reduce((a, it) => a + it.price, 0);
    return { room: r.name, printed: r.total, parsed, diff: parsed - (r.total ?? 0), ok: r.total != null && Math.abs(parsed - r.total) <= 5 };
  });

  const woodwork = {
    gross: (summary.subTotal?.modules ?? 0) + (summary.subTotal?.accessories ?? 0),
    payable: (summary.payable?.modules ?? 0) + (summary.payable?.accessories ?? 0),
  };

  return {
    schema: 'quote.v1',
    source: { kind: 'pdf', fileName, pages: doc.numPages, termsFromPage: tcPage },
    customerId: header.customerId,
    quoteUuid,
    onlineUrl,
    customerName: header.customerName,
    property: {
      name: header.propertyName,
      config: header.config,
      bhk: Number(header.config?.match(/(\d+)\s*BHK/i)?.[1]) || null,
      address: header.address,
      city: cityFromCustomerId(header.customerId, header.address),
    },
    designer: header.designer,
    relationshipManagers: header.relationshipManagers,
    priceVersion: header.priceVersion,
    validTill: header.validTill,
    status: header.status,
    summary,
    woodwork,
    payments,
    rooms,
    checks: { rooms: checks, allRoomsReconcile: checks.every((c) => c.ok), warnings },
  };
}
