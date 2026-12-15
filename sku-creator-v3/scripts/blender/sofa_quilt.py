# SKU Creator V3, loop L1: the Cassidy's arm quilts by cloth simulation (PD, 13 Dec 2026: "try the quilt simulation once").
# The rulebook draws every soft part as a box made soft; the Cassidy's arms are a padded quilt folded over the frame and hanging
# off it (store photos 1, 3, 5, 6), which no box makes. So each arm's roll and drape are taken off and a padded quilt (a closed,
# filled sheet) is laid on the arm's frame, its inner edge held where it tucks in by the seat, and let fall: it folds over the
# frame's outer edge and its front, as the store's does. Everything else stays as V3 drew it. The output goes on to
# sofa_studio.py (the light between the parts baked, thinned, a light GLB).
# Tried 13 Dec 2026 and NOT in use: two passes, neither like the store (thin and floppy at bend 0.4, pressure 3; padded but
# standing out as stiff wings at bend 3, pressure 18; .data/sofa/blender/cassidy/quilt-tries.png). Kept as the try, not the way.
#   Blender -b --factory-startup -P sofa_quilt.py -- <in.glb> <out.glb> [request.json]
# request: { "quilt": {...overrides of Q below}, "frames": n }
import bpy, bmesh, sys, json, time
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = argv[0], argv[1]
REQ = json.load(open(argv[2])) if len(argv) > 2 else {}
t0 = time.time()
def say(*a): print('[sofa-quilt]', f'{time.time() - t0:6.1f}s', *a, flush=True)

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

# the quilt (metres): as wide as the arm's frame plus what hangs off its outside, as deep as the old roll and a little in
# front of the frame (photo 5), filled to a padded thickness; held along its inner edge (where it tucks in by the seat)
Q = {'out': 0.36, 'inner': 0.02, 'fore': 0.085, 'thick': 0.08, 'lift': 0.03, 'grid': 0.022, 'hold': 0.035,
     'mass': 0.35, 'stiff': 12, 'bend': 0.4, 'pressure': 3.0, **REQ.get('quilt', {})}
FRAMES = REQ.get('frames', 70)

def box_of(o):
    P = [o.matrix_world @ v.co for v in o.data.vertices]
    return Vector((min(p.x for p in P), min(p.y for p in P), min(p.z for p in P))), Vector((max(p.x for p in P), max(p.y for p in P), max(p.z for p in P)))

made = []
for s in ('L', 'R'):
    arm, roll = bpy.data.objects.get('arm' + s), bpy.data.objects.get('armTop' + s)
    if not arm or not roll: continue
    mat = roll.data.materials[0] if roll.data.materials else None
    lo, hi = box_of(arm); rlo, rhi = box_of(roll)
    out = -1 if s == 'L' else 1
    inner_x = hi.x if s == 'L' else lo.x                      # the frame's edge toward the seat
    x0, x1 = sorted([inner_x - out * Q['inner'], (lo.x if s == 'L' else hi.x) + out * Q['out']])
    y0, y1 = min(rlo.y, lo.y - Q['fore']), rhi.y               # the old roll's depth, its front over the frame's front
    z0 = hi.z + Q['lift']
    for nm in ('armTop' + s, 'armDrape' + s, 'armFold' + s):
        if bpy.data.objects.get(nm): bpy.data.objects.remove(bpy.data.objects[nm], do_unlink=True)
    # a closed, padded sheet: a flat box on a fine grid
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, z0 + Q['thick'] / 2))
    q = bpy.context.object; q.name = 'armQuilt' + s; q.scale = (x1 - x0, y1 - y0, Q['thick'])
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=True)   # its points in the world, so the edges are found by place
    bm = bmesh.new(); bm.from_mesh(q.data)
    nx, ny = max(4, round((x1 - x0) / Q['grid'])), max(4, round((y1 - y0) / Q['grid']))
    # cut the box into a grid: across, along and once through its thickness
    for axis, n, a, b in ((0, nx, x0, x1), (1, ny, y0, y1)):
        for i in range(1, n):
            c = a + (b - a) * i / n; no = Vector((1, 0, 0)) if axis == 0 else Vector((0, 1, 0)); co = Vector((c, 0, 0)) if axis == 0 else Vector((0, c, 0))
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no)
    bmesh.ops.triangulate(bm, faces=bm.faces[:]); bmesh.ops.join_triangles(bm, faces=bm.faces[:], angle_face_threshold=0.1, angle_shape_threshold=0.1)
    bm.to_mesh(q.data); bm.free()
    if mat: q.data.materials.append(mat)
    q.data.uv_layers.new(name='UVMap')
    for p in q.data.polygons:   # its cover's coordinates in metres (the grain map repeats on them as on V3's parts)
        for li in p.loop_indices:
            v = q.data.vertices[q.data.loops[li].vertex_index].co
            q.data.uv_layers['UVMap'].data[li].uv = (v.x, v.y) if abs(p.normal.z) > 0.5 else ((v.y, v.z) if abs(p.normal.x) > 0.5 else (v.x, v.z))
    hold = q.vertex_groups.new(name='hold')
    hold.add([v.index for v in q.data.vertices if ((v.co.x - x0) if s == 'R' else (x1 - v.co.x)) < Q['hold']], 1.0, 'REPLACE')
    cl = q.modifiers.new('cloth', 'CLOTH'); c = cl.settings
    c.quality = 10; c.mass = Q['mass']; c.tension_stiffness = c.compression_stiffness = Q['stiff']; c.shear_stiffness = Q['stiff']
    c.bending_stiffness = Q['bend']; c.vertex_group_mass = 'hold'
    c.use_pressure = True; c.uniform_pressure_force = Q['pressure']; c.use_pressure_volume = False
    cl.collision_settings.use_self_collision = True; cl.collision_settings.self_distance_min = 0.004; cl.collision_settings.distance_min = 0.004
    cl.point_cache.frame_start = 1; cl.point_cache.frame_end = FRAMES
    made.append(q)
    say(f'quilt {s}: {(x1-x0)*1000:.0f} x {(y1-y0)*1000:.0f} x {Q["thick"]*1000:.0f} mm, {len(q.data.vertices):,} points, held along its inner edge')

# what it falls on: the arms' frames, their metal bands, the base and seats, the floor
for o in [o for o in scene.objects if o.type == 'MESH' and o not in made]:
    if o.name.startswith(('arm', 'band', 'lattice', 'base', 'seat', 'back')):
        m = o.modifiers.new('col', 'COLLISION'); o.collision.thickness_outer = 0.004; o.collision.cloth_friction = 8
bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 0, 0)); fl = bpy.context.object; fl.name = 'floor-for-quilt'; fl.modifiers.new('col', 'COLLISION')

scene.frame_start, scene.frame_end = 1, FRAMES
for f in range(1, FRAMES + 1):
    scene.frame_set(f)
    if f % 10 == 0: say(f'frame {f}')
for q in made:
    bpy.ops.object.select_all(action='DESELECT'); q.select_set(True); bpy.context.view_layer.objects.active = q
    bpy.ops.object.modifier_apply(modifier='cloth')
    sm = q.modifiers.new('smooth', 'CORRECTIVE_SMOOTH'); sm.iterations = 3; bpy.ops.object.modifier_apply(modifier='smooth')
    for p in q.data.polygons: p.use_smooth = True
bpy.data.objects.remove(fl, do_unlink=True)
for o in scene.objects:
    for m in [m for m in getattr(o, 'modifiers', []) if m.type == 'COLLISION']: o.modifiers.remove(m)
scene.frame_set(1)

bpy.ops.object.select_all(action='DESELECT')
for o in scene.objects:
    if o.type == 'MESH': o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_image_format='JPEG', export_jpeg_quality=86,
  export_apply=True, export_yup=True, export_texcoords=True, export_normals=True, export_vertex_color='NONE')
say(f'written {OUT}')
