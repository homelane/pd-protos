# Staging: what a stylist brings to a photo shoot, so a render reads as a lived-in home and not an empty set (PD, 23 Nov
# 2026: "putting in every piece that makes it amazing and real in a light way ... once it's built for something, it's easy
# to build that structure out"). Used by render.py when the request carries the design's pieces ("stage").
#
# What it is, and is not:
# - 3D only, in the render only. Never priced, never in a quote, never a catalogue piece: art, lamps, books, vases, plants,
#   a rug, a pendant over the dining table, a kettle, switch plates. It adds no furniture (a bedside table or a coffee
#   table is the design's, or none).
# - Every prop is made here from a few lines of geometry (nothing downloaded, nothing to serve), coloured from the room's
#   style (its palette in the request), placed by the rules below from the design's pieces (where the bed, the sofa, the TV
#   unit, the dining table and the worktops are) and checked against the scene by ray before it is put down: a prop never
#   stands in a piece, a doorway or a wall.
# - The numbers are in STAGE (one place); a rule is a function named for what it dresses.
import bpy, math, random
from mathutils import Vector

STAGE = {
    'art_gap_m': 0.25,          # from a headboard's or a sofa's top to the frame's bottom
    'art_min_bottom_m': 1.15,   # a frame's bottom never under this
    'art_share': 0.6,           # a frame (or a pair) spans this share of the bed or sofa under it
    'art_max_w_m': 1.4,
    'rug_bed_out_m': 0.55,      # a bed's rug shows this much either side and at the foot
    'rug_bed_under': 0.62,      # and runs this share of the bed's length under it
    'rug_living_max_m': (2.4, 1.7),
    'corner_inset_m': 0.38,     # a floor plant's centre from the two walls of its corner
    'door_clear_m': 0.45,       # nothing on the floor within this of a door's opening
    'pendant_drop_m': 0.72,     # a pendant's bottom over the dining table top
    'lamp_w': 18.0,             # a table lamp's bulb (Blender watts), warm
    'floor_lamp_w': 28.0,
    'pendant_w': 45.0,
    'warm': (1.0, 0.72, 0.45),  # 2700 K
    'switch_h_m': 1.2,
    'kitchen_back_m': 0.14,     # a counter prop's centre from the backsplash
}

FT = 0.3048
WARM_NEUTRALS = ['#e9e1d3', '#c9b79c', '#8c7a64', '#3d3a36', '#b5653f', '#6f7d5c', '#d8c3a0', '#2f3b46']

def hexc(h, a=1.0):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (a,)

# ------------------------------------------------------------------------------------------------- materials
_mats = {}
def mat(key, color, rough=0.5, metal=0.0, sheen=0.0, trans=0.0, emit=None, emit_s=0.0, coat=0.0, sss=0.0):
    k = (key, color, rough, metal, sheen, trans, emit, emit_s, coat)
    if k in _mats: return _mats[k]
    m = bpy.data.materials.new('stage ' + key); m.use_nodes = True; pb = m.node_tree.nodes['Principled BSDF']
    pb.inputs['Base Color'].default_value = hexc(color) if isinstance(color, str) else color
    pb.inputs['Roughness'].default_value = rough; pb.inputs['Metallic'].default_value = metal
    if sheen: pb.inputs['Sheen Weight'].default_value = sheen; pb.inputs['Sheen Roughness'].default_value = 0.5
    if trans: pb.inputs['Transmission Weight'].default_value = trans; pb.inputs['IOR'].default_value = 1.45
    if coat: pb.inputs['Coat Weight'].default_value = coat
    if sss: pb.inputs['Subsurface Weight'].default_value = sss
    if emit: pb.inputs['Emission Color'].default_value = hexc(emit) if isinstance(emit, str) else emit; pb.inputs['Emission Strength'].default_value = emit_s
    _mats[k] = m; return m

def bump(m, scale=300.0, strength=0.15, kind='noise'):
    """A fine surface (a weave, a glaze's ripple, a pile) on a material."""
    nt = m.node_tree; pb = nt.nodes['Principled BSDF']; tc = nt.nodes.new('ShaderNodeTexCoord')
    t = nt.nodes.new('ShaderNodeTexNoise' if kind == 'noise' else 'ShaderNodeTexWave'); t.inputs['Scale'].default_value = scale
    if kind == 'noise': t.inputs['Detail'].default_value = 3.0
    b = nt.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value = strength; b.inputs['Distance'].default_value = 0.001
    nt.links.new(tc.outputs['Object'], t.inputs['Vector']); nt.links.new(t.outputs['Fac'], b.inputs['Height']); nt.links.new(b.outputs['Normal'], pb.inputs['Normal'])
    return m

def wood(key, base='#9a7350', grain=1.0):
    """Oak or walnut: a ring grain along the piece, a little colour in it."""
    m = mat('wood ' + key + base, base, 0.55)
    nt = m.node_tree; pb = nt.nodes['Principled BSDF']; tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (1.0, 14.0 * grain, 1.0)
    w = nt.nodes.new('ShaderNodeTexWave'); w.wave_type = 'RINGS'; w.inputs['Scale'].default_value = 6.0; w.inputs['Distortion'].default_value = 6.0; w.inputs['Detail'].default_value = 4.0
    ramp = nt.nodes.new('ShaderNodeValToRGB'); c = hexc(base); ramp.color_ramp.elements[0].color = tuple(x * 0.72 for x in c[:3]) + (1,); ramp.color_ramp.elements[1].color = tuple(min(1, x * 1.12) for x in c[:3]) + (1,)
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], w.inputs['Vector']); nt.links.new(w.outputs['Fac'], ramp.inputs['Fac']); nt.links.new(ramp.outputs['Color'], pb.inputs['Base Color'])
    return m

def art_material(key, palette, rng):
    """An abstract print in the room's colours: soft colour fields, blocks or a line study, on a cotton paper."""
    m = bpy.data.materials.new('stage art ' + key); m.use_nodes = True; nt = m.node_tree; pb = nt.nodes['Principled BSDF']; pb.inputs['Roughness'].default_value = 0.85
    tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Location'].default_value = (rng.random() * 9, rng.random() * 9, rng.random() * 9)
    style = rng.choice(['wash', 'blocks', 'arcs'])
    if style == 'wash':
        t = nt.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 1.6; t.inputs['Detail'].default_value = 6.0; t.inputs['Distortion'].default_value = 0.6; out = t.outputs['Fac']
    elif style == 'blocks':
        t = nt.nodes.new('ShaderNodeTexVoronoi'); t.inputs['Scale'].default_value = 2.2; t.inputs['Randomness'].default_value = 0.9; out = t.outputs['Distance']
    else:
        t = nt.nodes.new('ShaderNodeTexWave'); t.wave_type = 'RINGS'; t.inputs['Scale'].default_value = 1.1; t.inputs['Distortion'].default_value = 1.5; out = t.outputs['Fac']
    ramp = nt.nodes.new('ShaderNodeValToRGB'); cr = ramp.color_ramp
    if style == 'blocks': cr.interpolation = 'CONSTANT'
    # (a style's palette is mostly soft: one deep colour in every print, or it reads as a blank card on the wall)
    cols = ['#efe8dc'] + rng.sample(palette, min(2, len(palette))) + [rng.choice(['#2f3b46', '#3d3a36', '#7a4a32', '#4b5a3c'])]
    while len(cr.elements) < len(cols): cr.elements.new(0.5)
    for i, (e, c) in enumerate(zip(cr.elements, cols)): e.position = i / (len(cols) - 1) * 0.85 + (0.05 if i else 0); e.color = hexc(c)
    nt.links.new(tc.outputs['Generated'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], t.inputs['Vector']); nt.links.new(out, ramp.inputs['Fac']); nt.links.new(ramp.outputs['Color'], pb.inputs['Base Color'])
    return bump(m, 900.0, 0.08)

# ------------------------------------------------------------------------------------------------- geometry
COLL = None
def obj(name, verts, faces, m, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    if smooth:
        for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new('stage ' + name, me); o.data.materials.append(m); COLL.objects.link(o); return o

def box(name, w, d, h, m, bevel=0.004):
    x, y = w / 2, d / 2
    v = [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0), (-x, -y, h), (x, -y, h), (x, y, h), (-x, y, h)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    o = obj(name, v, f, m, smooth=False)
    if bevel: b = o.modifiers.new('bevel', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'NONE'
    return o

def lathe(name, prof, m, n=40, cap=True):
    """A turned piece (a vase, a bowl, a lamp's base) from its profile [(radius, height)], bottom to top."""
    v, f = [], []
    for r, z in prof:
        for i in range(n): a = 2 * math.pi * i / n; v.append((r * math.cos(a), r * math.sin(a), z))
    for j in range(len(prof) - 1):
        for i in range(n): a, b = j * n + i, j * n + (i + 1) % n; f.append((a, b, b + n, a + n))
    if cap and prof[0][0] > 0: v.append((0, 0, prof[0][1])); c = len(v) - 1; f += [(c, (i + 1) % n, i) for i in range(n)]
    return obj(name, v, f, m)

def put(o, at, face=Vector((0, 1, 0)), parent=None):
    """At a Blender point, its local +Y turned toward face (a Blender direction on the floor)."""
    o.location = at; o.rotation_euler = (0, 0, math.atan2(-face.x, face.y)); return o

def group(parts, at, face):
    for p in parts:
        loc = p.location.copy(); rz = math.atan2(-face.x, face.y); c, s = math.cos(rz), math.sin(rz)
        p.location = at + Vector((loc.x * c - loc.y * s, loc.x * s + loc.y * c, loc.z)); p.rotation_euler.z += rz
    return parts

# ------------------------------------------------------------------------------------------------- props
def book_stack(rng, palette, n=None):
    n = n or rng.randint(2, 4); parts = []; z = 0.0
    for i in range(n):
        w, d, h = rng.uniform(0.17, 0.26), rng.uniform(0.13, 0.19), rng.uniform(0.018, 0.035)
        cov = mat('cover', rng.choice(palette + ['#2b2b2b', '#e6dfd2']), 0.6)
        b = box('book', w, d, h, cov, 0.002); b.location = (rng.uniform(-0.012, 0.012), rng.uniform(-0.01, 0.01), z); b.rotation_euler.z = rng.uniform(-0.12, 0.12)
        pg = box('pages', w - 0.008, d - 0.004, h - 0.004, mat('pages', '#efe9dc', 0.8), 0.001); pg.location = b.location + Vector((0.004, 0, 0.002)); pg.rotation_euler.z = b.rotation_euler.z
        parts += [b, pg]; z += h
    return parts, z

def vase(rng, color, tall=None):
    tall = tall or rng.uniform(0.18, 0.32); w = tall * rng.uniform(0.28, 0.42)
    shape = rng.choice([[(0.6, 0), (0.95, 0.15), (1.0, 0.45), (0.7, 0.8), (0.4, 0.95), (0.45, 1.0)], [(0.55, 0), (0.9, 0.2), (0.95, 0.6), (0.6, 0.9), (0.62, 1.0)], [(0.8, 0), (1.0, 0.1), (0.85, 0.7), (0.5, 0.95), (0.55, 1.0)]])
    glaze = rng.random() < 0.5
    m = bump(mat('ceramic', color, 0.25 if glaze else 0.75, coat=0.6 if glaze else 0.0), 60.0, 0.05)
    return lathe('vase', [(w * r, tall * z) for r, z in shape], m), tall

def stems(rng, at_top, n=5, h=0.35):
    """Dried stems or eucalyptus in a vase: thin curved stalks with small leaves."""
    parts = []; leaf_m = mat('leaf dry', rng.choice(['#8a8f6a', '#b7a27c', '#6f7a5a']), 0.7, sss=0.1)
    for i in range(n):
        a = rng.uniform(0, 2 * math.pi); lean = rng.uniform(0.08, 0.25); hh = h * rng.uniform(0.8, 1.2)
        tip = Vector((math.cos(a) * lean * hh, math.sin(a) * lean * hh, hh))
        for k in range(7):
            t = (k + 1) / 8; p = Vector((tip.x * t * t, tip.y * t * t, tip.z * t)) + at_top
            lf = lathe('leaf', [(0.0, -0.012), (0.011, 0.0), (0.0, 0.014)], leaf_m, n=6, cap=False); lf.scale = (1, 0.25, 1)
            lf.location = p; lf.rotation_euler = (rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(0, 6.3)); parts.append(lf)
    return parts

def bowl(rng, color, r=None):
    r = r or rng.uniform(0.1, 0.16); m = mat('bowl', color, 0.35, coat=0.4)
    return lathe('bowl', [(r * 0.45, 0), (r * 0.8, r * 0.18), (r, r * 0.5), (r * 0.96, r * 0.52), (r * 0.76, r * 0.2), (0, r * 0.08)], m)

def fruit_bowl(rng):
    parts = [bowl(rng, '#e9e3d7', 0.14)]; cols = ['#e07b1f', '#f0b429', '#7a9a2e', '#c0392b']
    for i in range(6):
        a = i * 1.05 + rng.random() * 0.3; rr = 0.06 if i < 5 else 0.0
        f = lathe('fruit', [(0.0, -0.035), (0.03, -0.025), (0.037, 0.0), (0.03, 0.025), (0.0, 0.034)], mat('fruit', rng.choice(cols), 0.45, sss=0.15), n=16)
        f.location = (math.cos(a) * rr, math.sin(a) * rr, 0.06 + (0.03 if i == 5 else 0)); parts.append(f)
    return parts

def table_lamp(rng, palette, light_w):
    base_c = rng.choice(['#d9cfc0', '#3a3632', '#b07a4f', '#8f9a86'])
    h = rng.uniform(0.42, 0.52)
    base = lathe('lamp base', [(0.06, 0), (0.08, 0.03), (0.085, 0.12), (0.06, 0.2), (0.012, 0.24), (0.012, h * 0.62)], bump(mat('lamp base', base_c, 0.3, coat=0.5), 80.0, 0.03))
    sh = mat('lamp shade', '#f1e8d8', 0.9, sheen=0.5, sss=0.35, emit=(1.0, 0.86, 0.66, 1), emit_s=1.4)
    shade = lathe('lamp shade', [(0.15, h * 0.58), (0.15, h * 0.62), (0.13, h), (0.128, h)], sh, n=48, cap=False)
    L = bpy.data.lights.new('lamp', 'POINT'); L.energy = light_w; L.color = STAGE['warm']; L.shadow_soft_size = 0.05
    lo = bpy.data.objects.new('stage lamp light', L); COLL.objects.link(lo); lo.location = (0, 0, h * 0.78)
    return [base, shade, lo]

def floor_lamp(rng):
    m = mat('lamp metal', rng.choice(['#1f1d1b', '#b08d57']), 0.35, metal=1.0); h = 1.55
    parts = [lathe('floor lamp base', [(0.14, 0), (0.14, 0.02), (0.02, 0.03)], m), lathe('floor lamp pole', [(0.011, 0.02), (0.011, h - 0.25)], m, n=12, cap=False)]
    parts.append(lathe('floor lamp shade', [(0.22, h - 0.32), (0.22, h - 0.29), (0.19, h), (0.188, h)], mat('floor shade', '#efe5d3', 0.9, sheen=0.5, sss=0.35, emit=(1.0, 0.86, 0.66, 1), emit_s=1.2), n=48, cap=False))
    L = bpy.data.lights.new('floor lamp', 'POINT'); L.energy = STAGE['floor_lamp_w']; L.color = STAGE['warm']; L.shadow_soft_size = 0.06
    lo = bpy.data.objects.new('stage floor lamp light', L); COLL.objects.link(lo); lo.location = (0, 0, h - 0.15); parts.append(lo)
    return parts

def pendant(rng, at_bottom, ceiling_z):
    style = rng.choice(['dome', 'rattan']); r = 0.24 if style == 'dome' else 0.27
    m = mat('pendant ' + style, '#1d1c1b' if style == 'dome' else '#b48a5a', 0.4 if style == 'dome' else 0.8, metal=0.8 if style == 'dome' else 0.0)
    if style == 'rattan': bump(m, 120.0, 0.6, 'wave')
    sh = lathe('pendant', [(r, 0), (r * 0.96, r * 0.25), (r * 0.75, r * 0.55), (r * 0.35, r * 0.72), (0.03, r * 0.78)], m, n=56, cap=False)
    inner = lathe('pendant inside', [(r * 0.985, 0.002), (r * 0.94, r * 0.24), (r * 0.74, r * 0.53)], mat('pendant in', '#f4efe6', 0.6), n=56, cap=False)
    cord = lathe('cord', [(0.003, r * 0.75), (0.003, ceiling_z - at_bottom.z)], mat('cord', '#151515', 0.5), n=8, cap=False)
    L = bpy.data.lights.new('pendant', 'POINT'); L.energy = STAGE['pendant_w']; L.color = STAGE['warm']; L.shadow_soft_size = 0.08
    lo = bpy.data.objects.new('stage pendant light', L); COLL.objects.link(lo); lo.location = (0, 0, r * 0.35)
    parts = [sh, inner, cord, lo]
    for p in parts: p.location = at_bottom + Vector(p.location)
    return parts

def frame(rng, w, h, palette, key, oak=None):
    """A framed print: a thin frame, a white mount and the print, its back on the wall (local -Y), facing +Y."""
    fm = wood('frame', '#a27b55') if (oak if oak is not None else rng.random() < 0.5) else mat('frame black', '#141414', 0.5)
    t, dd = 0.022, 0.03; parts = []
    for (cx, cz, bw, bh) in [(0, 0, w, t), (0, h - t, w, t), (-w / 2 + t / 2, t, t, h - 2 * t), (w / 2 - t / 2, t, t, h - 2 * t)]:
        b = box('frame', bw, dd, bh, fm, 0.002); b.location = (cx, dd / 2, cz); parts.append(b)
    mount = box('mount', w - 2 * t, 0.004, h - 2 * t, mat('mount', '#f3efe7', 0.9), 0); mount.location = (0, 0.008, t); parts.append(mount)
    mg = min(w, h) * 0.09; art = box('print', w - 2 * t - 2 * mg, 0.002, h - 2 * t - 2 * mg, art_material(key, palette, rng), 0); art.location = (0, 0.011, t + mg); parts.append(art)
    gl = box('frame glass', w - 2 * t, 0.002, h - 2 * t, mat('frame glass', (0.95, 0.97, 0.97, 1), 0.02, trans=1.0), 0); gl.location = (0, dd - 0.004, t); parts.append(gl)
    return parts

def rug(rng, w, d, color, key):
    m = mat('rug ' + key, '#ffffff', 0.95, sheen=0.9); nt = m.node_tree; pb = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Generated'], sep.inputs['Vector'])
    # a border a hand-span in from the edge, in a darker shade of the field; a soft mottle across it
    bx = 0.08 / max(w, 0.1); by = 0.08 / max(d, 0.1); edge = nt.nodes.new('ShaderNodeMath'); edge.operation = 'MINIMUM'
    def dist(sock, b):
        a = nt.nodes.new('ShaderNodeMath'); a.operation = 'PINGPONG'; a.inputs[1].default_value = 0.5; nt.links.new(sock, a.inputs[0])
        lt = nt.nodes.new('ShaderNodeMath'); lt.operation = 'LESS_THAN'; lt.inputs[1].default_value = b; nt.links.new(a.outputs[0], lt.inputs[0]); return lt
    sx = nt.nodes.new('ShaderNodeMath'); sx.operation = 'MAXIMUM'; nt.links.new(dist(sep.outputs['X'], bx).outputs[0], sx.inputs[0]); nt.links.new(dist(sep.outputs['Y'], by).outputs[0], sx.inputs[1])
    c = hexc(color); dark = tuple(x * 0.55 for x in c[:3]) + (1,)
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs['A'].default_value = c; mix.inputs['B'].default_value = dark; nt.links.new(sx.outputs[0], mix.inputs['Factor'])
    nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 40.0; mo = nt.nodes.new('ShaderNodeMix'); mo.data_type = 'RGBA'; mo.blend_type = 'MULTIPLY'; mo.inputs['Factor'].default_value = 0.18
    nt.links.new(tc.outputs['Object'], nz.inputs['Vector']); nt.links.new(mix.outputs['Result'], mo.inputs['A']); nt.links.new(nz.outputs['Color'], mo.inputs['B']); nt.links.new(mo.outputs['Result'], pb.inputs['Base Color'])
    bump(m, 1400.0, 0.45)
    return box('rug', w, d, 0.012, m, 0.006)

def plant(rng, kind=None, scale=1.0):
    """A floor plant in a pot: a snake plant (upright blades) or a fiddle-leaf fig (broad leaves up a stem)."""
    kind = kind or rng.choice(['snake', 'fig']); parts = []
    pot_c = rng.choice(['#d8cfc2', '#2f2c29', '#b5653f', '#9aa08c'])
    pr, ph = 0.17 * scale, 0.34 * scale
    parts.append(lathe('pot', [(pr * 0.8, 0), (pr, ph * 0.15), (pr * 1.02, ph), (pr * 0.95, ph), (pr * 0.9, ph * 0.92)], bump(mat('pot', pot_c, 0.7), 40.0, 0.06), n=48))
    parts.append(lathe('soil', [(pr * 0.92, ph * 0.9), (0, ph * 0.92)], mat('soil', '#3a2e24', 0.95), n=32, cap=False))
    leaf_m = mat('leaf ' + kind, '#3f6b35' if kind == 'fig' else '#4a6b3a', 0.45, sss=0.15, coat=0.3)
    if kind == 'snake':
        nt = leaf_m.node_tree; pb = nt.nodes['Principled BSDF']; tc = nt.nodes.new('ShaderNodeTexCoord'); wv = nt.nodes.new('ShaderNodeTexWave'); wv.inputs['Scale'].default_value = 18.0; wv.inputs['Distortion'].default_value = 4.0
        ramp = nt.nodes.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].color = hexc('#2f4a2a'); ramp.color_ramp.elements[1].color = hexc('#6f8f55')
        nt.links.new(tc.outputs['Object'], wv.inputs['Vector']); nt.links.new(wv.outputs['Fac'], ramp.inputs['Fac']); nt.links.new(ramp.outputs['Color'], pb.inputs['Base Color'])
        for i in range(rng.randint(9, 13)):
            a = rng.uniform(0, 2 * math.pi); rr = rng.uniform(0, pr * 0.6); hh = rng.uniform(0.45, 0.95) * scale; bw = rng.uniform(0.035, 0.06) * scale; lean = rng.uniform(-0.2, 0.2)
            v, f = [], []
            for k in range(9):
                t = k / 8; wdt = bw * (1 - t ** 3) * (0.7 + 0.6 * math.sin(t * math.pi) ** 0.5); z = ph * 0.9 + hh * t; off = lean * hh * t * t
                v += [(-wdt / 2, off, z), (0, off - 0.006, z), (wdt / 2, off, z)]
            for k in range(8): f += [(k * 3, k * 3 + 1, k * 3 + 4, k * 3 + 3), (k * 3 + 1, k * 3 + 2, k * 3 + 5, k * 3 + 4)]
            b = obj('snake leaf', v, f, leaf_m); b.location = (math.cos(a) * rr, math.sin(a) * rr, 0); b.rotation_euler.z = rng.uniform(0, math.pi); parts.append(b)
    else:
        trunk = mat('fig trunk', '#5a4636', 0.8); H = rng.uniform(1.25, 1.55) * scale
        parts.append(lathe('fig stem', [(0.014, ph * 0.9), (0.01, H * 0.92)], trunk, n=8, cap=False))
        for i in range(rng.randint(22, 30)):
            t = rng.uniform(0.25, 1.0); z = ph + (H - ph) * t; a = rng.uniform(0, 2 * math.pi); L = rng.uniform(0.17, 0.27) * scale * (1.1 - 0.3 * t)
            # a broad violin leaf: a fan of quads cupped along its rib
            v, f = [(0, 0, 0)], []
            ring = [(L * (s / 6), L * 0.42 * math.sin(math.pi * s / 6) * (0.85 + 0.25 * math.sin(math.pi * s / 3)), -L * 0.08 * (s / 6) ** 2) for s in range(7)]
            for (x, y, zz) in ring: v += [(x, y, zz), (x, 0, zz + 0.012), (x, -y, zz)]
            for s in range(6): j = 1 + s * 3; f += [(j, j + 1, j + 4, j + 3), (j + 1, j + 2, j + 5, j + 4)]
            lf = obj('fig leaf', v, f, leaf_m); out = rng.uniform(0.02, 0.08)
            lf.location = (math.cos(a) * out, math.sin(a) * out, z); lf.rotation_euler = (0, rng.uniform(-0.7, -0.1), a); parts.append(lf)
    return parts

def kettle(rng):
    c = rng.choice(['#e8e4dc', '#2d2b29', '#b8bcbf']); m = mat('kettle', c, 0.25, metal=1.0 if c == '#b8bcbf' else 0.0, coat=0.5)
    body = lathe('kettle', [(0.075, 0), (0.1, 0.03), (0.1, 0.14), (0.075, 0.2), (0.035, 0.215), (0.0, 0.22)], m, n=40)
    base = lathe('kettle base', [(0.105, 0), (0.105, 0.012), (0, 0.012)], mat('kettle base', '#1c1c1c', 0.5), n=32)
    body.location.z = 0.012; h = lathe('kettle handle', [(0.012, 0), (0.012, 0.12)], mat('handle', '#1c1c1c', 0.5), n=8); h.location = (-0.1, 0, 0.07); h.rotation_euler.y = 0.35
    return [base, body, h]

def jars(rng):
    parts = []; fills = ['#c58b3a', '#d9c27a', '#7c4a2a', '#e8dfc8']; glass = mat('jar glass', (0.95, 0.97, 0.97, 1), 0.03, trans=1.0); lid = wood('lid', '#b08a5e')
    for i, hh in enumerate([0.2, 0.16, 0.12]):
        r = 0.055; j = lathe('jar', [(r, 0), (r, hh)], glass, n=32); j.location.x = i * 0.13
        fl = lathe('jar fill', [(r * 0.92, 0.004), (r * 0.92, hh * rng.uniform(0.45, 0.8))], mat('fill', fills[i % 4], 0.9), n=24); fl.location.x = i * 0.13
        ld = lathe('jar lid', [(r * 1.02, hh), (r * 1.02, hh + 0.025), (0, hh + 0.025)], lid, n=32); ld.location.x = i * 0.13
        parts += [j, fl, ld]
    return parts

def board(rng):
    b = box('chopping board', 0.42, 0.018, 0.3, wood('board', '#b8875a', 1.4), 0.006); b.rotation_euler.x = -0.16; return [b]

def herb_pot(rng):
    parts = [lathe('herb pot', [(0.05, 0), (0.065, 0.11), (0.06, 0.11)], mat('terracotta', '#b5653f', 0.8), n=24)]
    lm = mat('herb', '#4f7a3a', 0.5, sss=0.2)
    for i in range(40):
        a = rng.uniform(0, 6.3); r = rng.uniform(0, 0.07); z = 0.11 + rng.uniform(0.02, 0.12)
        lf = lathe('herb leaf', [(0, -0.01), (0.009, 0), (0, 0.012)], lm, n=6, cap=False); lf.scale = (1, 0.3, 1); lf.location = (math.cos(a) * r, math.sin(a) * r, z); lf.rotation_euler = (rng.uniform(-1, 1), rng.uniform(-1, 1), a); parts.append(lf)
    return parts

def switch_plate():
    p = box('switch plate', 0.21, 0.012, 0.13, mat('switch', '#f4f3ef', 0.25, coat=0.4), 0.003)
    rk = [box('switch rocker', 0.022, 0.006, 0.05, mat('rocker', '#ecebe6', 0.3), 0.002) for _ in range(4)]
    for i, r in enumerate(rk): r.location = (-0.06 + i * 0.04, 0.012, 0.04)
    return [p] + rk

# ------------------------------------------------------------------------------------------------- the rules
class Ctx:
    def __init__(self, scene, P, rooms, wall_h, pieces, palettes):
        self.scene, self.P, self.rooms, self.wall_h = scene, P, rooms, wall_h
        self.pieces, self.palettes = pieces, palettes; self.deps = bpy.context.evaluated_depsgraph_get(); self.log = []
    def refresh(self): self.deps = bpy.context.evaluated_depsgraph_get()
    def ray(self, a, d, far=10.0):
        hit, loc, nrm, *_ = self.scene.ray_cast(self.deps, a, d.normalized(), distance=far)
        return (loc, nrm) if hit else (None, None)
    def floor_at(self, p):
        loc, _ = self.ray(Vector((p.x, p.y, 0.6)), Vector((0, 0, -1)), 1.0); return loc.z if loc else 0.0
    def top_at(self, p, z_from):
        loc, _ = self.ray(Vector((p.x, p.y, z_from)), Vector((0, 0, -1)), z_from + 0.2); return loc.z if loc else None
    def wall_from(self, p, d, far=1.5):
        loc, nrm = self.ray(p, d, far); return loc
    def free_floor(self, p, r=0.22):
        """No piece over this spot of floor (nothing hit above a step's height, at the spot and round it)."""
        f = self.floor_at(p)
        for dx, dy in [(0, 0), (r, 0), (-r, 0), (0, r), (0, -r)]:
            q = Vector((p.x + dx, p.y + dy, 2.2)); loc, _ = self.ray(q, Vector((0, 0, -1)), 2.3)
            if loc is not None and loc.z > f + 0.04: return False
        return True
    def palette(self, label):
        return (self.palettes.get(label) or []) + WARM_NEUTRALS[:4]

def shade_off_floor(color, palette):
    """A rug that shows on the home's light marble floor: a pale one takes the palette's deepest colour, or its own deepened."""
    lum = lambda h: sum(c * w for c, w in zip(hexc(h)[:3], (0.2126, 0.7152, 0.0722)))
    if lum(color) < 0.4: return color
    deep = [h for h in palette if lum(h) < 0.3]
    if deep: return min(deep, key=lum) if lum(min(deep, key=lum)) > 0.04 else deep[0]
    r, g, b = (int(color.lstrip('#')[i:i + 2], 16) for i in (0, 2, 4)); return '#%02x%02x%02x' % (int(r * 0.62), int(g * 0.6), int(b * 0.58))

def back_of(pc):
    """A piece's back (a headboard, a sofa's back, a unit's wall side) as a plan direction, and its width axis."""
    t = math.radians(pc.get('rot', 0)); return (math.sin(t), -math.cos(t)), (math.cos(t), math.sin(t))
def bl(v): return Vector((v[0], -v[1], 0))   # a plan direction (y down) as Blender's

def room_of(ctx, label): return next((r for r in ctx.rooms if r['label'] == label), None)
def doors_near(ctx, p, label):
    """True when a Blender floor point is within door_clear of an opening into the room (or any room's door on that wall)."""
    for r in ctx.rooms:
        for o in r.get('ops', []):
            if o['type'] != 'door': continue
            s, c, w = o['side'], o['c'], o['w']
            px, py = {'T': (r['x'] + c, r['y']), 'B': (r['x'] + c, r['y'] + r['h']), 'L': (r['x'], r['y'] + c), 'R': (r['x'] + r['w'], r['y'] + c)}[s]
            q = ctx.P(px, py, 0); reach = w * FT / 2 + STAGE['door_clear_m'] + 0.3
            if (Vector((p.x, p.y, 0)) - Vector((q.x, q.y, 0))).length < reach: return True
    return False

def dress_bed(ctx, pc, rng):
    label = pc['room']; pal = ctx.palette(label); (bx, by), (wx, wy) = back_of(pc)
    c = ctx.P(pc['x'], pc['y'], 0); back, side = bl((bx, by)), bl((wx, wy)); W, D, H = pc['w'], pc['d'], pc['h']
    # the art over the headboard: one wide print or a pair, centred, on the wall behind the bed
    wall = ctx.wall_from(c + back * (D / 2 - 0.3) + Vector((0, 0, 1.6)), back, 1.2)
    if wall is not None:
        bottom = max(STAGE['art_min_bottom_m'], H + STAGE['art_gap_m']); room_h = ctx.wall_h - bottom - 0.35
        span = min(STAGE['art_max_w_m'], W * STAGE['art_share'])
        if rng.random() < 0.5:
            fh = min(room_h, span * 0.66); parts = frame(rng, span, fh, pal, label + ' bed art'); group(parts, Vector((wall.x, wall.y, bottom)) - back * 0.002, -back)
        else:
            fw = span / 2 - 0.04; fh = min(room_h, fw * 1.3); oak = rng.random() < 0.5
            for s in (-1, 1): group(frame(rng, fw, fh, pal, f'{label} bed art {s}', oak), Vector((wall.x, wall.y, bottom)) + side * s * (fw / 2 + 0.04) - back * 0.002, -back)
        ctx.log.append(f'{label}: art over the bed')
    # each bedside table (the design's): a lamp and a book or a small vase on it
    for t in [q for q in ctx.pieces if q['room'] == label and 'bedside' in q.get('name', '').lower()]:
        tp = ctx.P(t['x'], t['y'], 0); top = ctx.top_at(tp, t['z'] + t['h'] + 0.4)
        if top is None: continue
        lamp = table_lamp(rng, pal, STAGE['lamp_w']); group(lamp, Vector((tp.x, tp.y, top)) + back * 0.05, -back)
        if rng.random() < 0.6: bs, _ = book_stack(rng, pal, 2); group(bs, Vector((tp.x, tp.y, top)) - back * 0.1 + side * 0.08, -back)
        ctx.log.append(f'{label}: a lamp on the bedside table')
    # a rug under the foot of the bed
    rw, rd = W + 2 * STAGE['rug_bed_out_m'], D * STAGE['rug_bed_under'] + STAGE['rug_bed_out_m']
    # (the rug's back edge D*under from the foot inward; its front edge rug_bed_out past the foot)
    foot = c - back * (D / 2); centre = foot + back * (D * STAGE['rug_bed_under'] - STAGE['rug_bed_out_m']) / 2
    rgc = shade_off_floor(ctx.palettes.get(label + ':rug') or pal[0], pal)
    r = rug(rng, rw, rd, rgc, label); put(r, Vector((centre.x, centre.y, ctx.floor_at(centre) + 0.001)), -back); ctx.log.append(f'{label}: a rug at the foot of the bed')

def dress_living(ctx, pc, rng):
    label = pc['room']; pal = ctx.palette(label); (bx, by), (wx, wy) = back_of(pc)
    c = ctx.P(pc['x'], pc['y'], 0); back, side = bl((bx, by)), bl((wx, wy)); W, D, H = pc['w'], pc['d'], pc['h']
    tv = next((q for q in ctx.pieces if q['room'] == label and q['kind'] == 'tv-unit'), None)
    # the rug: between the sofa's front legs and the TV unit
    if tv:
        tvp = ctx.P(tv['x'], tv['y'], 0); gap = (Vector((tvp.x, tvp.y, 0)) - Vector((c.x, c.y, 0))).dot(-back) - D / 2 - tv['d'] / 2
        rw = min(STAGE['rug_living_max_m'][0], W + 0.3); rd = min(STAGE['rug_living_max_m'][1], max(1.0, gap - 0.35 + 0.25))
        rc = c - back * (D / 2 - 0.25 + rd / 2)
        r = rug(rng, rw, rd, shade_off_floor(ctx.palettes.get(label + ':rug') or pal[0], pal), label); put(r, Vector((rc.x, rc.y, ctx.floor_at(rc) + 0.001)), -back); ctx.log.append(f'{label}: a rug in front of the sofa')
        # on the TV unit: a vase with stems at one end, books and a bowl at the other
        top = ctx.top_at(tvp, tv['z'] + tv['h'] + 0.3)
        if top is not None:
            tback, tside = bl(back_of(tv)[0]), bl(back_of(tv)[1]); end = tv['w'] / 2 - 0.22
            v, vh = vase(rng, rng.choice(pal)); g = [v] + stems(rng, Vector((0, 0, vh)), 5, 0.3); group(g, Vector((tvp.x, tvp.y, top)) + tside * end, -tback)
            bs, bh = book_stack(rng, pal, 3); group(bs + [bowl(rng, rng.choice(pal), 0.08)], Vector((tvp.x, tvp.y, top)) - tside * end, -tback)
            ctx.log.append(f'{label}: a vase and books on the TV unit')
    # the art over the sofa when it stands against a wall
    wall = ctx.wall_from(c + Vector((0, 0, 1.5)), back, D / 2 + 0.7)   # (a sofa stands a little off its wall: Avalon D1's 0.53 m)
    if wall is not None:
        span = min(STAGE['art_max_w_m'], W * STAGE['art_share']); fh = min(ctx.wall_h - H - STAGE['art_gap_m'] - 0.4, span * 0.62)
        group(frame(rng, span, fh, pal, label + ' sofa art'), Vector((wall.x, wall.y, max(STAGE['art_min_bottom_m'], H + STAGE['art_gap_m']))) - back * 0.002, -back); ctx.log.append(f'{label}: art over the sofa')
    # a floor lamp at one end of the sofa, a plant at the other, where the floor is free
    done_ = set()
    for s in (1, -1):
        for what in ('lamp', 'plant'):
            if what in done_: continue
            spot = next((p for out in (0.28, 0.4, 0.55) for dep in (D / 2 - 0.25, 0.0) for p in [c + side * s * (W / 2 + out) + back * dep]
                         if ctx.free_floor(p, 0.16) and not doors_near(ctx, p, label)), None)
            if spot is None: continue
            parts = floor_lamp(rng) if what == 'lamp' else plant(rng, 'fig', 0.9)
            group(parts, Vector((spot.x, spot.y, ctx.floor_at(spot))), -back); ctx.log.append(f'{label}: a {what} beside the sofa'); done_.add(what); ctx.refresh(); break

def dress_dining(ctx, pc, rng):
    label = pc['room']; pal = ctx.palette(label); c = ctx.P(pc['x'], pc['y'], 0); top = ctx.top_at(c, 1.3) or 0.76
    group(pendant(rng, Vector((c.x, c.y, top + STAGE['pendant_drop_m'])), ctx.wall_h), Vector((0, 0, 0)), Vector((0, 1, 0)))
    if rng.random() < 0.5: group(fruit_bowl(rng), Vector((c.x, c.y, top)), Vector((0, 1, 0)))
    else: v, vh = vase(rng, rng.choice(pal), 0.26); group([v] + stems(rng, Vector((0, 0, vh)), 6, 0.32), Vector((c.x, c.y, top)), Vector((0, 1, 0)))
    ctx.log.append(f'{label}: a pendant and a centrepiece over the dining table')

def dress_kitchen(ctx, rng):
    tops = [q for q in ctx.pieces if q['kind'] == 'worktop']; avoid = [ctx.P(q['x'], q['y'], 0) for q in ctx.pieces if q['kind'] == 'appliance' and q['name'] in ('Hob', 'Sink')]
    kit = [jars, kettle, fruit_bowl, board, herb_pot]; placed = []
    for t in sorted(tops, key=lambda q: -q['w']):
        (bx, by), (wx, wy) = back_of(t); back, side = bl((bx, by)), bl((wx, wy)); c = ctx.P(t['x'], t['y'], 0); L = t['w']
        for k in range(int(L / 0.4)):
            if not kit: break
            off = -L / 2 + 0.25 + k * 0.4
            if off > L / 2 - 0.2: break
            p = c + side * off + back * (t['d'] / 2 - STAGE['kitchen_back_m'] - (0.04 if kit[0] is board else 0.05))
            if any((Vector((p.x, p.y, 0)) - Vector((a.x, a.y, 0))).length < 0.5 for a in avoid + placed): continue
            top = ctx.top_at(p, 1.3)
            if top is None or not (0.8 < top < 1.0): continue
            # nothing over it but the wall cabinets (a chimney's space or a tall unit: skip)
            over, _ = ctx.ray(Vector((p.x, p.y, top + 0.03)), Vector((0, 0, 1)), 0.4)
            if over is not None: continue
            fn = kit.pop(0); group(fn(rng), Vector((p.x, p.y, top)), -back); placed.append(p); ctx.log.append(f'Kitchen: {fn.__name__.replace("_", " ")} on the counter')

def switch_plates(ctx):
    for r in ctx.rooms:
        if r['rtype'] in ('balcony', 'toilet', 'utility'): continue
        for o in r.get('ops', []):
            if o['type'] != 'door': continue
            s, cc, w = o['side'], o['c'], o['w']; edge = cc - w / 2 - 0.55
            if edge < 0.5: continue
            px, py, d = {'T': (r['x'] + edge, r['y'] + 0.8, (0, -1)), 'B': (r['x'] + edge, r['y'] + r['h'] - 0.8, (0, 1)), 'L': (r['x'] + 0.8, r['y'] + edge, (-1, 0)), 'R': (r['x'] + r['w'] - 0.8, r['y'] + edge, (1, 0))}[s]
            a = ctx.P(px, py, STAGE['switch_h_m']); dv = bl(d); hit = ctx.wall_from(a, dv, 0.6)
            if hit is None: continue
            group(switch_plate(), Vector((hit.x, hit.y, STAGE['switch_h_m'] - 0.065)) - dv * 0.001, -dv)

def corner_plants(ctx, rng):
    """One floor plant in each bedroom's free corner nearest its window."""
    for r in ctx.rooms:
        if r['rtype'] != 'bed' or r['label'].endswith(')'): continue
        if any(q['room'] == r['label'] and q['kind'] == 'plant' for q in ctx.pieces): continue
        ins = STAGE['corner_inset_m'] / FT; win = [o for o in r.get('ops', []) if o['type'] == 'window']
        corners = [(r['x'] + ins, r['y'] + ins), (r['x'] + r['w'] - ins, r['y'] + ins), (r['x'] + ins, r['y'] + r['h'] - ins), (r['x'] + r['w'] - ins, r['y'] + r['h'] - ins)]
        def wdist(cx, cy):
            best = 99
            for o in win:
                px, py = {'T': (r['x'] + o['c'], r['y']), 'B': (r['x'] + o['c'], r['y'] + r['h']), 'L': (r['x'], r['y'] + o['c']), 'R': (r['x'] + r['w'], r['y'] + o['c'])}[o['side']]
                best = min(best, math.hypot(px - cx, py - cy))
            return best
        for cx, cy in sorted(corners, key=lambda q: wdist(*q)):
            p = ctx.P(cx, cy, 0)
            if ctx.free_floor(p, 0.22) and not doors_near(ctx, p, r['label']):
                group(plant(rng, rng.choice(['snake', 'fig'])), Vector((p.x, p.y, ctx.floor_at(p))), Vector((0, 1, 0))); ctx.log.append(f"{r['label']}: a plant in the corner"); break

def stage(scene, P, rooms, wall_h, pieces, palettes, seed='home'):
    global COLL
    COLL = bpy.data.collections.new('staging'); scene.collection.children.link(COLL)
    ctx = Ctx(scene, P, rooms, wall_h, pieces, palettes or {})
    for pc in pieces:
        rng = random.Random(f"{seed}|{pc['room']}|{pc['kind']}|{pc.get('id')}")
        try:
            if pc['kind'] == 'bed': dress_bed(ctx, pc, rng)
            elif pc['kind'] == 'sofa': dress_living(ctx, pc, rng)
            elif pc['kind'] == 'dining': dress_dining(ctx, pc, rng)
        except Exception as e: ctx.log.append(f"{pc['room']} {pc['kind']}: not dressed ({e})")
        ctx.refresh()
    for fn in (lambda: dress_kitchen(ctx, random.Random(seed + '|kitchen')), lambda: corner_plants(ctx, random.Random(seed + '|plants')), lambda: switch_plates(ctx)):
        try: fn(); ctx.refresh()
        except Exception as e: ctx.log.append(f'not dressed ({e})')
    return ctx.log
