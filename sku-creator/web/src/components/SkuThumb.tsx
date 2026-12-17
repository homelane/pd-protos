import { buildGeometry, elevationSvg, planSvg, PRESET_KEY } from '@sku/core';
import { at } from '../lib/look';
import { useEffect, useMemo, useState } from 'react';
import type { LibraryRow } from '../lib/api';
import { makeColorFor, useMeta } from '../lib/meta';
import { snapshot, snapshotLater } from '../three/snapshot';

/** A SKU's picture: its captured thumbnail, else a drawing from its geometry. `live` shows the live version's.
 *  A SKU built by a generator (a library module, a preset, furniture, an appliance, a curtain, a concept ...) is drawn
 *  from its model as built now, at the card's shape, so a fix to the generator shows on every card at once and a bad
 *  capture (squashed when the editor was hidden) never shows (a capture is kept with the version it was taken of, and
 *  published versions don't change). Only a SKU with an uploaded model shows its captured thumbnail. */
export function SkuThumb({ row, live = false, small = false }: { row: LibraryRow; live?: boolean; small?: boolean }) {
  const meta = useMeta();
  const key = live ? row.live_thumbnail_key ?? row.thumbnail_key : row.thumbnail_key;
  const build = (live && row.live_build) || row.build;
  const modelled = !!build?.generator_key && (build.generator_key === PRESET_KEY || !(build as { geometry?: { model?: unknown } }).geometry?.model);
  const [drawn, setDrawn] = useState<string | null>(null);
  useEffect(() => {
    if (!modelled) return;
    const b = { ...build, parameters: build.parameters ?? [] };
    return snapshotLater(`${row.id}:${live ? 'live' : row.latest_version_id}:${JSON.stringify(b.parameters.map((p) => p.default_value))}:${JSON.stringify(build.shades ?? {})}`,
      () => { const ir = buildGeometry(b); return ir ? snapshot(ir, makeColorFor(meta, build.shades ?? {}), 480, 400) : null; }, setDrawn);
  }, [row, meta, modelled, build, live]);
  const svg = useMemo(() => {
    if (key || modelled) return null;
    const ir = buildGeometry({ ...row.build, parameters: row.build.parameters ?? [] });
    if (!ir) return '';
    const colorFor = makeColorFor(meta, row.build.shades ?? {});
    return ir.planStyle === 'rcp' ? planSvg(ir, { colorFor, showDims: false, caption: '' }) : elevationSvg(ir, { colorFor, showDims: false, caption: '' });
  }, [row, meta, key, modelled]);
  const cls = small ? 'sku-thumb small' : 'sku-thumb';
  if (drawn) return <div className={cls}><img src={drawn} alt="" /></div>;
  if (key) return <div className={cls}><img src={at(`/files/${key}`)} alt="" /></div>;
  if (modelled) return <div className={cls}><span className="small muted">Drawing…</span></div>;
  return <div className={cls}>{svg ? <div className="svg-wrap" dangerouslySetInnerHTML={{ __html: svg }} /> : <span className="small muted">No picture yet</span>}</div>;
}
