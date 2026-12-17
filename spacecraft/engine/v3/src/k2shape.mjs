// SKU Creator V3, loop K2: a configuration turned into what the builder reads (pure: the loop and the page share it).
//   shaped(L, c)  the fronts it takes: a blind corner's hand and door shape picked from Nucleus's formulas
//   cfgOf(c)      the build settings: a full top; a blind corner's door hinged away from its blind part
export function shaped(L, c) {
  if (L.key !== 'B:S') return L;
  const o = L.openings[c.opening] ?? L.openings.Handle, src = c.door === 'run' || c.door == null ? o.hands[c.hand ?? 'L'] : o.fitted[c.hand ?? 'L'];
  return { key: L.key, label: L.label, openings: { [c.opening]: { code: src.code, fronts: src.fronts } } };
}
export function cfgOf(c) {
  const corner = c.layout === 'B:S';
  return { W: c.W, H: c.H, opening: c.opening, maker: c.maker, top: 'full', shelves: c.shelves ?? 0, baskets: c.baskets ?? 0,
    ...(corner ? { corner: true, hand: (c.hand ?? 'L') === 'L' ? 'R' : 'L', E: c.door === 'run' || c.door == null ? undefined : Number(c.door), fitting: c.fitting || undefined } : {}) };
}
