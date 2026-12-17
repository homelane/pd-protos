// Finish styles for kitchens and wardrobes (packages/core/src/kitchenStyles.ts, db/migrations/019-020): which shade
// goes where in a room's units, each citing the HomeLane design it is taken from. Imported from a source file (catalogues/kitchen-styles-*.json) with
// the shades it needs; proposed until a Category checker approves it, with the same maker-checker rule as versions
// (is_category_checker, can_self_approve); approved styles go to SpaceCraft with the catalogue (export-spacecraft.ts).

import { finishesNotOffered, ROOM_ROLES, STYLE_DOORS, STYLE_HANDLES, STYLE_MOODS, STYLE_PATTERNS, STYLE_ROLES, styleProblems, type KitchenStyle, type StyleRoom, type StyleShade } from '@sku/core';
import { one, rows, tx } from '../db.js';
import { HttpError } from './repo.js';

const COLS = `code, room, name, description, base_shade, wall_shade, loft_shade, tall_shade, accent_shade, counter_shade, insert_shade, profile_shade,
  pattern, handles, doors, backsplash, open_shelves, glass_shelves, moods, source_title, source_url, source_ref, status, created_by, edited_by,
  approved_by, approved_at, updated_at`;
const SHADE_KEYS = ['base_shade', 'wall_shade', 'loft_shade', 'tall_shade', 'accent_shade', 'counter_shade', 'insert_shade', 'profile_shade'] as const;

export interface ImportShade { code: string; finish_code: string; name: string; preview_hex: string; source: string; source_url?: string | null }

// a colour the Category team has said is a Core Finish Sheet shade (sheet_code) is that shade: its name, HomeLane code,
// colour and finish image (tex: the image's storage key, tex_px: its width and height); no longer code pending
const shadeRows = () => rows<StyleShade & { source_url: string | null }>(
  `select s.code, s.finish_code, coalesce(t.name, s.name) as name, coalesce(t.preview_hex, s.preview_hex) as preview_hex, s.status::text as status,
          case when t.code is null then s.source end as source, case when t.code is null then s.source_url end as source_url,
          coalesce(t.hl_code, s.hl_code) as hl_code, a.storage_key as tex, a.meta->'size' as tex_px
     from shade s left join shade t on t.code = s.sheet_code
     left join asset a on a.id = coalesce(t.texture_asset_id, s.texture_asset_id)`);

const ROOM_CATEGORY: Record<StyleRoom, string> = { kitchen: 'kitchen', wardrobe: 'bedroom-wardrobe', tv: 'storage-other-modules' };
/** The shutter finishes a room's live units offer, over all their shutter slots. */
export const shutterFinishes = async (room: StyleRoom) => (await rows<{ finish_code: string }>(
  `select distinct o.finish_code from sku s join sku_version v on v.id = s.current_version_id join category c on c.id = s.category_id
    join sku_slot_option o on o.version_id = v.id
   where o.slot_key = 'shutter' and s.status = 'current' and (c.code = $1 or c.code like $1 || '.%')`, [ROOM_CATEGORY[room]])).map((r) => r.finish_code).sort();
export const kitchenShutterFinishes = () => shutterFinishes('kitchen');

/** Every style (or those with a status), with its shades, what is wrong with it, and the shutter finishes it needs
 *  that kitchen units don't offer yet. */
export async function listStyles(status?: string, room?: StyleRoom) {
  const [styles, shades, kitchen, wardrobe, tv] = await Promise.all([
    rows<KitchenStyle>(`select ${COLS} from kitchen_style where ($1::text is null or status = $1) and ($2::text is null or room = $2)
                        order by room, status <> 'approved', status, name`, [status ?? null, room ?? null]),
    shadeRows(), shutterFinishes('kitchen'), shutterFinishes('wardrobe'), shutterFinishes('tv'),
  ]);
  const offered = { kitchen, wardrobe, tv };
  const used = new Set(styles.flatMap((s) => SHADE_KEYS.map((k) => s[k]).filter((c): c is string => !!c)));
  return {
    styles: styles.map((s) => ({ ...s, problems: styleProblems(s, shades), not_offered: finishesNotOffered(s, shades, offered[s.room ?? 'kitchen']) })),
    shades: Object.fromEntries(shades.filter((x) => used.has(x.code)).map((x) => [x.code, x])),
    kitchen_finishes: kitchen, unit_finishes: offered,
  };
}

function clean(s: KitchenStyle): KitchenStyle {
  const moods = [...new Set((s.moods ?? []).map((m) => m.trim().toLowerCase()).filter(Boolean))];
  const bad = moods.filter((m) => !STYLE_MOODS.includes(m));
  if (bad.length) throw new HttpError(400, `${s.code}: unknown mood ${bad.join(', ')}; use ${STYLE_MOODS.join(', ')}`);
  if (!STYLE_HANDLES.some((h) => h.value === s.handles)) throw new HttpError(400, `${s.code}: handles are ${STYLE_HANDLES.map((h) => h.value).join(', ')}`);
  return { ...s, moods };
}

/** Add a source file's shades and styles. A shade already there keeps its code; only a website shade (one with a
 *  source) has its name and colour refreshed. A style already approved is left as it is. */
export async function importStyles(doc: { shades?: ImportShade[]; styles: KitchenStyle[] }, actor: string) {
  const out = { shades_added: 0, shades_refreshed: 0, styles_added: 0, styles_updated: 0, styles_kept: [] as string[] };
  await tx(async (t) => {
    for (const sh of doc.shades ?? []) {
      const r = await one<{ added: boolean }>(
        `insert into shade (code, finish_code, name, preview_hex, status, source, source_url) values ($1, $2, $3, $4, 'current', $5, $6)
         on conflict (code) do update set name = excluded.name, preview_hex = excluded.preview_hex, source = excluded.source, source_url = excluded.source_url
           where shade.source is not null
         returning (xmax = 0) as added`, [sh.code, sh.finish_code, sh.name, sh.preview_hex.toLowerCase(), sh.source, sh.source_url ?? null], t);
      if (r?.added) out.shades_added++; else if (r) out.shades_refreshed++;
    }
    const shades = await rows<StyleShade>(`select code, finish_code, name, status::text as status from shade`, [], t);
    for (const raw of doc.styles) {
      const s = clean(raw);
      const problems = styleProblems(s, shades);
      if (problems.length) throw new HttpError(400, `${s.code}: ${problems.join('; ')}`);
      const was = await one<{ status: string }>(`select status from kitchen_style where code = $1`, [s.code], t);
      if (was && was.status !== 'proposed') { out.styles_kept.push(s.code); continue; }
      const vals = [s.code, s.name, s.description ?? '', ...SHADE_KEYS.map((k) => s[k] ?? null), s.handles, s.backsplash ?? null,
        !!s.open_shelves, !!s.glass_shelves, s.moods, s.source_title, s.source_url, s.source_ref ?? null, actor,
        s.room ?? 'kitchen', s.pattern ?? 'plain', s.doors ?? null];
      await one(`insert into kitchen_style (code, name, description, base_shade, wall_shade, loft_shade, tall_shade, accent_shade, counter_shade,
                   insert_shade, profile_shade, handles, backsplash, open_shelves, glass_shelves, moods, source_title, source_url, source_ref, created_by,
                   room, pattern, doors)
                 values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
                 on conflict (code) do update set name = excluded.name, description = excluded.description, base_shade = excluded.base_shade,
                   wall_shade = excluded.wall_shade, loft_shade = excluded.loft_shade, tall_shade = excluded.tall_shade, accent_shade = excluded.accent_shade,
                   counter_shade = excluded.counter_shade, insert_shade = excluded.insert_shade, profile_shade = excluded.profile_shade,
                   handles = excluded.handles, backsplash = excluded.backsplash, open_shelves = excluded.open_shelves,
                   glass_shelves = excluded.glass_shelves, moods = excluded.moods, source_title = excluded.source_title, source_url = excluded.source_url,
                   source_ref = excluded.source_ref, room = excluded.room, pattern = excluded.pattern, doors = excluded.doors, updated_at = now(),
                   edited_by = case when $20 = any(kitchen_style.edited_by) or $20 = kitchen_style.created_by then kitchen_style.edited_by else kitchen_style.edited_by || $20 end
                 returning code`, vals, t);
      if (was) out.styles_updated++; else out.styles_added++;
    }
  });
  return out;
}

export type StylePatch = Partial<Pick<KitchenStyle, 'name' | 'description' | 'handles' | 'doors' | 'pattern' | 'backsplash' | 'open_shelves' | 'glass_shelves'
  | 'moods' | 'base_shade' | 'wall_shade' | 'loft_shade' | 'tall_shade' | 'accent_shade' | 'counter_shade' | 'insert_shade' | 'profile_shade'>>;

/** Change a style. An approved style goes back to proposed: the change needs approving too. */
export async function editStyle(code: string, patch: StylePatch, actor: string) {
  const cur = await one<KitchenStyle>(`select ${COLS} from kitchen_style where code = $1`, [code]);
  if (!cur) throw new HttpError(404, `No kitchen style ${code}`);
  if (cur.status === 'retired') throw new HttpError(422, `${cur.name} is retired; reinstate it to change it`);
  const next = clean({ ...cur, ...patch });
  const problems = styleProblems(next, await shadeRows());
  if (problems.length) throw new HttpError(400, problems.join('; '));
  await one(`update kitchen_style set name = $2, description = $3, base_shade = $4, wall_shade = $5, loft_shade = $6, tall_shade = $7, accent_shade = $8,
               counter_shade = $9, insert_shade = $10, profile_shade = $11, handles = $12, backsplash = $13, open_shelves = $14, glass_shelves = $15,
               moods = $16, pattern = $18, doors = $19,
               status = 'proposed', approved_by = null, approved_at = null, updated_at = now(),
               edited_by = case when lower($17) = any(select lower(x) from unnest(edited_by) x) or lower($17) = lower(created_by) then edited_by else edited_by || $17 end
             where code = $1 returning code`,
    [code, next.name, next.description ?? '', ...SHADE_KEYS.map((k) => next[k] ?? null), next.handles, next.backsplash ?? null,
      !!next.open_shelves, !!next.glass_shelves, next.moods, actor, next.pattern ?? 'plain', next.doors ?? null]);
  return (await listStyles()).styles.find((s) => s.code === code)!;
}

/** Approve styles, as a Category checker: one who made or changed a style needs self_approve, as for versions. */
export async function approveStyles(codes: string[], actor: string) {
  const ok = await one<{ checker: boolean; own_ok: boolean }>(`select is_category_checker($1) as checker, can_self_approve($1) as own_ok`, [actor]);
  if (!ok?.checker) throw new HttpError(403, `Only someone from the Category team can approve a kitchen style (maker-checker). "${actor}" is not on the Category team.`);
  const shades = await shadeRows();
  const results: { code: string; ok: boolean; message: string }[] = [];
  for (const code of codes) {
    const s = await one<KitchenStyle>(`select ${COLS} from kitchen_style where code = $1`, [code]);
    if (!s) { results.push({ code, ok: false, message: 'no such style' }); continue; }
    if (s.status !== 'proposed') { results.push({ code, ok: false, message: `it is ${s.status}` }); continue; }
    const own = [s.created_by ?? '', ...(s.edited_by ?? [])].some((m) => m.trim().toLowerCase() === actor.trim().toLowerCase());
    if (own && !ok.own_ok) { results.push({ code, ok: false, message: 'you worked on it, so another Category checker approves it' }); continue; }
    const problems = styleProblems(s, shades);
    if (problems.length) { results.push({ code, ok: false, message: problems.join('; ') }); continue; }
    await one(`update kitchen_style set status = 'approved', approved_by = $2, approved_at = now(), updated_at = now() where code = $1 returning code`,
      [code, own ? `${actor} (own change)` : actor]);
    results.push({ code, ok: true, message: own ? 'approved (your own change)' : 'approved' });
  }
  return results;
}

/** Retire a style (it leaves SpaceCraft at the next release) or bring a retired one back as proposed. */
export async function setStyleStatus(code: string, to: 'retired' | 'proposed', actor: string) {
  const ok = await one<{ checker: boolean }>(`select is_category_checker($1) as checker`, [actor]);
  if (!ok?.checker) throw new HttpError(403, `Only someone from the Category team can ${to === 'retired' ? 'retire' : 'reinstate'} a kitchen style.`);
  const r = await one<{ code: string }>(`update kitchen_style set status = $2, approved_by = null, approved_at = null, updated_at = now()
                                          where code = $1 and status <> $2 returning code`, [code, to]);
  if (!r) throw new HttpError(404, `No kitchen style ${code} to ${to === 'retired' ? 'retire' : 'reinstate'}`);
  return (await listStyles()).styles.find((s) => s.code === code)!;
}

export const STYLE_FIELDS = { roles: STYLE_ROLES, rooms: ROOM_ROLES, handles: STYLE_HANDLES, doors: STYLE_DOORS, patterns: STYLE_PATTERNS, moods: STYLE_MOODS };
