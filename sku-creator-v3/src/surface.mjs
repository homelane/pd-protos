// SKU Creator V3: a finish's family and surface laid on a unit already built in its front type (pure: SpaceCraft's layer
// engine and V3's tests share it). It changes no part's size or hole: it names the finish each front is sold in, matches
// its band's sheen to the surface, and says how it is drawn. A front of another type on the same unit (an aluminium
// frame's board drawers and filler) takes its own type's default family and surface. Rules: src/rules/surfaces.mjs.
import { FAMILIES, SURFACES, DEFAULT_FAMILY, familiesFor, surfaceWhy, SF_ASSUMED } from './rules/surfaces.mjs';

const frontsOf = (u) => (u.kind === 'sliding' ? u.slides : u.fronts) ?? [];
const FACED = ['door', 'drawer', 'pullout', 'slide', 'filler', 'flap'];

/** the family and surface a front type takes when none is asked for (null for mirror and the aluminium frame) */
export function defaultSurface(front) {
  const family = DEFAULT_FAMILY[front] ?? familiesFor(front)[0] ?? null;
  return family ? { family, surface: FAMILIES[family].default } : null;
}

/** what one front carries: the family and surface asked for where it is the unit's front type, else its own default */
function carried(f, front, ask) {
  const id = f.finish?.id;
  if (!id || f.finish.kind !== 'board' || !familiesFor(id).length) return null;
  const pick = id === front && ask ? ask : defaultSurface(id);
  const F = FAMILIES[pick.family], S = SURFACES[pick.surface];
  return { family: pick.family, familyLabel: F.label, surface: pick.surface, label: `${F.label}, ${S.label.toLowerCase()}`, sheen: S.sheen, look: S.look, care: S.care ?? null };
}

/** the unit with its fronts' family and surface (refused, with why, where the front type isn't made in them) */
export function applySurface(u, front, family, surface) {
  const ask = family ? { family, surface: surface ?? FAMILIES[family]?.default } : defaultSurface(front);
  const why = ask ? surfaceWhy(front, ask.family, ask.surface) : null;
  const map = (f) => {
    if (!FACED.includes(f.kind)) return f;
    const s = carried(f, front, why ? null : ask);
    return s ? { ...f, edge: f.edge ? { ...f.edge, sheen: f.edge.band ? s.sheen : null } : f.edge, finish: { ...f.finish, surface: s } } : f;
  };
  const key = u.kind === 'sliding' ? 'slides' : 'fronts';
  const out = { ...u, [key]: frontsOf(u).map(map) };
  if (Array.isArray(u.doors)) { const by = new Map(out[key].map((f) => [f.id, f])); out.doors = u.doors.map((d) => by.get(d.id) ?? d); }
  const main = ask && !why ? { family: ask.family, surface: ask.surface, label: `${FAMILIES[ask.family].label}, ${SURFACES[ask.surface].label.toLowerCase()}`, sheen: SURFACES[ask.surface].sheen, look: SURFACES[ask.surface].look, care: SURFACES[ask.surface].care ?? null } : null;
  out.surface = { front, asked: family ? { family, surface: surface ?? null } : null, ...(main ?? {}), refused: why };
  if (why) out.refused = [...(u.refused ?? []), why];
  return out;
}

export const SURFACE_CHECKS = [
  { id: 'SF.surface', severity: 'must', rule: "The finish family is one the front type is made in and the surface one that family comes in (Nucleus's series); mirror and an aluminium frame take none." },
  { id: 'SF.fronts', severity: 'must', rule: "Every board front carries a family and surface: the unit's on its own type's fronts, its own type's default on the others (an aluminium frame's board drawers and filler)." },
  { id: 'SF.band', severity: 'must', rule: 'A banded front\'s band in its surface\'s sheen (a gloss band on high gloss and metallic, matt otherwise); an unbanded front (PU, membrane) none.' },
  { id: 'SF.data', severity: 'should', rule: "Every surface is Nucleus's or the library's, or assumed and said." },
];

/** the surface layer's checks on a unit applySurface laid it on */
export function checkSurface(u) {
  const out = [], put = (id, ok, what) => out.push({ id, severity: SURFACE_CHECKS.find((c) => c.id === id).severity, ok, what });
  const s = u.surface ?? {}, fronts = frontsOf(u).filter((f) => FACED.includes(f.kind));
  const bare = !familiesFor(s.front).length;
  const why = bare ? (s.asked ? `${s.front} takes no family or surface` : null) : s.family ? surfaceWhy(s.front, s.family, s.surface) : (s.refused ?? 'no family or surface');
  put('SF.surface', !why, why ?? (bare ? `${s.front}: no family or surface` : `${s.label}`));
  const missing = fronts.filter((f) => f.finish?.kind === 'board' && familiesFor(f.finish.id).length && !f.finish.surface).map((f) => f.name ?? f.id);
  const wrong = fronts.filter((f) => f.finish?.surface && f.finish.id === s.front && !bare && (f.finish.surface.family !== s.family || f.finish.surface.surface !== s.surface)).map((f) => f.name ?? f.id);
  put('SF.fronts', !missing.length && !wrong.length, missing.length || wrong.length ? [...missing.map((n) => `${n} has none`), ...wrong.map((n) => `${n} not in ${s.label}`)].join('; ') : `${fronts.filter((f) => f.finish?.surface).length} fronts in their family and surface`);
  const bad = fronts.filter((f) => f.finish?.surface && f.edge && (f.edge.band ? f.edge.sheen !== f.finish.surface.sheen : f.edge.sheen != null)).map((f) => f.name ?? f.id);
  put('SF.band', !bad.length, bad.length ? `band sheen wrong on ${bad.join(', ')}` : s.sheen ? `bands ${s.sheen} where banded` : 'no surface to match');
  put('SF.data', false, SF_ASSUMED.join('; '));
  return out;
}

/** the layer a person picks from, after the front type (SpaceCraft's composers): the families the front type is sold in,
 *  then the surfaces the picked family comes in, each offered or refused with why. s = { family, surface } as asked.
 *  Returns { layer, family, surface, changed } or null for a front type with none (mirror, the aluminium frame). */
export function surfaceLayer(front, s = {}) {
  const fams = familiesFor(front); if (!fams.length) return null;
  const def = defaultSurface(front);
  const family = fams.includes(s.family) ? s.family : def.family, F = FAMILIES[family];
  const surface = F.surfaces.includes(s.surface) ? s.surface : F.default;
  const changed = [];
  if (s.family && s.family !== family) changed.push(surfaceWhy(front, s.family, s.surface ?? FAMILIES[s.family]?.default) ?? `${s.family} is not offered`);
  else if (s.surface && s.surface !== surface) changed.push(surfaceWhy(front, family, s.surface));
  const layer = {
    family: { label: 'Finish', value: family, options: fams.map((k) => ({ value: k, label: FAMILIES[k].label, about: FAMILIES[k].about, ok: true, why: [] })) },
    surface: { label: 'Surface', value: surface, options: Object.keys(SURFACES).map((k) => { const why = surfaceWhy(front, family, k); return { value: k, label: SURFACES[k].label, sheen: SURFACES[k].sheen, care: SURFACES[k].care ?? null, ok: !why, why: why ? [why] : [] }; }) },
  };
  if (changed.length) layer.family.changed = changed.join('; ');
  return { layer, family, surface, changed };
}
