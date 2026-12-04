"""Environment A, "Midnight Reality": the study desk of the opening, in Blender Cycles.

    blender -b -P scripts/blender/desk.py -- --shot <name> --out <file.png> [--res 4608x2592] [--samples 256]

Shots (stills; the edit moves through them with slow pushes, rack focus and
light that changes over time):

  notebook      the unfinished plan for today, very shallow focus, lamp light
  clock_night   the desk clock face-on at 11:41 PM, under the lamp
  clock_dawn    the same clock at 5:10 AM, in the first blue light of a window
  textbook      a Polity textbook read hard: highlights, a pencil line
  calendar      December on the wall: three days crossed off, today ringed
  wide          the whole desk at night: lamp, notes, books, clock, laptop

The clock is filmed face-on without its second hand: the edit draws the red
hand and ticks it on the beat, so the stills stay stills.

Textures come from scripts/blender/textures.py (.work/tex). Everything else
is procedural. Based on promo-film/scripts/blender/desk.py.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
opt = {"--shot": "wide", "--out": "/tmp/desk.png", "--res": "4608x2592", "--samples": "256"}
for i in range(0, len(argv) - 1, 2):
    opt[argv[i]] = argv[i + 1]
SHOT = opt["--shot"]
RX, RY = (int(v) for v in opt["--res"].split("x"))
HERE = os.path.dirname(os.path.abspath(__file__))
TEX = os.path.abspath(os.path.join(HERE, "..", "..", ".work", "tex"))
DAWN = SHOT == "clock_dawn"

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# ── materials ────────────────────────────────────────────────────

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


def textured(name, image, rough=0.75, emission=0.0, sheen=0.0, bump=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(os.path.join(TEX, image))
    tex.interpolation = "Cubic"
    nt.links.new(tex.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = rough
    b.inputs["Specular IOR Level"].default_value = 0.35
    if sheen:
        b.inputs["Sheen Weight"].default_value = sheen
    if bump:
        bw = nt.nodes.new("ShaderNodeRGBToBW")
        bn = nt.nodes.new("ShaderNodeBump")
        bn.inputs["Strength"].default_value = bump
        bn.inputs["Distance"].default_value = 0.0004
        nt.links.new(tex.outputs["Color"], bw.inputs["Color"])
        nt.links.new(bw.outputs["Val"], bn.inputs["Height"])
        nt.links.new(bn.outputs["Normal"], b.inputs["Normal"])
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
    return m


# ── geometry helpers ─────────────────────────────────────────────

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


def sheet(name, w, h, loc, rot_z=0.0, mat=None, curl=0.0, segments=(24, 24), lift=0.0005, rot=None):
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=segments[0], y_subdivisions=segments[1], size=1, location=(0, 0, 0))
    o = bpy.context.object
    o.name = name
    for v in o.data.vertices:
        x, y = v.co.x * w, v.co.y * h
        v.co = Vector((x, y, curl * (abs(v.co.x) * 2) ** 2.2))
    o.location = (loc[0], loc[1], loc[2] + lift)
    o.rotation_euler = rot if rot else (0, 0, rot_z)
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


def aim_at(obj, target):
    obj.rotation_euler = (Vector(target) - Vector(obj.location)).to_track_quat("-Z", "Y").to_euler()


# ── the desk ────────────────────────────────────────────────────

walnut = textured("walnut", "walnut.png", rough=0.36, bump=0.25)
wb = walnut.node_tree.nodes["Principled BSDF"]
wb.inputs["Coat Weight"].default_value = 0.35
wb.inputs["Coat Roughness"].default_value = 0.12
desk = box("desk", (2.4, 1.3, 0.05), (0, 0.15, -0.025), mat=walnut, bevel=0.004)
uv = desk.data.uv_layers.active.data
for poly in desk.data.polygons:
    for li in poly.loop_indices:
        co = desk.data.vertices[desk.data.loops[li].vertex_index].co
        uv[li].uv = (co.x / 2.4 + 0.5, co.y / 1.3 + 0.5)

paper_edge = principled("page-edge", (0.78, 0.74, 0.66), rough=0.85)
cover_navy = principled("cover", (0.03, 0.05, 0.11), rough=0.55)

# The open notebook.
NB = (-0.08, 0.02, 0.0)
NB_ROT = math.radians(-5)
box("nb-cover", (0.452, 0.312, 0.003), (NB[0], NB[1], 0.0015), (0, 0, NB_ROT), cover_navy, bevel=0.0015)
box("nb-block", (0.436, 0.298, 0.006), (NB[0], NB[1], 0.006), (0, 0, NB_ROT), paper_edge)
nb_pages = sheet("nb-pages", 0.44, 0.3, (NB[0], NB[1], 0.0102), NB_ROT, textured("notebook", "notebook.png", rough=0.82, sheen=0.15), segments=(60, 20))
for v in nb_pages.data.vertices:
    u = v.co.x / 0.44
    v.co.z = 0.0072 * math.exp(-((u / 0.12) ** 2)) + 0.0016 * (abs(u) * 2) ** 2

# The textbook, open at Part III, to the right of the notebook.
TB = (0.43, -0.2, 0.0)
TB_ROT = math.radians(11)
box("tb-cover", (0.36, 0.25, 0.004), (TB[0], TB[1], 0.002), (0, 0, TB_ROT), principled("tb-cover", (0.05, 0.08, 0.2), rough=0.5), bevel=0.0015)
box("tb-block", (0.35, 0.24, 0.026), (TB[0], TB[1], 0.017), (0, 0, TB_ROT), paper_edge)
tb_pages = sheet("tb-pages", 0.352, 0.236, (TB[0], TB[1], 0.0302), TB_ROT, textured("textbook", "textbook.png", rough=0.8, sheen=0.12), segments=(80, 20))
for v in tb_pages.data.vertices:
    u = v.co.x / 0.352
    v.co.z = -0.009 * math.exp(-((u / 0.05) ** 2)) + 0.0042 * math.sin(math.pi * min(1, abs(u) * 2)) ** 0.7
# A highlighter resting across the right page.
cylinder("hl-body", 0.0085, 0.13, (TB[0] + 0.2, TB[1] + 0.16, 0.0085), (math.radians(90), 0, math.radians(12)), principled("hl", (0.95, 0.82, 0.08), rough=0.3, coat=0.6), 32)
cylinder("hl-cap", 0.0092, 0.035, (TB[0] + 0.212, TB[1] + 0.225, 0.0085), (math.radians(90), 0, math.radians(12)), principled("hl-cap", (0.9, 0.75, 0.05), rough=0.25, coat=0.6), 32)

# Paper: the timetable, loose notes and sticky notes.
sheet("timetable", 0.21, 0.297, (0.74, 0.02, 0.0), math.radians(21), textured("timetable", "timetable.png", rough=0.8), curl=0.004)
for name, img, loc, rz in [
    ("sticky1", "sticky_yellow.png", (0.14, -0.2, 0.0), 9),
    ("sticky2", "sticky_pink.png", (-0.36, 0.19, 0.0), -14),
    ("sticky3", "sticky_mint.png", (0.55, 0.12, 0.0), 22),
    ("sticky4", "sticky_yellow.png", (-0.3, -0.21, 0.0), -31),
]:
    sheet(name, 0.076, 0.076, loc, math.radians(rz), textured(name, img, rough=0.7), curl=0.002, segments=(8, 8), lift=0.0012)

# A stack of books, spines to the camera.
stack_x, stack_y = 0.5, 0.36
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

# The desk clock, built in its own frame so the parts line up.
CLK = Vector((0.25, 0.14, 0.0))
CLK_ROT = math.radians(-14)
clock = bpy.data.objects.new("clock", None)
link(clock)
clock.location = (CLK.x, CLK.y, 0.072)
clock.rotation_euler = (0, 0, CLK_ROT)
clock_body = principled("clock-body", (0.012, 0.014, 0.018), rough=0.28, metal=0.7, coat=0.5)
bezel_mat = principled("clock-bezel", (0.66, 0.62, 0.56), rough=0.16, metal=1.0)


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
for f in (-1, 1):
    clock_part(cylinder(f"clock-foot{f}", 0.005, 0.03, (0, 0, 0), (math.radians(90), 0, 0), clock_body, 24), (f * 0.036, -0.004, -0.062))

pivot = bpy.data.objects.new("hands", None)
link(pivot)
pivot.parent = clock
pivot.location = (0, -0.0196, 0)
pivot.rotation_euler = (math.radians(90), 0, 0)
hand_mat = principled("hands", (0.01, 0.01, 0.012), rough=0.4)
red_mat = principled("second", (0.75, 0.05, 0.03), rough=0.35)


def clock_hand(name, length, width, angle_deg, mat, z):
    bpy.ops.mesh.primitive_cube_add(size=1)
    h = bpy.context.object
    h.name = name
    h.scale = (width, length, 0.0007)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for v in h.data.vertices:
        v.co.y += length / 2 - length * 0.14
    h.data.materials.append(mat)
    h.parent = pivot
    h.location = (0, 0, z)
    h.rotation_euler = (0, 0, math.radians(angle_deg))
    return h


hh, mm = (5, 10) if DAWN else (11, 41)
clock_hand("hour", 0.032, 0.0038, -(hh + mm / 60) * 30, hand_mat, 0.0006)
clock_hand("minute", 0.047, 0.0026, -mm * 6, hand_mat, 0.0012)
CLOCK_MACRO = SHOT in ("clock_night", "clock_dawn")
if not CLOCK_MACRO:
    clock_hand("secondhand", 0.052, 0.001, -18 * 6, red_mat, 0.0018)
clock_part(cylinder("clock-cap", 0.0028, 0.002, (0, 0, 0), (math.radians(90), 0, 0), red_mat, 24), (0, -0.0222, 0))

# The laptop, half-open towards the camera, its screen a mess of separate tools.
LP = Vector((-0.06, 0.45, 0.0))
alu = principled("aluminium", (0.32, 0.33, 0.35), rough=0.32, metal=1.0)
box("laptop-base", (0.32, 0.22, 0.012), (LP.x, LP.y, 0.006), (0, 0, math.radians(4)), alu, bevel=0.003)
lid = bpy.data.objects.new("lid", None)
link(lid)
lid.location = (LP.x, LP.y + 0.11, 0.012)
lid_shell = box("lid-shell", (0.32, 0.006, 0.215), (0, 0, 0.1075), mat=alu, bevel=0.003)
lid_shell.parent = lid
bz = box("bezel", (0.312, 0.001, 0.207), (0, -0.0032, 0.1075), mat=principled("bezel", (0.01, 0.01, 0.012), rough=0.2))
bz.parent = lid
bpy.ops.mesh.primitive_plane_add(size=1)
scr = bpy.context.object
scr.scale = (0.296, 0.185, 1)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
scr.rotation_euler = (math.radians(90), 0, 0)
scr.location = (0, -0.0039, 0.112)
scr.data.materials.append(textured("screen", "laptop.png", emission=0.55))
scr.parent = lid
lid.rotation_euler = (math.radians(-14), 0, math.radians(4))
box("keys", (0.27, 0.11, 0.0008), (LP.x, LP.y + 0.01, 0.0122), (0, 0, math.radians(4)), principled("keys", (0.02, 0.02, 0.022), rough=0.6))

# A cup of chai, pens and a pencil.
ceramic = principled("ceramic", (0.84, 0.82, 0.78), rough=0.12, coat=0.4)
cylinder("mug", 0.04, 0.095, (-0.5, 0.24, 0.0475), mat=ceramic)
cylinder("chai", 0.036, 0.002, (-0.5, 0.24, 0.084), mat=principled("chai", (0.32, 0.17, 0.07), rough=0.1))
bpy.ops.mesh.primitive_torus_add(major_radius=0.026, minor_radius=0.007, location=(-0.545, 0.24, 0.05), rotation=(math.radians(90), 0, 0))
bpy.context.object.data.materials.append(ceramic)
for name, loc, rz, col in [
    ("pen", (0.2, -0.13, 0.0045), 62, (0.02, 0.05, 0.25)),
    ("pencil", (0.2, 0.24, 0.004), 80, (0.85, 0.55, 0.1)),
    ("pen-red", (-0.33, -0.15, 0.0045), -48, (0.6, 0.04, 0.05)),
]:
    cylinder(name, 0.0045, 0.145, loc, (math.radians(90), 0, math.radians(rz)), principled(name, col, rough=0.35, coat=0.5), 24)

# The desk lamp, an architect's lamp over the left of the notebook.
lamp_black = principled("lamp-black", (0.015, 0.014, 0.013), rough=0.35, metal=0.6, coat=0.3)
brass = principled("lamp-brass", (0.78, 0.56, 0.3), rough=0.22, metal=1.0)
BASE = Vector((-0.62, 0.32, 0.0))
cylinder("lamp-base", 0.075, 0.018, (BASE.x, BASE.y, 0.009), mat=lamp_black, verts=64)
ELBOW = Vector((-0.66, 0.24, 0.36))
HEAD = Vector((-0.44, 0.04, 0.4))


def rod(name, a, b, r, mat):
    a, b = Vector(a), Vector(b)
    mid, d = (a + b) / 2, b - a
    o = cylinder(name, r, d.length, mid, mat=mat, verts=24)
    o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    return o


rod("arm-low", BASE + Vector((0, 0, 0.018)), ELBOW, 0.006, brass)
rod("arm-high", ELBOW, HEAD, 0.006, brass)
cylinder("elbow", 0.012, 0.03, ELBOW, (0, math.radians(90), 0), lamp_black, 24)
TARGET = Vector((-0.12, 0.0, 0.0))
bpy.ops.mesh.primitive_cone_add(vertices=64, radius1=0.07, radius2=0.028, depth=0.11, end_fill_type="NOTHING", location=HEAD)
shade = bpy.context.object
shade.data.materials.append(lamp_black)
shade.rotation_euler = (HEAD - TARGET).to_track_quat("Z", "Y").to_euler()
solid = shade.modifiers.new("solid", "SOLIDIFY")
solid.thickness = 0.002
bpy.ops.object.shade_smooth()
inner = principled("lamp-inner", (0.9, 0.86, 0.78), rough=0.3)
shade.data.materials.append(inner)
solid.material_offset = 1
bulb_pos = HEAD + (TARGET - HEAD).normalized() * 0.03
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.022, location=bulb_pos, segments=32, ring_count=16)
bulb = bpy.context.object
bulb.data.materials.append(emission_mat("bulb", (1.0, 0.62, 0.3), 0.0 if DAWN else 60.0))
bpy.ops.object.shade_smooth()

# The wall behind, warm dark plaster, with the calendar hanging on it.
wall = box("wall", (4, 0.05, 2.5), (0, 0.98, 1.0), mat=principled("wall", (0.1, 0.082, 0.07), rough=0.92))
CAL = Vector((-0.2, 0.952, 0.34))
sheet("calendar", 0.25, 0.3125, (CAL.x, CAL.y, CAL.z), mat=textured("calendar", "calendar.png", rough=0.78), segments=(20, 20), lift=0.0, rot=(math.radians(90), 0, 0))
cylinder("cal-pin", 0.004, 0.01, (CAL.x, CAL.y - 0.004, CAL.z + 0.17), (math.radians(90), 0, 0), principled("pin", (0.6, 0.05, 0.05), rough=0.3), 16)

# ── light ───────────────────────────────────────────────────────

world = bpy.data.worlds.new("night")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.006, 0.009, 0.016, 1) if DAWN else (0.0012, 0.0011, 0.0012, 1)

bpy.ops.object.light_add(type="SPOT", location=bulb_pos)
lamp = bpy.context.object
lamp.name = "lamp"
lamp.data.energy = 0.0 if DAWN else 14.0
lamp.data.color = (1.0, 0.52, 0.22)  # tungsten, warm (about 2400-2700 K once AgX desaturates it)
lamp.data.spot_size = math.radians(96)
lamp.data.spot_blend = 0.55
lamp.data.shadow_soft_size = 0.02
aim_at(lamp, TARGET)

# The lamp's warm spill off the desk onto the wall (it lights the calendar softly).
bpy.ops.object.light_add(type="AREA", location=(-0.3, 0.3, 0.05))
spill = bpy.context.object
spill.data.energy = 0.0 if DAWN else 5.0
spill.data.size = 0.8
spill.data.color = (1.0, 0.5, 0.22)
aim_at(spill, (-0.4, 0.95, 0.5))

# A faint cool rim from a window at the back right: night (or dawn, much stronger).
bpy.ops.object.light_add(type="AREA", location=(1.3, 0.75, 0.75))
window = bpy.context.object
window.data.energy = 140.0 if DAWN else 3.5
window.data.size = 1.3
window.data.color = (0.62, 0.74, 1.0) if DAWN else (0.45, 0.58, 1.0)
aim_at(window, (0.15, 0.1, 0.05))

bpy.ops.object.light_add(type="AREA", location=(-0.06, 0.33, 0.16))
glow = bpy.context.object
glow.data.energy = 0.0 if DAWN else 0.3
glow.data.size = 0.3
glow.data.color = (0.6, 0.72, 1.0)
glow.rotation_euler = (math.radians(-70), 0, 0)
if DAWN:
    scr.data.materials[0].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 0.0

# ── camera ─────────────────────────────────────────────────────

cam_data = bpy.data.cameras.new("cam")
cam = bpy.data.objects.new("cam", cam_data)
link(cam)
scene.camera = cam
cam_data.sensor_width = 36
cam_data.dof.use_dof = True


def frame(loc, target, lens, fstop, focus=None):
    cam.location = loc
    aim_at(cam, target)
    cam_data.lens = lens
    cam_data.dof.aperture_fstop = fstop
    cam_data.dof.focus_distance = ((Vector(focus) if focus else Vector(target)) - Vector(loc)).length


if SHOT == "notebook":
    # Low over the left page; focus on the middle of today's list.
    frame((-0.06, -0.34, 0.165), (-0.21, 0.02, 0.012), 58, 2.0)
elif CLOCK_MACRO:
    # Face-on, on the clock's own axis, so the edit can draw the second hand as a plain rotation.
    fwd = Vector((math.sin(CLK_ROT), -math.cos(CLK_ROT), 0))  # the clock's local -Y in world space
    centre = Vector((CLK.x, CLK.y, 0.072)) + fwd * 0.0196
    frame(tuple(centre + fwd * 0.62), tuple(centre), 85, 4.0)
elif SHOT == "textbook":
    # Across the highlighted Article 20 and 21 on the right page, the highlighter close and soft.
    p = Vector((TB[0], TB[1], 0.03))
    r = Vector((math.cos(TB_ROT), math.sin(TB_ROT), 0))
    look = p + r * 0.08 + Vector((-math.sin(TB_ROT), math.cos(TB_ROT), 0)) * 0.035 + Vector((0, 0, 0.002))
    frame(tuple(look + Vector((-0.06, -0.24, 0.13))), tuple(look), 70, 2.4)
elif SHOT == "calendar":
    frame((CAL.x + 0.1, CAL.y - 0.8, CAL.z - 0.04), (CAL.x + 0.005, CAL.y, CAL.z + 0.03), 62, 3.2)
else:
    # The whole desk: lamp at the left, calendar on the wall, the clock and the books.
    frame((0.05, -1.08, 0.6), (0.02, 0.2, 0.08), 34, 4.0, focus=(0.0, 0.05, 0.02))

# A practical for the close shots: the lamp's warm light where the subject sits (cool window light at dawn).
def practical(loc, target, energy, color, size=0.18):
    bpy.ops.object.light_add(type="AREA", location=loc)
    l = bpy.context.object
    l.data.energy = energy
    l.data.size = size
    l.data.color = color
    aim_at(l, target)


if SHOT == "clock_night":
    practical((CLK.x - 0.28, CLK.y - 0.26, 0.24), (CLK.x, CLK.y, 0.072), 1.4, (1.0, 0.56, 0.26))
elif SHOT == "clock_dawn":
    practical((CLK.x + 0.4, CLK.y - 0.25, 0.3), (CLK.x, CLK.y, 0.072), 2.2, (0.66, 0.78, 1.0), 0.5)
elif SHOT == "textbook":
    practical((TB[0] - 0.3, TB[1] - 0.05, 0.32), (TB[0] + 0.05, TB[1], 0.03), 2.4, (1.0, 0.56, 0.26), 0.25)
elif SHOT == "calendar":
    practical((CAL.x - 0.3, CAL.y - 0.45, CAL.z - 0.25), (CAL.x, CAL.y, CAL.z), 2.0, (1.0, 0.56, 0.26), 0.3)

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
c.adaptive_threshold = 0.03
c.adaptive_min_samples = 16
c.use_denoising = True
c.denoiser = "OPENIMAGEDENOISE"
c.denoising_prefilter = "ACCURATE"
try:
    c.denoising_quality = "HIGH"
except Exception:
    pass
c.max_bounces = 5
c.diffuse_bounces = 3
c.glossy_bounces = 3
c.transmission_bounces = 3
c.blur_glossy = 1.0
c.sample_clamp_indirect = 6.0
c.caustics_reflective = False
c.caustics_refractive = False
c.use_light_tree = True
scene.view_settings.view_transform = "AgX"
for look in ("AgX - Medium High Contrast", "Medium High Contrast"):
    try:
        scene.view_settings.look = look
        break
    except TypeError:
        pass
scene.view_settings.exposure = (0.85 if SHOT == "notebook" else 0.75) if not DAWN else 0.6
r.filepath = opt["--out"]
bpy.ops.render.render(write_still=True)
