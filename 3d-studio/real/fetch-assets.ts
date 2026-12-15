// Scanned fabrics and a room's light for the real look (PD, 18 Nov 2026: "bring a little bit more photo realism to the
// bed. If it is fabric, then the fabric needs to also have that. The pillow also needs to have it"; the download agreed
// the same day). Every asset is Poly Haven's, CC0 (no licence terms, free for any use): https://polyhaven.com/license.
// Each fabric: its colour, normal (OpenGL), roughness and ambient occlusion maps at 2K; the room light an HDR at 2K.
// Kept in assets/ (not in git), each set in its own folder, with a manifest of what came from where.
//   npm run real:fetch          what is missing
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve(import.meta.dirname, '../assets');
const HOST = 'https://dl.polyhaven.org/';
/** what each fabric is for on a bed */
export const FABRICS: Record<string, string> = {
  velour_velvet: 'velvet upholstery (headboards, bed boxes), velvet cushions',
  wool_boucle: 'bouclé upholstery',
  ribbed_corduroy: 'channel-tufted upholstery in a corded fabric',
  rough_linen: 'linen: sheets, a linen headboard',
  stretch_poplin: 'cotton percale and sateen: pillowcases, the fitted sheet',
  terlenka: 'the comforter\'s fine woven cover',
  cotton_jersey: 'a jersey fitted sheet',
  knitted_fleece: 'a knitted throw',
  crepe_satin: 'satin cushions',
  curly_teddy_natural: 'a teddy fleece throw or cushion',
};
const MAPS: Record<string, string> = { Diffuse: 'diff', nor_gl: 'nor_gl', Rough: 'rough', AO: 'ao' };
export const HDRI = 'photo_studio_loft_hall';

async function get(url: string, to: string) {
  if (!url.startsWith(HOST)) throw new Error(`not from Poly Haven's download host: ${url}`);
  if (fs.existsSync(to)) return 0;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, buf);
  return buf.length;
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const manifest: Record<string, unknown> = { source: 'Poly Haven (polyhaven.com), CC0', fetched: new Date().toISOString(), fabrics: {}, hdri: null };
  let bytes = 0;
  for (const [id, use] of Object.entries(FABRICS)) {
    const files = await (await fetch(`https://api.polyhaven.com/files/${id}`)).json() as Record<string, Record<string, Record<string, { url: string; size: number }>>>;
    const got: Record<string, string> = {};
    for (const [m, short] of Object.entries(MAPS)) {
      const f = files[m]?.['2k']?.jpg;
      if (!f) throw new Error(`${id}: no 2K ${m}`);
      const to = path.join(OUT, 'fabrics', id, `${short}.jpg`);
      bytes += await get(f.url, to);
      got[short] = path.relative(OUT, to);
    }
    (manifest.fabrics as Record<string, unknown>)[id] = { use, page: `https://polyhaven.com/a/${id}`, maps: got };
    console.log(`${id}: ${use}`);
  }
  const h = await (await fetch(`https://api.polyhaven.com/files/${HDRI}`)).json() as { hdri: Record<string, { hdr: { url: string } }> };
  const to = path.join(OUT, 'hdri', `${HDRI}_2k.hdr`);
  bytes += await get(h.hdri['2k'].hdr.url, to);
  manifest.hdri = { id: HDRI, page: `https://polyhaven.com/a/${HDRI}`, file: path.relative(OUT, to) };
  fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(`${(bytes / 1e6).toFixed(0)} MB fetched into ${OUT}`);
}
