// The geometry V2 builds for a bed SKU: its parts, as SpaceCraft's model is made from them (for the realistic bed models)
import fs from 'node:fs';
import { buildGeometry } from '@v2/geometry';
const T = fs.readFileSync('.data/token', 'utf8').trim();
const get = async (p: string) => (await fetch('http://127.0.0.1:4192' + p, { headers: { authorization: `Bearer ${T}` } })).json();
export async function irOf(code: string) {
  const rows = (await get('/api/items')).rows as { sku_id: string; code: string; name: string }[];
  const r = rows.find((x) => x.code === code); if (!r) throw new Error(`${code} not live`);
  const v = (await get(`/api/items/${encodeURIComponent(r.sku_id)}/version`)).version;
  return { name: r.name, version: v, ir: buildGeometry(v) };
}
if (process.argv[2]) {
  const { name, version, ir } = await irOf(process.argv[2]);
  console.log(name, version.generator_key, JSON.stringify(Object.fromEntries((version.parameters || []).map((p: { key: string; default_value: unknown }) => [p.key, p.default_value]))));
  console.log('bounds', ir?.bounds, 'parts', ir?.parts.length);
  for (const p of (ir?.parts ?? []).slice(0, 60)) console.log(' ', p.shape, (p.cut?.name || p.id || '').toString().slice(0, 26).padEnd(26), p.size.map((x: number) => Math.round(x)).join('x'), 'at', p.at.map((x: number) => Math.round(x)).join(','), p.finish ?? '', p.color ?? '', p.radius ? 'r' + p.radius : '', p.axis ?? '', p.hidden ? 'hidden' : '', p.profile ? 'profile' : '', p.path ? 'path' : '');
}
