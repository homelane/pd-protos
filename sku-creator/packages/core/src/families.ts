// One code per family (PD, 19 Oct 2026: "Let's drop the width from the code so that one code covers the entire range of
// the family. We will need the range, and we will need the steps in which the changes can be made, both"). A SKU made
// from a library module is coded by its module, never a width: -OT when it closes with its own top, -T when it is a loft
// frame set on tall units (a bay as deep as a wardrobe). Its size parameters' ranges and steps say what it is made at.

/** A module code as a SKU code: upper case, & and spaces as hyphens ("LF&S-1S" -> "LF-S-1S", "SP-D2-Lunar B" -> "SP-D2-LUNAR-B"),
 *  without the sizes or words some library codes carry ("TO1FS3RSB-Upto 600mm-S" -> "TO1FS3RSB-S", "Shoji_Jaali_Clover_1200x2100"
 *  -> "SHOJI-JAALI-CLOVER", "WP- HP-SQ -Front Paneling (200-2100 To 200-1200)" -> "WP-HP-SQ"). */
export function codeOfModule(moduleCode: string): string {
  const bare = moduleCode.replace(/\(.*?\)/g, ' ').replace(/[_\s-]*\d{3,4}\s*x\s*\d{3,4}/gi, ' ').replace(/[\s-]*upto[\s-]*\d+\s*mm/gi, '')
    .replace(/\s+-\s?[A-Za-z][A-Za-z ]*\s*$/, ' ');
  return bare.toUpperCase().replace(/&/g, '-').replace(/[^A-Z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 36).replace(/-$/, '');
}

/** The family code of a library-module SKU. A loft frame over tall units (its bay, the unit below, 450 mm deep or more)
 *  is its own family, -T, as the canvas places it over a wardrobe rather than a wall unit. */
export function familyCode(m: { code: string; own_top?: boolean | null }, opts: { bay_mm?: number | null; frameLoft?: boolean } = {}): string {
  const tall = !!opts.frameLoft && opts.bay_mm != null && opts.bay_mm >= 450;
  // a SKU code is three characters at the least: a two-letter module ("OW", open wall cabinet) is OW-UNIT
  const base = codeOfModule(m.code);
  return `${base.length < 3 ? `${base}-UNIT` : base}${m.own_top ? '-OT' : ''}${tall ? '-T' : ''}`;
}

/** A family's name: the width taken out ("Base Cabinet 3 Drawer, 600 wide (B3DR)" -> "Base Cabinet 3 Drawer (B3DR)"). */
export function familyName(name: string): string {
  return name.replace(/,\s*\d{2,4}\s*(mm\s*)?wide\b/i, '').replace(/\s+\d{3,4}(\s*mm)?\s*$/i, '').replace(/\s{2,}/g, ' ').trim();
}

/** Its sizes as a range and step: "400 to 900 mm wide in 5 mm steps". */
export function rangeText(p: { min_value?: number | null; max_value?: number | null; step?: number | null } | undefined, word: string): string | null {
  if (!p || p.min_value == null || p.max_value == null) return null;
  if (p.min_value === p.max_value) return `${p.min_value} mm ${word}`;
  return `${p.min_value} to ${p.max_value} mm ${word}${p.step && p.step > 1 ? ` in ${p.step} mm steps` : ''}`;
}
