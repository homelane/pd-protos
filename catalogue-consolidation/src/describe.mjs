// Catalogue Consolidation: written descriptions, pass 2 of step 1 (PD, 28 Nov 2026: "a textual description along with the
// image description for these pieces ... extractable as an AI-readable file very, very quickly"). Attributes first, words
// second: every description is built from the item's own fields, the same way for every item in a category, so two
// items that are the same read the same. The image description comes from the picture's measured colour and the
// shade's series, not from a guess; where there is no picture it says so.

const fmt = (n) => Number(n).toLocaleString('en-IN');

/** colour words for a measured colour, e.g. "a light warm grey", "a dark brown", "a mid blue" */
export function colourWords(hex) {
  const m = String(hex ?? '').match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return null;
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  const light = l < 0.12 ? 'very dark' : l < 0.3 ? 'dark' : l < 0.55 ? 'mid' : l < 0.8 ? 'light' : 'very light';
  // near-white: judge by how far apart the channels are, not saturation (which runs high on any pale tint)
  if (l > 0.9 && d < 0.035) return 'a white';
  if (l > 0.86 && d < 0.1) return `an off-white${r - b > 0.02 ? ', warm' : b - r > 0.02 ? ', cool' : ''}`;
  if (l < 0.1) return 'a black';
  if (s < 0.1) return `a ${light} ${h > 20 && h < 70 && s > 0.03 ? 'warm' : h > 180 && h < 260 && s > 0.03 ? 'cool' : 'neutral'} grey`;
  if (h >= 15 && h < 50 && (l < 0.5 || (l < 0.66 && s < 0.4))) return `a ${light} brown`;
  if (h >= 20 && h < 60 && l >= 0.66 && s < 0.6) return `a ${light} beige`;
  const hue = h < 15 || h >= 345 ? 'red' : h < 40 ? 'orange' : h < 65 ? 'yellow' : h < 160 ? 'green' : h < 195 ? 'teal' : h < 255 ? 'blue' : h < 290 ? 'purple' : 'pink';
  return `a ${light} ${s < 0.25 ? 'muted ' : ''}${hue}`;
}

/** pattern and surface from a shade's series, name and the team's sub-group */
// a name that only names a plain colour is a solid colour (PD, 1 Dec 2026: Frosty White read as no pattern at all, so a
// woodgrain, Lucent Acacia, came out its lookalike on colour alone); a pattern word anywhere in the name wins over it
const PLAIN = /\b(white|cream|ivory|beige|wool|gr[ae]y|black|charcoal|peanut|pink|blush|rose|blue|navy|green|olive|mint|sage|teal|turquoise|aqua|red|maroon|wine|burgundy|plum|yellow|mustard|butter|vanilla|orange|peach|apricot|coral|lavender|lilac|mauve|tan|brown|caramel|coffee|chocolate|mocha|sand|taupe|almond|khaki|pastel|pantone|snow|frosty|parakeet|blackcurrant|current)\b/;
export function lookOf(...texts) {
  const t = texts.filter(Boolean).join(' ').toLowerCase();
  const pattern = /wood|teak|oak|walnut|pine|grain|ash|cherry|maple|acacia|wenge|elm/.test(t) ? 'woodgrain' : /marble|stone|granite|slate|concrete|terrazzo/.test(t) ? 'stone' : /fabric|linen|jute|textile|cane|cambric/.test(t) ? 'fabric' : /metal|metallic|steel|copper|brass|bronze|\bgold/.test(t) ? 'metallic' : /fluted/.test(t) ? 'fluted' : /solid|plain|ral/.test(t) || PLAIN.test(t) ? 'solid colour' : null;
  const surface = /ultra gloss/.test(t) ? 'ultra gloss' : /hi ?gloss|high gloss|\bhgl?\b|gloss/.test(t) ? 'high gloss' : /super ?matt/.test(t) ? 'super matt' : /matt|mr\+/.test(t) ? 'matt' : /suede|\bsf\b|\bsd\b/.test(t) ? 'suede' : /textur/.test(t) ? 'textured' : null;
  return { pattern, surface };
}
const useLine = (use) => {
  const p = ['HL', 'DC'].filter((b) => use?.[b]?.homes).map((b) => `${fmt(use[b].homes)} ${b === 'HL' ? 'HomeLane' : 'DesignCafe'} homes${use[b].front != null ? ` (${fmt(use[b].front)} on fronts)` : ''}`);
  return p.length ? `Chosen by ${p.join(' and ')} in the last 12 months.` : 'No home chose it in the last 12 months.';
};
const brandLine = (families) => (families?.length ? `Offered by ${families.join(', ')}.` : 'No brand in Nucleus.');

/** a laminate (one maker code, across every finish type that lists it) */
export function describeLaminate(p, rows, teamItem) {
  const r0 = rows[0] ?? {};
  const look = lookOf(r0.series?.name, p.name, teamItem?.sub);
  const kind = { Laminate: 'laminate', Prelam: 'prelam colour', Acrylic: 'acrylic', Membrane: 'membrane finish', PU: 'PU finish', 'Floor to ceiling': 'floor-to-ceiling finish', Other: 'finish' }[p.family] ?? 'finish';
  const thick = [...new Set(rows.map((r) => r.series?.thickness).filter((x) => x != null && x !== '' && Number(x) > 0))];
  const team = teamItem?.team ? `In the category team's list as ${teamItem.sub}${['HL', 'DC'].filter((b) => teamItem.team[b]).map((b) => `, ${b === 'HL' ? 'HomeLane' : 'DesignCafe'} ${teamItem.team[b].name} (${teamItem.team[b].code})`).join('')}.` : "Not in the category team's list.";
  return `${p.name} (maker code ${p.code}, ${p.make || 'maker not recorded in Nucleus'}): a ${[look.pattern, kind].filter(Boolean).join(' ')}${look.surface ? ` with a ${look.surface} surface` : ''}${thick.length ? `, ${thick.join(' or ')} mm` : ''}. Listed in Nucleus under ${p.finishTypes.length} finish type${p.finishTypes.length === 1 ? '' : 's'} (${p.finishTypes.join(', ')}). ${brandLine(p.families)} ${team} ${useLine(p.use)}`;
}
/** a décor (the team's item, or a laminate their list lacks) */
export function describeDecor(it, phys) {
  if (!it.team) return phys[0]?.text ?? `${it.name}. ${useLine(it.use)}`;
  const sides = ['HL', 'DC'].filter((b) => it.team[b]).map((b) => `${b === 'HL' ? 'HomeLane' : 'DesignCafe'} sells it as ${it.team[b].name} (${it.team[b].code}${it.team[b].make ? `, ${it.team[b].make}` : ''}${it.team[b].abc ? `, tier ${it.team[b].abc}` : ''})`);
  const look = lookOf(it.sub, it.name, ...phys.map((p) => p.name));
  return `${it.name}: a ${[look.pattern, 'décor'].filter(Boolean).join(' ')}${look.surface ? ` with a ${look.surface} surface` : ''} in the category team's ${it.sub} list (${it.st ?? 'one brand'}). ${sides.join('; ')}. ${phys.length} laminate${phys.length === 1 ? '' : 's'} in Nucleus: ${phys.map((p) => `${p.code}${p.make ? ` (${p.make})` : ''}`).join(', ')}. ${useLine(it.use)}`;
}
/** what a picture or colour shows, in words */
export function describeImage(pic, colour, look) {
  const hex = pic?.hex ?? colour?.hex ?? null, words = colourWords(hex);
  const lk = [look?.pattern, look?.surface ? `${look.surface} surface` : null].filter(Boolean).join(', ');
  if (pic) return `Picture: ${words ?? 'a colour'} (${hex ?? 'colour not measured'})${lk ? `, ${lk}` : ''}. Source: ${pic.source}; ${pic.closeness}.`;
  if (colour) return `No picture yet. Colour: ${words ?? 'a colour'} (${hex})${lk ? `, ${lk}` : ''}, from ${colour.source}.`;
  return 'No picture or measured colour yet.';
}
/** a board (a Nucleus board row) */
export function describeBoard(i) {
  const surface = /^(raw|bsf|-|)$/i.test(i.colour) ? 'raw' : `prelaminated in ${i.colour}${/BSL/i.test(i.finish) ? ' on both sides' : /OSL/i.test(i.finish) ? ' on one side' : ''}`;
  const sap = i.sap?.codes?.length ? ` SAP ${i.sap.codes.map((c) => c.code).join(', ')}${i.sap.desc ? ` (${i.sap.desc})` : ''}.` : i.sap?.desc ? ` SAP description ${i.sap.desc}, no code with stock.` : '';
  return `${i.grade ?? i.type.name} board, ${i.thickness ?? '?'} mm, ${surface}${i.size ? `, ${i.size} sheet` : ''}: Nucleus type ${i.type.name}, ID ${i.id}${i.mfg && i.mfg !== '-' ? `, maker code ${i.mfg}` : ''}.${sap} ${brandLine(i.families)} ${useLine(i.use)}`;
}
/** a board variant (the team's, or one outside their 13) */
export function describeVariant(n) {
  const L = n.lenses;
  return `${n.name}: ${L.design.use || 'board'}. ${n.rows} Nucleus rows, ${n.physical.length} physical boards (${[...new Set(n.physical.map((p) => p.name.split(',')[1]?.trim()))].filter(Boolean).join(', ')}). ${brandLine(L.design.brands)} ${n.team ? `The category team keeps it for ${['H', 'C'].filter((b) => n.team[b]?.action && n.team[b].action !== 'Discontinue').map((b) => (b === 'H' ? 'HomeLane' : 'DesignCafe')).join(' and ') || 'neither brand'}.` : "Outside the category team's 13."} ${useLine(L.use)}`;
}
/** an edge band */
export function describeEdgeband(p) {
  const use = p.forCore && p.forShutter ? 'carcass and shutter edges' : p.forShutter ? 'shutter edges' : p.forCore ? 'carcass edges' : 'edges';
  return `${p.name} edge band (maker code ${p.code || 'not recorded'}, ${p.make || 'maker not recorded'}): ${p.thickness ?? '?'} mm thick, ${p.width ?? '?'} mm wide, for ${use}. ${p.decors?.length ? `Matched to ${p.decors.length} décor${p.decors.length === 1 ? '' : 's'} in Nucleus${p.decorNames?.length ? ` (${p.decorNames.join(', ')}${p.decors.length > p.decorNames.length ? ' and more' : ''})` : ''}.` : 'Matched to no shade in Nucleus.'} Listed ${p.keys.length} time${p.keys.length === 1 ? '' : 's'} in Nucleus. ${brandLine(p.families)} ${useLine(p.use)}`;
}
/** a handle */
export function describeHandle(p) {
  return `${p.name} (maker code ${p.code || 'not recorded'}, ${p.make || 'maker not recorded'}): a ${p.profile ? 'profile ' : ''}handle${p.pitch ? `, ${p.pitch} mm between its fixing holes` : ''}${p.finish ? `, ${p.finish.toLowerCase()} finish` : ''}${p.budget ? `, ${p.budget.toLowerCase()} range` : ''}${p.categories?.length ? `, in Nucleus's ${p.categories.slice(0, 3).join(', ')} categor${p.categories.length === 1 ? 'y' : 'ies'}` : ''}. Listed ${p.keys.length} time${p.keys.length === 1 ? '' : 's'} in Nucleus. ${brandLine(p.families)} ${useLine(p.use)}`;
}
/** a hardware or accessory part */
export function describePart(p, kind) {
  return `${p.name} (${p.make || 'maker not recorded'}${p.code && p.code !== '-' ? `, maker code ${p.code}` : ''}): ${kind === 'accessories' ? 'an accessory part' : 'a hardware part'} in Nucleus's ${p.category || 'uncategorised'} category${p.motion && p.motion !== '-' ? `, ${p.motion.toLowerCase()}` : ''}${p.unit ? `, sold by the ${p.unit.toLowerCase()}` : ''}${p.accessories ? `; part of ${p.accessories} live accessor${p.accessories === 1 ? 'y' : 'ies'} in Nucleus` : ''}${p.inModules?.length ? `; inside the modules' ${p.inModules.join(', ')}` : ''}. Listed ${p.keys.length} time${p.keys.length === 1 ? '' : 's'} in Nucleus. ${brandLine(p.families)} ${useLine(p.use)}${['HL', 'DC'].some((b) => p.use?.[b]?.via) ? ` (homes through the accessories that carry it: ${['HL', 'DC'].filter((b) => p.use?.[b]?.via).map((b) => p.use[b].via).join('; ')})` : ''}`;
}
/** a glass */
export function describeGlass(p) {
  return `${p.name}: ${p.kind.toLowerCase().replace(/^clear and tinted glass$/, 'clear or tinted glass')}${p.uses?.length ? ` for ${p.uses.join(', ')}` : ''}. Listed under ${p.listed.length} type${p.listed.length === 1 ? '' : 's'} in Nucleus (${[...new Set(p.listed)].join(', ')}). ${brandLine(p.families)} ${useLine(p.use)}`;
}
/** a leg */
export function describeLeg(p) {
  return `${p.name}: a ${p.height ?? '?'} mm leg (${p.make || 'maker not recorded'}${p.code && p.code !== '-' ? `, maker code ${p.code}` : ''}). ${brandLine(p.families)} ${useLine(p.use)}`;
}
