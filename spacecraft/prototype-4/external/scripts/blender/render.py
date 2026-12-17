# SpaceCraft v4 for visitors: a home's photoreal renders, made in Blender on this Mac (PD, 23 Nov 2026: "the entire visual
# to be rendered ... a token, and that is what gets utilised to create that"). Run headless by server/renders.mjs:
#   Blender -b --factory-startup -P render.py -- <home.glb> <home.glb.json> <request.json>
# The home comes as v3 draws it (server/bake-page.js SC4X_GLB: metres, glTF's Y up); its rooms, in plan feet, with the
# home's centre, say where each room is. The request says what to make:
#   { "kind": "rooms" | "snapshot" | "pano", "rooms": [labels] (rooms: every main room when none), "camera": { at, look } (a
#     snapshot: plan feet and height), "out": <folder>, "size": [w, h], "samples": n }
# Each image is written as <out>/<name>.jpg, and <out>/done.json lists them.
import bpy, sys, json, math, os, time
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
GLB, META, REQ = argv[0], json.load(open(argv[1])), json.load(open(argv[2]))
OUT = REQ['out']; os.makedirs(OUT, exist_ok=True)
FT = 0.3048
C = META['centre']; CX, CZ = C['ctrX'], C['ctrZ']; WALL_H = META.get('wallH', 9) * FT

def P(x, y, h=0.0):
    """A plan point (feet) at a height (metres) as Blender's: glTF's Y up becomes Blender's Z, its Z becomes -Y."""
    return Vector(((x - CX) * FT, -(y - CZ) * FT, h))

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=GLB)
scene = bpy.context.scene

# what is not the home: a ground or a sky as big as a field (the 3D view's backdrop)
for o in list(scene.objects):
    if o.type == 'MESH' and max(o.dimensions) > 60: bpy.data.objects.remove(o, do_unlink=True)

# what makes a render read as real rather than plastic: edges rounded a few millimetres (a made piece has no knife edge),
# fabric with a soft sheen and a fine weave, and nothing glossy that a cloth or a wall would not be
FABRIC = ('|fabric', 'fabric', 'velvet', 'linen', 'boucle', 'cotton', 'leatherette', 'upholster', 'cushion', 'curtain', 'rug', 'carpet')
for m in bpy.data.materials:
    if not m.use_nodes: continue
    nt_ = m.node_tree; pb = next((n for n in nt_.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not pb: continue
    nm_ = m.name.lower()
    src = pb.inputs['Normal'].links[0].from_socket if pb.inputs['Normal'].is_linked else None
    if any(k in nm_ for k in FABRIC):
        pb.inputs['Roughness'].default_value = max(0.88, pb.inputs['Roughness'].default_value)
        pb.inputs['Sheen Weight'].default_value = 0.8; pb.inputs['Sheen Roughness'].default_value = 0.45
        pb.inputs['Sheen Tint'].default_value = (1, 1, 1, 1)
        if src is None:   # a weave where the model carries none: a fine noise bump at thread scale
            tc = nt_.nodes.new('ShaderNodeTexCoord'); nz = nt_.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 900.0; nz.inputs['Detail'].default_value = 2.0
            bp = nt_.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.18; bp.inputs['Distance'].default_value = 0.0006
            nt_.links.new(tc.outputs['Object'], nz.inputs['Vector']); nt_.links.new(nz.outputs['Fac'], bp.inputs['Height']); src = bp.outputs['Normal']
    # bedding: soft folds across a comforter or a sheet and a quilt's stitch, or it reads as a board under the pillows
    if any(k in nm_ for k in ('comforter', 'sheet', 'duvet', 'bedspread', 'quilt')):
        tc = nt_.nodes.new('ShaderNodeTexCoord'); fold = nt_.nodes.new('ShaderNodeTexNoise'); fold.inputs['Scale'].default_value = 3.5; fold.inputs['Detail'].default_value = 1.5; fold.inputs['Distortion'].default_value = 1.2
        quilt = nt_.nodes.new('ShaderNodeTexWave'); quilt.wave_type = 'BANDS'; quilt.bands_direction = 'DIAGONAL'; quilt.inputs['Scale'].default_value = 14.0
        mx_ = nt_.nodes.new('ShaderNodeMath'); mx_.operation = 'MULTIPLY_ADD'; mx_.inputs[1].default_value = 0.08
        nt_.links.new(tc.outputs['Object'], fold.inputs['Vector']); nt_.links.new(tc.outputs['Object'], quilt.inputs['Vector'])
        nt_.links.new(quilt.outputs['Fac'], mx_.inputs[0]); nt_.links.new(fold.outputs['Fac'], mx_.inputs[2])
        bp2 = nt_.nodes.new('ShaderNodeBump'); bp2.inputs['Strength'].default_value = 0.55; bp2.inputs['Distance'].default_value = 0.012
        nt_.links.new(mx_.outputs['Value'], bp2.inputs['Height'])
        if src is not None: nt_.links.new(src, bp2.inputs['Normal'])
        src = bp2.outputs['Normal']
    # (a bevel node on every material rounded the edges but made a room take hours instead of a minute, for no visible gain: off unless asked)
    if REQ.get('bevel'):
        bv = nt_.nodes.new('ShaderNodeBevel'); bv.samples = 4; bv.inputs['Radius'].default_value = 0.004
        if src is not None: nt_.links.new(src, bv.inputs['Normal'])
        nt_.links.new(bv.outputs['Normal'], pb.inputs['Normal'])
    elif src is not None and not pb.inputs['Normal'].is_linked: nt_.links.new(src, pb.inputs['Normal'])

# a window's or a cabinet's glass: the 3D view draws it as a pale see-through sheet, which reads as frosted white here;
# clear glass in Cycles (transmission), so the window shows the view and the room shows its glass doors
for m in bpy.data.materials:
    pb = m.use_nodes and next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not pb or pb.inputs['Alpha'].is_linked: continue
    a = pb.inputs['Alpha'].default_value; r_, g_, b_ = pb.inputs['Base Color'].default_value[:3]
    if 0.05 < a < 0.75 and min(r_, g_, b_) > 0.45 and 'ceiling' not in m.name.lower():
        pb.inputs['Alpha'].default_value = 1.0; pb.inputs['Transmission Weight'].default_value = 1.0; pb.inputs['Roughness'].default_value = 0.03
        pb.inputs['IOR'].default_value = 1.45; pb.inputs['Base Color'].default_value = (0.92, 0.95, 0.95, 1)
        try: m.surface_render_method = 'DITHERED'
        except Exception: pass

# the engine: Cycles on the M5's GPU (Metal), denoised, filmic (the Showroom's photographs); or EEVEE, Blender's light mode
# (PD, 10 Dec 2026: a visitor's own room as a 360 view, quick). REQ engine: 'cycles' (default) or 'eevee'; samples: Cycles'
# samples (160) or EEVEE's (64); denoise: Cycles' denoiser (on)
ENGINE = REQ.get('engine', 'cycles')
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'METAL'; prefs.get_devices()
for d in prefs.devices: d.use = True
if ENGINE == 'eevee':
    names = bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items.keys()
    scene.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in names else 'BLENDER_EEVEE'
    ee = scene.eevee; ee.taa_render_samples = int(REQ.get('samples', 64))
    for k, v in (('use_raytracing', True), ('use_shadows', True), ('use_fast_gi', True), ('use_overscan', True), ('overscan_size', 10.0), ('shadow_ray_count', 2), ('shadow_step_count', 8)):
        try: setattr(ee, k, v)
        except Exception: pass
    try: ee.ray_tracing_options.resolution_scale = '1'; ee.ray_tracing_options.use_denoise = True
    except Exception: pass
    # (glass refracts in EEVEE only when the material asks for it)
    for m in bpy.data.materials:
        pb = m.use_nodes and next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if pb and pb.inputs['Transmission Weight'].default_value > 0.5:
            try: m.use_raytrace_refraction = True
            except Exception: pass
else:
    scene.render.engine = 'CYCLES'; scene.cycles.device = 'GPU'
    scene.cycles.samples = int(REQ.get('samples', 160)); scene.cycles.use_denoising = bool(REQ.get('denoise', True))
    scene.cycles.max_bounces = 8; scene.cycles.diffuse_bounces = 4; scene.cycles.glossy_bounces = 4; scene.cycles.transparent_max_bounces = 8
scene.view_settings.view_transform = 'AgX'; scene.view_settings.look = 'AgX - Medium High Contrast'; scene.view_settings.exposure = float(REQ.get('exposure', -0.1))
W, H = REQ.get('size', [1600, 1000]); scene.render.resolution_x, scene.render.resolution_y = W, H
scene.render.image_settings.file_format = 'JPEG'; scene.render.image_settings.quality = 90

# daylight through the windows: a sky and a low sun
world = bpy.data.worlds.new('sky'); scene.world = world; world.use_nodes = True
nt = world.node_tree; bg = nt.nodes['Background']; sky = nt.nodes.new('ShaderNodeTexSky'); sky.sky_type = 'NISHITA'
sky.sun_elevation = math.radians(32); sky.sun_rotation = math.radians(140); sky.air_density = 1.2; sky.dust_density = 1.5
nt.links.new(sky.outputs['Color'], bg.inputs['Color']); bg.inputs['Strength'].default_value = 0.35
# the sky the camera sees through a window, dimmer than the sky that lights the room: a window read as a white blowout
# (a camera ray, or one through glass, sees the view; every other ray the full sky)
view = nt.nodes.new('ShaderNodeBackground'); nt.links.new(sky.outputs['Color'], view.inputs['Color']); view.inputs['Strength'].default_value = 0.07
lp = nt.nodes.new('ShaderNodeLightPath'); seen = nt.nodes.new('ShaderNodeMath'); seen.operation = 'MAXIMUM'
nt.links.new(lp.outputs['Is Camera Ray'], seen.inputs[0]); nt.links.new(lp.outputs['Is Transmission Ray'], seen.inputs[1])
mix = nt.nodes.new('ShaderNodeMixShader'); nt.links.new(seen.outputs['Value'], mix.inputs['Fac']); nt.links.new(bg.outputs['Background'], mix.inputs[1]); nt.links.new(view.outputs['Background'], mix.inputs[2])
nt.links.new(mix.outputs['Shader'], nt.nodes['World Output'].inputs['Surface'])
sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 2.2; sun.angle = math.radians(2); sun.color = (1.0, 0.95, 0.88)
so = bpy.data.objects.new('sun', sun); so.rotation_euler = (math.radians(58), 0, math.radians(140)); scene.collection.objects.link(so)

# a ceiling over the home (the 3D view leaves it off, to look in from above) and a warm ceiling light in each room
ceil_mat = bpy.data.materials.new('ceiling'); ceil_mat.use_nodes = True
ceil_mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.92, 0.91, 0.88, 1); ceil_mat.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.9
rooms = META['rooms']
for r in rooms:
    if r['rtype'] in ('balcony',): continue
    c = P(r['x'] + r['w'] / 2, r['y'] + r['h'] / 2, WALL_H)
    # (a centimetre over the wall's top: level with a false ceiling's top, the two flickered black and orange)
    bpy.ops.mesh.primitive_plane_add(size=1, location=c + Vector((0, 0, 0.012))); pl = bpy.context.object; pl.scale = (r['w'] * FT, r['h'] * FT, 1); pl.data.materials.append(ceil_mat); pl.name = 'ceiling'
    L = bpy.data.lights.new('room', 'AREA'); L.shape = 'RECTANGLE'; L.size = max(0.4, r['w'] * FT * 0.45); L.size_y = max(0.4, r['h'] * FT * 0.45)
    L.energy = max(60.0, r['w'] * r['h'] * FT * FT * 12.0); L.color = (1.0, 0.93, 0.85)   # (warm white: 0.86/0.72 turned the wood salmon)
    lo = bpy.data.objects.new('room light', L); lo.location = c - Vector((0, 0, 0.5)); scene.collection.objects.link(lo)   # (under a false ceiling, so its recess is lit too)

# the 3D view's see-through shading at the ceiling (a recess's shadow, a cove's glow) is drawn by real light here
for o in list(scene.objects):
    if o.type != 'MESH': continue
    zc = min((o.matrix_world @ Vector(v)).z for v in o.bound_box)
    if zc < WALL_H - 0.45: continue
    see = False
    for slot in o.material_slots:
        m = slot.material; pb = m and m.use_nodes and m.node_tree.nodes.get('Principled BSDF')
        if pb and (pb.inputs['Alpha'].default_value < 0.999 or getattr(m, 'surface_render_method', '') == 'BLENDED'): see = True
    if see and o.name != 'ceiling': bpy.data.objects.remove(o, do_unlink=True)
    # (and what lies at the wall's top, the 3D view's own ceiling panels facing up, away from the light: the ceiling here covers it)
    elif not o.name.startswith('ceiling') and zc >= WALL_H - 0.02 and max(o.dimensions) > 0.3 and min(o.dimensions) < 0.01: bpy.data.objects.remove(o, do_unlink=True)
# a false ceiling's cove strip (a thin warm strip at the ceiling) glows, as its LED does
for o in scene.objects:
    if o.type != 'MESH' or o.location.z < 0 or min(o.dimensions) > 0.02 or max(o.dimensions) < 0.3: continue
    zc = (o.matrix_world @ Vector(o.bound_box[0])).z
    if zc < WALL_H - 0.7: continue
    for slot in o.material_slots:
        m = slot.material; pb = m and m.use_nodes and m.node_tree.nodes.get('Principled BSDF')
        if not pb: continue
        r_, g_, b_ = pb.inputs['Base Color'].default_value[:3]
        if r_ > 0.9 and g_ > 0.55 and b_ < 0.5: pb.inputs['Emission Color'].default_value = (1.0, 0.78, 0.5, 1); pb.inputs['Emission Strength'].default_value = 6.0
# what is outside the windows: the view from a flat a few floors up (the ground, tree tops, other towers), hazier the
# further it is, as air makes it; the camera saw a plain sky gradient before, which read as a set, not a home
def scenery(seed=7):
    import random as _r
    rng = _r.Random(seed); G = -16.0   # the ground, about five floors under the flat
    def haze_mat(name, col, rough=0.8, bricks=None):
        m = bpy.data.materials.new('view ' + name); m.use_nodes = True; nt_ = m.node_tree; pb = nt_.nodes['Principled BSDF']; pb.inputs['Roughness'].default_value = rough
        pb.inputs['Base Color'].default_value = col
        if bricks:   # a tower's windows: a grid of darker glass in its wall
            tc = nt_.nodes.new('ShaderNodeTexCoord'); br = nt_.nodes.new('ShaderNodeTexBrick'); br.offset = 0.0; br.inputs['Scale'].default_value = 1.0
            br.inputs['Brick Width'].default_value = 1.6; br.inputs['Row Height'].default_value = 3.1; br.inputs['Mortar Size'].default_value = 0.55
            br.inputs['Color1'].default_value = (0.08, 0.1, 0.12, 1); br.inputs['Color2'].default_value = (0.14, 0.16, 0.19, 1); br.inputs['Mortar'].default_value = col
            nt_.links.new(tc.outputs['Object'], br.inputs['Vector']); nt_.links.new(br.outputs['Color'], pb.inputs['Base Color'])
        cd = nt_.nodes.new('ShaderNodeCameraData'); mr = nt_.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 20.0; mr.inputs['From Max'].default_value = 420.0; mr.inputs['To Max'].default_value = 0.8
        em = nt_.nodes.new('ShaderNodeEmission'); em.inputs['Color'].default_value = (0.78, 0.83, 0.88, 1); em.inputs['Strength'].default_value = 0.55
        mx = nt_.nodes.new('ShaderNodeMixShader'); out = nt_.nodes['Material Output']
        nt_.links.new(cd.outputs['View Distance'], mr.inputs['Value']); nt_.links.new(mr.outputs['Result'], mx.inputs['Fac']); nt_.links.new(pb.outputs['BSDF'], mx.inputs[1]); nt_.links.new(em.outputs['Emission'], mx.inputs[2]); nt_.links.new(mx.outputs['Shader'], out.inputs['Surface'])
        return m
    def add(me_name, verts, faces, m, loc, scale=(1, 1, 1)):
        me = bpy.data.meshes.new(me_name); me.from_pydata(verts, [], faces); me.update(); o = bpy.data.objects.new('view ' + me_name, me); o.data.materials.append(m)
        o.location = loc; o.scale = scale; scene.collection.objects.link(o); return o
    cube = ([(-.5, -.5, 0), (.5, -.5, 0), (.5, .5, 0), (-.5, .5, 0), (-.5, -.5, 1), (.5, -.5, 1), (.5, .5, 1), (-.5, .5, 1)], [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
    add('ground', [(-600, -600, 0), (600, -600, 0), (600, 600, 0), (-600, 600, 0)], [(0, 1, 2, 3)], haze_mat('ground', (0.16, 0.19, 0.12, 1), 0.95), (0, 0, G))
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1.0); blob = bpy.context.object.data; bpy.data.objects.remove(bpy.context.object, do_unlink=True)
    greens = [haze_mat('tree %d' % i, c, 0.9) for i, c in enumerate([(0.05, 0.11, 0.04, 1), (0.08, 0.14, 0.05, 1), (0.1, 0.13, 0.06, 1)])]
    for g_ in greens:   # (leaves, not a smooth ball: a deep lumpy bump on every crown)
        nt_ = g_.node_tree; pb = nt_.nodes['Principled BSDF']; nz = nt_.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 3.0; nz.inputs['Detail'].default_value = 8.0
        bp = nt_.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 1.0; bp.inputs['Distance'].default_value = 0.6
        nt_.links.new(nz.outputs['Fac'], bp.inputs['Height']); nt_.links.new(bp.outputs['Normal'], pb.inputs['Normal'])
    for i in range(150):
        a = rng.uniform(0, 2 * math.pi); r = rng.uniform(22, 140); s = rng.uniform(2.5, 5.0); top = G + rng.uniform(7, 13); m_ = rng.choice(greens)
        for k in range(rng.randint(3, 6)):   # a crown of a few overlapping clumps
            o = bpy.data.objects.new('view tree', blob); o.data.materials.append(m_) if not blob.materials else None; o.material_slots[0].link = 'OBJECT'; o.material_slots[0].material = m_
            ss = s * rng.uniform(0.55, 0.9); o.location = (math.cos(a) * r + rng.uniform(-s, s) * 0.7, math.sin(a) * r + rng.uniform(-s, s) * 0.7, top - s * 0.8 + rng.uniform(-0.3, 0.5) * s)
            o.scale = (ss, ss * rng.uniform(0.8, 1.2), ss * 0.8); scene.collection.objects.link(o)
    walls = [(0.62, 0.6, 0.56, 1), (0.7, 0.68, 0.64, 1), (0.55, 0.52, 0.48, 1), (0.66, 0.62, 0.58, 1)]
    for i in range(46):
        a = rng.uniform(0, 2 * math.pi); r = rng.uniform(110, 380); w, d, h = rng.uniform(18, 34), rng.uniform(14, 26), rng.uniform(30, 85)
        vs = [(x * w, y * d, z * h) for x, y, z in cube[0]]   # (its size in the mesh, not the object's scale: the window grid is in metres)
        o = add('tower', vs, cube[1], haze_mat('tower %d' % i, rng.choice(walls), 0.7, True), (math.cos(a) * r, math.sin(a) * r, G)); o.rotation_euler.z = rng.uniform(0, math.pi)
if REQ.get('view', True): scenery()

# the stylist's pass: art, lamps, a rug, plants and the small things of a lived-in home (scripts/blender/staging.py), from
# the design's pieces; 3D only, never priced
STAGED = []; PIECES = []
if REQ.get('stage'):
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import staging
    st = json.load(open(REQ['stage'])) if isinstance(REQ['stage'], str) else REQ['stage']
    STAGED = staging.stage(scene, P, rooms, WALL_H, st.get('pieces', []), st.get('palettes', {}), st.get('seed', 'home'))
    PIECES = st.get('pieces', [])
    print('STAGED', len(STAGED)); [print('  ', x) for x in STAGED]
if not PIECES and REQ.get('pieces'): PIECES = REQ['pieces']   # the design's pieces without the stylist's pass (a visitor's render: only what the quote holds)

cam_data = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', cam_data); scene.collection.objects.link(cam); scene.camera = cam
cam_data.sensor_width = 36

def look(at, to, lens=16):
    """As an interior photographer shoots: the camera level, so the walls' and the units' verticals stay upright, and the
    frame moved up or down by the lens's shift instead of tilting the camera (a tilted wide lens leans every wall)."""
    cam.location = at; d = to - at; cam_data.lens = lens
    if not REQ.get('level', True): cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); cam_data.shift_y = 0; return
    flat = math.hypot(d.x, d.y); cam.rotation_euler = (math.pi / 2, 0, math.atan2(d.y, d.x) - math.pi / 2)
    cam_data.shift_y = max(-0.22, min(0.22, lens / cam_data.sensor_width * (d.z / max(flat, 0.1))))

EYE = float(REQ.get('eye', 1.3))   # (a photographer's height for a room: 1.5 m looked down on everything)
base = lambda label: label.split(' (')[0]
def parts_of(r):
    """A room drawn in parts (a bedroom and its strip, "M. Bedroom (2)") is one room to photograph."""
    return [x for x in rooms if base(x['label']) == base(r['label'])]

deps = bpy.context.evaluated_depsgraph_get()
def free(a, b):
    """How far the view from a to b runs before it meets something (metres)."""
    d = b - a; hit, loc, *_ = scene.ray_cast(deps, a, d.normalized(), distance=d.length)
    return (loc - a).length if hit else d.length
def room_camera(r):
    """At eye height, from a corner or a wall's middle of the room (all its parts), the one with the longest clear view across
    the room and room round it: never behind a tall unit or inside a piece (each spot tried by ray, the view and 8 ways round)."""
    ps = parts_of(r); x0 = min(p['x'] for p in ps); y0 = min(p['y'] for p in ps); x1 = max(p['x'] + p['w'] for p in ps); y1 = max(p['y'] + p['h'] for p in ps)
    big = max(ps, key=lambda p: p['w'] * p['h']); cx, cy = big['x'] + big['w'] / 2, big['y'] + big['h'] / 2
    inside = lambda x, y: any(p['x'] <= x <= p['x'] + p['w'] and p['y'] <= y <= p['y'] + p['h'] for p in ps)
    # what the room is for: the weighted middle of the pieces standing in it (a bed, a wardrobe, a sofa, the units), at
    # waist height; the camera sees that, from as far back as the room lets it
    tw, tx, ty = 0.0, 0.0, 0.0
    for o in scene.objects:
        if o.type != 'MESH': continue
        bb = [o.matrix_world @ Vector(v) for v in o.bound_box]; lo_ = Vector((min(v.x for v in bb), min(v.y for v in bb), min(v.z for v in bb))); hi_ = Vector((max(v.x for v in bb), max(v.y for v in bb), max(v.z for v in bb)))
        dim = hi_ - lo_; c3 = (lo_ + hi_) / 2
        if max(dim.x, dim.y) > 3.6 or dim.z > 2.6 or c3.z < 0.15 or c3.z > 2.1: continue
        vol = dim.x * dim.y * dim.z
        if vol < 0.03: continue
        px, py = c3.x / FT + CX, -c3.y / FT + CZ
        if not inside(px, py): continue
        tw += vol; tx += px * vol; ty += py * vol
    if tw > 0: cx, cy = tx / tw, ty / tw
    # the pieces' footprints (a door leaf, a bed, a unit): the camera stands in none of them
    boxes = []
    for o in scene.objects:
        if o.type != 'MESH': continue
        bb = [o.matrix_world @ Vector(v) for v in o.bound_box]; lo_ = Vector((min(v.x for v in bb), min(v.y for v in bb), min(v.z for v in bb))); hi_ = Vector((max(v.x for v in bb), max(v.y for v in bb), max(v.z for v in bb)))
        if max(hi_.x - lo_.x, hi_.y - lo_.y) > 3.6 or hi_.z < 1.0 and hi_.z - lo_.z < 0.05: continue
        if lo_.z > 2.0: continue
        boxes.append((lo_, hi_))
    def clear_of(p, e=0.25): return not any(lo_.x - e <= p.x <= hi_.x + e and lo_.y - e <= p.y <= hi_.y + e and lo_.z <= p.z <= hi_.z + 0.3 for lo_, hi_ in boxes)
    best = None
    for fx in (0.1, 0.3, 0.5, 0.7, 0.9):
        for fy in (0.1, 0.3, 0.5, 0.7, 0.9):
            if 0.3 <= fx <= 0.7 and 0.3 <= fy <= 0.7: continue
            x, y = x0 + (x1 - x0) * fx, y0 + (y1 - y0) * fy
            if not inside(x, y): continue
            a = P(x, y, EYE); b = P(cx, cy, 0.95)
            room = min(free(a, a + Vector((math.cos(t), math.sin(t), 0)) * 0.5) for t in [i * math.pi / 4 for i in range(8)])
            hip = min(free(a - Vector((0, 0, 0.6)), a - Vector((0, 0, 0.6)) + Vector((math.cos(t), math.sin(t), 0)) * 0.3) for t in [i * math.pi / 4 for i in range(8)])   # and at hip height: never inside a piece
            if room < 0.3 or hip < 0.18: continue
            dist = (b - a).length; view = free(a, b) / max(0.1, dist)
            # nothing filling the foreground: a fan of rays across the view (left to right, up and down) runs 1.2 m clear
            fwd = (b - a).normalized(); side = fwd.cross(Vector((0, 0, 1))).normalized(); up = side.cross(fwd)
            near = min(free(a, a + (fwd + side * sx + up * sy).normalized() * 1.2) for sx in (-0.45, 0, 0.45) for sy in (-0.3, 0, 0.25))
            edge = min(free(a, a + (fwd + side * sx + up * sy).normalized() * 0.9) for sx in (-1.0, -0.75, 0.75, 1.0) for sy in (-0.35, 0, 0.3))   # (a 16 mm lens sees 45 degrees either side)
            if near < 1.15 or edge < 0.85: continue
            score = (4 if view > 0.97 else view * 2) + min(dist, 5.0) * 0.8 + min(room, 0.6) + (0.4 if clear_of(a, 0.5) else 0)
            if not best or score > best[0]: best = (score, a, b + (b - a).normalized() * 0.6)
    if not best:
        # a room too small to stand in (a study with three doors into it): from its doorway, a step outside, looking in, as a
        # photographer shoots a small room
        for door in [o for o in r.get('ops', []) if o['type'] == 'door']:
            sd, c = door['side'], door['c']
            px, py = {'T': (r['x'] + c, r['y'] - 2.2), 'B': (r['x'] + c, r['y'] + r['h'] + 2.2), 'L': (r['x'] - 2.2, r['y'] + c), 'R': (r['x'] + r['w'] + 2.2, r['y'] + c)}[sd]
            a = P(px, py, EYE); b = P(cx, cy, 0.95)
            if free(a, b) > (b - a).length * 0.8: return a, b + (b - a).normalized() * 0.6
        return P(cx, cy, 1.45), P(cx + 1, cy, 1.2)
    return best[1], best[2]

def sun_into(r):
    """The sun in through the room's own window (or its door onto a balcony), low and a little across, so it lays a patch of
    light on the floor as a real morning does; a room with no opening to the sky keeps the sun as it was."""
    INTO = {'T': (0, 1), 'B': (0, -1), 'L': (1, 0), 'R': (-1, 0)}
    def outside(rr, o):
        px, py = {'T': (rr['x'] + o['c'], rr['y'] - 1.5), 'B': (rr['x'] + o['c'], rr['y'] + rr['h'] + 1.5), 'L': (rr['x'] - 1.5, rr['y'] + o['c']), 'R': (rr['x'] + rr['w'] + 1.5, rr['y'] + o['c'])}[o['side']]
        inside = [q for q in rooms if q['x'] <= px <= q['x'] + q['w'] and q['y'] <= py <= q['y'] + q['h']]
        return not inside or all(q['rtype'] == 'balcony' for q in inside)
    ops = [o for p in parts_of(r) for o in p.get('ops', []) if (o['type'] == 'window' or o['w'] > 4) and outside(p, o)]
    if not ops: return
    o = max(ops, key=lambda o: o['w']); ix, iy = INTO[o['side']]; el = math.radians(float(REQ.get('sun_el', 36))); skew = math.radians(28)
    hx, hy = ix * math.cos(skew) - iy * math.sin(skew), ix * math.sin(skew) + iy * math.cos(skew)
    dv = Vector((hx * math.cos(el), -hy * math.cos(el), -math.sin(el)))
    so.rotation_euler = dv.to_track_quat('-Z', 'Y').to_euler(); sun.energy = float(REQ.get('sun', 3.0))

def hero_camera(r):
    """Where a photographer stands, from the design's pieces: the room's main pieces (a bed; a sofa and its TV unit; a
    dining table) all in the frame, seen from the front at three-quarters (a bed from its foot side, a sofa from before it),
    from as far back as the room allows, at a spot with room to stand. None when the room has no main piece."""
    lab = base(r['label']); ps = parts_of(r)
    wide = r['rtype'] == 'living' and REQ.get('_wide')   # (an open living and dining space: from the other part only when its own has no spot)
    if wide: ps = [q for q in rooms if q['rtype'] == 'living']
    mine = [p for p in PIECES if base(p['room']) == lab]
    def piece_pt(p, h): return P(p['x'], p['y'], h)
    def front(p): t = math.radians(p.get('rot', 0)); return Vector((-math.sin(t), -math.cos(t), 0))   # a plan front (-back) as Blender's
    heroes = []
    for k in ('bed', 'sofa', 'dining', 'tv-unit'):
        for p in mine:
            if p['kind'] == k: heroes.append((piece_pt(p, 0.7), front(p) if k in ('bed', 'sofa') else None, k))
    if r['rtype'] == 'living' and lab == 'Dining': heroes = [h for h in heroes if h[2] == 'dining']
    if r['rtype'] == 'living' and lab != 'Dining': heroes = [h for h in heroes if h[2] == 'sofa']   # (the sofa and the TV unit face each other: no frame in a small room holds both)
    if not heroes: return None
    tgt = sum((h[0] for h in heroes), Vector()) / len(heroes)
    bed = next((p for p in mine if p['kind'] == 'bed'), None)
    if bed:   # (a bed framed on its headboard wall, the art and the lamps, the bed low in the frame: aimed at its middle, its foot filled the picture)
        t_ = math.radians(bed.get('rot', 0)); tgt = P(bed['x'], bed['y'], 0.7) + Vector((math.sin(t_), math.cos(t_), 0)) * (bed['d'] * 0.35)
    ins = 0.4 / FT; best = None
    for q in ps:
        pts = []
        for i in range(int(q['w'] / 1.0) + 1): pts += [(q['x'] + min(max(i * 1.0, ins), q['w'] - ins), q['y'] + ins), (q['x'] + min(max(i * 1.0, ins), q['w'] - ins), q['y'] + q['h'] - ins)]
        for i in range(int(q['h'] / 1.0) + 1): pts += [(q['x'] + ins, q['y'] + min(max(i * 1.0, ins), q['h'] - ins)), (q['x'] + q['w'] - ins, q['y'] + min(max(i * 1.0, ins), q['h'] - ins))]
        for (x, y) in pts:
            a = P(x, y, EYE)
            if min(free(a, a + Vector((math.cos(t), math.sin(t), 0)) * 0.35) for t in [i * math.pi / 4 for i in range(8)]) < 0.3: continue
            hip = a - Vector((0, 0, 0.6))
            if min(free(hip, hip + Vector((math.cos(t), math.sin(t), 0)) * 0.25) for t in [i * math.pi / 4 for i in range(8)]) < 0.2: continue
            look_d = (tgt - a); look_d.z = 0; dist = look_d.length
            if dist < 1.6: continue
            ok, sc = True, min(dist, 6.0)
            for hp, f, k in heroes:
                v = hp - a; v2 = Vector((v.x, v.y, 0))
                if math.degrees(v2.angle(look_d)) > 38: ok = False; break      # (an 18 mm lens holds 45 degrees either side)
                if free(a, hp) < (hp - a).length * 0.85: ok = False; break      # (nothing between the camera and the piece)
                if f is not None:
                    c = (-v2.normalized()).dot(f)
                    if c < 0.15: ok = False; break                              # (never behind a bed or a sofa)
                    sc += 2.5 - abs(c - 0.72) * 4
            if ok and (not best or sc > best[0]): best = (sc, a, tgt)
    if not best:
        if r['rtype'] == 'living' and not wide: REQ['_wide'] = True; got = hero_camera(r); REQ.pop('_wide', None); return got
        return None
    a, t = best[1], best[2]; return a, Vector((t.x, t.y, 1.05 if bed else 0.95)) + (Vector((t.x, t.y, 0)) - Vector((a.x, a.y, 0))).normalized() * 0.6

MAIN = ('living', 'bed', 'kitchen', 'study', 'dress')
done = []
def shoot(name, label=None):
    scene.render.filepath = os.path.join(OUT, name + '.jpg'); t = time.time()
    bpy.ops.render.render(write_still=True); done.append({ 'name': name, 'file': name + '.jpg', 's': round(time.time() - t, 1), **({ 'label': label } if label else {}) }); print('RENDERED', name, done[-1]['s'])

kind = REQ.get('kind', 'rooms')
if kind == 'rooms':
    want = REQ.get('rooms') or [r['label'] for r in rooms if r['rtype'] in MAIN and not r['label'].endswith(')')]
    for r in rooms:
        if r['label'] not in want: continue
        sun_into(r); hc = hero_camera(r) if PIECES else None
        at, to = hc or room_camera(r); look(at, to, 18 if hc else (17 if r['w'] * r['h'] < 180 else 20)); print('CAMERA', r['label'], 'hero' if hc else 'room')
        shoot(r['label'].lower().replace(' ', '-').replace('.', ''), r['label'])
elif kind == 'snapshot':
    c = REQ['camera']; look(P(c['at'][0], c['at'][1], c.get('h', 1.45)), P(c['look'][0], c['look'][1], c.get('lookH', 1.2)), c.get('lens', 20)); shoot(REQ.get('name', 'snapshot'))
elif kind == 'pano':
    # a room as a 360 view a visitor looks round and walks on from (PD, 10 Dec 2026: "photoreal images joined into a walkable
    # space", as Homestyler's and Coohom's tours): equirectangular, the middle of the picture the plan's up (yaw 0), yaw growing
    # to the right; from eye height at a good spot (stand); Cycles' own 360 camera, or EEVEE's six views stitched into one.
    # REQ: rooms (labels), width (4096: the picture is width x width/2), eye (1.5 m), pieces (the design's, plan feet: where
    # the beds and sofas are), quality (JPEG, 85). done.json: each view's file, where it stands (plan feet) and faces first
    PW = int(REQ.get('width', 4096)); EYE_P = float(REQ.get('eye', 1.5)); QUAL = int(REQ.get('quality', 85))
    scene.render.image_settings.quality = QUAL
    want = REQ.get('rooms') or [r['label'] for r in rooms if r['rtype'] in MAIN and not r['label'].endswith(')')]
    def yaw_of(px, py): return round(math.degrees(math.atan2(px, -py)), 1)   # a plan direction as a yaw (0: the plan's up)
    def foot(p):
        t = math.radians(p.get('rot', 0)); c, s_ = abs(math.cos(t)), abs(math.sin(t)); hw = (p['w'] * c + p['d'] * s_) / 2 / FT; hd = (p['w'] * s_ + p['d'] * c) / 2 / FT
        return (p['x'] - hw, p['y'] - hd, p['x'] + hw, p['y'] + hd)
    FP = [foot(p) for p in PIECES if p.get('z', 0) <= 1.2 and p['kind'] not in ('fan', 'ac', 'curtain', 'light')]
    def free_at(x, y, m): return all(not (a - m <= x <= c + m and b - m <= y <= d + m) for a, b, c, d in FP)
    def clear(x, y):
        """Room to stand at a plan point: nothing within 0.35 m at the eye and at the hip, and the floor under it (never on a bed)."""
        a = P(x, y, EYE_P); hip = P(x, y, 0.9)
        if min(free(a, a + Vector((math.cos(t), math.sin(t), 0)) * 0.35) for t in [i * math.pi / 4 for i in range(8)]) < 0.33: return False
        if min(free(hip, hip + Vector((math.cos(t), math.sin(t), 0)) * 0.3) for t in [i * math.pi / 4 for i in range(8)]) < 0.28: return False
        return free(a, P(x, y, 0.0)) > EYE_P - 0.08
    def stand(r):
        """Where the view stands and which way it first faces (after the Showroom's tour, showroom/studio/tour/flat.py): a
        bedroom out from the bed's foot, facing its headboard; any other room at its most open spot (far from the pieces and
        the walls, near its middle), facing its pieces."""
        ps = parts_of(r) if not r['label'].endswith(')') else [r]
        inside = lambda x, y, e: any(q['x'] + e <= x <= q['x'] + q['w'] - e and q['y'] + e <= y <= q['y'] + q['h'] - e for q in ps)
        mine = [p for p in PIECES if base(p['room']) == base(r['label'])]
        bed = next((p for p in mine if p['kind'] == 'bed'), None)
        if bed:
            t = math.radians(bed.get('rot', 0)); fx, fy = -math.sin(t), math.cos(t)   # its front, in plan
            for mg, ks in ((0.8, (3.0, 2.6, 2.2, 1.8, 1.5)), (0.45, (1.5, 1.2, 1.0))):
                for k in ks:
                    x, y = bed['x'] + fx * (bed['d'] / FT / 2 + k), bed['y'] + fy * (bed['d'] / FT / 2 + k)
                    if inside(x, y, 0.8) and free_at(x, y, mg) and clear(x, y): return x, y, yaw_of(-fx, -fy)
        q = max(ps, key=lambda q: q['w'] * q['h']); cx, cy = q['x'] + q['w'] / 2, q['y'] + q['h'] / 2
        own = [p for p in mine if inside(p['x'], p['y'], 0)]   # one part of a living space faces its own pieces, not the whole space's
        heavy = [p for p in (own or mine) if p['kind'] in ('sofa', 'dining', 'tv-unit', 'cabinet', 'wardrobe', 'bed', 'desk', 'vanity')] or own or mine
        best = None
        # well clear of the pieces (feet) in the room; then, for one part of a living space too small for that, up to 4 ft out
        # into the rest of the space (still looking at this part's pieces); else as clear as the room allows
        space = parts_of(r); near = lambda x, y: any(z['x'] - 4 <= x <= z['x'] + z['w'] + 4 and z['y'] - 4 <= y <= z['y'] + z['h'] + 4 for z in ps)
        tries = [(ps, 1.5)] + ([(space, 1.5)] if len(space) > len(ps) else []) + [(ps, 0.6)]
        for where, gap in tries:
            for z in where:
                for i in range(1, 14):
                    for j in range(1, 14):
                        x = z['x'] + z['w'] * i / 14; y = z['y'] + z['h'] * j / 14
                        if not any(w['x'] + 1 <= x <= w['x'] + w['w'] - 1 and w['y'] + 1 <= y <= w['y'] + w['h'] - 1 for w in where) or not near(x, y): continue
                        dw = min(x - z['x'], z['x'] + z['w'] - x, y - z['y'], z['y'] + z['h'] - y) if z in ps else 3
                        dp = min([max(a - x, x - c, b - y, y - d) if not (a <= x <= c and b <= y <= d) else -1 for a, b, c, d in FP] + [99])
                        if dp < gap: continue
                        score = min(dw, 3) + min(dp, 3) * 1.5 - math.hypot(x - cx, y - cy) * 0.3
                        if not best or score > best[0]:
                            if clear(x, y): best = (score, x, y)
            if best: break
        x, y = (best[1], best[2]) if best else (cx, cy)
        if heavy:   # towards the pieces, each by its size (a dining table more than the crockery unit beside it)
            wt = [max(p['w'] * p['d'], 0.05) for p in heavy]; W = sum(wt)
            hx = sum(p['x'] * w for p, w in zip(heavy, wt)) / W - x; hy = sum(p['y'] * w for p, w in zip(heavy, wt)) / W - y
            if math.hypot(hx, hy) > 0.5: return x, y, yaw_of(hx, hy)
        return x, y, 0.0
    def eevee_pano(at, path):
        """EEVEE has no 360 camera: six square views, 90 degrees each, stitched into one equirectangular picture (numpy)."""
        import numpy as np
        S = max(512, int(PW / 4 * 1.08)); scene.render.resolution_x = scene.render.resolution_y = S; scene.render.image_settings.file_format = 'PNG'
        cam_data.type = 'PERSP'; cam_data.sensor_fit = 'HORIZONTAL'; cam_data.angle = math.pi / 2; cam_data.shift_x = cam_data.shift_y = 0; cam.location = at
        faces = []
        for k, rot in enumerate([(90, 0, 0), (90, 0, -90), (90, 0, 180), (90, 0, 90), (180, 0, 0), (0, 0, 0)]):   # +Y, +X, -Y, -X, up, down
            cam.rotation_euler = tuple(math.radians(a) for a in rot); bpy.context.view_layer.update()
            f = os.path.join(OUT, '_face%d.png' % k); scene.render.filepath = f; bpy.ops.render.render(write_still=True); print('FACE', k + 1, 6)
            im = bpy.data.images.load(f); px = np.empty(S * S * 4, dtype=np.float32); im.pixels.foreach_get(px); bpy.data.images.remove(im); os.remove(f)
            R = np.array(cam.matrix_world.to_3x3(), dtype=np.float64)
            faces.append((px.reshape(S, S, 4)[:, :, :3], R))
        Wd, Hd = PW, PW // 2
        lon = (np.arange(Wd) + 0.5) / Wd * 2 * np.pi - np.pi; lat = np.pi / 2 - (np.arange(Hd) + 0.5) / Hd * np.pi
        LON, LAT = np.meshgrid(lon, lat); D = np.stack([np.sin(LON) * np.cos(LAT), np.cos(LON) * np.cos(LAT), np.sin(LAT)], -1)   # Blender's frame: yaw 0 is +Y
        out = np.zeros((Hd, Wd, 3), dtype=np.float32); best = np.full((Hd, Wd), -1.0)
        for img, R in faces:
            L = D @ R   # into the camera's frame (R's columns are its axes): x right, y up, -z ahead
            fwd = -L[..., 2]; ok = fwd > 1e-6
            u = np.where(ok, L[..., 0] / np.maximum(fwd, 1e-6), 9); v = np.where(ok, L[..., 1] / np.maximum(fwd, 1e-6), 9)
            m = ok & (np.abs(u) <= 1.0) & (np.abs(v) <= 1.0) & (fwd > best)
            if not m.any(): continue
            fx = (u[m] + 1) / 2 * (S - 1); fy = (v[m] + 1) / 2 * (S - 1)   # (Blender's rows run bottom up, as v does)
            x0 = np.floor(fx).astype(int); y0 = np.floor(fy).astype(int); x1 = np.minimum(x0 + 1, S - 1); y1 = np.minimum(y0 + 1, S - 1); ax = (fx - x0)[:, None]; ay = (fy - y0)[:, None]
            out[m] = (img[y0, x0] * (1 - ax) + img[y0, x1] * ax) * (1 - ay) + (img[y1, x0] * (1 - ax) + img[y1, x1] * ax) * ay
            best[m] = fwd[m]
        rgba = np.concatenate([out[::-1], np.ones((Hd, Wd, 1), dtype=np.float32)], -1)   # (rows bottom up again, for Blender)
        im = bpy.data.images.new('pano', Wd, Hd, alpha=False); im.colorspace_settings.name = 'sRGB'; im.pixels.foreach_set(rgba.ravel())
        im.file_format = 'JPEG'; im.save(filepath=path, quality=QUAL); bpy.data.images.remove(im)
    for label in want:
        r = next((x for x in rooms if x['label'] == label), None)
        if not r: print('NO ROOM', label); continue
        sun_into(r); x, y, face = stand(r); at = P(x, y, EYE_P); name = '360-' + label.lower().replace(' ', '-').replace('.', '').replace('(', '').replace(')', '')
        path = os.path.join(OUT, name + '.jpg'); t = time.time(); print('PANO', label, round(x, 2), round(y, 2), 'faces', face)
        if ENGINE == 'eevee': eevee_pano(at, path)
        else:
            cam_data.type = 'PANO'; cam_data.panorama_type = 'EQUIRECTANGULAR'; scene.render.resolution_x, scene.render.resolution_y = PW, PW // 2
            cam.location = at; cam.rotation_euler = (math.radians(90), 0, 0); scene.render.image_settings.file_format = 'JPEG'
            scene.render.filepath = path; bpy.ops.render.render(write_still=True)
        done.append({ 'name': name, 'file': name + '.jpg', 'label': label, 'at': [round(x, 3), round(y, 3)], 'eye': EYE_P, 'face': face, 's': round(time.time() - t, 1) }); print('RENDERED', name, done[-1]['s'])

json.dump({ 'kind': kind, 'images': done }, open(os.path.join(OUT, 'done.json'), 'w'))
