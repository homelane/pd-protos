// Rules, no AI: pattern-matches dimensions, cutouts, MRP and common specs out
// of spec-sheet text. Used by "Find values in text" in the editor. Everything
// it returns is 'heuristic' and must be confirmed by a person, like AI output.

import type { ExtractedField } from '@sku/core';

export interface TextSegment { reference_id: string | null; locator: string; text: string }

const NUM = String.raw`(\d{2,4}(?:[.,]\d{1,2})?)`;
const SEP = String.raw`\s*(?:mm)?\s*[x×X*]\s*`;
const TRIPLET = new RegExp(`${NUM}${SEP}${NUM}${SEP}${NUM}\\s*(mm|cm)?`, 'g');
const ORDER = /\(?\b([WHD])\s*[x×X*]\s*([WHD])\s*[x×X*]\s*([WHD])\b\)?/i;
const LABELLED = /\b(width|height|depth|W|H|D)\b\s*(?:\(mm\))?\s*[:=\-]?\s*(\d{2,4}(?:\.\d)?)\s*(mm|cm)\b/gi;
const QUALIFIER = /\b(seat|arm|leg|back|backrest|cushion|shelf|drawer|internal|inner|counter|plinth|mattress|headboard)\s*$/i;
const MRP = /(?:M\.?R\.?P\.?|price|₹|Rs\.?|INR)\s*[:\-]?\s*(?:₹|Rs\.?|INR)?\s*(\d{1,3}(?:,\d{2,3})+|\d{4,7})(?:\.\d{2})?/gi;
const SPECS: [RegExp, string, (m: RegExpExecArray) => number][] = [
  [/(\d{2,4})\s*(?:L|l|litres?|liters?|ltrs?)\b/g, 'spec.capacity_l', (m) => Number(m[1])],
  [/(\d{3,5})\s*(?:W|watts?)\b/g, 'spec.power_w', (m) => Number(m[1])],
  [/(\d{1,3}(?:\.\d)?)\s*kg\b/gi, 'spec.weight_kg', (m) => Number(m[1])],
];

const toMm = (v: string, unit?: string) => {
  const x = Number(v.replace(',', '.'));
  return Math.round((unit?.toLowerCase() === 'cm' ? x * 10 : x) * 10) / 10;
};
/** The matched text plus a little context, cut at word boundaries. */
function quoteAround(text: string, i: number, len: number) {
  let a = Math.max(0, i - 30), z = Math.min(text.length, i + len + 20);
  while (a > 0 && a > i - 50 && /\S/.test(text[a - 1])) a--;
  while (z < text.length && z < i + len + 40 && /\S/.test(text[z])) z++;
  return text.slice(a, z).replace(/\s+/g, ' ').trim().slice(0, 160);
}
// "Cut-out dimensions: 700 x 480 mm (W x D)": a two-number opening, usually W x D
const CUTOUT_PAIR = new RegExp(`cut[\\s-]?out[^\\d]{0,40}${NUM}\\s*(?:mm)?\\s*[x×X*]\\s*${NUM}\\s*(mm|cm)?(?![\\d\\s]*[x×X*]\\s*\\d)(?:\\s*\\(?\\s*([WHD])\\s*[x×X*]\\s*([WHD])\\s*\\)?)?`, 'gi');
const isCutout = (text: string, i: number) => /cut[\s-]?out|niche|opening|installation|built[\s-]?in dimension/i.test(text.slice(Math.max(0, i - 60), i + 5));
const isPackaging = (text: string, i: number) => /packag|carton|box dimension|shipping/i.test(text.slice(Math.max(0, i - 50), i + 5));

export function heuristicExtract(segments: TextSegment[]): { fields: ExtractedField[]; notes: string[] } {
  const found = new Map<string, ExtractedField & { rank: number }>();
  const notes: string[] = [];
  const offer = (f: ExtractedField, rank: number) => {
    const prev = found.get(f.field_path);
    if (!prev || rank > prev.rank) found.set(f.field_path, { ...f, rank });
  };

  for (const seg of segments) {
    const t = seg.text;
    if (!t.trim()) continue;
    const base = { reference_id: seg.reference_id, locator: seg.locator };

    for (const m of t.matchAll(TRIPLET)) {
      const i = m.index ?? 0;
      if (isPackaging(t, i)) continue;
      const window = t.slice(Math.max(0, i - 40), i + m[0].length + 40);
      const order = ORDER.exec(window);
      const keys = order ? [order[1], order[2], order[3]].map((k) => k.toUpperCase()) : ['W', 'D', 'H'];
      if (new Set(keys).size !== 3) continue;
      const cut = isCutout(t, i);
      const vals = [m[1], m[2], m[3]].map((v) => toMm(v, m[4]));
      if (vals.some((v) => v < 10 || v > 4000)) continue;
      keys.forEach((k, j) => {
        const path = cut ? `cutout.${k.toLowerCase()}_mm` : ({ W: 'width_mm', D: 'depth_mm', H: 'height_mm' } as const)[k as 'W' | 'D' | 'H'];
        offer({ ...base, field_path: path, value: vals[j], unit: 'mm', quote: quoteAround(t, i, m[0].length), confidence: order ? 'medium' : 'low' }, order ? 2 : 1);
      });
    }

    for (const m of t.matchAll(CUTOUT_PAIR)) {
      const keys = m[4] && m[5] ? [m[4].toLowerCase(), m[5].toLowerCase()] : ['w', 'd'];
      if (keys[0] === keys[1]) continue;
      [m[1], m[2]].forEach((v, j) => offer({
        ...base, field_path: `cutout.${keys[j]}_mm`, value: toMm(v, m[3]), unit: 'mm',
        quote: quoteAround(t, m.index ?? 0, m[0].length), confidence: m[4] ? 'medium' : 'low',
      }, m[4] ? 2 : 1));
    }

    for (const m of t.matchAll(LABELLED)) {
      const i = m.index ?? 0;
      if (isPackaging(t, i)) continue;
      const k = m[1][0].toUpperCase() as 'W' | 'H' | 'D';
      const cut = isCutout(t, i);
      // "Seat height 430 mm" is a fact about a part, not the product's outer size
      const qual = QUALIFIER.exec(t.slice(Math.max(0, i - 16), i));
      const path = qual
        ? `spec.${qual[1].toLowerCase()}_${m[1].length > 1 ? m[1].toLowerCase() : { W: 'width', H: 'height', D: 'depth' }[k]}_mm`
        : cut ? `cutout.${k.toLowerCase()}_mm` : ({ W: 'width_mm', D: 'depth_mm', H: 'height_mm' } as const)[k];
      offer({ ...base, field_path: path, value: toMm(m[2], m[3]), unit: 'mm', quote: quoteAround(t, i, m[0].length), confidence: m[1].length > 1 ? 'high' : 'medium' }, m[1].length > 1 ? 3 : 2);
    }

    for (const m of t.matchAll(MRP)) {
      const v = Number(m[1].replace(/,/g, ''));
      if (v < 500 || v > 50_00_000) continue;
      const labelled = /mrp/i.test(m[0]);
      offer({ ...base, field_path: 'pricing.mrp', value: v, unit: 'INR', quote: quoteAround(t, m.index ?? 0, m[0].length), confidence: labelled ? 'medium' : 'low' }, labelled ? 2 : 1);
    }

    for (const [re, path, val] of SPECS) {
      const m = re.exec(t);
      re.lastIndex = 0;
      if (m) offer({ ...base, field_path: path, value: val(m), quote: quoteAround(t, m.index, m[0].length), confidence: 'low' }, 1);
    }
  }

  const fields = [...found.values()].map(({ rank: _rank, ...f }) => f);
  if (!fields.length) notes.push('No dimensions, cutouts or prices found in the text. Scanned drawings have no text layer; Claude can read those.');
  else notes.push('Pattern-matched values. Check each against the source before confirming.');
  return { fields, notes };
}
