# Engine B's stand-in image model (server/providers/mock.mjs): our own still graded on this Mac, so the flow runs with no
# vendor and no key. A photographic tone curve, warmer whites, a soft glow on the highlights and a gentle vignette; nothing
# in the room moves, comes or goes.
#   Blender -b --factory-startup -P grade.py -- <in.jpg> <out.jpg>
import bpy, sys, numpy as np
a, b = sys.argv[sys.argv.index('--') + 1:][:2]
im = bpy.data.images.load(a); w, h = im.size; px = np.empty(w * h * 4, dtype=np.float32); im.pixels.foreach_get(px); bpy.data.images.remove(im)
x = px.reshape(h, w, 4)[:, :, :3]
x = x * np.array([1.035, 1.0, 0.95], dtype=np.float32)                       # warmer whites
lum = (x * np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)).sum(-1, keepdims=True)
x = lum + (x - lum) * 1.08                                                    # a little more colour
x = np.clip(x, 0, 1); x = x * x * (3 - 2 * x) * 0.35 + x * 0.65               # a soft S-curve
def blur(z, k):
    for ax in (0, 1):
        c = np.cumsum(np.pad(z, [(k, k) if i == ax else (0, 0) for i in range(3)], mode='edge'), axis=ax)
        z = (np.take(c, range(2 * k, c.shape[ax]), axis=ax) - np.take(c, range(0, c.shape[ax] - 2 * k), axis=ax)) / (2 * k)
    return z
glow = blur(np.clip(x - 0.72, 0, 1), max(4, w // 90)); x = x + glow[: x.shape[0], : x.shape[1]] * 0.45   # highlights bloom a little
yy, xx = np.mgrid[0:h, 0:w]; r = np.hypot((xx - w / 2) / (w / 2), (yy - h / 2) / (h / 2)); x = x * (1 - 0.14 * np.clip(r - 0.35, 0, 1) ** 1.6)[..., None]
x = np.clip(x, 0, 1)
out = bpy.data.images.new('graded', w, h, alpha=False); out.pixels.foreach_set(np.concatenate([x, np.ones((h, w, 1), dtype=np.float32)], -1).astype(np.float32).ravel())
out.file_format = 'JPEG'; out.save(filepath=b, quality=88)
