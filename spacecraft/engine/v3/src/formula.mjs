// SKU Creator V3: copied from the Base Unit Lab (src/formula.mjs, 9 Dec 2026), unchanged. V3 keeps its own copy.
// Base Unit Lab: Nucleus's size formulas, worked out at a size (e.g. "(H/4)-2" at H 700 is 173). A copy of SKU Creator V2's
// small arithmetic parser (packages/geometry/src/formula.ts): numbers, named values (W, H, D, T, F, S), + - * / and
// brackets; never evaluated as code; an unknown name or a malformed formula gives NaN. Pure; the page runs it too.
export function evalFormula(src, vars) {
  const s = String(src ?? '').trim();
  if (!s) return NaN;
  let i = 0;
  const peek = () => s[i];
  const skip = () => { while (i < s.length && /\s/.test(s[i])) i++; };
  function primary() {
    skip();
    const c = peek();
    if (c === '(') { i++; const v = expr(); skip(); if (peek() !== ')') return NaN; i++; return v; }
    if (c === '-') { i++; return -primary(); }
    if (c === '+') { i++; return primary(); }
    const num = /^\d+(?:\.\d+)?/.exec(s.slice(i));
    if (num) { i += num[0].length; return Number(num[0]); }
    const name = /^[A-Za-z_]\w*/.exec(s.slice(i));
    if (name) { i += name[0].length; return name[0] in vars ? vars[name[0]] : NaN; }
    return NaN;
  }
  function term() {
    let v = primary();
    for (;;) { skip(); const c = peek(); if (c === '*') { i++; v *= primary(); } else if (c === '/') { i++; v /= primary(); } else return v; }
  }
  function expr() {
    let v = term();
    for (;;) { skip(); const c = peek(); if (c === '+') { i++; v += term(); } else if (c === '-') { i++; v -= term(); } else return v; }
  }
  const v = expr();
  skip();
  return i === s.length && Number.isFinite(v) ? v : NaN;
}
