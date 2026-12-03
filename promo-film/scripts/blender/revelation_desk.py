"""PROJECT REVELATION — Act I, "The Ambition": a study desk before dawn, in Blender.

    blender -b -P revelation_desk.py -- --out <dir> [--res 1600x900] [--samples 16] [--frames 1-300]
    blender -b -P revelation_desk.py -- --still <frame> --out <file.png> ...   one frame, for checking

300 frames (10 s at 30 fps). It opens in near darkness: only the pre-dawn sky in
the window behind the desk. The desk lamp comes on, and the camera travels low
along the desk, past the book spines and the clock (5:42), over the open
notebook (the plan from year to week, revision at growing gaps), then rises and
turns down onto a small calendar where the Prelims date is ringed by hand: a
ring and a dot, the shape of the DoOrDie mark. The edit lights that ring up
into the mark (the graphical match cut into Act II), so the last frame centres
it; where it lands is written to <out>/match.json.

Built from the first film's desk (desk.py: the same desk, notebook, books,
clock, papers and Cycles set-up), with a lamp you can see, a window, a calm
notebook (revelation_textures.py), the laptop removed, and a new camera move.
Needs Blender 4.x (Principled BSDF v2 sockets, AgX).
"""
import json
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
opt = {"--out": "/tmp/revelation-desk", "--res": "1600x900", "--samples": "16", "--frames": "1-300", "--still": ""}
for i in range(0, len(argv) - 1, 2):
    opt[argv[i]] = argv[i + 1]
RX, RY = (int(v) for v in opt["--res"].split("x"))
F0, F1 = (int(v) for v in opt["--frames"].split("-"))
HERE = os.path.dirname(os.path.abspath(__file__))
TEX = os.path.abspath(os.path.join(HERE, "..", "..", "public", "revelation", "tex"))
LAST = 300

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
scene.frame_start, scene.frame_end = 1, LAST


# ── materials (as desk.py) ───────────────────────────────────────

def principled(name, color=(0.8, 0.8, 0.8), rough=0.5, metal=0.0, spec=0.5, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Specular IOR Level"].default_value = spec
    if coat:
        b.inputs["Coat Weight"].default_value = coat
        b.inputs["Coat Roughness"].default_value = 0.08
    return m


def textured(name, image, rough=0.75, emission=0.0, sheen=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(os.path.join(TEX, image))
    tex.interpolation = "Linear"
    nt.links.new(tex.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = rough
    b.inputs["Specular IOR Level"].default_value = 0.35
    if sheen:
        b.inputs["Sheen Weight"].default_value = sheen
    if emission:
        nt.links.new(tex.outputs["Color"], b.inputs["Emission Color"])
        b.inputs["Emission Strength"].default_value = emission
        nt.links.remove(b.inputs["Base Color"].links[0])
        b.inputs["Base Color"].default_value = (0, 0, 0, 1)
    return m


def emission_mat(name, color, strength):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.remove(nt.nodes["Principled BSDF"])
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs["Color"].default_value = (*color, 1)
    e.inputs["Strength"].default_value = strength
    nt.links.new(e.outputs[0], nt.nodes["Material Output"].inputs[0])
    return m, e


# ── geometry helpers (as desk.py) ────────────────────────────────

def link(obj):
    bpy.context.collection.objects.link(obj)
    return obj


def box(name, size, loc, rot=(0, 0, 0), mat=None, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        mod = o.modifiers.new("bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 3
    if mat:
        o.data.materials.append(mat)
    return o


def sheet(name, w, h, loc, rot_z=0.0, mat=None, curl=0.0, segments=(24, 24), lift=0.0005):
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=segments[0], y_subdivisions=segments[1], size=1, location=(0, 0, 0))
    o = bpy.context.object
    o.name = name
    for v in o.data.vertices:
        x, y = v.co.x * w, v.co.y * h
        z = curl * (abs(v.co.x) * 2) ** 2.2
        v.co = Vector((x, y, z))
    o.location = (loc[0], loc[1], loc[2] + lift)
    o.rotation_euler = (0, 0, rot_z)
    bpy.ops.object.shade_smooth()
    if mat:
        o.data.materials.append(mat)
    return o


def cylinder(name, r, depth, loc, rot=(0, 0, 0), mat=None, verts=64):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=depth, vertices=verts, location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    bpy.ops.object.shade_smooth()
    if mat:
        o.data.materials.append(mat)
    return o


def rod(name, a, b, r, mat, verts=24):
    """A cylinder from point a to point b."""
    a, b = Vector(a), Vector(b)
    mid = (a + b) / 2
    o = cylinder(name, r, (b - a).length, mid, mat=mat, verts=verts)
    o.rotation_euler = (b - a).to_track_quat("Z", "Y").to_euler()
    return o


# ── the desk ────────────────────────────────────────────────────

walnut = textured("walnut", "walnut.png", rough=0.42)
wb = walnut.node_tree.nodes["Principled BSDF"]
wb.inputs["Coat Weight"].default_value = 0.22
wb.inputs["Coat Roughness"].default_value = 0.16
desk = box("desk", (2.4, 1.3, 0.05), (0, 0.15, -0.025), mat=walnut, bevel=0.004)
uv = desk.data.uv_layers.active.data
for poly in desk.data.polygons:
    for li in poly.loop_indices:
        co = desk.data.vertices[desk.data.loops[li].vertex_index].co
        uv[li].uv = (co.x / 2.4 + 0.5, co.y / 1.3 + 0.5)

paper_edge = principled("page-edge", (0.78, 0.74, 0.66), rough=0.85)
cover = principled("cover", (0.06, 0.05, 0.12), rough=0.5)

NB = (-0.08, 0.02, 0.0)
NB_ROT = math.radians(-5)
NB_W, NB_H = 0.44, 0.30
box("nb-cover", (0.452, 0.312, 0.003), (NB[0], NB[1], 0.0015), (0, 0, NB_ROT), cover, bevel=0.0015)
box("nb-block", (0.436, 0.298, 0.006), (NB[0], NB[1], 0.006), (0, 0, NB_ROT), paper_edge)
nb_pages = sheet("nb-pages", NB_W, NB_H, (NB[0], NB[1], 0.0102), NB_ROT, textured("notebook", "notebook.png", rough=0.82, sheen=0.15), segments=(60, 20))


def page_z(u):
    """Height of the page surface above its sheet origin, for u in -0.5..0.5 across the spread."""
    return 0.0072 * math.exp(-((u / 0.12) ** 2)) + 0.0016 * (abs(u) * 2) ** 2


for v in nb_pages.data.vertices:
    v.co.z = page_z(v.co.x / NB_W)

# Where the ringed date sits on the page, in the world.
with open(os.path.join(TEX, "notebook.json")) as f:
    nbj = json.load(f)
TW, TH = nbj["size"]
ru, rv = nbj["ring"]["x"] / TW, 1 - nbj["ring"]["y"] / TH
local = Vector(((ru - 0.5) * NB_W, (rv - 0.5) * NB_H, 0))
RING = Matrix.Rotation(NB_ROT, 4, "Z") @ local + Vector((NB[0], NB[1], 0.0102 + page_z(ru - 0.5)))
RING_R = nbj["ring"]["r"] / TW * NB_W

# The week's plan, half under the notebook, and loose notes.
sheet("weekplan", 0.21, 0.297, (0.33, -0.07, 0.0), math.radians(17), textured("weekplan", "weekplan.png", rough=0.8), curl=0.004)
sheet("loose", 0.21, 0.297, (-0.48, -0.1, 0.0), math.radians(-24), textured("loose", "pyq.png", rough=0.8), curl=0.003, lift=0.0002)
sheet("loose2", 0.21, 0.297, (0.62, -0.02, 0.0), math.radians(-33), textured("loose2", "notes.png", rough=0.8), curl=0.003, lift=0.0001)
for name, img, loc, rz in [
    ("sticky1", "sticky_mint.png", (0.12, -0.17, 0.0), 9),
    ("sticky2", "sticky_lilac.png", (-0.36, 0.19, 0.0), -14),
    ("sticky3", "sticky_yellow.png", (0.43, 0.06, 0.0), 22),
]:
    sheet(name, 0.076, 0.076, loc, math.radians(rz), textured(name, img, rough=0.7), curl=0.002, segments=(8, 8), lift=0.0012)

# A stack of books, spines to the camera.
stack_x, stack_y = 0.47, 0.33
z = 0.0
for i, (w, d, h, rz) in enumerate([(0.25, 0.18, 0.045, 3), (0.24, 0.17, 0.035, -4), (0.235, 0.165, 0.04, 6), (0.22, 0.155, 0.03, -2), (0.215, 0.15, 0.038, 9)]):
    spine = textured(f"spine{i}", f"spine{i}.png", rough=0.6)
    coverm = principled(f"book{i}", [(0.03, 0.06, 0.16), (0.2, 0.03, 0.04), (0.02, 0.12, 0.1), (0.36, 0.22, 0.05), (0.05, 0.16, 0.06)][i], rough=0.55)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(stack_x, stack_y, z + h / 2), rotation=(0, 0, math.radians(rz)))
    b = bpy.context.object
    b.name = f"book{i}"
    b.scale = (w, d, h)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    b.data.materials.append(coverm)
    b.data.materials.append(paper_edge)
    for poly in b.data.polygons:
        poly.material_index = 0 if abs(poly.normal.z) > 0.9 or poly.normal.y < -0.9 else 1
    bpy.ops.mesh.primitive_plane_add(size=1)
    sp = bpy.context.object
    sp.name = f"spine{i}"
    sp.scale = (w * 0.985, h * 0.9, 1)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    sp.data.materials.append(spine)
    sp.parent = b
    sp.location = (0, -d / 2 - 0.0004, 0)
    sp.rotation_euler = (math.radians(90), 0, 0)
    mod = b.modifiers.new("bevel", "BEVEL")
    mod.width = 0.0025
    mod.segments = 2
    z += h + 0.0008

# The desk clock at 5:42.
CLK = Vector((0.25, 0.12, 0.0))
CLK_ROT = math.radians(-14)
clock = bpy.data.objects.new("clock", None)
link(clock)
clock.location = (CLK.x, CLK.y, 0.072)
clock.rotation_euler = (0, 0, CLK_ROT)
clock_body = principled("clock-body", (0.012, 0.014, 0.018), rough=0.28, metal=0.7, coat=0.5)
bezel_mat = principled("clock-bezel", (0.62, 0.6, 0.56), rough=0.18, metal=1.0)


def clock_part(obj, loc=(0, 0, 0)):
    obj.parent = clock
    obj.location = loc
    return obj


clock_part(cylinder("clock-body", 0.064, 0.036, (0, 0, 0), (math.radians(90), 0, 0), clock_body, 96))
bpy.ops.mesh.primitive_torus_add(major_radius=0.0625, minor_radius=0.0042, major_segments=96, minor_segments=16, rotation=(math.radians(90), 0, 0))
ring = bpy.context.object
ring.data.materials.append(bezel_mat)
bpy.ops.object.shade_smooth()
clock_part(ring, (0, -0.018, 0))
face_mat = textured("clock-face", "clock.png", rough=0.5)
fb = face_mat.node_tree.nodes["Principled BSDF"]
fb.inputs["Coat Weight"].default_value = 1.0
fb.inputs["Coat Roughness"].default_value = 0.04
face = cylinder("clock-face", 0.058, 0.001, (0, 0, 0), (math.radians(90), 0, 0), face_mat, 96)
uv = face.data.uv_layers.active.data
for poly in face.data.polygons:
    for li in poly.loop_indices:
        co = face.data.vertices[face.data.loops[li].vertex_index].co
        uv[li].uv = (co.x / 0.116 + 0.5, co.y / 0.116 + 0.5)
clock_part(face, (0, -0.0182, 0))
for fdir in (-1, 1):
    clock_part(cylinder(f"clock-foot{fdir}", 0.005, 0.03, (0, 0, 0), (math.radians(90), 0, 0), clock_body, 24), (fdir * 0.036, -0.004, -0.062))
pivot = bpy.data.objects.new("hands", None)
link(pivot)
pivot.parent = clock
pivot.location = (0, -0.0196, 0)
pivot.rotation_euler = (math.radians(90), 0, 0)
hand_mat = principled("hands", (0.01, 0.01, 0.012), rough=0.4)
second_mat = principled("second", (0.38, 0.3, 0.86), rough=0.35)


def clock_hand(name, length, width, angle_deg, mat, zoff):
    bpy.ops.mesh.primitive_cube_add(size=1)
    h = bpy.context.object
    h.name = name
    h.scale = (width, length, 0.0007)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for v in h.data.vertices:
        v.co.y += length / 2 - length * 0.14
    h.data.materials.append(mat)
    h.parent = pivot
    h.location = (0, 0, zoff)
    h.rotation_euler = (0, 0, math.radians(angle_deg))
    return h


clock_hand("hour", 0.032, 0.0038, -(5 + 42 / 60) * 30, hand_mat, 0.0006)
clock_hand("minute", 0.047, 0.0026, -42 * 6, hand_mat, 0.0012)
sec = clock_hand("secondhand", 0.052, 0.001, 0, second_mat, 0.0018)
clock_part(cylinder("clock-cap", 0.0028, 0.002, (0, 0, 0), (math.radians(90), 0, 0), second_mat, 24), (0, -0.0222, 0))
for s_ in range(0, LAST // 30 + 1):  # a tick every second
    for fo, k in [(0, 0.0), (2, 1.12), (4, 1.0)]:
        sec.rotation_euler = (0, 0, -math.radians((7 + s_ + k) * 6))
        sec.keyframe_insert("rotation_euler", frame=1 + s_ * 30 + fo)
        if fo == 4:
            sec.keyframe_insert("rotation_euler", frame=1 + s_ * 30 + 29)

# The desk lamp: a weighted base, two arms, a shade over the notebook.
lamp_black = principled("lamp-metal", (0.02, 0.02, 0.024), rough=0.32, metal=0.85, coat=0.3)
brass = principled("brass", (0.72, 0.52, 0.26), rough=0.22, metal=1.0)
BASE = Vector((-0.5, 0.44, 0.0))
cylinder("lamp-base", 0.085, 0.022, BASE + Vector((0, 0, 0.011)), mat=lamp_black, verts=96)
cylinder("lamp-collar", 0.012, 0.03, BASE + Vector((0, 0, 0.035)), mat=brass, verts=32)
ELBOW = BASE + Vector((0.06, -0.04, 0.37))
HEAD = Vector((-0.25, 0.15, 0.44))
rod("lamp-arm1", BASE + Vector((0, 0, 0.04)), ELBOW, 0.0065, lamp_black)
rod("lamp-arm2", ELBOW, HEAD, 0.0058, lamp_black)
cylinder("lamp-joint", 0.012, 0.022, ELBOW, (math.radians(90), 0, math.radians(30)), brass, 32)
AIM = Vector((-0.02, 0.0, 0.0))
bpy.ops.mesh.primitive_cone_add(vertices=96, radius1=0.075, radius2=0.03, depth=0.11, location=HEAD)
shade = bpy.context.object
shade.name = "lamp-shade"
shade.data.materials.append(lamp_black)
bpy.ops.object.shade_smooth()
sol = shade.modifiers.new("shell", "SOLIDIFY")
sol.thickness = 0.002
# Open the cone's wide end so the light comes out.
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="DESELECT")
bpy.ops.object.mode_set(mode="OBJECT")
for p in shade.data.polygons:
    if p.normal.z < -0.99:
        p.select = True
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.delete(type="FACE")
bpy.ops.object.mode_set(mode="OBJECT")
direction = (AIM - HEAD).normalized()
shade.rotation_euler = (-direction).to_track_quat("Z", "Y").to_euler()
bulb_mat, bulb_em = emission_mat("bulb", (1.0, 0.78, 0.52), 0.0)
bulb = cylinder("lamp-bulb", 0.028, 0.004, HEAD + direction * 0.04, mat=bulb_mat, verts=48)
bulb.rotation_euler = shade.rotation_euler

# A window behind the desk, before sunrise.
box("wall", (4, 0.05, 2.5), (0, 1.25, 1.0), mat=principled("wall", (0.07, 0.07, 0.09), rough=0.9))
win_mat = textured("dawn", "dawn.png", emission=0.55)
bpy.ops.mesh.primitive_plane_add(size=1)
win = bpy.context.object
win.name = "window"
win.scale = (1.3, 0.95, 1)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
win.rotation_euler = (math.radians(90), 0, 0)
win.location = (0.35, 1.215, 0.75)
win.data.materials.append(win_mat)
frame_mat = principled("window-frame", (0.03, 0.03, 0.035), rough=0.5)
for x in (-0.3, 0.35, 1.0):
    box(f"mullion{x}", (0.03, 0.02, 0.95), (x, 1.205, 0.75), mat=frame_mat)
for zz in (0.28, 0.75, 1.22):
    box(f"transom{zz}", (1.33, 0.02, 0.03), (0.35, 1.205, zz), mat=frame_mat)

# A mug and a few pens.
ceramic = principled("ceramic", (0.82, 0.8, 0.76), rough=0.12, coat=0.4)
cylinder("mug", 0.04, 0.095, (-0.46, 0.2, 0.0475), mat=ceramic)
cylinder("tea", 0.036, 0.002, (-0.46, 0.2, 0.084), mat=principled("tea", (0.09, 0.04, 0.012), rough=0.08))
bpy.ops.mesh.primitive_torus_add(major_radius=0.026, minor_radius=0.007, location=(-0.505, 0.2, 0.05), rotation=(math.radians(90), 0, 0))
bpy.context.object.data.materials.append(ceramic)
for name, loc, rz, col in [
    ("pen", (0.2, -0.12, 0.0045), 62, (0.05, 0.04, 0.2)),
    ("highlighter", (-0.32, -0.16, 0.009), -60, (0.62, 0.55, 0.95)),
    ("pencil", (0.2, 0.21, 0.004), 80, (0.85, 0.55, 0.1)),
]:
    cylinder(name, 0.0045 if name != "highlighter" else 0.008, 0.145, loc, (math.radians(90), 0, math.radians(rz)), principled(name, col, rough=0.35, coat=0.5), 24)

# ── light ───────────────────────────────────────────────────────

world = bpy.data.worlds.new("dawn")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.0016, 0.002, 0.0048, 1)

bpy.ops.object.light_add(type="SPOT", location=HEAD + direction * 0.03)
lamp = bpy.context.object
lamp.name = "lamp"
lamp.data.color = (1.0, 0.72, 0.44)
lamp.data.spot_size = math.radians(92)
lamp.data.spot_blend = 0.8
lamp.data.shadow_soft_size = 0.04
lamp.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

bpy.ops.object.light_add(type="AREA", location=(0.45, 1.05, 0.85))
dawn = bpy.context.object
dawn.name = "dawn"
dawn.data.energy = 26
dawn.data.size = 1.1
dawn.data.color = (0.55, 0.6, 1.0)
dawn.rotation_euler = (Vector((0.0, 0.05, 0.0)) - dawn.location).to_track_quat("-Z", "Y").to_euler()

bpy.ops.object.light_add(type="AREA", location=(0.0, -0.9, 0.35))
fill = bpy.context.object
fill.name = "fill"
fill.data.energy = 0.6
fill.data.size = 0.8
fill.data.color = (0.75, 0.74, 1.0)
fill.rotation_euler = (Vector((0.0, 0.1, 0.0)) - fill.location).to_track_quat("-Z", "Y").to_euler()

# Near darkness at first: only the sky, brightening a little through the shot.
for f, e in [(1, 5.0), (60, 9.0), (180, 22.0), (LAST, 26.0)]:
    dawn.data.energy = e
    dawn.data.keyframe_insert("energy", frame=f)
for f, e in [(1, 0.08), (60, 0.2), (180, 0.55)]:
    fill.data.energy = e
    fill.data.keyframe_insert("energy", frame=f)
# The lamp comes on just after the first line begins; a warm, quick swell.
for f, e in [(1, 0.0), (34, 0.0), (40, 3.2), (44, 2.6), (60, 8.0)]:
    lamp.data.energy = e
    lamp.data.keyframe_insert("energy", frame=f)
for f, e in [(1, 0.0), (34, 0.0), (40, 8.0), (44, 6.0), (60, 18.0)]:
    bulb_em.inputs["Strength"].default_value = e
    bulb_em.inputs["Strength"].keyframe_insert("default_value", frame=f)

# ── camera ─────────────────────────────────────────────────────

cam_data = bpy.data.cameras.new("cam")
cam = bpy.data.objects.new("cam", cam_data)
link(cam)
scene.camera = cam
cam_data.sensor_width = 36
cam_data.lens = 50
cam_data.dof.use_dof = True
aim = bpy.data.objects.new("aim", None)
link(aim)
cam_data.dof.focus_object = aim
track = cam.constraints.new("TRACK_TO")
track.target = aim
track.track_axis = "TRACK_NEGATIVE_Z"
track.up_axis = "UP_Y"


def key(obj, frame, **props):
    for k, v in props.items():
        setattr(obj, k, v)
        obj.keyframe_insert(k, frame=frame)


rot = Matrix.Rotation(CLK_ROT, 4, "Z")
clock_center = Vector(clock.location) + rot @ Vector((0, -0.0196, 0))
END_H = RING_R * 2 / 0.3 / (cam_data.sensor_width * 9 / 16 / cam_data.lens)  # the ring fills ~30% of the height
path = [
    (1, Vector((0.66, -0.16, 0.075)), Vector((0.44, 0.24, 0.05))),       # low across the book spines, in the dark
    (92, Vector((0.46, -0.27, 0.11)), clock_center + Vector((0, 0, -0.004))),  # the clock, 5:42, as the lamp warms the desk
    (162, Vector((0.0, -0.74, 0.4)), Vector((-0.06, 0.12, 0.17))),       # back and up: the whole desk, the lamp, the window
    (232, RING + Vector((0.03, -0.17, 0.23)), RING + Vector((0, 0.006, 0))),
    (LAST, RING + Vector((0.0, -0.012, END_H)), RING),                   # down onto the ringed date
]
for f, c, a in path:
    key(cam, f, location=c)
    key(aim, f, location=a)
# The lens opens up for the wide view of the desk (the lamp and the window come in), then closes again.
for f, lens in [(1, 50), (92, 50), (162, 32), (232, 46), (LAST, 50)]:
    cam_data.lens = lens
    cam_data.keyframe_insert("lens", frame=f)
for f, s in [(1, 2.0), (92, 2.0), (162, 4.0), (232, 2.8), (LAST, 3.2)]:
    cam_data.dof.aperture_fstop = s
    cam_data.dof.keyframe_insert("aperture_fstop", frame=f)

for ob in (cam, aim):
    ad = ob.animation_data
    if ad and ad.action:
        for fc in getattr(ad.action, "fcurves", []):
            for kp in fc.keyframe_points:
                kp.interpolation = "BEZIER"
                kp.easing = "AUTO"
            # A steadier glide: no overshoot between keys.
            for kp in fc.keyframe_points:
                kp.handle_left_type = "AUTO_CLAMPED"
                kp.handle_right_type = "AUTO_CLAMPED"

# ── render ─────────────────────────────────────────────────────

r = scene.render
r.engine = "CYCLES"
r.resolution_x, r.resolution_y = RX, RY
r.resolution_percentage = 100
r.image_settings.file_format = "PNG"
r.image_settings.color_depth = "16"
c = scene.cycles
c.device = "CPU"
c.samples = int(opt["--samples"])
c.adaptive_threshold = 0.05
c.adaptive_min_samples = 8
c.use_denoising = True
c.denoiser = "OPENIMAGEDENOISE"
c.denoising_prefilter = "ACCURATE"
try:
    c.denoising_quality = "HIGH"
except Exception:
    pass
c.max_bounces = 3
c.diffuse_bounces = 2
c.glossy_bounces = 1
c.transmission_bounces = 2
c.transparent_max_bounces = 4
c.blur_glossy = 1.0
c.sample_clamp_indirect = 4.0
c.caustics_reflective = False
c.caustics_refractive = False
c.use_light_tree = True
r.use_persistent_data = True
scene.view_settings.view_transform = "AgX"
for look in ("AgX - Medium High Contrast", "Medium High Contrast"):
    try:
        scene.view_settings.look = look
        break
    except TypeError:
        pass
scene.view_settings.exposure = 0.55


def match_point():
    """Where the ring's centre and radius land in the last frame, in pixels."""
    from bpy_extras.object_utils import world_to_camera_view

    scene.frame_set(LAST)
    dg = bpy.context.evaluated_depsgraph_get()
    camo = cam.evaluated_get(dg)
    p = world_to_camera_view(scene, camo, RING)
    q = world_to_camera_view(scene, camo, RING + Vector((RING_R, 0, 0)))
    cx, cy = p.x * RX, (1 - p.y) * RY
    rr = math.hypot((q.x - p.x) * RX, (q.y - p.y) * RY)
    return {"frame": LAST, "x": round(cx, 2), "y": round(cy, 2), "r": round(rr, 2), "res": [RX, RY]}


out = opt["--out"]
if opt["--still"]:
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    scene.frame_set(int(opt["--still"]))
    r.filepath = out
    bpy.ops.render.render(write_still=True)
else:
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, "match.json"), "w") as f:
        json.dump(match_point(), f)
    r.filepath = os.path.join(out, "####")
    # Frames already on disk are kept, so an interrupted render resumes where it stopped.
    r.use_overwrite = False
    scene.frame_start, scene.frame_end = F0, F1
    bpy.ops.render.render(animation=True)
