// Size formulas from the design platform, e.g. "(W/2)-2", "H-F-(S+3)",
// "W-(2*T)-2". A small arithmetic parser: numbers, named values, + - * / and
// brackets. Never evaluated as code. An unknown name or a malformed formula
// gives NaN, so the caller can skip the part and say why.

export type FormulaVars = Record<string, number>;

export function evalFormula(src: string, vars: FormulaVars): number {
  const s = String(src ?? '').trim();
  if (!s) return NaN;
  let i = 0;
  const peek = () => s[i];
  const skip = () => { while (i < s.length && /\s/.test(s[i])) i++; };

  function primary(): number {
    skip();
    const c = peek();
    if (c === '(') {
      i++;
      const v = expr();
      skip();
      if (peek() !== ')') return NaN;
      i++;
      return v;
    }
    if (c === '-') { i++; return -primary(); }
    if (c === '+') { i++; return primary(); }
    const num = /^\d+(?:\.\d+)?/.exec(s.slice(i));
    if (num) { i += num[0].length; return Number(num[0]); }
    const name = /^[A-Za-z_]\w*/.exec(s.slice(i));
    if (name) { i += name[0].length; return name[0] in vars ? vars[name[0]] : NaN; }
    return NaN;
  }
  function term(): number {
    let v = primary();
    for (;;) {
      skip();
      const c = peek();
      if (c === '*') { i++; v *= primary(); }
      else if (c === '/') { i++; v /= primary(); }
      else return v;
    }
  }
  function expr(): number {
    let v = term();
    for (;;) {
      skip();
      const c = peek();
      if (c === '+') { i++; v += term(); }
      else if (c === '-') { i++; v -= term(); }
      else return v;
    }
  }
  const v = expr();
  skip();
  return i === s.length && Number.isFinite(v) ? v : NaN;
}

/** Names a formula refers to, e.g. ["W", "T"]. */
export function formulaNames(src: string): string[] {
  return [...new Set(String(src ?? '').match(/[A-Za-z_]\w*/g) ?? [])];
}
