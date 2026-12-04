"""Environments B and E: the porcelain studio, with the ₹0 and the DoOrDie mark in optical glass.

    blender -b -P scripts/blender/studio.py -- --shot <name> --out <file.png> [--res 3840x2160] [--samples 192]

Shots:
  rupee_full   "₹0" in crimson-tinted optical glass on a porcelain stage, fully lit
  rupee_rim    the same frame lit only by its rim and the crimson light behind it
               (the edit crossfades rim -> full, so the numeral emerges through light)
  mark_full    the DoOrDie mark in glass, its node in crimson, floating over porcelain

The mark follows the app's geometry (src/components/layout/logo.tsx: rings of
radius 12.5 and 7 in a 32-unit box, the stem from the top of the outer ring
to the inner ring, the node at the top). Text is set in Poppins SemiBold,
the app's own face, which carries the rupee sign.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
opt = {"--shot": "rupee_full", "--out": "/tmp/studio.png", "--res": "3840x2160", "--samples": "192"}
for i in range(0, len(argv) - 1, 2):
    opt[argv[i]] = argv[i + 1]
SHOT = opt["--shot"]
RX, RY = (int(v) for v in opt["--res"].split("x"))
HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.abspath(os.path.join(HERE, "..", "..", "public", "fonts"))
RIM_ONLY = SHOT == "rupee_rim"

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def aim_at(obj, target):
    obj.rotation_euler = (Vector(target) - Vector(obj.location)).to_track_quat("-Z", "Y").to_euler()


def porcelain():
    m = bpy.data.materials.new("porcelain")
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (0.93, 0.905, 0.895, 1)
    b.inputs["Roughness"].default_value = 0.3
    b.inputs["Coat Weight"].default_value = 0.5
    b.inputs["Coat Roughness"].default_value = 0.22
    b.inputs["Subsurface Weight"].default_value = 0.08
    return m


def glass(name, tint=(1.0, 0.9, 0.92), absorb=(0.0, 0.0, 0.0), density=0.0, rough=0.015, ior=1.47):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*tint, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["IOR"].default_value = ior
    b.inputs["Transmission Weight"].default_value = 1.0
    b.inputs["Coat Weight"].default_value = 0.4
    b.inputs["Coat Roughness"].default_value = 0.02
    if density > 0:
        va = nt.nodes.new("ShaderNodeVolumeAbsorption")
        va.inputs["Color"].default_value = (*absorb, 1)
        va.inputs["Density"].default_value = density
        nt.links.new(va.outputs[0], nt.nodes["Material Output"].inputs["Volume"])
    return m


def emission(name, color, strength):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.remove(nt.nodes["Principled BSDF"])
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs["Color"].default_value = (*color, 1)
    e.inputs["Strength"].default_value = strength
    nt.links.new(e.outputs[0], nt.nodes["Material Output"].inputs[0])
    return m


# ── the stage: a porcelain floor sweeping up into a wall, out of focus behind ──
stage = porcelain()
bpy.ops.mesh.primitive_plane_add(size=1)
floor = bpy.context.object
floor.scale = (600, 600, 1)
bpy.ops.object.transform_apply(scale=True)
floor.data.materials.append(stage)
world = bpy.data.worlds.new("studio")
scene.world = world
world.use_nodes = True
wn = world.node_tree
bg = wn.nodes["Background"]
tc = wn.nodes.new("ShaderNodeTexCoord")
sep = wn.nodes.new("ShaderNodeSeparateXYZ")
ramp = wn.nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].position = 0.0
ramp.color_ramp.elements[0].color = (0.86, 0.82, 0.82, 1)  # at the horizon
ramp.color_ramp.elements[1].position = 0.55
ramp.color_ramp.elements[1].color = (0.42, 0.39, 0.4, 1)  # overhead, deeper
wn.links.new(tc.outputs["Generated"], sep.inputs[0])
wn.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
wn.links.new(ramp.outputs["Color"], bg.inputs["Color"])
bg.inputs[1].default_value = 0.015 if RIM_ONLY else 1.05

# ── the subject ──
if SHOT.startswith("rupee"):
    curve = bpy.data.curves.new("rupee", type="FONT")
    curve.body = os.environ.get("STUDIO_TEXT", "₹0")
    curve.font = bpy.data.fonts.load(os.path.join(FONTS, "Poppins-SemiBold.ttf"))
    curve.size = 2.2
    curve.extrude = 0.16
    curve.bevel_depth = 0.035
    curve.bevel_resolution = 8
    curve.align_x = "CENTER"
    curve.align_y = "BOTTOM_BASELINE"
    curve.space_character = 1.04
    text = bpy.data.objects.new("rupee", curve)
    bpy.context.collection.objects.link(text)
    text.rotation_euler = (math.radians(90), 0, 0)
    text.location = (0, 0, 0.0)
    text.data.materials.append(glass("rupee-glass", tint=(1.0, 0.86, 0.88), absorb=(0.96, 0.2, 0.28), density=0.6))
    subject_centre = Vector((0, 0, 0.82))
    # A thin crimson line of light on the floor, under the numeral (the light the film carries).
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, -0.25, 0.002))
    line = bpy.context.object
    line.scale = (2.6, 0.012, 1)
    line.data.materials.append(emission("line", (1.0, 0.16, 0.25), 0 if RIM_ONLY else 6))
else:
    s = 1.0 / 12.5  # the mark's units to metres: the outer ring is 2 m across
    ring_mat = glass("ring-glass", tint=(0.98, 0.96, 0.97), absorb=(0.9, 0.6, 0.65), density=0.05, rough=0.01)
    crim_mat = glass("crimson-glass", tint=(1.0, 0.3, 0.38), absorb=(0.95, 0.12, 0.2), density=1.2, rough=0.02)
    h = 1.45
    for name, R, minor in (("outer", 12.5, 0.85), ("inner", 7.0, 0.85)):
        bpy.ops.mesh.primitive_torus_add(major_radius=R * s, minor_radius=minor * s, major_segments=192, minor_segments=48, location=(0, 0, h), rotation=(math.radians(90), 0, 0))
        o = bpy.context.object
        o.name = name
        o.data.materials.append(ring_mat)
        bpy.ops.object.shade_smooth()
    # The stem from the top of the outer ring to the inner ring.
    top, bottom = 12.5 * s, 7.0 * s
    bpy.ops.mesh.primitive_cylinder_add(radius=0.75 * s, depth=(top - bottom), vertices=64, location=(0, 0, h + (top + bottom) / 2))
    stem = bpy.context.object
    stem.data.materials.append(crim_mat)
    bpy.ops.object.shade_smooth()
    bpy.ops.mesh.primitive_uv_sphere_add(radius=2.4 * s, segments=96, ring_count=48, location=(0, 0, h + top))
    node = bpy.context.object
    node_mat = glass("node-glass", tint=(1.0, 0.18, 0.28), absorb=(0.95, 0.06, 0.12), density=14.0, rough=0.02)
    nb = node_mat.node_tree.nodes["Principled BSDF"]
    nb.inputs["Emission Color"].default_value = (1.0, 0.12, 0.22, 1)
    nb.inputs["Emission Strength"].default_value = 2.2
    node.data.materials.append(node_mat)
    bpy.ops.object.shade_smooth()
    # The node's own light, inside it.
    bpy.ops.object.light_add(type="POINT", location=(0, 0, h + top))
    core = bpy.context.object
    core.data.energy = 25
    core.data.color = (1.0, 0.25, 0.33)
    core.data.shadow_soft_size = 0.12
    subject_centre = Vector((0, 0, h))

# ── light ──
def area(name, loc, target, energy, size, color=(1, 1, 1), shape="RECTANGLE", sy=None):
    bpy.ops.object.light_add(type="AREA", location=loc)
    l = bpy.context.object
    l.name = name
    l.data.energy = energy
    l.data.shape = shape
    l.data.size = size
    if sy:
        l.data.size_y = sy
    l.data.color = color
    aim_at(l, target)
    return l


c = subject_centre
if not RIM_ONLY:
    area("key", (-4.5, -5.5, 6.5), c, 2600, 4.0, (1.0, 0.97, 0.95))
    area("fill", (5.5, -6.0, 2.5), c, 700, 5.0, (1.0, 0.95, 0.95))
    area("top", (0, 0.5, 9), c, 900, 6.0, (1.0, 0.98, 0.97))
# Rim strips behind, left and right, and the crimson light behind the subject.
area("rim-l", (-4.0, 3.2, 2.4), c, 900 if RIM_ONLY else 650, 0.35, (1.0, 0.96, 0.95), "RECTANGLE", 4.0)
area("rim-r", (4.0, 3.2, 2.4), c, 900 if RIM_ONLY else 650, 0.35, (1.0, 0.92, 0.93), "RECTANGLE", 4.0)
area("crimson", (0, 4.5, 1.2), c, 1800 if RIM_ONLY else 1300, 3.0, (1.0, 0.14, 0.24))
# A crimson card off to the right, for crimson reflections in the glass.
bpy.ops.mesh.primitive_plane_add(size=1, location=(6.5, -1.0, 2.0), rotation=(math.radians(90), 0, math.radians(70)))
card = bpy.context.object
card.scale = (3.0, 3.0, 1)
card.data.materials.append(emission("card", (1.0, 0.2, 0.3), 0.6 if RIM_ONLY else 2.2))

# ── camera ──
cam_data = bpy.data.cameras.new("cam")
cam = bpy.data.objects.new("cam", cam_data)
bpy.context.collection.objects.link(cam)
scene.camera = cam
cam_data.sensor_width = 36
cam_data.dof.use_dof = True
if SHOT.startswith("rupee"):
    cam.location = (0.85, -7.4, 0.95)
    aim_at(cam, (0.0, 0.0, 0.86))
    cam_data.lens = 70
    cam_data.dof.aperture_fstop = 4.0
    cam_data.dof.focus_distance = (Vector((0, 0, 0.86)) - Vector(cam.location)).length
else:
    # The ring in the upper part of the frame, the floor below it free for the wordmark.
    cam.location = (0.0, -13.9, 1.55)
    aim_at(cam, (0.0, 0.0, 1.05))
    cam_data.lens = 75
    cam_data.dof.aperture_fstop = 5.6
    cam_data.dof.focus_distance = (Vector((0, 0, 1.45)) - Vector(cam.location)).length
    if SHOT == "mark_end":
        # The end card: the ring smaller and high in the frame, the floor open beneath it for the words.
        cam.location = (0.0, -21.8, 1.55)
        aim_at(cam, (0.0, 0.0, 0.14))
        cam_data.dof.focus_distance = (Vector((0, 0, 1.45)) - Vector(cam.location)).length

# ── render ──
r = scene.render
r.engine = "CYCLES"
r.resolution_x, r.resolution_y = RX, RY
r.resolution_percentage = 100
r.image_settings.file_format = "PNG"
r.image_settings.color_depth = "16"
cy = scene.cycles
cy.device = "CPU"
cy.samples = int(opt["--samples"])
cy.adaptive_threshold = 0.02
cy.adaptive_min_samples = 32
cy.use_denoising = True
cy.denoiser = "OPENIMAGEDENOISE"
cy.denoising_prefilter = "ACCURATE"
try:
    cy.denoising_quality = "HIGH"
except Exception:
    pass
cy.max_bounces = 10
cy.diffuse_bounces = 2
cy.glossy_bounces = 4
cy.transmission_bounces = 10
cy.volume_bounces = 1
cy.transparent_max_bounces = 8
cy.caustics_reflective = False
cy.caustics_refractive = True
cy.blur_glossy = 0.6
cy.sample_clamp_indirect = 8.0
cy.use_light_tree = True
scene.view_settings.view_transform = "AgX"
for look in ("AgX - Medium High Contrast", "Medium High Contrast"):
    try:
        scene.view_settings.look = look
        break
    except TypeError:
        pass
scene.view_settings.exposure = -1.2 if RIM_ONLY else 0.0
r.filepath = opt["--out"]
bpy.ops.render.render(write_still=True)
