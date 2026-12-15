// The Core Finish Sheet ("Core finish sheet _ Across.xlsx", HLCatalog > Spacecraft-Pro > 4. All Finishes-Colors) as
// shades: every shutter, carcass, board and glass shade on it with its HomeLane code, the vendor's shade number, its
// surface, its edge-band match and where it is sold, and a swatch where one can be had honestly: HomeLane's own finish
// image (2. Digital Images of All Finishes), else the colour its RAL code stands for. A shade with neither has no
// colour: the board says it needs a swatch rather than guessing one from its name.
//
// The sheet's tabs read here: Laminate, Carcass, Acrylic, Membrane, Pu Finish, O-series, Prelam HGP,MDF&PB,
// FTC_Glass Shades, Other Modules_Glasses, Saint Gobain Lacquered Glass. Not read: Copy of Laminate (a copy), the pivot
// tables, Doowup and Profi Wardrobe (other ranges), Hettich Grant (archived), Profile Shades (hardware) and
// Pooja & Jaali Colours (duco, archived images).
import fs from 'node:fs';
import path from 'node:path';
import type { SheetRows } from './xlsx.js';

export type Availability = 'all_cities' | 'select_cities' | 'ending';
export type ShadeUse = 'shutter' | 'carcass' | 'board' | 'glass';
export interface ColourSource { hex: string; from: 'image' | 'ral' | 'ral-design'; ref: string }

export interface CoreShade {
  code: string;
  finish_code: string;          // the SKU Creator finish it belongs to: laminate, high-gloss, thermo-laminate, acrylic, ...
  name: string;
  hl_code: string | null;       // Finish HL Code, e.g. LW-SU-S-7254SD
  erp_code: string | null;      // Finish ERP code where the sheet gives one, e.g. HLWWFM74079
  shade_no: string | null;      // the vendor's shade number, e.g. 7254 SD
  vendor: string | null;
  family: string | null;        // Wooden, Solid, Printed, Fluted, Stone, Lacquered, Tinted, ...
  surface: string | null;       // Suede, High Gloss, Textured, Matt, Ultra Gloss, ...
  use_on: ShadeUse[];
  status: 'current' | 'discontinued';
  availability: Availability | null;
  colour: ColourSource | null;
  image: string | null;         // HomeLane's finish image, relative to the images folder
  sheet: {
    tabs: { tab: string; row: number }[];
    ranges?: string[]; eb_code?: string; eb_match?: string; applications?: string; customer_type?: string;
    remarks?: string; thickness?: string; status_text: string; limited_in?: string[];
    /** the same colour's other HomeLane codes (PU at 25 mm as well as 18) */
    also_codes?: string[];
  };
}

const clean = (s: string | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
const num = (s: string | undefined) => { const c = clean(s); return /^\d+\.0$/.test(c) ? c.slice(0, -2) : c; };
const nz = (s: string | undefined) => { const c = num(s); return c && c !== '-' && c.toUpperCase() !== 'NA' ? c : null; };
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const title = (s: string) => clean(s).replace(/\.$/, '').replace(/\b([a-z])/g, (m) => m.toUpperCase());

function status(text: string): { status: CoreShade['status']; availability: Availability | null } {
  const t = clean(text).toLowerCase();
  if (!t || /discontinued from|^discontinued|temporarily discontinued|not available/.test(t)) return { status: 'discontinued', availability: null };
  if (/to be discontinued/.test(t)) return { status: 'current', availability: 'ending' };
  if (/select/.test(t)) return { status: 'current', availability: 'select_cities' };
  return { status: 'current', availability: 'all_cities' };
}

/** the header row's column for each label (first match), so a moved column is still found */
function columns(rows: SheetRows, headerRow: number, want: Record<string, RegExp>): Record<string, number> {
  const h = rows[headerRow] ?? [];
  return Object.fromEntries(Object.entries(want).map(([k, re]) => [k, h.findIndex((x) => re.test(clean(x)))]));
}
const at = (row: string[], i: number) => (i >= 0 ? row[i] : undefined);

function laminateFinish(surface: string): string {
  if (/thermo/i.test(surface)) return 'thermo-laminate';
  if (/gloss/i.test(surface)) return 'high-gloss';
  return 'laminate';
}

/** Shades from the tabs that share the sheet's main layout: Category, Family, Type, Shade Name, Finish HL Code, Shade No., ... */
function tabular(wb: Record<string, SheetRows>, tab: string, use: ShadeUse, finishOf: (category: string, surface: string) => string, range?: (category: string, row: string[]) => string | undefined): CoreShade[] {
  const rows = wb[tab];
  if (!rows) return [];
  const c = columns(rows, 0, {
    category: /^category$/i, family: /^family$/i, type: /^type$/i, name: /^shade name$/i, hl: /^finish hl code$/i, erp: /erp code/i,
    no: /^shade no/i, eb: /^eb code$/i, ebm: /^eb match$/i, vendor: /^vendor$/i, status: /^status/i, apps: /^designs applicable$/i,
    customer: /^customer type$/i, remarks: /^remarks/i, thickness: /^thickness$/i,
  });
  const out: CoreShade[] = [];
  rows.forEach((row, r) => {
    if (r === 0 || !row) return;
    const name = clean(at(row, c.name));
    if (!name || /^shade name$/i.test(name)) return;
    const category = clean(at(row, c.category)), surface = title(clean(at(row, c.type)).replace(/_/g, ' ')).replace(/^Hgl$|^HGL$/, 'High Gloss');
    const st = status(at(row, c.status) ?? '');
    const hl = nz(at(row, c.hl));
    out.push({
      code: `cfs-${slug(hl ?? `${tab}-${name}`)}`, finish_code: finishOf(category, surface), name: title(name),
      hl_code: hl, erp_code: nz(at(row, c.erp)), shade_no: nz(at(row, c.no)), vendor: nz(at(row, c.vendor)),
      family: nz(title(at(row, c.family) ?? '').replace(/^Solids$/, 'Solid').replace(/^Print$/, 'Printed')), surface: surface || null,
      use_on: [use], ...st, colour: null, image: null,
      sheet: {
        tabs: [{ tab, row: r + 1 }], ranges: range ? [range(category, row)].filter((x): x is string => !!x) : undefined,
        eb_code: nz(at(row, c.eb)) ?? undefined, eb_match: nz(at(row, c.ebm)) ?? undefined, applications: nz(at(row, c.apps)) ?? undefined,
        customer_type: nz(at(row, c.customer)) ?? undefined, remarks: nz(at(row, c.remarks)) ?? undefined,
        thickness: nz(at(row, c.thickness)) ?? undefined, status_text: clean(at(row, c.status)),
      },
    });
  });
  return out;
}

/** a glass shade's RAL code, from "RAL 1001", "SG RAL 1001", "HL RAL 1000" */
const ralOf = (s: string | null | undefined) => /RAL\s*(\d{4})\b/i.exec(s ?? '')?.[1] ?? null;

function glass(wb: Record<string, SheetRows>): CoreShade[] {
  const out: CoreShade[] = [];
  const add = (tab: string, r: number, variant: string, name0: string, erp: string | null, no: string | null, vendor: string | null, statusText: string, range: string, thickness?: string) => {
    const name = title(name0);
    if (!name) return;
    const mirror = /mirror/i.test(name), lacquered = /lacquer|ral|sg shades|moodboard/i.test(variant) && !/tinted|clear|frosted|fluted|mirror/i.test(name);
    const ral = ralOf(no);
    const key = mirror || !lacquered ? `${mirror ? 'mirror' : 'glass'}-${slug(name)}` : ral ? `lg-ral-${ral}` : `lg-${slug(name)}`;
    const st = status(statusText);
    const have = out.find((x) => x.code === `cfs-${key}`);
    if (have) {   // the same glass on another tab or range: one shade, every range it is offered in
      have.sheet.tabs.push({ tab, row: r + 1 });
      if (!have.sheet.ranges!.includes(range)) have.sheet.ranges!.push(range);
      have.erp_code ??= erp; have.shade_no ??= no; have.vendor ??= vendor;
      if (have.status === 'discontinued' && st.status === 'current') Object.assign(have, st);
      return;
    }
    out.push({
      code: `cfs-${key}`, finish_code: mirror ? 'mirror' : 'glass', name: lacquered ? `${name} lacquered glass` : name,
      hl_code: null, erp_code: erp, shade_no: no, vendor, family: mirror ? 'Mirror' : lacquered ? 'Lacquered' : /tinted/i.test(name) ? 'Tinted' : 'Clear and textured',
      surface: mirror ? 'Mirror' : lacquered ? 'Gloss' : null, use_on: ['glass'], ...st, colour: null, image: null,
      sheet: { tabs: [{ tab, row: r + 1 }], ranges: [range], status_text: clean(statusText), thickness },
    });
  };
  const ftc = wb['FTC_Glass Shades'] ?? [];
  ftc.forEach((row, r) => {
    if (r < 2 || !row) return;
    const variant = clean(row[1]), name = clean(row[2]);
    if (!variant || !name) return;
    const profiles = [row[5], row[6], row[7], row[8]].map(clean).filter((x) => x && x !== '-');
    add('FTC_Glass Shades', r, variant, name, nz(row[3]), nz(row[4]), nz(row[9]), row[10] ?? '', `Floor-to-ceiling wardrobes (${profiles.join(', ') || 'profiles not stated'})`);
  });
  const other = wb['Other Modules_Glasses'] ?? [];
  other.forEach((row, r) => {
    if (r === 0 || !row) return;
    const variant = clean(row[1]), name = clean(row[2]);
    if (!variant || !name) return;
    add('Other Modules_Glasses', r, variant, name, nz(row[3]), nz(row[4]), nz(row[6]), row[7] ?? '', 'Other modules (kitchen, storage)', nz(row[5]) ?? undefined);
  });
  const sg = wb['Saint Gobain Lacquered Glass'] ?? [];
  const cities = (sg[0] ?? []).slice(5);
  sg.forEach((row, r) => {
    if (r === 0 || !row || !clean(row[1])) return;
    add('Saint Gobain Lacquered Glass', r, 'lacquered Glass', clean(row[1]), null, null, nz(row[2]), row[3] ?? '', 'Saint Gobain lacquered glass');
    const limited = cities.filter((_, i) => clean(row[5 + i]) && !/^yes$/i.test(clean(row[5 + i]))).map(clean);
    const shade = out.find((x) => x.sheet.tabs.some((t) => t.tab === 'Saint Gobain Lacquered Glass' && t.row === r + 1));
    if (shade && limited.length) shade.sheet.limited_in = limited;
    if (shade && clean(row[4])) shade.sheet.remarks = clean(row[4]);
  });
  return out;
}

/** every shade on the sheet, merged where two tabs list the same HL code (a laminate offered for shutters and carcass) */
export function coreShades(wb: Record<string, SheetRows>): CoreShade[] {
  const lam = (_: string, surface: string) => laminateFinish(surface);
  const all = [
    ...tabular(wb, 'Laminate', 'shutter', lam),
    ...tabular(wb, 'Carcass', 'carcass', lam),
    ...tabular(wb, 'Acrylic', 'shutter', () => 'acrylic'),
    ...tabular(wb, 'Membrane', 'shutter', () => 'membrane'),
    ...tabular(wb, 'Pu Finish', 'shutter', () => 'pu', (cat) => (/18/.test(cat) ? 'PU 18 mm' : /25/.test(cat) ? 'PU 25 mm' : undefined)),
    ...tabular(wb, 'O-series', 'shutter', () => 'pu', (cat) => `O-series ${/25/.test(cat) ? '25' : '18'} mm`),
    ...tabular(wb, 'Prelam HGP,MDF&PB', 'board', () => 'prelam', (cat) => cat),
    ...glass(wb),
  ];
  // PU and O-series list each colour at 18 and 25 mm: one shade per colour and surface, with both HomeLane codes
  const keyOf = (s: CoreShade) => {
    const tab = s.sheet.tabs[0].tab;
    if (tab === 'O-series' && s.shade_no) return `os|${s.shade_no}`;
    if (tab === 'Pu Finish' && s.shade_no) return `pu|${s.surface}|${s.shade_no}`;
    return s.code;
  };
  for (const s of all) if (s.sheet.tabs[0].tab === 'O-series' && s.shade_no) s.code = `cfs-os-${slug(s.shade_no)}`;
  const byCode = new Map<string, CoreShade>();
  for (const s of all) {
    const have = byCode.get(keyOf(s));
    if (!have) { byCode.set(keyOf(s), s); continue; }
    have.sheet.tabs.push(...s.sheet.tabs);
    if (s.hl_code && s.hl_code !== have.hl_code && !(have.sheet.also_codes ??= []).includes(s.hl_code)) have.sheet.also_codes.push(s.hl_code);
    for (const u of s.use_on) if (!have.use_on.includes(u)) have.use_on.push(u);
    for (const g of s.sheet.ranges ?? []) if (!(have.sheet.ranges ??= []).includes(g)) have.sheet.ranges.push(g);
    if (have.status === 'discontinued' && s.status === 'current') { have.status = 'current'; have.availability = s.availability; have.sheet.status_text = s.sheet.status_text; }
  }
  return [...byCode.values()];
}

// ---------------------------------------------------------------------------------------------- finish images --

const IMAGE_EXT = /\.(jpe?g|png|tiff?)$/i;
/** HomeLane's finish images, except the discontinued and archived folders */
export function listImages(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (!/discontinued|archive/i.test(e.name)) walk(p); }
      else if (IMAGE_EXT.test(e.name)) out.push(path.relative(dir, p));
    }
  };
  walk(dir);
  return out.sort();
}

const codeKey = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
/** a file or shade name as plain words: no codes, numbers, file-name prefixes or single letters */
const words = (s: string) => s.toLowerCase().replace(/\.[a-z]+$/, '').replace(/'/g, '').replace(/[_\-.,()+&]/g, ' ')
  .replace(/\b(diff|mem|pu|lac|sg|hgl|wt|ar|glass|lacquered|hg|pt|esm|mt|sd|sf|su|ral)\b/g, ' ').replace(/[^a-z ]/g, ' ')
  .replace(/\b[a-z]\b/g, ' ').replace(/\s+/g, ' ').trim();
/** the shade name a file gives, without its codes: "Blaze Decussate_LW-SD-H-7234 VNW.jpg" -> "blaze decussate" */
const nameWords = (file: string) => words(file.replace(/\.[a-z]+$/i, '').split(/[_\s]+/)
  .filter((t) => !/\d/.test(t) && !/^[A-Z]{1,4}$/.test(t) && !/^[A-Z]+(-[A-Z0-9]+)+$/.test(t)).join(' '));
const subset = (a: string, b: string) => a.replace(/ /g, '') === b.replace(/ /g, '') || a.split(' ').every((x) => b.split(' ').includes(x));

/** which folders a finish's images may come from (so a name never matches across finishes), the shade's own tab's first */
function foldersFor(s: CoreShade): RegExp[] {
  if (s.finish_code === 'pu') return [/^PU Finish\//];
  if (s.finish_code === 'membrane') return [/^Membrane/];
  if (s.finish_code === 'acrylic') return [/^Acrylic\//];
  if (s.finish_code === 'prelam') return [/^(Prelam|Acrylic\/Asian Glassenza)/];
  if (s.finish_code === 'glass' || s.finish_code === 'mirror') {
    const tabs = s.sheet.tabs.map((t) => t.tab).join(' ');
    return [/Saint Gobain Lacquered/.test(tabs) ? /^Saint Gobain LG\// : /^RAL Shades\/ar_/, /^Armadio New Moodboard/, /^RAL Shades/, /^FTC Glass Shade/, /^Armadio - Glass/, /^Saint Gobain LG\//];
  }
  return [/^Laminates/];
}

export interface ImageConflict { code: string; name: string; image: string; why: string }

/** HomeLane's image of each shade: by its HL code or shade number in the file name (unless the file names another
 *  shade: then neither is trusted and it is listed as a conflict), else by its name in its finish's folders */
export function matchImages(shades: CoreShade[], images: string[]): { matched: number; unused: string[]; conflicts: ImageConflict[] } {
  const used = new Set<string>(), conflicts: ImageConflict[] = [];
  const base = (f: string) => path.basename(f);
  for (const s of shades) {
    const pool = foldersFor(s).flatMap((re) => images.filter((f) => re.test(f)));
    const keyOf = (x: string | null) => { const k = x ? codeKey(x) : ''; return k.length >= 6 || (k.length >= 4 && /^\d+$/.test(k)) ? k : null; };
    const has = (k: string | null) => (f: string) => !!k && new RegExp(`(?<![0-9])${k}(?![0-9])`).test(codeKey(base(f)));
    const want = words(s.name.replace(/ lacquered glass$/i, ''));
    const agrees = (f: string) => { const said = nameWords(base(f)); return !said || !want || subset(said, want) || subset(want, said); };
    // by its HL code: if the file names another shade, the sheet and the image disagree and neither is used
    let hit = pool.find(has(keyOf(s.hl_code)));
    if (hit && !agrees(hit)) {
      conflicts.push({ code: s.code, name: s.name, image: hit, why: `the sheet calls ${s.hl_code} "${s.name}"; the image file calls it "${nameWords(base(hit))}"` });
      hit = undefined;
    }
    // by its shade number (one vendor number can be two decors, a solid and a wood): only where the names agree
    if (!hit && !conflicts.some((c) => c.code === s.code) && s.shade_no && /\d{4}/.test(s.shade_no)) hit = pool.find((f) => has(keyOf(s.shade_no))(f) && agrees(f));
    const ral = s.finish_code === 'glass' ? ralOf(s.shade_no) : null;
    if (!hit && ral) hit = pool.find((f) => new RegExp(`_${ral}\\.`).test(base(f)));
    if (!hit && want.length >= 3 && !conflicts.some((c) => c.code === s.code)) hit = pool.find((f) => words(base(f)) === want);
    if (hit) { s.image = hit; used.add(hit); }
  }
  return { matched: shades.filter((s) => s.image).length, unused: images.filter((f) => !used.has(f)), conflicts };
}

// ------------------------------------------------------------------------------------------------- colours --

/** RAL Classic codes the sheet uses, as listed (sRGB) in Wikipedia's "List of RAL colours", read 17 Oct 2026 */
export const RAL_CLASSIC: Record<string, string> = {
  1000: '#cdba88', 1001: '#d0b084', 1011: '#af804f', 1015: '#e6d2b5', 1019: '#a48f7a', 1020: '#a08f65', 1033: '#f99a1c', 1035: '#908370',
  1036: '#80643f', 2011: '#ec7c25', 3003: '#8d1d2c', 3011: '#7e292c', 3012: '#cb8d73', 3015: '#e1a6ad', 3016: '#ac4034', 3022: '#d56d56',
  3032: '#711521', 4004: '#691639', 4005: '#83639d', 4009: '#a38995', 4012: '#6b6880', 5003: '#2a3756', 5012: '#3481b8', 5013: '#232d53',
  6003: '#4b573e', 6013: '#797c5a', 6019: '#b7d9b1', 6034: '#7fb0b2', 7002: '#817f68', 7031: '#5d6970', 7033: '#818979', 7034: '#939176',
  7040: '#9da3a6', 8001: '#9c6b30', 8022: '#211f20', 8028: '#4e3b2b', 9003: '#f4f8f4', 9005: '#0a0a0d', 9006: '#a5a8a6', 9007: '#8f8f8c',
  9010: '#f7f9ef',
};

/** a RAL Design code "HHH LL CC" (hue angle, lightness, chroma: CIE L*C*h, D65) as sRGB */
export function ralDesignHex(code: string): string | null {
  const m = /^(\d{3}) (\d{2}) (\d{2})$/.exec(code.trim());
  if (!m) return null;
  const [h, L, C] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const a = C * Math.cos((h * Math.PI) / 180), b = C * Math.sin((h * Math.PI) / 180);
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
  const inv = (t: number) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787);
  const [X, Y, Z] = [0.95047 * inv(fx), 1 * inv(fy), 1.08883 * inv(fz)];
  const lin = [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z];
  const g = (u: number) => Math.round(255 * Math.min(1, Math.max(0, u <= 0.0031308 ? 12.92 * u : 1.055 * u ** (1 / 2.4) - 0.055)));
  return `#${lin.map(g).map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** the colour its code stands for, where it has one: a RAL Classic or RAL Design code */
export function codeColour(s: CoreShade): ColourSource | null {
  const ral = ralOf(s.shade_no) ?? (s.finish_code === 'pu' && /^\d{4}$/.test(s.shade_no ?? '') ? s.shade_no : null);
  if (ral && RAL_CLASSIC[ral]) return { hex: RAL_CLASSIC[ral], from: 'ral', ref: `RAL ${ral}` };
  const design = s.shade_no ? ralDesignHex(s.shade_no) : null;
  if (design) return { hex: design, from: 'ral-design', ref: `RAL Design ${s.shade_no}` };
  return null;
}

/** the average colour of a small BMP (24 or 32 bit, as sips writes it), averaged in linear light */
export function bmpAverage(buf: Buffer): string {
  const off = buf.readUInt32LE(10), w = buf.readInt32LE(18), h = Math.abs(buf.readInt32LE(22)), bpp = buf.readUInt16LE(28) / 8;
  const stride = Math.ceil((w * bpp) / 4) * 4, toLin = (v: number) => ((v / 255) <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  const sum = [0, 0, 0];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = off + y * stride + x * bpp;
    sum[0] += toLin(buf[p + 2]); sum[1] += toLin(buf[p + 1]); sum[2] += toLin(buf[p]);
  }
  const g = (u: number) => Math.round(255 * (u <= 0.0031308 ? 12.92 * u : 1.055 * u ** (1 / 2.4) - 0.055));
  return `#${sum.map((v) => g(v / (w * h)).toString(16).padStart(2, '0')).join('')}`;
}
