# SKU Creator V3, loop L1: a sofa's studio pass in Blender, started again (PD, 12 Dec 2026: "it is simply getting worse every
# pass. We should restart again"). No cloth simulation: every soft part is made again as a set shape, the way an upholsterer's
# piece is drawn, so each pass is the same and every number can be turned one at a time against the store's photo:
#   a boxed seat: a box with rounded edges (its radius), its top crowned and its front bulged by the filling;
#   a pillow (a throw, a loose back): two panels sewn at a seam, domed by the filling, the middle of each side pulled in and the
#   corners left out, as a filled pillow is; a back may have a band between its panels;
#   the arms, the base and the back frame: boxes with rounded edges.
# Piping runs along each pillow's seam; a strap or band is laid over its pillow. Materials, legs and badges are V3's own.
# The parts keep the places and sizes V3 drew them at (scripts/sofa.mjs glb, the sofa at its one sold size).
# Then the light between the parts is baked into the colours, and it is written as a light GLB (no compression: SpaceCraft's
# loader sets no decoder). Optionally photos from the store photos' cameras (Cycles), to compare.
#   Blender -b --factory-startup -P sofa_studio.py -- <in.glb> <out.glb> <request.json>
# request: { "shape": {kind: {...overrides}}, "keep": [kinds left as V3 drew them], "budget": triangles (kept parts thinned to it), "seat": {top, thick, press}, "ao": {...}, "shots": [{name, pos, at, fov}], "shotDir", "size", "samples", "light" }
import bpy, bmesh, sys, json, math, os, time
import numpy as np
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT, REQ = argv[0], argv[1], json.load(open(argv[2])) if len(argv) > 2 else {}
t0 = time.time()
def say(*a): print('[sofa-studio]', f'{time.time() - t0:6.1f}s', *a, flush=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
scene = bpy.context.scene
meshes = [o for o in scene.objects if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in meshes: o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in [o for o in scene.objects if o.type == 'EMPTY']: bpy.data.objects.remove(o, do_unlink=True)
by = {o.name: o for o in meshes}
say(f'{len(meshes)} parts in')

# Each shape's numbers (metres; shares of a size where said). Blender: x across the sofa, -y its front, z up.
SHAPE = {
  # a boxed seat: edge radius, the top's crown and the front's bulge at the middle
  'seat':  {'r': 0.03, 'crown': 0.018, 'bulge': 0.012, 'step': 0.06, 'edge': 5},
  # the frame's upholstered boxes
  'arm':   {'r': 0.035, 'crown': 0.006, 'step': 0.09, 'edge': 4},
  'base':  {'r': 0.012, 'step': 0.4, 'edge': 3},
  'backFrame': {'r': 0.03, 'step': 0.4, 'edge': 3},
  # a pillow: pinch (the middle of each side pulled in, a share of the half size), the dome's shape (n: how flat its top,
  # m: how fast it falls to the seam), the band between the panels (a share of the thickness), grid
  'back':  {'pinch': 0.03, 'n': 3.0, 'm': 0.45, 'band': 0.25, 'nu': 36, 'nv': 22},
  # a throw as the store's photos show it (capria_01, _05): filled to about 0.42 of its shorter side, leaning back 16 degrees
  'throw': {'pinch': 0.1, 'n': 2.0, 'm': 0.8, 'band': 0.0, 'nu': 26, 'nv': 26, 'thick': 0.42, 'lean': 16, 'turn': 28},
  # 'turn': the outermost throw on a side with two or more, turned toward the middle about its upright (as the check pillows are)
  'piping': {'r': 0.0035, 'every': 2}, 'strap': {'lift': 0.003},
}
for k, v in REQ.get('shape', {}).items(): SHAPE[k] = {**SHAPE.get(k, {}), **v}

def kindOf(n):
    if '-' in n or '.' in n: return None
    for k in ('seat', 'back', 'throw'):
        if n.startswith(k) and n[len(k):].isdigit(): return k
    if n.startswith('arm'): return 'arm'
    if n in ('base', 'backFrame'): return n
    return None

def pts(o): return np.array([v.co[:] for v in o.data.vertices])

def link(name, bm, mats):
    # the faces outward (checked, not trusted: a placed frame can turn a part inside out)
    bm.normal_update()
    if bm.faces:
        c = sum((v.co for v in bm.verts), Vector()) / len(bm.verts)
        if sum(1 for f in bm.faces if f.normal.dot(f.calc_center_median() - c) > 0) < len(bm.faces) / 2:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    ob = bpy.data.objects.new(name, me); scene.collection.objects.link(ob); return ob

def smooth01(s): s = min(1.0, max(0.0, s)); return s * s * (3 - 2 * s)

# --- a box with rounded edges, crowned: a grid on each face, denser where it turns, pushed onto the rounded box -----------
def axis_coords(L, r, step, edge_n=5):
    h = L / 2; ri = min(r, h * 0.999)
    a = [-h + ri * (1 - math.cos(math.pi / 2 * i / edge_n)) for i in range(edge_n)]
    n = max(1, round((L - 2 * ri) / step))
    mid = [-h + ri + (L - 2 * ri) * i / n for i in range(n + 1)]
    return a + mid + [-x for x in reversed(a)]

def rounded_box(name, lo, hi, K, mats):
    lo, hi = np.array(lo), np.array(hi); c = (lo + hi) / 2; half = (hi - lo) / 2; r = K['r']; inner = np.maximum(half - r, 1e-4)
    C = [axis_coords(2 * half[k], r, K.get('step', 0.04), K.get('edge', 5)) for k in range(3)]
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap')
    for k in range(3):
        i, j = [a for a in range(3) if a != k]
        for sgn in (-1, 1):
            grid = []
            for b in C[j]:
                row = []
                for a in C[i]:
                    p = np.zeros(3); p[k] = sgn * half[k]; p[i] = a; p[j] = b
                    q = np.clip(p, -inner, inner); d = p - q; l = np.linalg.norm(d)
                    s = q + d / l * r if l > 1e-9 else p
                    # the filling: the top crowned, the front bulged (a share of the face, zero at its edges)
                    if K.get('crown') and s[2] > 0:
                        s[2] += K['crown'] * max(0, 1 - (s[0] / half[0]) ** 2) * max(0, 1 - (s[1] / half[1]) ** 2) * smooth01(s[2] / half[2])
                    if K.get('bulge') and s[1] < 0:
                        s[1] -= K['bulge'] * max(0, 1 - (s[0] / half[0]) ** 2) * max(0, 1 - (s[2] / half[2]) ** 2) * smooth01(-s[1] / half[1])
                    row.append((bm.verts.new(Vector(c + s)), (a, b)))
                grid.append(row)
            for y in range(len(grid) - 1):
                for x in range(len(grid[0]) - 1):
                    q = [grid[y][x], grid[y][x + 1], grid[y + 1][x + 1], grid[y + 1][x]]
                    try: f = bm.faces.new([e[0] for e in q])
                    except ValueError: continue
                    for lp, e in zip(f.loops, q): lp[uvl].uv = e[1]
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = link(name, bm, mats)
    for p in ob.data.polygons: p.use_smooth = True
    return ob

# --- a pillow: two panels sewn at a seam, domed, the sides pulled in ------------------------------------------------------
def frame_of(o):
    """the pillow's frame: centre, axes (across, up, through its thickness) and sizes, from its points"""
    P = pts(o); c = P.mean(0)
    w, E = np.linalg.eigh(np.cov((P - c).T)); t = E[:, 0]
    a = np.array([1.0, 0, 0]) - t * t[0]; a /= np.linalg.norm(a); b = np.cross(t, a)
    if b[2] < 0: b, t = -b, -t
    if np.linalg.det(np.stack([a, b, t], 1)) < 0: t = -t   # a turn, never a mirror (a mirror turns the faces inside out)
    V = np.stack([a, b, t], 1); Q = (P - c) @ V; lo, hi = Q.min(0), Q.max(0)
    return c + V @ ((lo + hi) / 2), V, hi - lo

def pillow_fn(W, H, T, K):
    band = K['band'] * T; dome = T - band
    def f(u, v, side):
        u = max(-1, min(1, u)); v = max(-1, min(1, v))
        x = W / 2 * u * (1 - K['pinch'] * (1 - v * v) * u * u)
        y = H / 2 * v * (1 - K['pinch'] * (1 - u * u) * v * v)
        g = max(0, 1 - abs(u) ** K['n']) ** K['m'] * max(0, 1 - abs(v) ** K['n']) ** K['m']
        return np.array([x, y, side * (band / 2 + dome / 2 * g)])
    return f, band

def dense(n): return [math.sin(math.pi / 2 * (2 * i / n - 1)) for i in range(n + 1)]   # finer toward the seam

def pillow(name, o, K, mats):
    c, V, ext = frame_of(o); W, H, T = ext
    if K.get('thick'): T = max(T, K['thick'] * min(W, H))
    if K.get('lean') is not None:   # stood on its bottom edge and leaned back to the angle (its top toward the back, +y)
        a, b = V[:, 0], V[:, 1]; foot = c - b * H / 2
        now = math.degrees(math.atan2(b[1], b[2])); R = np.array(Matrix.Rotation(math.radians(K['lean'] - now), 3, Vector(a)))
        V = R @ V; c = foot + V[:, 1] * H / 2
    if K.get('turn') and name.split('.')[0] in OUTER:
        foot = c - V[:, 1] * H / 2; sgn = 1 if c[0] < 0 else -1
        R = np.array(Matrix.Rotation(math.radians(sgn * K['turn']), 3, 'Z')); V = R @ V; c = foot + R @ (c - foot)
    say(f'  {name}: {W*1000:.0f} x {H*1000:.0f} x {T*1000:.0f} mm')
    f, band = pillow_fn(W, H, T, K); U, Vv = dense(K['nu']), dense(K['nv'])
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap'); rims = {}
    for side in (1, -1):
        grid = [[None] * len(U) for _ in Vv]
        for j, v in enumerate(Vv):
            for i, u in enumerate(U):
                p = f(u, v, side); grid[j][i] = (bm.verts.new(Vector(p)), (side * p[0], p[1]))
        for j in range(len(Vv) - 1):
            for i in range(len(U) - 1):
                q = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]]
                fc = bm.faces.new([e[0] for e in q])
                for lp, e in zip(fc.loops, q): lp[uvl].uv = e[1]
        ring = [grid[0][i] for i in range(len(U))] + [grid[j][-1] for j in range(1, len(Vv))] + \
               [grid[-1][i] for i in range(len(U) - 2, -1, -1)] + [grid[j][0] for j in range(len(Vv) - 2, 0, -1)]
        rims[side] = ring
    seams = [[np.array(e[0].co[:]) for e in rims[s]] for s in ((1, -1) if band > 1e-4 else (1,))]
    if band > 1e-4:   # the band: a strip between the two seams
        A, B = rims[1], rims[-1]; s = 0.0
        for k in range(len(A)):
            a0, a1, b0, b1 = A[k][0], A[(k + 1) % len(A)][0], B[k][0], B[(k + 1) % len(B)][0]
            fc = bm.faces.new([a0, a1, b1, b0]); d = (a1.co - a0.co).length
            for lp, uv in zip(fc.loops, [(s, band / 2), (s + d, band / 2), (s + d, -band / 2), (s, -band / 2)]): lp[uvl].uv = uv
            s += d
    else:
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bm.transform(Matrix(np.vstack([np.hstack([V, c[:, None]]), [0, 0, 0, 1]]).tolist()))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)   # outward, after it is placed
    ob = link(name, bm, mats)
    bpy.context.view_layer.objects.active = ob; bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35))   # the seam an edge, the panels smooth
    world = lambda p: c + V @ p
    return ob, dict(f=f, c=c, V=V, W=W, H=H, T=T, band=band, seams=[[world(p) for p in s] for s in seams])

def tube(name, loop, r, mat):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; sp = cu.splines.new('POLY')
    loop = loop[::SHAPE['piping'].get('every', 1)]; sp.points.add(len(loop) - 1)
    for p, q in zip(sp.points, loop): p.co = (*q, 1)
    sp.use_cyclic_u = True; cu.bevel_depth = r; cu.bevel_resolution = 1
    ob = bpy.data.objects.new(name, cu); scene.collection.objects.link(ob)
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.convert(target='MESH'); ob = bpy.context.object
    if mat: ob.data.materials.append(mat)
    for p in ob.data.polygons: p.use_smooth = True
    return ob

def strip(name, P, rider, mat, lift):
    """a strap or band laid over its pillow: where the old one sat (its spread across the pillow and how far down each face)"""
    f, c, V, W, H = P['f'], P['c'], P['V'], P['W'], P['H']
    Q = (pts(rider) - c) @ V
    u0 = Q[:, 0].mean() / (W / 2); du = (Q[:, 0].max() - Q[:, 0].min()) / W
    front, back = Q[Q[:, 2] > 0], Q[Q[:, 2] <= 0]
    va = max(-1, front[:, 1].min() / (H / 2)) if len(front) else 1
    vb = max(-1, back[:, 1].min() / (H / 2)) if len(back) else 1
    path = [(v, 1) for v in np.linspace(va, 1, 24)] + [(v, -1) for v in np.linspace(1, vb, 24)]
    if va <= -0.99 and vb <= -0.99: path.append(path[0])   # a band all the way round
    def nrm(u, v, side):
        e = 1e-3; a = f(u + e, v, side) - f(u - e, v, side); b = f(u, v + e, side) - f(u, v - e, side)
        n = np.cross(a, b); n = n / (np.linalg.norm(n) + 1e-12); return n if n[2] * side >= 0 else -n
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap'); rows = []; s = 0.0; last = None
    for v, side in path:
        row = []
        for u in (u0 - du, u0 + du):
            p = f(u, v, side) + nrm(u, v, side) * lift
            row.append(bm.verts.new(Vector(c + V @ p)))
        mid = (row[0].co + row[1].co) / 2
        if last is not None: s += (mid - last).length
        last = mid; rows.append((row, s))
    for (r0, s0), (r1, s1) in zip(rows, rows[1:]):
        if (r0[0].co - r1[0].co).length < 1e-6: continue
        fc = bm.faces.new([r0[0], r0[1], r1[1], r1[0]])
        for lp, uv in zip(fc.loops, [(0, s0), (1, s0), (1, s1), (0, s1)]): lp[uvl].uv = uv
    ob = link(name, bm, [mat] if mat else [])
    for p in ob.data.polygons: p.use_smooth = True
    if mat: mat.use_backface_culling = False
    return ob

# --- make the sofa again --------------------------------------------------------------------------------------------------
made, kept = [], []
# the outermost throw on each side that has two or more
OUTER = set()
for sgn in (-1, 1):
    side = sorted([(abs(pts(o).mean(0)[0]), o.name) for o in meshes if kindOf(o.name) == 'throw' and pts(o).mean(0)[0] * sgn > 0.05])
    if len(side) >= 2: OUTER.add(side[-1][1])
for nm in [o.name for o in meshes]:
    k = kindOf(nm)
    if k is None or k in REQ.get('keep', []): continue   # a kind kept as V3 drew it (the Martha's rolled arms, its channelled backs)
    o = bpy.data.objects[nm]
    mats = list(o.data.materials); P = pts(o); name = o.name
    if k in ('seat', 'arm', 'base', 'backFrame'):
        bpy.data.objects.remove(o, do_unlink=True); lo, hi = P.min(0), P.max(0)
        if k == 'seat' and REQ.get('seat'):   # the box as the rulebook sizes it (top at the seat height, its thickness under), the
            hi[2] = REQ['seat']['top']; lo[2] = hi[2] - REQ['seat']['thick']   # crown added here: V3's drawn one would count twice
            lo[0] -= REQ['seat'].get('press', 0); hi[0] += REQ['seat'].get('press', 0)   # filled leatherette pressed against its neighbour
        made.append(rounded_box(name, lo, hi, SHAPE[k], mats))
    else:
        riders = [r for r in bpy.data.objects if r.type == 'MESH' and r.name.startswith(name + '-')]
        ob, info = pillow(name + '.new', o, SHAPE[k], mats)
        bpy.data.objects.remove(o, do_unlink=True); ob.name = name; ob.data.name = name; made.append(ob)
        for r in riders:
            mat = r.data.materials[0] if r.data.materials else None; rn = r.name
            if rn.endswith('-piping') or rn.endswith('-welt'):
                bpy.data.objects.remove(r, do_unlink=True)
                for i, loop in enumerate(info['seams']): made.append(tube(rn + ('' if i == 0 else f'-{i}'), loop, SHAPE['piping']['r'], mat))
            else:
                made.append(strip(rn + '.new', info, r, mat, SHAPE['strap']['lift'])); bpy.data.objects.remove(r, do_unlink=True)
                made[-1].name = rn
# a throw leans on the backs: where its new shape would sink into one, it is set forward until it only touches (with what rides on it)
from mathutils.bvhtree import BVHTree
def tree(o):   # in the world (FromObject would be in the part's own space, where moving it changes nothing)
    M = o.matrix_world; return BVHTree.FromPolygons([M @ v.co for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons])
backs = [o for o in made if kindOf(o.name) == 'back']
moved = []
for o in [o for o in made if kindOf(o.name) == 'throw']:
    rid = [r for r in made if r.name.startswith(o.name + '-')]; d = 0.0
    while d < 0.12 and any(tree(o).overlap(tree(b)) for b in backs):
        for x in [o] + rid: x.location.y -= 0.004
        bpy.context.view_layer.update(); d += 0.004
    if d: moved.append(f'{o.name} {d*1000:.0f} mm')
    for x in [o] + rid:
        bpy.ops.object.select_all(action='DESELECT'); x.select_set(True); bpy.context.view_layer.objects.active = x
        bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
if moved: say('set forward so they lean and do not sink in: ' + ', '.join(moved))
meshes = [o for o in scene.objects if o.type == 'MESH']; by = {o.name: o for o in meshes}
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
# the parts kept as V3 drew them thinned to the request's budget (triangles in all), the big ones only, so the GLB stays light
if REQ.get('budget'):
    big = [o for o in meshes if o not in made and tris(o) > 1500]; fixed = sum(tris(o) for o in meshes if o not in big)
    have = sum(tris(o) for o in big); r = (REQ['budget'] - fixed) / have if have else 1
    if r < 1:
        for o in big:   # welded first: V3 draws each face of a box apart, and thinning them apart opens cracks at the seams
            bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0004); bm.to_mesh(o.data); bm.free()
            for p in o.data.polygons: p.use_smooth = True
            m = o.modifiers.new('thin', 'DECIMATE'); m.ratio = max(0.08, r)
            bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='thin')
        say(f'thinned {len(big)} kept parts to {max(0.08, r):.2f} of their triangles')
say('  ' + ', '.join(f'{o.name} {tris(o):,}' for o in made))
say(f'made again: {len(made)} parts as set shapes ({sum(tris(o) for o in made):,} triangles); {sum(tris(o) for o in meshes):,} in all')

# the light between the parts: ambient occlusion baked by Cycles into each part's colours, as V3's own 3D reads them
AO = {'samples': 64, 'distance': 0.12, 'floor': 0.5, **REQ.get('ao', {})}
scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.samples = AO['samples']
if not scene.world: scene.world = bpy.data.worlds.new('world')
scene.world.light_settings.distance = AO['distance']
bpy.ops.mesh.primitive_plane_add(size=8, location=(0, 0, 0)); floor = bpy.context.object; floor.name = 'floor-for-ao'
for o in meshes:
    d = o.data
    for a in list(d.color_attributes): d.color_attributes.remove(a)
    a = d.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
    d.color_attributes.active_color = a
    d.color_attributes.render_color_index = d.color_attributes.active_color_index
bpy.ops.object.select_all(action='DESELECT')
for o in meshes: o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
for o in meshes:
    c = o.data.color_attributes['Color'].data; fl = AO['floor']
    for e in c: v = fl + (1 - fl) * e.color[0]; e.color = (v, v, v, 1)
bpy.data.objects.remove(floor, do_unlink=True)
say('light between the parts baked into the colours')

bpy.ops.object.select_all(action='DESELECT')
for o in meshes: o.select_set(True)
os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_image_format='JPEG', export_jpeg_quality=86,
  export_vertex_color='ACTIVE', export_apply=True, export_yup=True, export_tangents=False, export_texcoords=True, export_normals=True)
say(f'written {OUT}: {os.path.getsize(OUT) / 1e6:.1f} MB')

if REQ.get('shots'):
    W_, H_ = REQ.get('size', [1000, 1000]); scene.render.resolution_x, scene.render.resolution_y = W_, H_
    scene.cycles.samples = REQ.get('samples', 96); scene.cycles.use_denoising = True
    scene.view_settings.view_transform = REQ.get('view', 'Standard'); scene.view_settings.exposure = REQ.get('exposure', 0.0)
    w = scene.world; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes['Background']; bg.inputs['Color'].default_value = (1, 1, 1, 1); bg.inputs['Strength'].default_value = REQ.get('world', 0.3)
    lp = nt.nodes.new('ShaderNodeLightPath'); white = nt.nodes.new('ShaderNodeBackground'); white.inputs['Strength'].default_value = 1.0
    mixw = nt.nodes.new('ShaderNodeMixShader'); out = nt.nodes['World Output']
    nt.links.new(lp.outputs['Is Camera Ray'], mixw.inputs[0]); nt.links.new(bg.outputs[0], mixw.inputs[1]); nt.links.new(white.outputs[0], mixw.inputs[2]); nt.links.new(mixw.outputs[0], out.inputs['Surface'])
    for m in bpy.data.materials:
        if not (m and m.use_nodes): continue
        for l in list(m.node_tree.links):
            if l.from_node.type == 'VERTEX_COLOR':
                sock = l.to_socket; m.node_tree.links.remove(l); sock.default_value = (1, 1, 1, 1)
    bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0, 0)); fl = bpy.context.object
    fm = bpy.data.materials.new('studio floor'); fm.use_nodes = True; fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.95, 0.95, 0.95, 1)
    fl.data.materials.append(fm); fl.is_shadow_catcher = True
    def light(name, loc, size, power):
        L = bpy.data.lights.new(name, 'AREA'); L.size = size; L.energy = power; ob = bpy.data.objects.new(name, L); scene.collection.objects.link(ob)
        ob.location = loc; d = Vector((0, 0, 0.45)) - Vector(loc); ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    k = REQ.get('light', 1.0); light('key', (-2.5, -3.5, 3.2), 3.0, 260 * k); light('fill', (3.2, -2.5, 1.8), 4.0, 110 * k); light('top', (0, 0.5, 4.0), 5.0, 120 * k)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam
    cam.data.sensor_fit = 'VERTICAL'
    B = lambda p: Vector((p[0], -p[2], p[1]))
    os.makedirs(REQ['shotDir'], exist_ok=True)
    for s in REQ['shots']:
        cam.location = B(s['pos']); cam.rotation_euler = (B(s['at']) - B(s['pos'])).to_track_quat('-Z', 'Y').to_euler()
        cam.data.angle_y = math.radians(s['fov'])
        scene.render.filepath = os.path.join(REQ['shotDir'], s['name'] + '.png'); bpy.ops.render.render(write_still=True)
        say(f'photo {s["name"]}')
say('done')
