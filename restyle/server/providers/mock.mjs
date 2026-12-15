// The stand-in provider: no AI. Grades the person's photo toward the style's palette, so the flow works on this Mac with
// no key and nothing sent anywhere. The app labels its output as a colour preview.
import sharp from 'sharp'

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))

export async function mock({ photo, style }) {
  const pal = (style.palette || []).map(rgb)
  const [r, g, b] = pal.length ? pal.reduce((a, c) => a.map((v, i) => v + c[i] / pal.length), [0, 0, 0]) : [200, 190, 175]
  const base = sharp(photo).rotate().resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true })
  const { width, height } = await base.clone().toBuffer({ resolveWithObject: true }).then((x) => x.info)
  const tint = await sharp({ create: { width, height, channels: 3, background: { r: Math.round(r), g: Math.round(g), b: Math.round(b) } } }).png().toBuffer()
  const image = await base
    .modulate({ saturation: 0.85, brightness: 1.03 })
    .composite([{ input: tint, blend: 'soft-light' }])
    .jpeg({ quality: 86 })
    .toBuffer()
  await new Promise((ok) => setTimeout(ok, 600)) // feel of a job, so the app's waiting state is exercised
  return { image, mock: true }
}
