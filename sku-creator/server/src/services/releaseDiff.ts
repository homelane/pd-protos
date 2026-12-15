// What a catalogue release changes: pure, so it is tested without a database (services/catalogue.ts stores it).
export interface ReleaseEntry {
  code: string; sku_id: string; version_id: string; version_no?: number | null; price?: number | null;
  name?: string; canvas_id?: string; kind?: string;
}
export interface RetiredEntry extends ReleaseEntry { reason: string; since: number }
export interface ReleaseChanges {
  added: ReleaseEntry[];
  changed: (ReleaseEntry & { from: number | null; to: number | null; price_from: number | null; price_to: number | null; code_from?: string })[];
  removed: ReleaseEntry[];
}

/** The changes from the release before (prev) to what goes out now, and the SKUs retired after it: the ones still
 *  out from before, and the ones that left now (why: reasonOf). A SKU back in the catalogue isn't retired. A kind the
 *  release before didn't list at all (props, when releases began to list them) starts its list: not added. */
export function diffRelease(prev: { entries: ReleaseEntry[]; retired: RetiredEntry[] } | null, entries: ReleaseEntry[], releaseId: number,
  reasonOf: (e: ReleaseEntry) => string): { changes: ReleaseChanges; retired: RetiredEntry[] } {
  // an entry is its SKU (a SKU re-coded to its family code is the same SKU: changed, not removed and added), its code
  // where an older release recorded no SKU id
  const id = (e: ReleaseEntry) => e.sku_id || e.code;
  const now = new Map(entries.map((e) => [id(e), e]));
  const before = new Map((prev?.entries ?? []).map((e) => [id(e), e]));
  const listedBefore = new Set((prev?.entries ?? []).map((e) => e.kind ?? 'unit'));
  const added = entries.filter((e) => !before.has(id(e)) && (!prev || listedBefore.has(e.kind ?? 'unit')));
  const changed = entries.filter((e) => { const b = before.get(id(e)); return b && (b.version_id !== e.version_id || (b.price ?? null) !== (e.price ?? null) || b.code !== e.code); })
    .map((e) => { const b = before.get(id(e))!; return { ...e, from: b.version_no ?? null, to: e.version_no ?? null, price_from: b.price ?? null, price_to: e.price ?? null, ...(b.code !== e.code ? { code_from: b.code } : {}) }; });
  const removed = (prev?.entries ?? []).filter((e) => !now.has(id(e)));
  const retired: RetiredEntry[] = [
    ...(prev?.retired ?? []).filter((e) => !now.has(id(e))),
    ...removed.filter((e) => !(prev?.retired ?? []).some((x) => id(x) === id(e))).map((e) => ({ ...e, reason: reasonOf(e), since: releaseId })),
  ];
  return { changes: { added, changed, removed }, retired };
}

// ------------------------------------------------------------------ which homes use a retired SKU
export interface HomeLike {
  id?: string; project?: { designer?: string | null; customer?: string | null; rosterId?: string | null } | null;
  summary?: { name?: string } | null; design?: { modules?: { t: string }[]; skus?: { id?: string }[] } | null; locks?: unknown[] | null;
}
export interface ImpactHome {
  id: string; name: string; designer: string | null; roster_id: string | null; locked: number;
  items: { code: string; name: string; reason: string; since: number; count: number }[];
}
/** A canvas id that is the retired SKU, or made from it (a loft made to a unit: <id>-…; a closure on it: …@<id>). */
export const usesId = (t: string, id: string) => t === id || t.startsWith(`${id}-`) || t.startsWith(`${id}@`) || t.includes(`@${id}`);
/** The homes that use a retired SKU, and how many of each. */
export function impactOf(homes: { file: string; home: HomeLike }[], retired: RetiredEntry[]): ImpactHome[] {
  const ids = retired.filter((r) => r.canvas_id);
  const out: ImpactHome[] = [];
  for (const { file, home: h } of homes) {
    const ts = [...(h.design?.modules ?? []).map((m) => m.t), ...(h.design?.skus ?? []).map((x) => x.id ?? '')].filter(Boolean);
    const items = ids.map((r) => ({ code: r.code, name: r.name ?? r.code, reason: r.reason, since: r.since, count: ts.filter((t) => usesId(t, r.canvas_id!)).length })).filter((x) => x.count > 0);
    if (items.length) out.push({ id: h.id ?? file.replace(/\.json$/, ''), name: h.summary?.name ?? h.project?.customer ?? file, designer: h.project?.designer || null,
      roster_id: h.project?.rosterId ?? null, locked: (h.locks ?? []).length, items });
  }
  return out;
}
/** The Roster action for one retired SKU on one home: its id survives re-runs; a SKU retired again later is a new ask. */
export const rosterActionId = (code: string, since: number) => `CAT-${code}-r${since}`;
