// Nucleus Pricing: DesignCafe's Nucleus price export (PD, 30 Nov 2026: published as Excel workbooks in
// `../DC_Nucleus Price dump/`), put into the same shape as HomeLane's dump (src/shape.mjs) so the dashboard shows both.
//   The workbooks are read by src/dc_read.py, run from this project as `python3 -I` (openpyxl, read-only, cell values
//   only); nothing in the folder is ever run. They are untrusted data: every column is found by its header, every
//   column of every sheet is accounted for, and what could not be placed is listed (the `files` this returns).
//   The files carry no price version: the export stands as one version, as of the newest file's date (30 Nov 2026).
//   DesignCafe's ids are Nucleus's own (the same config as HomeLane's: CID is the room, SCID the product, ModuleID the
//   module), so names come from the config dump SKU Creator V2 staged, and the workbook's own names stand in only where
//   that config (6 Nov 2026) has no such id.
// DesignCafe's costs and margins: this Mac only, like HomeLane's.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { inputKinds, markupLabels, nameKeys, nm, summarise } from './shape.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
export const DC = process.env.NP_DC ?? path.resolve(ROOT, '../DC_Nucleus Price dump');
export const READER = path.join(ROOT, 'src/dc_read.py');

/** every sheet of every workbook in the folder: python3 -I runs the reader in this project, never in the folder */
export function readWorkbooks(dir = DC) {
  try {
    return JSON.parse(execFileSync(process.env.NP_PYTHON ?? 'python3', ['-I', READER, dir], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'pipe'] })).files;
  } catch (e) {
    throw new Error(`DesignCafe's export in ${dir} could not be read (python3 with openpyxl reads it): ${String(e.stderr || e.message).trim().split('\n').at(-1)}`);
  }
}

const yes = (v) => String(v ?? '').trim().toLowerCase() === 'yes';
const blank = (v) => v == null || String(v).trim() === '';
const join = (a, s = ' · ') => a.filter((x) => !blank(x) && x !== false).join(s);
const per = (u) => (blank(u) ? '' : `per ${u}`);
const mm = (v) => (blank(v) || Number(v) === 0 ? '' : `${v} mm`);
/** a file's own date, from its name (City Markups - 30-11-26 0701.xlsx is 30 Nov 2026) */
export const fileDate = (f) => { const m = f.match(/(\d{2})-(\d{2})-(\d{2})\s+\d{4}/); return m ? `20${m[3]}-${m[2]}-${m[1]}` : null; };
const stem = (f) => f.replace(/\s+-\s+\d{2}-\d{2}-\d{2}\s+\d{4}\.xlsx$/i, '').replace(/\.xlsx$/i, '').trim();

// the item's own description, which the config dump also holds: shown from the config, used only where it lacks the id
const ITEM = 'the item’s own description, which the config dump also holds';
const MODULE = 'the module’s own description, which the config dump also holds; markups are shown by city, product and module';

/** the price files: which kind of input each is, its columns, and how its rows are named where the config lacks the id */
export const PRICE_FILES = {
  'Core Material Prices': { kind: 'boards', id: ['CMRID'], price: 'Price', on: ['CM Enabled', 'CMC Enabled'],
    name: (g) => join([g('Core Material'), mm(g('Thickness')), g('Colour')], ', '), group: (g) => join([yes(g('Cabinet')) && 'cabinet', yes(g('Shutter')) && 'shutter', per(g('UOM'))]),
    describe: ['Core Material', 'Colour', 'Thickness', 'UOM', 'Cabinet', 'Shutter', 'CM Ref Code', 'CMC Ref Code', 'Nucleus ID'],
    why: { '': 'no header. HomeLane’s dump keeps the processing price in this place (base price, then processing price), so it may be that, but the file does not say' } },
  'Family Variant Prices': { kind: 'finishes', id: ['FTSID', 'FTSSID'], price: 'Price', on: ['F Enabled', 'V Enabled', 'S Enabled'],
    name: (g) => join([g('Variant'), g('Shade')], ', '), group: (g) => join([g('Family'), per(g('UOM'))]), raw: 'Shade', cfg: (N, id, sub) => nm(N.shade, sub, (r) => r.Name),
    describe: ['Family', 'Type', 'Variant', 'Shade', 'UOM', 'Nucleus ID'] },
  'Hardware Prices': { kind: 'hardware', id: ['HID'], price: 'Price', extra: { customer: 'Customer' }, on: ['IsEnabled'],
    name: (g) => g('Name'), group: (g) => join([g('Category'), g('Make'), per(g('UOM'))]), raw: 'Name', cfg: (N, id) => nm(N.hardware, id, (r) => r.Name),
    describe: ['Name', 'UOM', 'SUOM', 'Factor', 'Make', 'Ref Code', 'Category', 'Motion', 'Type', 'IsHinge', 'IsChannel', 'Nucleus ID'] },
  'Handle Prices': { kind: 'handles', id: ['HandleID'], price: 'Price', on: ['Enabled'],
    name: (g) => g('Name'), group: (g) => g('Make') ?? '', raw: 'Name', cfg: (N, id) => nm(N.handle, id, (r) => r.Name),
    describe: ['Name', 'Make', 'Ref Code', 'Budget Type', 'Height', 'Finish', 'Nucleus ID'] },
  'Glass Prices': { kind: 'glass', id: ['GID'], price: 'Price', on: ['Enabled'],
    name: (g) => g('Name'), group: (g) => join([g('Type'), mm(g('Thickness')), g('Make')]), raw: 'Name', cfg: (N, id) => nm(N.glass, id, (r) => r.Name),
    describe: ['Name', 'Type', 'Make', 'Colour', 'Thickness', 'Mirror', 'Nucleus ID'] },
  'Edgeband Prices': { kind: 'edgeband', id: ['EBID'], price: 'Price', on: ['Enabled'],
    name: (g) => g('Name'), group: (g) => join([mm(g('Thickness')), blank(g('Width')) ? '' : `${g('Width')} wide`, g('Make')]), raw: 'Name', cfg: (N, id) => nm(N.edge, id, (r) => r.EBName),
    describe: ['Name', 'Colour', 'Make', 'Ref Code', 'Thickness', 'Width', 'UOM', 'Nucleus ID'] },
  'Leg Prices': { kind: 'legs', id: ['LegID'], price: 'Price', on: ['Enabled'],
    name: (g) => g('Name'), group: (g) => mm(g('Height')), raw: 'Name', cfg: (N, id) => nm(N.leg, id, (r) => r.Name),
    describe: ['Name', 'Make', 'Ref Code', 'Height', 'Nucleus ID'] },
  'SubDesign Prices': { kind: 'subdesigns', id: ['SDID'], price: 'Price', on: ['Enabled'],
    name: (g) => g('SubDesign'), group: (g) => g('Design') ?? '', raw: 'SubDesign', cfg: (N, id) => nm(N.subdesign, id, (r) => r.Name),
    describe: ['Design', 'SubDesign', 'IsBase', 'IsWall', 'IsTall', 'IsLoft', 'IsWardrobe'] },
};

/** the markup files: which markups each is, the column behind each key, and the columns whose names stand in */
const MODULE_DESCRIBE = ['Category', 'Sub-category', 'Module', 'Description', 'City', 'Verticality', 'Handle', 'Construction Type', 'Brand', 'Lifestyle'];
export const MARKUP_FILES = {
  'Family Variant Markups': { as: 'variant', label: 'Markups: modules (by city, product and module)',
    dims: { markup: 'Markup', city: 'CityID', product: 'SCID', module: 'ModuleID', finish: 'FTSID', design: 'DesignID' }, uses: { CID: 'the room, shown in the product’s name' },
    names: { city: ['City'], product: ['Sub-category', 'Category'], module: ['Module'], finish: ['Family', 'Variant'], design: ['Design'] }, describe: [...MODULE_DESCRIBE, 'Family', 'Variant', 'Design'] },
  'Core Material Markups': { as: 'board', label: 'Markups: boards (by city, product and board)',
    dims: { markup: 'Markup', city: 'CityID', product: 'SCID', core: 'CMID' }, uses: { CID: 'the room, shown in the product’s name', ModuleID: 'compared with the module markups' },
    names: { city: ['City'], product: ['Sub-category', 'Category'], core: ['Core material'] }, describe: [...MODULE_DESCRIBE, 'Core material'] },
  'Wardrobe Internal Set Markups': { as: 'wardrobe', label: 'Markups: wardrobe internal sets (by city, line, lifestyle and board)',
    dims: { markup: 'Markup', city: 'CityID', line: ['Category', 'Brand'], lifestyle: 'Lifestyle', core: 'CMID' },
    names: { city: ['City'], core: ['Core Material'] }, describe: ['Core Material', 'City'] },
  'City Markups': { as: 'city', label: 'Markups: cities', dims: { markup: 'Markup', city: 'CityID' }, names: { city: ['City'] }, describe: ['City'] },
};
/** files that are not prices or markups */
export const OTHER_FILES = {
  'Families Variants and Shades': 'a listing of finish families, variants and shades (13 Feb 2026), not prices. The config dump SKU Creator V2 staged (6 Nov 2026) holds the same and is newer, so nothing here is taken from it',
};

/** a sheet's columns by header; throws when a column the snapshot needs is missing */
function columns(sheet) {
  const at = new Map();
  sheet.header.forEach((h, i) => { const k = h ?? ''; if (!at.has(k)) at.set(k, i); });
  return (h) => { if (!at.has(h)) throw new Error(`${sheet.file}, sheet ${sheet.sheet}: no column "${h}" (its columns: ${sheet.header.filter(Boolean).join(', ')})`); return at.get(h); };
}
/** what a column holds, in a few words: its range or its values */
function summary(sheet, i) {
  const vals = sheet.rows.map((r) => r[i]).filter((v) => !blank(v));
  if (!vals.length) return 'empty in every row';
  const distinct = [...new Set(vals)];
  if (vals.every((v) => typeof v === 'number')) { const lo = Math.min(...vals), hi = Math.max(...vals); return lo === hi ? `${lo} in every row` : `${lo} to ${hi}, ${distinct.length} values`; }
  if (distinct.length === 1) return `“${distinct[0]}” in every row`;
  return `${distinct.length} values: ${distinct.slice(0, 5).join(', ')}${distinct.length > 5 ? ', …' : ''}`;
}
/** every column of a sheet with its place: placed, named (names stand in where the config lacks the id), described
 * (the item's own description, which the config holds), empty, or not placed (with why) */
function account(sheet, placed, named, described, why = {}) {
  return sheet.header.map((h, i) => {
    const name = h ?? '', s = summary(sheet, i);
    if (name === '' && s === 'empty in every row') return null; // a trailing blank column
    if (s === 'empty in every row' && !placed[name]) return { name, place: 'empty', summary: s };
    if (placed[name]) return { name, place: 'placed', as: placed[name], summary: s };
    if (named.includes(name)) return { name, place: 'named', summary: s };
    if (described.includes(name)) return { name, place: 'described', summary: s };
    return { name: name || '(no header)', place: 'unplaced', why: why[name] ?? 'not a column the snapshot knows', summary: s };
  }).filter(Boolean);
}

/** DesignCafe: the export's input prices and markups, in HomeLane's shape. sheets: readWorkbooks()'s output */
export async function designcafe(N, sheets = readWorkbooks(), log = console.log) {
  const kinds = inputKinds(N), files = [], found = new Set();
  const dates = sheets.map((s) => fileDate(s.file)).filter(Boolean).sort();
  const priceDates = sheets.filter((s) => PRICE_FILES[stem(s.file)] || MARKUP_FILES[stem(s.file)]).map((s) => fileDate(s.file)).filter(Boolean).sort();
  const asOf = priceDates.at(-1) ?? dates.at(-1) ?? null;

  // input prices: each item once, its price as of the export
  const inputs = kinds.map((I) => ({ key: I.key, label: I.label, items: [] }));
  for (const sheet of sheets) {
    const spec = PRICE_FILES[stem(sheet.file)]; if (!spec) continue;
    found.add(stem(sheet.file));
    const I = kinds.find((k) => k.key === spec.kind), col = columns(sheet), items = new Map();
    const c = { id: spec.id.map(col), price: col(spec.price), on: spec.on.map(col), extra: Object.entries(spec.extra ?? {}).map(([k, h]) => [k, col(h)]) };
    const n = { config: 0, workbook: 0, renamed: 0, repeated: 0, noPrice: 0, off: 0 };
    for (const r of sheet.rows) {
      const g = (h) => { const v = r[sheet.header.indexOf(h)]; return blank(v) ? null : v; };
      const ids = c.id.map((i) => String(r[i])), id = ids.join(':'), price = typeof r[c.price] === 'number' ? r[c.price] : blank(r[c.price]) ? null : Number(r[c.price]);
      if (price == null || !Number.isFinite(price)) { n.noPrice++; continue; }
      const known = I.known ? I.known(...ids) : I.name(...ids) != null;
      // the config's group (without its "-" placeholders); for boards with the workbook's cabinet or shutter beside it
      const cfg = known ? join(String(I.group(ids[0]) ?? '').split(' · ').filter((t) => t.trim() !== '-')) : '';
      const it = { id, name: (known ? I.name(...ids) : null) ?? spec.name(g) ?? `id ${id}`, group: (spec.kind === 'boards' ? join([cfg, spec.group(g)]) : cfg || spec.group(g)) || '', prices: [price] };
      for (const [k, i] of c.extra) it[k] = [typeof r[i] === 'number' ? r[i] : null];
      if (c.on.some((i) => !blank(r[i]) && !yes(r[i]))) it.off = true;
      if (known) n.config++; else n.workbook++;
      if (known && spec.cfg && !blank(g(spec.raw)) && String(spec.cfg(N, ...ids) ?? '').trim().toLowerCase() !== String(g(spec.raw)).trim().toLowerCase()) n.renamed++;
      if (items.has(id)) n.repeated++;
      items.set(id, it);
    }
    const list = [...items.values()].sort((a, b) => a.name.localeCompare(b.name));
    n.off = list.filter((it) => it.off).length;
    inputs.find((x) => x.key === spec.kind).items.push(...list);
    const placed = Object.fromEntries([...spec.id.map((h) => [h, 'the item’s id']), [spec.price, 'its price'], ...spec.on.map((h) => [h, 'switched on or off']), ...Object.values(spec.extra ?? {}).map((h) => [h, 'its customer price'])]);
    files.push({ file: sheet.file, sheet: sheet.sheet, date: fileDate(sheet.file), rows: sheet.rows.length, became: `Input prices: ${I.label.split(' (')[0]}`, items: list.length, names: n,
      columns: account(sheet, placed, [spec.raw, ...(spec.kind === 'boards' ? ['Core Material', 'Thickness', 'Colour'] : spec.kind === 'finishes' ? ['Variant', 'Family'] : [])].filter(Boolean), spec.describe.map((h) => h), spec.why) });
  }
  for (const x of inputs) x.items.sort((a, b) => a.name.localeCompare(b.name));

  // markups: one version (the export), summarised in the same shape as HomeLane's
  const markups = { variant: null, board: null, wardrobe: null, city: [] }, raw = {};
  const fallback = {};
  for (const sheet of sheets) {
    const spec = MARKUP_FILES[stem(sheet.file)]; if (!spec) continue;
    found.add(stem(sheet.file));
    const col = columns(sheet), dims = Object.fromEntries(Object.entries(spec.dims).map(([d, h]) => [d, Array.isArray(h) ? h.map(col) : col(h)]));
    for (const h of Object.keys(spec.uses ?? {})) col(h);
    // the names the file gives each key, where the config lacks it
    for (const [d, hs] of Object.entries(spec.names)) {
      const m = (fallback[d] ??= new Map()), ki = col(spec.dims[d]), hi = hs.map(col);
      for (const r of sheet.rows) if (!m.has(String(r[ki]))) m.set(String(r[ki]), d === 'product' ? `${r[hi[0]]} (${r[hi[1]]})` : hi.map((i) => r[i]).filter((v) => !blank(v)).join(', '));
    }
    raw[spec.as] = { sheet, col };
    if (spec.as === 'city') markups.city = sheet.rows.map((r) => ({ v: 0, city: nm(N.city, r[dims.city], (x) => x.CityName) ?? String(r[col('City')]), markup: Number(r[dims.markup]) }));
    else markups[spec.as] = await summarise(sheet.rows.map((r) => [0, r]), dims, 1, 0);
    const placed = Object.fromEntries([...Object.entries(spec.dims).flatMap(([d, h]) => (Array.isArray(h) ? h : [h]).map((x) => [x, d === 'markup' ? 'the markup' : `the ${d}`])), ...Object.entries(spec.uses ?? {})]);
    files.push({ file: sheet.file, sheet: sheet.sheet, date: fileDate(sheet.file), rows: sheet.rows.length, became: spec.label,
      columns: account(sheet, placed, Object.values(spec.names).flat(), spec.describe, {}).map((x) => (x.place === 'described' && MODULE_DESCRIBE.includes(x.name) && spec.as !== 'city' ? { ...x, note: MODULE } : x)) });
  }
  const empty = () => ({ rows: 0, byVersion: [{ n: 0 }], trend: [{ n: 0, median: null, placeholders: 0 }], latest: {} });
  for (const k of ['variant', 'board', 'wardrobe']) markups[k] ??= empty();
  nameKeys([markups.variant, markups.board, markups.wardrobe], markupLabels(N, fallback));

  // sheets that are neither, listed whole
  for (const sheet of sheets) {
    const k = stem(sheet.file); if (PRICE_FILES[k] || MARKUP_FILES[k]) continue;
    files.push({ file: sheet.file, sheet: sheet.sheet, date: fileDate(sheet.file), rows: sheet.rows.length, became: null, why: OTHER_FILES[k] ?? 'not a file the snapshot knows', columns: sheet.header.filter((h) => !blank(h)).map((name) => ({ name, place: 'unplaced' })) });
  }
  const missing = [...Object.keys(PRICE_FILES), ...Object.keys(MARKUP_FILES)].filter((k) => !found.has(k));

  // what the markups hold beyond their figures: board against module markups, and how they vary by city
  const facts = {};
  if (raw.variant && raw.board) {
    const key = (x, r) => ['CID', 'SCID', 'ModuleID', 'CityID'].map((h) => r[x.col(h)]).join('|');
    const mod = new Map(raw.variant.sheet.rows.map((r) => [key(raw.variant, r), Number(r[raw.variant.col('Markup')])]));
    const f = { same: 0, differ: 0, onlyBoard: 0, cities: {} }, seen = new Set();
    for (const r of raw.board.sheet.rows) {
      const k = key(raw.board, r), m = mod.get(k), b = Number(r[raw.board.col('Markup')]); seen.add(k);
      if (m == null) f.onlyBoard++; else if (m === b) f.same++; else { f.differ++; const c = nm(N.city, r[raw.board.col('CityID')], (x) => x.CityName) ?? String(r[raw.board.col('City')]); f.cities[c] = (f.cities[c] ?? 0) + 1; }
    }
    f.onlyModule = [...mod.keys()].filter((k) => !seen.has(k)).length;
    facts.boardVsModule = f;
  }
  if (raw.variant) {
    const { sheet, col } = raw.variant, by = new Map();
    for (const r of sheet.rows) { const k = ['CID', 'SCID', 'ModuleID', 'FTSID', 'DesignID'].map((h) => r[col(h)]).join('|'); (by.get(k) ?? by.set(k, new Set()).get(k)).add(Number(r[col('Markup')])); }
    facts.byCity = { keys: by.size, vary: [...by.values()].filter((s) => s.size > 1).length };
    // the few markup values the module markups use, each with its count
    const count = new Map(); for (const r of sheet.rows) { const m = Number(r[col('Markup')]); count.set(m, (count.get(m) ?? 0) + 1); }
    facts.values = [...count].map(([markup, n]) => ({ markup, n })).sort((a, b) => b.n - a.n || a.markup - b.markup);
  }

  // the export as one version: its date, the cities it prices, the brands its categories carry (-DC, -QP)
  const cities = markups.city.length ? markups.city.map((c) => c.city) : (markups.variant.latest.city ?? []).map((c) => c.name);
  const suffix = new Set();
  if (raw.variant) for (const r of raw.variant.sheet.rows) { const m = String(r[raw.variant.col('Category')] ?? '').match(/-([A-Z]{2,})$/); if (m) suffix.add(m[1]); }
  const versions = [{ id: `designcafe-${asOf}`, name: asOf ? new Date(`${asOf}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : 'export', desc: 'DesignCafe’s Nucleus price export (the files carry no price version)', state: 'Latest', created: asOf, published: null, cities, brands: [...suffix].sort((a, b) => (a === 'DC' ? -1 : b === 'DC' ? 1 : a.localeCompare(b))) }];

  for (const x of inputs) log(`  ${x.label}: ${x.items.length} items`);
  log(`  markups: ${markups.variant.rows} module rows, ${markups.board.rows} board rows, ${markups.wardrobe.rows} wardrobe rows, ${markups.city.length} cities`);
  const unplaced = files.reduce((s, f) => s + (f.became ? f.columns.filter((c) => c.place === 'unplaced').length : 1), 0);
  log(`  ${files.length} sheets; ${unplaced} sheets or columns not placed${missing.length ? `; missing: ${missing.join(', ')}` : ''}`);
  return {
    label: 'DesignCafe', source: { dump: `DesignCafe’s Nucleus price export (${files.length} sheets in ${new Set(files.map((f) => f.file)).size} Excel files, ${versions[0].name})`, names: 'Nucleus config dump, as SKU Creator V2 staged it (6 Nov 2026); the workbook’s own names where it lacks the id', folder: path.basename(DC) },
    asOf, versions, latest: 0, inputs, markups, facts, files, missing,
  };
}
