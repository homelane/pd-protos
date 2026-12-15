// Low-level text extraction from SpaceCraft quote PDFs (Chromium/Skia prints, Lato fonts).
// Returns styled lines per page: { s, x, x2, y, sz, b } with y measured from the top.
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// pdf.js leaves some Lato ligature glyphs unmapped (U+0000). "ti" is narrow (~0.62 em);
// "tt", "ft" and "tf" are all ~0.70 em, so those are told apart by the word they complete.
const FT_WORDS = new Set(['soft', 'loft', 'lofts', 'left', 'shift', 'shifting', 'after', 'rft', 'sft', 'lift', 'lifts', 'lifting', 'craft', 'crafted', 'draft', 'gift', 'swift', 'raft']);
const TF_WORDS = new Set(['thoughtfully', 'thoughtful', 'platform', 'platforms', 'outfit', 'outfits', 'portfolio']);

function repairLigatures(s) {
  if (!s.includes('\u0000')) return s;
  return s.replace(/([A-Za-z]*)\u0000([A-Za-z]*)/g, (m, pre, post) => {
    const word = (x) => (pre + x + post).toLowerCase();
    if (FT_WORDS.has(word('ft'))) return pre + 'ft' + post;
    if (TF_WORDS.has(word('tf'))) return pre + 'tf' + post;
    return pre + 'tt' + post;
  });
}

// Width of a run, ignoring trailing spaces (Skia pads table cells with wide spaces).
function trimmedWidth(str, w, sz) {
  if (!/\s$/.test(str)) return w;
  return str.trimEnd().length * sz * 0.5;
}

export async function openPdf(data) {
  return getDocument({
    data: new Uint8Array(data),
    verbosity: 0,
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: false,
    enableXfa: false,
  }).promise;
}

export async function pageLines(doc, pageNo) {
  const page = await doc.getPage(pageNo);
  const H = page.getViewport({ scale: 1 }).height;
  const tc = await page.getTextContent();
  await page.getOperatorList(); // loads fonts into commonObjs so real font names are readable
  const fontNames = {};
  const isBold = (id) => {
    if (!(id in fontNames)) {
      let name = '';
      try { name = page.commonObjs.get(id)?.name || ''; } catch { /* font not loaded */ }
      fontNames[id] = /Bold/i.test(name);
    }
    return fontNames[id];
  };

  const runs = [];
  for (const it of tc.items) {
    if (!it.str) continue;
    const sz = Math.hypot(it.transform[2], it.transform[3]);
    let s = it.str;
    // A lone unmapped glyph: narrow means "ti"; wide is resolved later by word.
    if (/^\u0000+$/.test(s)) s = it.width / sz < 0.655 ? 'ti' : '\u0000';
    runs.push({ s, x: it.transform[4], y: H - it.transform[5], w: it.width, sz, b: isBold(it.fontName) });
  }
  runs.sort((a, b) => a.y - b.y || a.x - b.x);

  // Merge runs split mid-word (ligatures, "Profi|le"): same baseline and style, touching,
  // and the first run doesn't end in padding. Separate table cells never touch.
  const lines = [];
  for (const r of runs) {
    const prev = lines[lines.length - 1];
    const touching = prev && Math.abs(prev.y - r.y) < 0.6 && prev.b === r.b && Math.abs(prev.sz - r.sz) < 0.2 &&
      Math.abs(r.x - prev.rawX2) < 1.2 && !/\s$/.test(prev.s);
    if (touching) {
      prev.s += r.s;
      prev.rawX2 = r.x + r.w;
      prev.x2 = r.x + trimmedWidth(r.s, r.w, r.sz);
    } else {
      lines.push({ ...r, rawX2: r.x + r.w, x2: r.x + trimmedWidth(r.s, r.w, r.sz) });
    }
  }
  return lines.map(({ s, x, x2, y, sz, b }) => ({
    s: repairLigatures(s).replace(/\s+/g, ' ').trim(),
    x: round(x), x2: round(x2), y: round(y), sz: round(sz), b,
  })).filter((l) => l.s);
}

export async function pageLinks(doc, pageNo) {
  const page = await doc.getPage(pageNo);
  const annots = await page.getAnnotations();
  return annots.filter((a) => a.subtype === 'Link' && a.url).map((a) => a.url);
}

const round = (n) => Math.round(n * 10) / 10;
