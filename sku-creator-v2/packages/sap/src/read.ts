// Reading an SAP extract (stage S0; PD, 8 Nov 2026: "we need to have a pipeline from where we can update the master list
// from SAP"). SAP exports a table as text: comma-separated, or tab-separated as its own "unconverted" and spreadsheet
// downloads write it. A column is known by SAP's own field name (MATNR) or by the words SAP's screens print for it
// ("Material"), so an export made either way reads the same. An Excel file is saved as CSV first: V2 holds no Excel
// reader, and adding one for this is not worth a dependency.

/** SAP's field, and the headers that name it in an export (lower case, spaces and punctuation as one space). */
export const FIELDS: Record<string, string[]> = {
  MATNR: ['matnr', 'material', 'material number', 'material no', 'material code', 'sap code', 'rm code'],
  MAKTX: ['maktx', 'material description', 'description', 'short text', 'material text'],
  MTART: ['mtart', 'material type', 'matl type'],
  MATKL: ['matkl', 'material group', 'matl group'],
  MEINS: ['meins', 'base unit of measure', 'base unit', 'bun', 'uom', 'unit'],
  LVORM: ['lvorm', 'deletion flag', 'del flag', 'flag for deletion', 'df'],
  MSTAE: ['mstae', 'x plant matl status', 'cross plant material status', 'material status', 'mmsta', 'plant sp matl status'],
  WERKS: ['werks', 'plant', 'plnt', 'bwkey', 'valuation area'],
  STEUC: ['steuc', 'control code', 'hsn', 'hsn code', 'hsn sac'],
  BISMT: ['bismt', 'old material number', 'old matl number'],
  // a purchasing info record and its condition
  INFNR: ['infnr', 'info record', 'purchasing info rec', 'purch info record'],
  LIFNR: ['lifnr', 'vendor', 'supplier', 'vendor code', 'supplier code'],
  NAME1: ['name1', 'name', 'vendor name', 'supplier name', 'name 1'],
  EKORG: ['ekorg', 'purch organization', 'purchasing organization', 'porg'],
  NETPR: ['netpr', 'net price', 'price', 'amount', 'kbetr', 'rate', 'condition amount'],
  PEINH: ['peinh', 'price unit', 'per', 'pr unit', 'kpein'],
  BPRME: ['bprme', 'order price unit', 'opu', 'kmein', 'condition unit'],
  WAERS: ['waers', 'currency', 'crcy', 'konwa'],
  DATAB: ['datab', 'valid from', 'valid on', 'validity start'],
  DATBI: ['datbi', 'valid to', 'validity end'],
  // valuation (MBEW)
  VPRSV: ['vprsv', 'price control', 'pr ctrl'],
  VERPR: ['verpr', 'moving average price', 'moving price', 'map', 'mov avg price', 'periodic unit price'],
  STPRS: ['stprs', 'standard price', 'std price'],
  // units (MARM): UMREZ of MEINS make UMREN of MEINH
  MEINH: ['meinh', 'alternative unit', 'alt unit', 'aun'],
  UMREZ: ['umrez', 'numerator', 'counter'],
  UMREN: ['umren', 'denominator', 'denominatr'],
};
const norm = (h: string) => h.replace(/^﻿/, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const BY_HEADER = new Map(Object.entries(FIELDS).flatMap(([f, hs]) => hs.map((h) => [h, f] as const)));
/** SAP's field for an export's header, or null for one V2 doesn't read. */
export const fieldOf = (header: string) => BY_HEADER.get(norm(header)) ?? null;

/** A delimited text file as rows of cells: quoted cells, doubled quotes, a byte-order mark, CRLF; tab or comma, by its
 *  first line. */
export function parseDelimited(text: string): string[][] {
  text = text.replace(/^﻿/, '');
  const first = text.slice(0, text.indexOf('\n') < 0 ? text.length : text.indexOf('\n'));
  const sep = (first.match(/\t/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? '\t' : first.includes(';') && !first.includes(',') ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some((x) => x.trim() !== '')) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim() !== '')) rows.push(row);
  return rows;
}

/** An SAP number as written in an export: 1,234.50 or 1.234,50 (German format), a trailing minus. */
export function sapNumber(s: string | undefined): number | null {
  let t = String(s ?? '').trim().replace(/\s/g, '');
  if (!t) return null;
  const neg = /-$/.test(t) || /^-/.test(t);
  t = t.replace(/^-|-$/g, '');
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t) || /^\d+,\d+$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else t = t.replace(/,/g, '');
  const n = Number(t);
  return Number.isFinite(n) ? (neg ? -n : n) : null;
}
/** An SAP date as written in an export (20261108, 08.11.2026, 2026-11-08), as YYYY-MM-DD. */
export function sapDate(s: string | undefined): string | null {
  const t = String(s ?? '').trim();
  let m = /^(\d{4})(\d{2})(\d{2})$/.exec(t) ?? /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{2})[./](\d{2})[./](\d{4})$/.exec(t);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}
/** A material number as SAP keeps it: a numeric one without its leading zeros (000000000012345678 is 12345678). */
export const sapCode = (s: string | undefined) => { const t = String(s ?? '').trim().toUpperCase(); return /^\d+$/.test(t) ? t.replace(/^0+(?=\d)/, '') : t; };

export type Kind = 'materials' | 'prices' | 'valuation' | 'units' | 'vendors';
/** What a table is, by the fields it has: a price beats a valuation beats units beats the master. */
export function kindOf(fields: Set<string>): Kind | null {
  if (fields.has('MATNR') && fields.has('NETPR')) return 'prices';
  if (fields.has('MATNR') && (fields.has('VERPR') || fields.has('STPRS'))) return 'valuation';
  if (fields.has('MATNR') && fields.has('MEINH') && fields.has('UMREZ')) return 'units';
  if (fields.has('MATNR') && (fields.has('MAKTX') || fields.has('MTART') || fields.has('MEINS'))) return 'materials';
  if (fields.has('LIFNR') && fields.has('NAME1')) return 'vendors';
  return null;
}
