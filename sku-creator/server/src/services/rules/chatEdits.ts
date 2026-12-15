// Rules, no AI: reads a chat message as edits to the current SKU ("width
// 900", "price ₹65,000", "3 drawers", "bar handle", "shutters in Frosty
// White", "make 450 and 900 wide versions"). It is deliberately strict: every
// part of the message must match a rule, or the whole message goes to Claude.
// A message the rules half-understand is never half-applied.

import type { Parameter, SkuKind } from '@sku/core';

export interface EditTarget {
  kind: SkuKind;
  parameters: Parameter[];
  slots: { slot_key: string; label: string }[];
  shades: { code: string; name: string }[];
  /** codes of the chat's SKUs, for "MOD-GPB: width 900" */
  codes: string[];
}

export interface ParsedEdits {
  sku_code: string | null;
  values: { field_path: string; value: string; quote: string }[];
  params: { key: string; value: string; quote: string }[];
  finishes: { slot_key: string; shade_code: string; quote: string }[];
  variants: { widths: number[]; quote: string } | null;
  /** true only when every part of the message matched a rule */
  understood: boolean;
  /** the parts no rule matched */
  leftover: string[];
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const plain = (s: string) => s.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/-/g, ' ').replace(/[^a-z0-9&/ ]/g, ' ').replace(/\s+/g, ' ').trim();
const singular = (w: string) => w.replace(/(?<=[a-z]{3})s$/, '');

// Words that carry no edit: "please make the", "can you set it to", "thanks"
const LEAD = /^(?:(?:please|pls|kindly|can you|could you|would you|now|also|then|and|ok|okay|so|just|actually)\s+)*(?:(?:make|set|change|update|put|keep|use|give|change the|go with)\s+)?(?:(?:the|its|it|it's|this|that|to)\s+)*/;
const TRAIL = /\s*(?:please|thanks|thank you|instead|as well|too)?\s*$/;

/** Split into clauses on full stops, semicolons, new lines, "and", and commas that are not thousands separators (98,000 / 1,00,000). */
function clauses(text: string): string[] {
  return text
    .split(/[;\n]+|\.(?=\s|$)|,(?!\d{2,3}\b)|\s+and\s+|\s*&\s*(?=\d)/i)
    .map((c) => c.trim())
    .filter((c) => c && !/^[\s,.!]*$/.test(c));
}

const NUM = String.raw`(\d[\d,]*(?:\.\d+)?)`;
const toNumber = (s: string) => Number(s.replace(/,/g, ''));
const mm = (n: number, unit?: string) => Math.round(unit === 'cm' ? n * 10 : unit === 'm' ? n * 1000 : n);

/** Phrasings of a parameter's name: "carcass height", "plinth", "drawers", "drawer" */
function paramNames(p: Parameter): string[] {
  const names = new Set<string>();
  const label = plain(p.label);
  names.add(label);
  names.add(p.key.replace(/_mm$/, '').replace(/_count$/, '').replace(/_/g, ' '));
  for (const n of [...names]) { names.add(singular(n)); names.add(n.endsWith('s') ? n : `${n}s`); }
  return [...names].filter((n) => n.length >= 3);
}

/** Phrasings of an option: its value, its label, and each part of "Handleless (G-profile / Gola)" */
function optionNames(o: { value: string; label: string }): string[] {
  const names = new Set<string>([o.value.replace(/_/g, ' '), plain(o.label)]);
  const inner = /\(([^)]*)\)/.exec(o.label.toLowerCase())?.[1];
  for (const part of [o.label.toLowerCase().replace(/\([^)]*\)/g, ''), ...(inner ? inner.split('/') : [])]) {
    const p = plain(part);
    if (p.length >= 3) names.add(p);
  }
  return [...names];
}

function slotNames(s: { slot_key: string; label: string }): string[] {
  const label = plain(s.label);
  const names = new Set<string>([label, s.slot_key.replace(/_/g, ' '), ...label.split(/\s*&\s*|\s+and\s+/)]);
  for (const n of [...names]) { names.add(singular(n)); }
  return [...names].filter((n) => n.length >= 3);
}

const SIZE_WORD: Record<string, 'width_mm' | 'depth_mm' | 'height_mm'> = { width: 'width_mm', wide: 'width_mm', depth: 'depth_mm', deep: 'depth_mm', height: 'height_mm', high: 'height_mm', tall: 'height_mm' };
const COUNT_NOUN = /^(drawers?|shutters?|seats?|seater|burners?|doors?)$/;

const VARIANT_WORD = /\b(versions?|variants?|copies|sizes|widths)\b|\bsame\b/;
const VARIANT_FILLER = new Set(['make', 'create', 'add', 'also', 'the', 'same', 'in', 'at', 'for', 'of', 'a', 'an', 'this', 'it', 'unit', 'module', 'sku', 'one', 'ones', 'mm', 'wide', 'width', 'widths', 'and', 'or', 'please', 'with', 'too', 'more', 'other', 'size', 'sizes', 'version', 'versions', 'variant', 'variants', 'copies', 'copy', 'can', 'you', 'could', 'i', 'we', 'need', 'want', 'do', 'now', 'as', 'well', 'next', 'then', 'them', 'each', 'one']);

/** "make 450 and 900 wide versions", "same in 600, 800 and 900": widths, or null */
export function parseVariants(text: string): { widths: number[]; quote: string } | null {
  const t = text.toLowerCase().replace(/[.!?]+$/, '').trim();
  if (!VARIANT_WORD.test(t)) return null;
  const widths = [...t.matchAll(/\b(\d{3,4})\s*(?:mm)?\b/g)].map((m) => Number(m[1]));
  if (!widths.length) return null;
  const rest = t.replace(/\b\d{3,4}\b/g, ' ').split(/[\s,&/+-]+/).filter(Boolean);
  if (rest.some((w) => !VARIANT_FILLER.has(w))) return null;
  return { widths: [...new Set(widths)], quote: text.trim().slice(0, 160) };
}

export function parseChatEdits(text: string, target: EditTarget): ParsedEdits {
  const out: ParsedEdits = { sku_code: null, values: [], params: [], finishes: [], variants: null, understood: false, leftover: [] };
  let body = text.replace(/×/g, 'x').replace(/₹\s*/g, '₹').trim();

  // "MOD-GPB: width 900" / "for MOD-GPB, width 900"
  // longest first, and a code must end where the word ends: MOD-KBU-900 is not MOD-KBU
  for (const code of [...target.codes].sort((a, b) => b.length - a.length)) {
    const m = new RegExp(`^(?:for|on|in)?\\s*${esc(code)}(?![-\\w])\\s*[:,-]?\\s*`, 'i').exec(body)
      ?? new RegExp(`\\s*(?:for|on|in)\\s+${esc(code)}(?![-\\w])\\s*[.!]?$`, 'i').exec(body);
    if (m) { out.sku_code = code; body = (body.slice(0, m.index) + ' ' + body.slice(m.index + m[0].length)).trim(); break; }
  }

  const variants = parseVariants(body);
  if (variants) { out.variants = variants; out.understood = true; return out; }

  const nums = target.parameters.filter((p) => p.type === 'number' && p.scope !== 'host');
  const enums = target.parameters.filter((p) => p.type === 'enum' && p.scope !== 'host');
  const flags = target.parameters.filter((p) => p.type === 'boolean' && p.scope !== 'host');
  const parametric = target.kind === 'parametric';

  const setSize = (word: string, n: number, quote: string): boolean => {
    const field = SIZE_WORD[word];
    if (!field) return false;
    if (parametric) {
      // only a parameter with exactly this name: "height" on a base unit (carcass height) is left to Claude
      const p = nums.find((x) => x.key === field);
      if (!p) return false;
      out.params.push({ key: p.key, value: String(n), quote });
      return true;
    }
    if (target.kind === 'hosted') return false;
    out.values.push({ field_path: field, value: String(n), quote });
    return true;
  };

  const rules: ((c: string, quote: string) => boolean)[] = [
    // 2100 x 900 x 820 (mm), read as width x depth x height
    (c, q) => {
      const m = new RegExp(`^(?:size\\s*(?:is|to|:|=)?\\s*)?${NUM}\\s*(?:mm)?\\s*x\\s*${NUM}\\s*(?:mm)?\\s*x\\s*${NUM}\\s*(mm|cm)?(?:\\s*\\(?w\\s*x\\s*d\\s*x\\s*h\\)?)?$`).exec(c);
      if (!m) return false;
      const [w, d, h] = [m[1], m[2], m[3]].map((v) => mm(toNumber(v), m[4]));
      return setSize('width', w, q) && setSize('depth', d, q) && setSize('height', h, q);
    },
    // width 900 / depth is 95 cm / carcass height to 720 / plinth: 100
    (c, q) => {
      const m = new RegExp(`^(.+?)\\s*(?:is|to|=|:|of|should be|at|as)?\\s*${NUM}\\s*(mm|cm|m)?$`).exec(c);
      if (!m) return false;
      const name = plain(m[1]).replace(/\s+(?:is|to|of)$/, '');
      const n = toNumber(m[2]);
      if (!Number.isFinite(n)) return false;
      const p = nums.find((x) => paramNames(x).includes(name));
      if (p) {
        out.params.push({ key: p.key, value: String(p.unit === 'mm' ? mm(n, m[3]) : n), quote: q });
        return true;
      }
      if (m[3] || !COUNT_NOUN.test(name)) return setSize(name, mm(n, m[3]), q);
      return false;
    },
    // 900 wide / 95 cm deep
    (c, q) => {
      const m = new RegExp(`^${NUM}\\s*(mm|cm|m)?\\s*(wide|deep|high|tall)$`).exec(c);
      return !!m && setSize(m[3], mm(toNumber(m[1]), m[2]), q);
    },
    // 3 drawers / 2 shutters / 3-seater
    (c, q) => {
      const m = /^(\d{1,2})\s*-?\s*(drawers?|shutters?|seats?|seater|burners?|doors?)$/.exec(c);
      if (!m) return false;
      const noun = singular(m[2] === 'seater' ? 'seats' : m[2] === 'doors' || m[2] === 'door' ? 'shutters' : m[2]);
      const hits = nums.filter((p) => p.unit === 'count' && paramNames(p).some((n) => singular(n) === noun || singular(n).startsWith(`${noun} `)));
      if (hits.length !== 1) return false;
      out.params.push({ key: hits[0].key, value: m[1], quote: q });
      return true;
    },
    // MRP ₹98,000 / price 65k / ₹54,990
    (c, q) => {
      const m = new RegExp(`^(?:(mrp|price|cost|selling price)\\s*(?:is|to|=|:|of|at)?\\s*)?(₹|rs\\.?\\s*|inr\\s*)?${NUM}\\s*(k|lakh|lakhs|l)?$`).exec(c);
      if (!m || (!m[1] && !m[2])) return false;
      const n = toNumber(m[3]) * (m[4] === 'k' ? 1000 : m[4] ? 100_000 : 1);
      if (!(n >= 100)) return false;
      out.values.push({ field_path: 'pricing.mrp', value: String(Math.round(n)), quote: q });
      return true;
    },
    // ₹1,800 per rft / rate 95/sqft
    (c, q) => {
      const m = new RegExp(`^(?:rate\\s*(?:is|to|=|:|of|at)?\\s*)?(?:₹|rs\\.?\\s*|inr\\s*)?${NUM}\\s*(?:\\/|per|a|an)\\s*(rft|r\\.?\\s*ft|running f(?:oo|ee)t|sq\\.?\\s*ft|sqft|square f(?:oo|ee)t)$`).exec(c);
      if (!m) return false;
      const field = /sq/.test(m[2]) ? 'pricing.rate_per_sqft' : 'pricing.rate_per_rft';
      out.values.push({ field_path: field, value: String(toNumber(m[1])), quote: q });
      return true;
    },
    // bar handle / handle: knob / handleless / rolled arms / drawer over shutters
    (c0, q) => {
      const c = c0.replace(/-/g, ' ');
      const hits: { key: string; value: string }[] = [];
      for (const p of enums) {
        const pn = paramNames(p);
        for (const o of p.options ?? []) {
          for (const on of optionNames(o)) {
            if (c === on || pn.some((n) => c === `${on} ${n}` || c === `${n} ${on}` || new RegExp(`^${esc(n)}\\s*(?:is|to|=|:|as)\\s*${esc(on)}$`).test(c))) {
              if (!hits.some((h) => h.key === p.key && h.value === o.value)) hits.push({ key: p.key, value: o.value });
            }
          }
        }
      }
      if (new Set(hits.map((h) => h.key)).size !== 1 || hits.length !== 1) return false;
      out.params.push({ ...hits[0], quote: q });
      return true;
    },
    // with worktop / no worktop / worktop: yes
    (c, q) => {
      for (const p of flags) {
        for (const n of paramNames(p)) {
          if (new RegExp(`^(?:with|add|include)\\s+(?:a\\s+)?${esc(n)}$|^${esc(n)}\\s*(?::|=|is)?\\s*(?:yes|on|true)$`).test(c)) { out.params.push({ key: p.key, value: 'true', quote: q }); return true; }
          if (new RegExp(`^(?:no|without|remove(?: the)?)\\s+${esc(n)}$|^${esc(n)}\\s*(?::|=|is)?\\s*(?:no|off|false|none)$`).test(c)) { out.params.push({ key: p.key, value: 'false', quote: q }); return true; }
        }
      }
      return false;
    },
    // shutters in Frosty White / carcass: walnut / Frosty White shutters / in Frosty White (one slot)
    (c, q) => {
      const named = target.shades.filter((s) => {
        const n = s.name.toLowerCase();
        return c === n || c.endsWith(` ${n}`) || c.startsWith(`${n} `) || c.endsWith(` ${s.code}`) || c === s.code;
      });
      // a name shared by two finishes (Walnut laminate, Walnut pre-lam) is Claude's call
      if (named.length !== 1) return false;
      const shade = named[0];
      const n = shade.name.toLowerCase();
      const rest = c.replace(n, ' ').replace(shade.code, ' ').replace(/\b(?:in|to|=|:|finish|colour|color|shade|as)\b/g, ' ').replace(/\s+/g, ' ').trim();
      const slot = rest
        ? target.slots.find((s) => slotNames(s).includes(rest))
        : target.slots.length === 1 ? target.slots[0] : undefined;
      if (!slot) return false;
      out.finishes.push({ slot_key: slot.slot_key, shade_code: shade.code, quote: q });
      return true;
    },
    // name it "…" / rename to …
    (c, q) => {
      const m = /^(?:name it|call it|rename it|rename|name)\s*(?:to|as|:|is)?\s*["“']?(.{3,120}?)["”']?$/.exec(c);
      if (!m) return false;
      const original = q.replace(/^.*?(?:name it|call it|rename it|rename|name)\s*(?:to|as|:|is)?\s*["“']?/i, '').replace(/["”']$/, '').trim();
      out.values.push({ field_path: 'name', value: original || m[1], quote: q });
      return true;
    },
  ];

  for (const raw of clauses(body)) {
    const c = raw.toLowerCase().replace(/\s+/g, ' ').replace(LEAD, '').replace(TRAIL, '').trim();
    if (!c || /^(?:thanks|thank you|ok|okay|done|great)$/.test(c)) continue;
    if (!rules.some((r) => r(c, raw.slice(0, 160)))) out.leftover.push(raw);
  }
  const any = out.values.length + out.params.length + out.finishes.length > 0;
  out.understood = any && out.leftover.length === 0;
  return out;
}
