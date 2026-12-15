// SKU Creator V3: the prelam set, read from Project Atom's research (PD, 13 Dec 2026: "PreLam is a single SKU which has the
// board as well as the finish ... a small set, maybe 10 to 12, popular, most popular ones from the research that was done
// ... In the case of postlam, we are taking the board, the finish, and the edge banding separately; in this case, the
// prelam board is unified. Only the edge band comes in separately.")
//
// Reads, never writes: Catalogue Consolidation Alterego/.data atom.json (its Prelam page: each colour, the boards it comes
// on, homes on R2P quotes, the faces it was cut into), inputs.json (Nucleus's prelam listings: codes, surface, pattern),
// pictures.json (each picture's measured colour) and maker-catalogues/merino/index.json (Merino's Play e-catalogue 2025).
// Picks the colours most cut into outside faces (shutters, facias, panels: what a prelam front is), the 12 most.
//   node scripts/prelam-skus.mjs
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const CC = path.resolve(ROOT, '../Catalogue Consolidation Alterego/.data');
const read = (f) => JSON.parse(fs.readFileSync(path.join(CC, f), 'utf8'));
const atom = read('atom.json'), shades = read('inputs.json').categories.shades, pics = read('pictures.json').pictures, merino = read('maker-catalogues/merino/index.json');
const N = 12;
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const front = atom.items.prelam.filter((r) => r.faces && ['outside', 'both'].includes(r.faces.side) && r.call !== 'Discontinue').sort((a, b) => b.faces.outside - a.faces.outside);
const bands = atom.items.edgebands;

const skus = front.slice(0, N).map((r, i) => {
  const board = r.boards.find((b) => b.default) ?? r.boards[0];
  const listings = (r.listings ?? []).map((k) => shades.phys[k.split(':').slice(1).join(':')]).filter(Boolean);
  const looks = listings.map((x) => x.look ?? {});
  const surface = looks.some((l) => l.surface === 'matt') ? 'matt' : looks.some((l) => l.surface === 'suede') ? 'suede' : looks.some((l) => /textur/.test(l.surface ?? '')) ? 'textured' : 'matt';
  const pattern = looks.find((l) => l.pattern)?.pattern ?? null;
  const codes = [...new Set(listings.map((x) => x.code))];
  // the maker: Merino where a listing's code is in Merino's catalogue under this colour, else the maker Nucleus records
  const mer = merino.labels.find((m) => codes.some((c) => c.split(/[_ ]/)[0] === m.code) && m.name.toLowerCase().replace(/[^a-z]/g, '').slice(0, 4) === r.name.toLowerCase().replace(/[^a-z]/g, '').slice(0, 4));
  const nuc = listings.find((x) => x.make);
  const maker = mer ? { name: 'Merino', code: mer.code, src: `Merino's Play e-catalogue 2025, page ${mer.page} (${mer.name}, ${mer.finish})` }
    : nuc ? { name: nuc.make, code: nuc.code, src: 'Nucleus lists the maker on this listing' } : { name: null, code: codes[0] ?? null, src: 'not recorded in Nucleus' };
  // its colour: the measured colour of its own picture, else Merino's swatch
  const pic = r.picture ? Object.values(pics).find((p) => p.file === r.picture) : null;
  const hex = pic?.hex ?? mer?.hex ?? null;
  // the edge band, a SKU of its own: a band named for this colour (solid colours a plain band, wood grains a deco one), the one most homes chose
  // the band's colour is the part after "Uni - " / "Deco - " and before its code, the same name as this colour
  const bandColour = (n) => n.replace(/^[^-]*-\s*/, '').replace(/\(.*$/, '').replace(/\bHGL\b/i, '').trim().toLowerCase();
  const cand = bands.filter((e) => e.call !== 'Discontinue' && bandColour(e.name) === r.name.toLowerCase()).sort((a, b) => (b.homes.HL + b.homes.DC) - (a.homes.HL + a.homes.DC));
  const band = cand[0] ? { key: cand[0].key, name: cand[0].name, size: cand[0].sub.split(' · ')[0], homes: cand[0].homes.HL + cand[0].homes.DC, src: 'the band Nucleus names for this colour, the one most homes chose' } : null;
  return {
    id: `PL-${slug(r.name)}`, rank: i + 1, name: r.name, family: 'prelam', surface, pattern,
    // one SKU: the board and its finish together, bought as one sheet
    board: { name: board.name, core: board.core, type: board.type, t: board.thickness, sheet: /8x6/i.test(board.name) ? '8x6' : '8x4', key: board.key, others: r.boards.length - 1 },
    maker, codes, hex, hexSrc: pic?.hex ? `measured from its picture (${pic.from ?? r.picSay ?? 'Atom'})` : mer?.hex ? "Merino's swatch" : null,
    band, bandSrc: band ? band.src : 'no band named for this colour in Nucleus: to be matched',
    homes: r.homes, outside: Math.round(r.faces.outside), outsideShare: Math.round(r.faces.share * 100) / 100, side: r.faces.side,
  };
});
const out = {
  made: new Date().toISOString().slice(0, 10), rule: `the ${N} prelam colours most cut into outside faces (shutters, facias, panels) on R2P quotes in the 12 months to 28 Nov 2026, from Project Atom's Prelam page; each one SKU, the board and its finish, its edge band a SKU of its own`,
  src: 'Catalogue Consolidation Alterego/.data (atom.json, inputs.json, pictures.json, maker-catalogues/merino), read-only', skus,
  next: front.slice(N, N + 4).map((r) => ({ name: r.name, outside: Math.round(r.faces.outside) })),
};
fs.writeFileSync(path.join(ROOT, 'data/prelam.json'), JSON.stringify(out, null, 1) + '\n');
for (const s of skus) console.log(`${String(s.rank).padStart(2)} ${s.name.padEnd(19)} ${s.surface.padEnd(6)} ${String(s.pattern).padEnd(12)} ${s.hex ?? '-'} ${String(s.maker.name ?? '?').padEnd(8)} ${String(s.maker.code).padEnd(10)} | ${s.board.name.slice(0, 50).padEnd(50)} | ${s.band?.name ?? '(no band)'} ${s.band?.size ?? ''}`);
console.log('next:', out.next.map((x) => x.name).join(', '));
