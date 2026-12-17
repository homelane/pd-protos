// Stage N2: Nucleus's base prices for what HomeLane's modules use, as rate rows for V2's New (PD, 6 Nov 2026: price is
// Nucleus's selling price). Nucleus prices every board colour, every shade, every edge band and every part; most of
// them share a price, so V2 keeps one rate where they do and an exception only where one differs:
//   - a board: a rate for each core material and thickness; a colour with its own price is its own row;
//   - a finish: a rate for each Nucleus series (a design and surface of a finish, priced by the sq ft), which every shade
//     in it shares; a shade with its own price is its own row;
//   - an edge band: a rate for each thickness and width; a band with its own price is its own row;
//   - a hardware part: its own rate, by its unit.
// The rows are keyed nx.* and labelled with the V2 master they price: Nucleus's base price is the input its markup
// multiplies (HomeLane's own price list buys the same parts for much less), so they sit beside V2's costs, never in
// place of them. Base prices carry no city in Nucleus (the city is in the markup), so each row is for every city.
import type { DatabaseSync } from 'node:sqlite';

export interface RateRow { key: string; value: number; unit: string; city: '*'; source: string; label: string }
export interface RateCase { kind: string; nucleus: string; name: string; state: 'rate' | 'exception' | 'none' | 'later'; key: string | null; rule: string; detail: string }

type Row = Record<string, any>;
const slug = (s: unknown) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const UNITS: Record<string, string> = { 'no(s)': 'piece', 'set(s)': 'set', 'mtr(s)': 'm', rft: 'rft', sqft: 'sqft', mm: 'mm' };
const unitOf = (u: unknown) => UNITS[String(u ?? '').trim().toLowerCase()] ?? (String(u ?? '').trim().toLowerCase() || 'piece');
/** the price most of a group shares (the lowest of a tie, so a rise is the exception, never the rule) */
function common(prices: number[]): number {
  const n = new Map<number, number>();
  for (const p of prices) n.set(p, (n.get(p) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
}

/** The rates and every case: a row for each priced thing HomeLane's modules use, saying which rate prices it. */
export function baseRates(stage: DatabaseSync, crosswalk: DatabaseSync, opts: { source: string; placeholders?: number[]; least_part?: number }) {
  const all = (db: DatabaseSync, sql: string, ...p: (string | number)[]) => db.prepare(sql).all(...p) as Row[];
  const holders = new Set(opts.placeholders ?? [0.01, 999, 999.99, 9999, 9999.99, 99999, 99999.99]);
  const xw = (kind: string) => new Map(all(crosswalk, `select nucleus, v2 from xwalk where kind = ? and state in ('known', 'new')`, kind).map((r) => [Number(r.nucleus), String(r.v2)]));
  const rows: RateRow[] = [], cases: RateCase[] = [];
  // two of Nucleus's records may come to one key (a core material named twice, "HGP-HDF-18" and "HGP-HDF-18."): one row
  // where their price and unit agree, else the later one keyed by its own id (rule nx.base.same)
  const held = new Map<string, RateRow>();
  const put = (r: RateRow, id: string): string => {
    const h = held.get(r.key);
    if (h && h.value === r.value && h.unit === r.unit) return r.key;
    const key = h ? `${r.key}.${id}` : r.key;
    const row = { ...r, key };
    held.set(key, row); rows.push(row);
    return key;
  };
  const src = (what: string) => `${opts.source}: ${what}`;
  const price = (table: string, key: string) => new Map(all(stage, `select ${key} as k, BasePrice as p from ${table}`).map((r) => [Number(r.k), Number(r.p)]));
  const usable = (p: number | undefined) => p !== undefined && p > 0 && !holders.has(p);

  // boards
  const boards = xw('material');
  const cmName = new Map(all(stage, 'select CMID, CMName from corematerials').map((r) => [Number(r.CMID), String(r.CMName)]));
  const cmPrice = price('corematerialprices', 'CMRID');
  const rates = all(stage, 'select CMRID, CMID, Color, Thickness from corematerialrates where IsEnabled = 1 order by CMID, Thickness, CMRID').filter((r) => boards.has(Number(r.CMID)));
  const byBoard = new Map<string, Row[]>();
  for (const r of rates) { const k = `${r.CMID}|${r.Thickness}`; byBoard.set(k, [...(byBoard.get(k) ?? []), r]); }
  for (const [, rs] of byBoard) {
    const cm = Number(rs[0].CMID), thk = Number(rs[0].Thickness), name = cmName.get(cm) ?? String(cm), v2 = boards.get(cm)!;
    let key = `nx.board.${slug(name)}.${thk}`;
    const priced = rs.filter((r) => usable(cmPrice.get(Number(r.CMRID))));
    for (const r of rs.filter((x) => !priced.includes(x))) cases.push({ kind: 'board', nucleus: String(r.CMRID), name: `${name} ${thk} mm ${r.Color ?? ''}`.trim(), state: 'none', key: null, rule: cmPrice.has(Number(r.CMRID)) ? 'nx.price.placeholder' : 'nx.price.missing', detail: cmPrice.has(Number(r.CMRID)) ? `price ${cmPrice.get(Number(r.CMRID))}: treated as no price` : 'no price in the Latest version' });
    if (!priced.length) continue;
    const base = common(priced.map((r) => cmPrice.get(Number(r.CMRID))!));
    key = put({ key, value: base, unit: 'sqft', city: '*', source: src(`core material ${cm} (${name}), ${thk} mm`), label: `${name} ${thk} mm, Nucleus base (V2 board ${v2})` }, String(cm));
    for (const r of priced) {
      const p = cmPrice.get(Number(r.CMRID))!;
      if (p === base) { cases.push({ kind: 'board', nucleus: String(r.CMRID), name: `${name} ${thk} mm ${r.Color ?? ''}`.trim(), state: 'rate', key, rule: 'nx.base.board', detail: `₹${p} a sq ft` }); continue; }
      const k = put({ key: `${key}.${slug(r.Color)}`, value: p, unit: 'sqft', city: '*', source: src(`core material rate ${r.CMRID}`), label: `${name} ${thk} mm ${r.Color}, Nucleus base (V2 board ${v2})` }, String(r.CMRID));
      cases.push({ kind: 'board', nucleus: String(r.CMRID), name: `${name} ${thk} mm ${r.Color ?? ''}`.trim(), state: 'exception', key: k, rule: 'nx.base.board', detail: `₹${p}, not the board's ₹${base}` });
    }
  }

  // finishes: by series, which every shade in it shares
  const shades = xw('shade');
  const ftName = new Map(all(stage, 'select FTID, Name from finishtypes').map((r) => [Number(r.FTID), String(r.Name)]));
  const series = new Map(all(stage, 'select FTSID, FTID, Name, Unit from finishtypeseries').map((r) => [Number(r.FTSID), r]));
  const vp = new Map(all(stage, 'select FTSSID, BasePrice from variantprices').map((r) => [Number(r.FTSSID), Number(r.BasePrice)]));
  const sh = all(stage, 'select FTSSID, FTSID, Name from finishtypeseriesshades order by FTSID, FTSSID').filter((s) => shades.has(Number(s.FTSSID)));
  const bySeries = new Map<number, Row[]>();
  for (const s of sh) bySeries.set(Number(s.FTSID), [...(bySeries.get(Number(s.FTSID)) ?? []), s]);
  for (const [ftsid, ss] of bySeries) {
    const se = series.get(ftsid), ft = ftName.get(Number(se?.FTID)) ?? '', unit = unitOf(se?.Unit ?? 'sqft');
    let key = `nx.finish.${slug(ft)}.${slug(se?.Name ?? ftsid)}`;
    const priced = ss.filter((s) => usable(vp.get(Number(s.FTSSID))));
    for (const s of ss.filter((x) => !priced.includes(x))) cases.push({ kind: 'shade', nucleus: String(s.FTSSID), name: s.Name, state: 'none', key: null, rule: vp.has(Number(s.FTSSID)) ? 'nx.price.placeholder' : 'nx.price.missing', detail: vp.has(Number(s.FTSSID)) ? `price ${vp.get(Number(s.FTSSID))}: treated as no price` : `no price in the Latest version (${ft}, ${se?.Name ?? ftsid})` });
    if (!priced.length) continue;
    const base = common(priced.map((s) => vp.get(Number(s.FTSSID))!));
    key = put({ key, value: base, unit, city: '*', source: src(`finish series ${ftsid} (${ft}, ${se?.Name})`), label: `${ft}, ${se?.Name}: Nucleus base for its shades` }, String(ftsid));
    for (const s of priced) {
      const p = vp.get(Number(s.FTSSID))!, v2 = shades.get(Number(s.FTSSID))!;
      if (p === base) { cases.push({ kind: 'shade', nucleus: String(s.FTSSID), name: s.Name, state: 'rate', key, rule: 'nx.base.series', detail: `${v2}: ₹${p} a ${unit}` }); continue; }
      const k = put({ key: `${key}.${v2}`, value: p, unit, city: '*', source: src(`shade ${s.FTSSID}`), label: `${ft}, ${se?.Name}, ${s.Name}: Nucleus base (V2 shade ${v2})` }, String(s.FTSSID));
      cases.push({ kind: 'shade', nucleus: String(s.FTSSID), name: s.Name, state: 'exception', key: k, rule: 'nx.base.series', detail: `${v2}: ₹${p}, not the series' ₹${base}` });
    }
  }

  // edge bands: those HomeLane's boards and shades name, by thickness and width
  const shadeIds = new Set([...shades.keys()]);
  const used = new Set([...all(stage, 'select CMID, EBID from corematerialrates where EBID is not null').filter((r) => boards.has(Number(r.CMID))).map((r) => Number(r.EBID)),
    ...all(stage, 'select FTSSID, EBID from shadeedgebandmap').filter((r) => shadeIds.has(Number(r.FTSSID))).map((r) => Number(r.EBID))]);
  const ebPrice = price('edgebandprices', 'EBID');
  const ebs = all(stage, 'select EBID, EBName, Thickness, Width from edgebandings order by Thickness, Width, EBID').filter((e) => used.has(Number(e.EBID)));
  const byBand = new Map<string, Row[]>();
  for (const e of ebs) { const k = `${Number(e.Thickness)}x${Number(e.Width)}`; byBand.set(k, [...(byBand.get(k) ?? []), e]); }
  for (const [size, es] of byBand) {
    let key = `nx.edge-band.${size.replace('.', '_')}`;
    const priced = es.filter((e) => usable(ebPrice.get(Number(e.EBID))));
    for (const e of es.filter((x) => !priced.includes(x))) cases.push({ kind: 'edge band', nucleus: String(e.EBID), name: e.EBName, state: 'none', key: null, rule: ebPrice.has(Number(e.EBID)) ? 'nx.price.placeholder' : 'nx.price.missing', detail: ebPrice.has(Number(e.EBID)) ? `price ${ebPrice.get(Number(e.EBID))}: treated as no price` : 'no price in the Latest version' });
    if (!priced.length) continue;
    const base = common(priced.map((e) => ebPrice.get(Number(e.EBID))!));
    key = put({ key, value: base, unit: 'm', city: '*', source: src(`edge bands ${size} mm`), label: `Edge band ${size.replace('x', ' x ')} mm, Nucleus base` }, size);
    for (const e of priced) {
      const p = ebPrice.get(Number(e.EBID))!;
      if (p === base) { cases.push({ kind: 'edge band', nucleus: String(e.EBID), name: e.EBName, state: 'rate', key, rule: 'nx.base.edge-band', detail: `₹${p} a m` }); continue; }
      const k = put({ key: `${key}.${e.EBID}`, value: p, unit: 'm', city: '*', source: src(`edge band ${e.EBID}`), label: `${e.EBName}, Nucleus base` }, String(e.EBID));
      cases.push({ kind: 'edge band', nucleus: String(e.EBID), name: e.EBName, state: 'exception', key: k, rule: 'nx.base.edge-band', detail: `₹${p}, not the size's ₹${base}` });
    }
  }

  // hardware parts: each its own
  const parts = xw('hardware');
  const hwPrice = price('hardwareprices', 'HID');
  for (const h of all(stage, 'select HID, Name, UOM from hardwares order by HID').filter((x) => parts.has(Number(x.HID)))) {
    const p = hwPrice.get(Number(h.HID)), v2 = parts.get(Number(h.HID))!;
    if (!usable(p)) { cases.push({ kind: 'hardware', nucleus: String(h.HID), name: h.Name, state: 'none', key: null, rule: p === undefined ? 'nx.price.missing' : 'nx.price.placeholder', detail: p === undefined ? 'no price in the Latest version' : `price ${p}: treated as no price` }); continue; }
    const unit = unitOf(h.UOM);
    // a part under a rupee is priced by the millimetre under another unit (a 3.66 m rail under a rupee): held, not guessed
    if (p! < (opts.least_part ?? 1)) { cases.push({ kind: 'hardware', nucleus: String(h.HID), name: h.Name, state: 'none', key: null, rule: 'nx.base.too-low', detail: `₹${p} a ${unit}: held, its unit looks wrong` }); continue; }
    // two Nucleus parts may be one V2 part (one make and model): one rate at one price, else the other is its own row
    const key = put({ key: `nx.hardware.${v2}`, value: p!, unit, city: '*', source: src(`hardware ${h.HID}`), label: `${h.Name}, Nucleus base (V2 hardware ${v2})` }, String(h.HID));
    cases.push({ kind: 'hardware', nucleus: String(h.HID), name: h.Name, state: key.endsWith(`.${h.HID}`) ? 'exception' : 'rate', key, rule: 'nx.base.hardware', detail: `₹${p} a ${unit}` });
  }
  return { rows, cases };
}
