import { isWoodShade, type Meta, type Part } from '@sku/core';
import { setWoodImages } from '../three/Viewer3D';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';

const MetaContext = createContext<Meta | null>(null);

export function MetaProvider({ children }: { children: ReactNode }) {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { api.meta().then(setMeta).catch((e) => setError(String(e.message ?? e))); }, []);
  // wood laminates with HomeLane's finish image show it in 3D (three/Viewer3D.tsx)
  useEffect(() => { api.shadeBoard().then((b) => setWoodImages(b.shades.filter((s) => isWoodShade(s.name)).map((s) => ({ hex: s.preview_hex, url: s.texture_url })))).catch(() => undefined); }, []);
  if (error) return <div className="page"><div className="card card-pad">Could not reach the SKU Creator server: {error}. Is <code>npm run dev</code> running?</div></div>;
  if (!meta) return <div className="page"><div className="skeleton" /></div>;
  return <MetaContext.Provider value={meta}>{children}</MetaContext.Provider>;
}

export function useMeta(): Meta {
  const m = useContext(MetaContext);
  if (!m) throw new Error('useMeta outside MetaProvider');
  return m;
}

/** Part -> display colour: slot picks, then slot default shade, then the part's own colour. */
export function makeColorFor(meta: Meta, defaults: Record<string, string | null | undefined>, picks: Record<string, string> = {}) {
  const hex = new Map(meta.shades.map((s) => [s.code, s.preview_hex]));
  return (p: Part): string => {
    if (!p.slot) return p.color ?? '#c8ccd1';
    const code = picks[p.slot] ?? defaults[p.slot];
    return (code && hex.get(code)) || '#d8d2c8';
  };
}

export const KIND_INFO = {
  parametric: { label: 'Parametric', desc: 'Generated from parameters. Resizes to fit.', eg: 'Kitchen units, wardrobes, TV units' },
  hosted: { label: 'Hosted', desc: 'Generated from the room or opening it attaches to.', eg: 'False ceilings, curtains, skirting' },
  fixed: { label: 'Fixed', desc: 'A fixed object at a stated size: brand model, AI mesh or proxy.', eg: 'Appliances, sofas, tables, lights' },
  surface: { label: 'Surface', desc: 'A material applied to walls, floors or ceilings.', eg: 'Paint, wallpaper, tiles, flooring' },
  site: { label: 'Site work', desc: 'Built on site by our partners, to the room or wall it goes in, priced per job.', eg: 'False ceilings, wall panelling, mandirs, partitions' },
} as const;

/** A concept is made from an outside photo, so designs can show it; it is not a HomeLane catalogue product. */
export const CONCEPT_NOTE = 'Concept: made from an outside photo, not a HomeLane catalogue product. The photo sets only its look; its size and price come from a link or what you typed.';

/** version states in maker-checker words: a draft is being made, then it waits for a Category check, then it is live */
export const STATE_LABEL: Record<string, string> = {
  draft: 'Draft', in_review: 'Category check', published: 'Live', superseded: 'Replaced',
};

/** the maker-checker flow, in order */
export const FLOW = [
  { key: 'make', label: 'Make', who: 'Maker: anyone' },
  { key: 'system', label: 'System check', who: 'Checker: the system' },
  { key: 'category', label: 'Category check', who: 'Checker: Category team' },
  { key: 'live', label: 'Live', who: 'In the live catalogue' },
] as const;

/** who made a version (created, edited or sent it): a checker must not be one of them */
export function makersOf(v: { version_no: number; created_by?: string | null; edited_by?: string[] | null }, events: { version_no?: number | null; action: string; actor: string }[] = []) {
  const s = new Map<string, string>();
  const add = (n?: string | null) => { if (n && !s.has(n.toLowerCase())) s.set(n.toLowerCase(), n); };
  add(v.created_by);
  for (const e of v.edited_by ?? []) add(e);
  for (const e of events) if (e.action === 'submitted' && e.version_no === v.version_no) add(e.actor);
  return [...s.values()];
}

export function fmtDate(s: string | null | undefined) {
  if (!s) return '';
  return new Date(s).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}
