# SKU Creator V3, loop L1: a sofa's cloth pass in Blender (PD, 12 Dec 2026: "pass it through Blender, but remember that we
# need to keep it light still"). The sofa comes as V3 draws it (scripts/sofa.mjs glb, at its one sold size); here each loose
# cushion is made again as a cover sewn from flat panels and a band and inflated by its filling as cloth, so its seams stay
# crisp and it domes and wrinkles between them as a real one does (PD: "the cushion edges are sharper in the actual photo").
# Piping is made again along the new seams; straps and bands are laid back on; a round bolster is kept as drawn.
# Then every part is thinned to a light model, the light that falls between the parts is baked into its colours (the
# shadow in a gap), and it is written as a GLB SpaceCraft loads as it is (no compression: its loader sets no decoder).
# Optionally a photo of it from the store photo's camera (Cycles), to compare.
#   Blender -b --factory-startup -P sofa_cloth.py -- <in.glb> <out.glb> <request.json>
# request: { "cloth": {...overrides}, "budget": tris, "ao": {samples, distance}, "shots": [{name, pos, at, fov}], "shotDir", "size", "samples" }
import bpy, bmesh, sys, json, math, os, time
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT, REQ = argv[0], argv[1], json.load(open(argv[2])) if len(argv) > 2 else {}
t0 = time.time()
def say(*a): print('[sofa-cloth]', f'{time.time() - t0:6.1f}s', *a, flush=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
scene = bpy.context.scene
meshes = [o for o in scene.objects if o.type == 'MESH']
# real metres, no parents: what the cloth's numbers are in
bpy.ops.object.select_all(action='DESELECT')
for o in meshes: o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
for o in [o for o in scene.objects if o.type == 'EMPTY']: bpy.data.objects.remove(o, do_unlink=True)
by = {o.name: o for o in meshes}
tris0 = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes)
say(f'{len(meshes)} parts, {tris0:,} triangles in')

# what is sewn and simulated: the loose cushions (seats, backs, throws); the frame, arms and base are upholstered over foam.
# Each kind its own cloth: a seat is a boxed cushion that keeps its form (a little give, few folds), a loose back sags and
# creases, a throw is a soft pillow. The filling holds the cushion's own volume (pressure toward it), the cover shrinks over it.
KIND = {
  'seat':  {'shrink': 0.015, 'bending': 0.6, 'tension': 15.0, 'compression': 15.0, 'shear': 5.0, 'frames': 12, 'scale': 1.0},
  'back':  {'shrink': 0.03, 'bending': 0.15, 'tension': 12.0, 'compression': 12.0, 'shear': 4.0, 'frames': 16, 'scale': 1.0},
  'throw': {'shrink': 0.04, 'bending': 0.08, 'tension': 10.0, 'compression': 10.0, 'shear': 3.0, 'frames': 20, 'scale': 1.0},
}
for k, v in REQ.get('cloth', {}).items(): KIND[k] = {**KIND.get(k, {}), **v}
SOFT = tuple(KIND)
kindOf = lambda o: next(k for k in SOFT if o.name.startswith(k))
soft = [o for o in meshes if o.name.rstrip('0123456789.').startswith(SOFT) and '-' not in o.name and o.name != 'backFrame']
riders = [o for o in meshes if '-' in o.name and o.name.split('-')[0] in by and by[o.name.split('-')[0]] in soft]

import numpy as np
# Each loose cushion is made again as a real cover: flat panels (and a band) sewn at their edges, inflated by its filling to
# the cushion's own volume (PD, 12 Dec 2026: "the cushion edges are sharper in the actual photo"). The seams stay crisp, the
# panels dome between them, and the corners pull in and wrinkle, as a sewn cushion does; nothing is rounded by hand.
#   band: how deep the band is, as a share of the cushion's thickness (a seat is boxed; a throw is two panels, a knife edge)
#   panel: the panels' size against the cushion's (a knife-edge pillow is cut bigger: inflating pulls its edges in)
#   fill: how much filling, against the drawn cushion's volume (a pillow filled to the drawn shape pinches to a star)
# PD, 12 Dec 2026: "the cushions dont have any puff - it needs to be properly puffed": each is filled past the flat cover's
# own volume (fill over 1 of the drawn cushion), so its panels dome between the seams; a softer cover (tension) lets it give
SEW = {'seat': {'band': 0.55, 'panel': 1.0, 'frames': 40, 'bending': 0.3, 'shrink': 0.0, 'fill': 1.15, 'tension': 14.0},
       'back': {'band': 0.5, 'panel': 1.02, 'frames': 60, 'bending': 0.1, 'shrink': 0.0, 'fill': 1.15, 'tension': 12.0, 'pressure': 8.0},
       'throw': {'band': 0.03, 'panel': 1.04, 'frames': 45, 'bending': 0.05, 'shrink': 0.0, 'fill': 0.9, 'tension': 10.0}}
for k, v in REQ.get('sew', {}).items(): SEW[k] = {**SEW.get(k, {}), **v}
STEP = REQ.get('step', 0.012)   # the cover's mesh, metres between points

def obb(o):
    """the cushion's box: centre, axes (longest first, thickness last) and sizes, from its points"""
    P = np.array([v.co[:] for v in o.data.vertices]); c = P.mean(0)
    w, E = np.linalg.eigh(np.cov((P - c).T)); t = E[:, 0]   # the thickness: the one axis the points spread least along
    # the face's two axes from the sofa's own, not the fit (a square pillow has no longest side: the fit would turn it):
    # across the sofa (x), then whichever of up or front-to-back lies in the face
    a = np.array([1.0, 0, 0]) - t * t[0]; a /= np.linalg.norm(a); b = np.cross(t, a)
    V = np.stack([a, b, t], 1)
    Q = (P - c) @ V; lo, hi = Q.min(0), Q.max(0)
    return c + V @ ((lo + hi) / 2), V, hi - lo

def cover(o, K):
    """a sewn cover in the cushion's box: two panels on the thickness axis and a band round them, each a grid of points;
    UVs in metres along each face (the cloth's tile is sized in metres). Returns the mesh and its seam points"""
    c, V, ext = obb(o); W, H, T = ext[0] * K['panel'], ext[1] * K['panel'], max(0.006, ext[2] * K['band'])
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap'); seam = [set(), set()]
    def face(org, u, v, lu, lv, panel):
        nu, nv = max(1, round(lu / STEP)), max(1, round(lv / STEP)); g = []
        for j in range(nv + 1):
            row = []
            for i in range(nu + 1):
                p = org + u * (lu * i / nu) + v * (lv * j / nv)
                vert = bm.verts.new(c + V @ p); row.append((vert, (i / nu) * lu, (j / nv) * lv))
                if panel is not None and (i in (0, nu) or j in (0, nv)): seam[panel].add(vert)
            g.append(row)
        for j in range(nv):
            for i in range(nu):
                q = [g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]]
                f = bm.faces.new([x[0] for x in q])
                for lp, x in zip(f.loops, q): lp[uvl].uv = (x[1], x[2])
    X, Y, Z = np.eye(3)
    face(np.array([-W/2, -H/2, T/2]), X, Y, W, H, 0); face(np.array([W/2, -H/2, -T/2]), -X, Y, W, H, 1)   # the two panels
    face(np.array([-W/2, -H/2, -T/2]), X, Z, W, T, None); face(np.array([W/2, H/2, -T/2]), -X, Z, W, T, None)   # the band
    face(np.array([W/2, -H/2, -T/2]), Y, Z, H, T, None); face(np.array([-W/2, H/2, -T/2]), -Y, Z, H, T, None)
    seam_co = [[v.co.copy() for v in sd] for sd in seam]
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=STEP * 0.05)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(o.name + '-cover'); bm.to_mesh(me); bm.free()
    return me, seam_co

def volume(o):
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0006); v = bm.calc_volume(signed=False); bm.free(); return v

vol, seams = {}, {}
def round_(o):   # a bolster (round across): drawn as it is, not sewn as a pillow
    c, V, e = obb(o); return kindOf(o) == 'throw' and e[2] > 0.6 * e[1]
soft = [o for o in soft if not round_(o)]
for o in soft:
    K = SEW[kindOf(o)]; vol[o.name] = volume(o)
    me, sc = cover(o, K)
    for m in o.data.materials: me.materials.append(m)
    old = o.data; o.data = me; bpy.data.meshes.remove(old)
    kd = __import__('mathutils').kdtree.KDTree(len(me.vertices))
    for v in me.vertices: kd.insert(v.co, v.index)
    kd.balance(); idx = [{kd.find(p)[1] for p in sd} for sd in sc]
    g = o.vertex_groups.new(name='seam'); g.add(list(idx[0] | idx[1]), 1.0, 'REPLACE'); seams[o.name] = idx

# what rode on a cushion: piping is made again along its new seams (below); a strap or band is laid back onto it
piping, keep = {}, []
riders = [r for r in riders if by[r.name.split('-')[0]] in soft]   # a bolster keeps what rides on it as drawn
for r in riders:
    host = by[r.name.split('-')[0]]
    if 'piping' in r.name or 'welt' in r.name:
        piping[host.name] = r.data.materials[0] if r.data.materials else None; bpy.data.objects.remove(r, do_unlink=True)
    else: keep.append(r)
riders = keep
meshes = [o for o in scene.objects if o.type == 'MESH']; by = {o.name: o for o in meshes}

scene.gravity = (0, 0, 0)   # the cover against its filling, not the sofa falling: the cushions keep their places
FRAMES = max(SEW[kindOf(o)]['frames'] for o in soft)
for o in soft:
    K = SEW[kindOf(o)]
    m = o.modifiers.new('cloth', 'CLOTH'); s = m.settings
    s.quality = 10; s.mass = 0.2; s.air_damping = 4.0
    s.tension_stiffness = K.get('tension', 20.0); s.compression_stiffness = K.get('tension', 20.0); s.shear_stiffness = 6.0; s.bending_stiffness = K['bending']
    s.shrink_min = K['shrink']; s.use_pressure = True; s.uniform_pressure_force = 0.0
    s.use_pressure_volume = True; s.target_volume = vol[o.name] * K.get('fill', 1.0); s.pressure_factor = K.get('pressure', REQ.get('pressure', 3.0))
    s.use_internal_springs = False
    m.collision_settings.use_collision = False; m.collision_settings.use_self_collision = False
    m.point_cache.frame_start = 1; m.point_cache.frame_end = K['frames']
scene.frame_start, scene.frame_end = 1, FRAMES
done = set()
for f in range(1, FRAMES + 1):
    scene.frame_set(f)
    for o in soft:   # each kind stops at its own frame: its shape then is kept
        if o.name not in done and f == SEW[kindOf(o)]['frames']:
            bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='cloth'); done.add(o.name)
got = {o.name: volume(o) / (vol[o.name] * SEW[kindOf(o)].get('fill', 1.0)) for o in soft}
for r in riders:   # a strap or band onto its cushion's new surface
    sd = r.modifiers.new('fine', 'SUBSURF'); sd.subdivision_type = 'SIMPLE'; sd.levels = 3   # enough points to follow the dome
    bpy.context.view_layer.objects.active = r; bpy.ops.object.modifier_apply(modifier='fine')
    m = r.modifiers.new('lay', 'SHRINKWRAP'); m.target = by[r.name.split('-')[0]]; m.wrap_method = 'NEAREST_SURFACEPOINT'; m.wrap_mode = 'OUTSIDE_SURFACE'; m.offset = 0.002
    bpy.context.view_layer.objects.active = r; bpy.ops.object.modifier_apply(modifier='lay')
    sm = r.modifiers.new('even', 'SMOOTH'); sm.factor = 0.6; sm.iterations = 4; bpy.ops.object.modifier_apply(modifier='even')
# the piping: a cord along each panel's seam, in the piping's own material
cords = 0
for name, mat in piping.items():
    o = by[name]; A, B = seams[name]; knife = SEW[kindOf(o)]['band'] < 0.08   # a knife edge: one cord for both panels
    bm = bmesh.new(); bm.from_mesh(o.data)
    keep = [e for e in bm.edges if any(e.verts[0].index in ids and e.verts[1].index in ids for ids in ((A,) if knife else (A, B)))]
    cm = bmesh.new(); vm = {}
    for e in keep:
        vs = [vm.setdefault(v.index, cm.verts.new(v.co)) for v in e.verts]
        if vs[0] != vs[1]: cm.edges.new(vs)
    me = bpy.data.meshes.new(name + '-piping'); cm.to_mesh(me); cm.free(); bm.free()
    po = bpy.data.objects.new(name + '-piping', me); scene.collection.objects.link(po); po.matrix_world = o.matrix_world.copy()
    bpy.ops.object.select_all(action='DESELECT'); po.select_set(True); bpy.context.view_layer.objects.active = po
    bpy.ops.object.convert(target='CURVE'); po.data.bevel_depth = REQ.get('cord', 0.0035); po.data.bevel_resolution = 2
    bpy.ops.object.convert(target='MESH')
    if mat: po.data.materials.append(mat)
    cords += 1
meshes = [o for o in scene.objects if o.type == 'MESH']; by = {o.name: o for o in meshes}
for o in soft:   # a seam shades as an edge, the panels smooth
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(REQ.get('crease', 50)))
fr = ', '.join('%s %d' % (k, v['frames']) for k, v in SEW.items())
say(f'sewn: {len(soft)} cushions as covers inflated to their volume ({fr} frames; volume reached ' + ', '.join(f'{k} {v:.2f}' for k, v in got.items()) + f'), {len(riders)} straps laid on, {cords} pipings along the seams')

# light: each part thinned to its share of the budget by how much it shows (its area), the cushions kept finer (their folds)
BUDGET = REQ.get('budget', 60000)
def area(o): return sum(p.area for p in o.data.polygons)
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
weight = {o.name: area(o) * (2.2 if o in soft else 1.0) for o in meshes}
W = sum(weight.values())
for o in meshes:
    want = max(60, BUDGET * weight[o.name] / W); have = tris(o)
    if have > want * 1.1:
        m = o.modifiers.new('thin', 'DECIMATE'); m.ratio = want / have; m.use_collapse_triangulate = True
        bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='thin')
    if o not in soft:
        for p in o.data.polygons: p.use_smooth = True
tris1 = sum(tris(o) for o in meshes)
say(f'thinned to {tris1:,} triangles (budget {BUDGET:,})')

# the light between the parts: ambient occlusion baked by Cycles into each part's colours, as V3's own 3D reads them
AO = {'samples': 64, 'distance': 0.12, 'floor': 0.5, **REQ.get('ao', {})}
scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.samples = AO['samples']
if not scene.world: scene.world = bpy.data.worlds.new('world')
scene.world.light_settings.distance = AO['distance']
bpy.ops.mesh.primitive_plane_add(size=8, location=(0, 0, 0)); floor = bpy.context.object; floor.name = 'floor-for-ao'
for o in meshes:
    d = o.data
    for a in list(d.color_attributes): d.color_attributes.remove(a)
    a = d.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')   # per point: corner colours would split every vertex in the GLB
    d.color_attributes.active_color = a
    d.color_attributes.render_color_index = d.color_attributes.active_color_index
bpy.ops.object.select_all(action='DESELECT')
for o in meshes: o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
for o in meshes:   # a multiplier, never black: the floor of it what a deep gap reads as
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

# photos from the store photos' cameras (three.js: y up, metres from the sofa's centre; vertical field of view)
if REQ.get('shots'):
    W_, H_ = REQ.get('size', [1000, 1000]); scene.render.resolution_x, scene.render.resolution_y = W_, H_
    scene.cycles.samples = REQ.get('samples', 96); scene.cycles.use_denoising = True
    scene.view_settings.view_transform = REQ.get('view', 'Standard'); scene.view_settings.exposure = REQ.get('exposure', 0.0)
    # a studio: soft white light all round, and a white backdrop to the camera (as the store's photos are shot)
    w = scene.world; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes['Background']; bg.inputs['Color'].default_value = (1, 1, 1, 1); bg.inputs['Strength'].default_value = REQ.get('world', 0.3)
    lp = nt.nodes.new('ShaderNodeLightPath'); white = nt.nodes.new('ShaderNodeBackground'); white.inputs['Strength'].default_value = 1.0
    mixw = nt.nodes.new('ShaderNodeMixShader'); out = nt.nodes['World Output']
    nt.links.new(lp.outputs['Is Camera Ray'], mixw.inputs[0]); nt.links.new(bg.outputs[0], mixw.inputs[1]); nt.links.new(white.outputs[0], mixw.inputs[2]); nt.links.new(mixw.outputs[0], out.inputs['Surface'])
    for m in bpy.data.materials:   # in a photo the light is real: the baked shadow would count twice, so it reads as white here
        if not (m and m.use_nodes): continue
        for l in list(m.node_tree.links):
            if l.from_node.type == 'VERTEX_COLOR':
                sock = l.to_socket; m.node_tree.links.remove(l); sock.default_value = (1, 1, 1, 1)
    bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0, 0)); fl = bpy.context.object
    fm = bpy.data.materials.new('studio floor'); fm.use_nodes = True; fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.95, 0.95, 0.95, 1)
    fm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.9; fl.data.materials.append(fm)
    fl.is_shadow_catcher = True
    scene.render.film_transparent = False
    def light(name, loc, size, power):
        L = bpy.data.lights.new(name, 'AREA'); L.size = size; L.energy = power; ob = bpy.data.objects.new(name, L); scene.collection.objects.link(ob)
        ob.location = loc; d = Vector((0, 0, 0.45)) - Vector(loc); ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    k = REQ.get('light', 1.0); light('key', (-2.5, -3.5, 3.2), 3.0, 260 * k); light('fill', (3.2, -2.5, 1.8), 4.0, 110 * k); light('top', (0, 0.5, 4.0), 5.0, 120 * k)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam
    cam.data.sensor_fit = 'VERTICAL'
    B = lambda p: Vector((p[0], -p[2], p[1]))   # three.js (x, y, z) as Blender's (x, -z, y)
    os.makedirs(REQ['shotDir'], exist_ok=True)
    for s in REQ['shots']:
        cam.location = B(s['pos']); cam.rotation_euler = (B(s['at']) - B(s['pos'])).to_track_quat('-Z', 'Y').to_euler()
        cam.data.angle_y = math.radians(s['fov'])
        scene.render.filepath = os.path.join(REQ['shotDir'], s['name'] + '.png'); bpy.ops.render.render(write_still=True)
        say(f'photo {s["name"]}')
say('done')
