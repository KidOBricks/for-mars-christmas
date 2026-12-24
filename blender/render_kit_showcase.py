"""
Renders a widescreen (1200x760) photorealistic Cycles GPU OptiX studio centerpiece
showing the COMPLETE Shark Glam 5-in-1 HD6052SEU collection floating in slow-motion
editorial harmony:
  - Main Pearl White & Brushed Champagne Gold Wand + Silki
  - Glossi Teardrop Blowout Brush
  - Twin 32mm Coanda Auto-Wrap Curler Barrels (L + R)
  - 7-Petal Curl-Defining Diffuser
  - Flared Styling Concentrator

Outputs:
  - public/media/kit_showcase.mp4
  - public/media/poster_kit.webp

Usage:
  blender -b -P blender/render_kit_showcase.py -- --preview-only
  blender -b -P blender/render_kit_showcase.py
"""

import math
import os
import sys
import subprocess
import tempfile
import bpy
import bmesh
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_DIR = os.path.dirname(SCRIPT_DIR)
BLEND_ASSETS = os.path.join(SCRIPT_DIR, "shark_glam_assets.blend")
MEDIA_DIR = os.path.join(PROJECT_DIR, "public", "media")
FRAMES_DIR = os.path.join(tempfile.gettempdir(), "shark_glam_cycles_frames", "kit_showcase")
os.makedirs(MEDIA_DIR, exist_ok=True)
os.makedirs(FRAMES_DIR, exist_ok=True)

PREVIEW_ONLY = "--preview-only" in sys.argv


def setup_cycles(scene, w=1200, h=760, samples=48):
    scene.render.engine = "CYCLES"
    scene.cycles.device = "GPU"
    cp = bpy.context.preferences.addons["cycles"].preferences
    cp.compute_device_type = "OPTIX"
    cp.refresh_devices()
    for dev in cp.devices:
        dev.use = dev.type == "OPTIX"

    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.025
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPTIX"
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 5

    scene.render.resolution_x = w
    scene.render.resolution_y = h
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.fps = 24
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = 0.72


def setup_world(scene):
    world = bpy.data.worlds.new("KitShowcaseWorld")
    scene.world = world
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputWorld")
    lp = nt.nodes.new("ShaderNodeLightPath")
    mix_cam = nt.nodes.new("ShaderNodeMixShader")

    # Deep candlelit velvet-plum editorial cyclorama for maximum champagne-gold drama!
    bg_cam = nt.nodes.new("ShaderNodeBackground")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    grad = nt.nodes.new("ShaderNodeTexGradient")
    grad.gradient_type = "SPHERICAL"
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Location"].default_value = (-1.0, -0.95, 0.0)
    mp.inputs["Scale"].default_value = (1.75, 1.95, 1.0)
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "B_SPLINE"
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.040, 0.022, 0.035, 1.0)
    em = ramp.color_ramp.elements.new(0.54)
    em.color = (0.105, 0.060, 0.088, 1.0)
    ramp.color_ramp.elements[1].position = 1.0
    ramp.color_ramp.elements[1].color = (0.22, 0.135, 0.18, 1.0)

    nt.links.new(tc.outputs["Window"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], grad.inputs["Vector"])
    nt.links.new(grad.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg_cam.inputs["Color"])
    bg_cam.inputs["Strength"].default_value = 0.92

    # Bright warm luxury reflection dome for glossy metals & pearl white
    bg_env = nt.nodes.new("ShaderNodeBackground")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    re = nt.nodes.new("ShaderNodeValToRGB")
    re.color_ramp.interpolation = "EASE"
    re.color_ramp.elements[0].position = 0.16
    re.color_ramp.elements[0].color = (0.14, 0.09, 0.12, 1.0)
    eh = re.color_ramp.elements.new(0.52)
    eh.color = (0.68, 0.56, 0.60, 1.0)
    re.color_ramp.elements[1].position = 0.88
    re.color_ramp.elements[1].color = (1.0, 0.96, 0.91, 1.0)

    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], re.inputs["Fac"])
    nt.links.new(re.outputs["Color"], bg_env.inputs["Color"])
    bg_env.inputs["Strength"].default_value = 1.4

    nt.links.new(lp.outputs["Is Camera Ray"], mix_cam.inputs["Fac"])
    nt.links.new(bg_env.outputs["Background"], mix_cam.inputs[1])
    nt.links.new(bg_cam.outputs["Background"], mix_cam.inputs[2])
    nt.links.new(mix_cam.outputs["Shader"], out.inputs["Surface"])


def add_softbox(scene, name, loc, target, sx, sy, color, strength):
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, 1.0), verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    obj.visible_camera = False

    mat = bpy.data.materials.new(f"{name}_Mat")
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emis = nt.nodes.new("ShaderNodeEmission")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    grad = nt.nodes.new("ShaderNodeTexGradient")
    grad.gradient_type = "QUADRATIC_SPHERE"
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Location"].default_value = (-1.0, -1.0, 0.0)
    mp.inputs["Scale"].default_value = (2.0, 2.0, 1.0)
    mul = nt.nodes.new("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    mul.inputs[1].default_value = strength
    emis.inputs["Color"].default_value = (*color, 1.0)
    nt.links.new(tc.outputs["Generated"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], grad.inputs["Vector"])
    nt.links.new(grad.outputs["Fac"], mul.inputs[0])
    nt.links.new(mul.outputs["Value"], emis.inputs["Strength"])
    nt.links.new(emis.outputs["Emission"], out.inputs["Surface"])

    obj.data.materials.append(mat)
    scene.collection.objects.link(obj)
    return obj


def instance_collection(scene, col_name, parent=None, location=(0, 0, 0), rotation=(0, 0, 0), scale=(1, 1, 1)):
    src_col = bpy.data.collections[col_name]
    root = bpy.data.objects.new(f"Kit_{col_name}", None)
    root.location = location
    root.rotation_euler = rotation
    root.scale = scale
    scene.collection.objects.link(root)
    if parent is not None:
        root.parent = parent
    for obj in src_col.objects:
        dup = obj.copy()
        dup.data = obj.data.copy()
        scene.collection.objects.link(dup)
        dup.parent = root
    return root


def main():
    bpy.ops.wm.open_mainfile(filepath=BLEND_ASSETS)
    scene = bpy.context.scene
    for col in bpy.data.collections:
        col.hide_render = True
        col.hide_viewport = True

    setup_cycles(scene, 1200, 760, samples=44)
    setup_world(scene)

    target = (0.0, 0.0, 0.25)
    add_softbox(scene, "BeautyFront", (0.4, -6.2, 2.8), target, 4.6, 4.2, (1.0, 0.97, 0.93), 15.0)
    key = add_softbox(scene, "KeyChampagne", (5.2, -3.5, 2.4), target, 2.4, 6.5, (1.0, 0.94, 0.84), 24.0)
    add_softbox(scene, "FillSilver", (-5.4, -3.2, 1.8), target, 2.6, 6.0, (0.93, 0.96, 1.0), 16.0)
    add_softbox(scene, "RimRose", (-3.2, 4.2, 3.0), target, 2.4, 5.2, (1.0, 0.84, 0.90), 20.0)
    add_softbox(scene, "RimGold", (3.6, 4.0, 2.8), target, 2.2, 5.0, (1.0, 0.91, 0.74), 18.0)
    add_softbox(scene, "Overhead", (0.0, -0.4, 6.0), target, 5.8, 4.2, (1.0, 0.98, 0.95), 10.0)

    cd = bpy.data.cameras.new("KitCam")
    cd.lens = 58
    cd.dof.use_dof = True
    cd.dof.focus_distance = 11.8
    cd.dof.aperture_fstop = 4.0
    cam = bpy.data.objects.new("KitCam", cd)
    cam.location = (0.0, -11.8, 0.50)
    cam.rotation_euler = (Vector(target) - Vector(cam.location)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(cam)
    scene.camera = cam

    # Centerpiece: Main Shark Glam Wand + Silki tilted heroically in center
    wand = bpy.data.objects.new("CenterWand", None)
    wand.location = (0.0, 0.0, -0.50)
    scene.collection.objects.link(wand)
    instance_collection(scene, "wand_lower", parent=wand, location=(0, 0, 0))
    head = instance_collection(scene, "wand_head", parent=wand, location=(0, 0, 0.44))
    instance_collection(scene, "att_silki", parent=head, location=(0, 0, 0.85))

    # Left wing: Glossi Blowout Brush + 7-Petal Curl-Defining Diffuser
    glossi = instance_collection(
        scene, "att_glossi", location=(-1.42, 0.35, -0.58), rotation=(0.12, 0.18, 0.30), scale=(0.86, 0.86, 0.86)
    )
    diffuser = instance_collection(
        scene, "att_diffuser", location=(-2.45, 0.70, 0.48), rotation=(0.72, 0.35, -0.25), scale=(0.82, 0.82, 0.82)
    )

    # Right wing: Twin 32mm Coanda Auto-Wrap Curlers + Flared Concentrator
    coanda_l = instance_collection(
        scene, "att_coanda", location=(1.38, 0.30, -0.62), rotation=(-0.08, -0.16, 0.15), scale=(0.86, 0.86, 0.86)
    )
    coanda_r = instance_collection(
        scene, "att_coanda", location=(2.05, 0.58, -0.54), rotation=(0.06, -0.22, -0.45), scale=(0.82, 0.82, 0.82)
    )
    conc = instance_collection(
        scene, "att_concentrator", location=(2.62, 0.72, 0.78), rotation=(0.24, -0.38, -0.30), scale=(0.88, 0.88, 0.88)
    )

    def update(t):
        ang = t * 2.0 * math.pi
        # Graceful crane-breathing camera parallax (seamless periodic loop!)
        cam.location.x = 0.52 * math.sin(ang)
        cam.location.z = 0.50 + 0.22 * math.cos(ang)
        cam.rotation_euler = (Vector(target) - Vector(cam.location)).to_track_quat("-Z", "Y").to_euler()

        wand.rotation_euler = (0.05 * math.sin(ang), 0.10 * math.cos(ang), -0.35 + 0.55 * math.sin(ang))
        wand.location.z = -0.50 + 0.06 * math.sin(ang * 2.0)

        glossi.rotation_euler = (0.12, 0.18, 0.30 + ang)
        glossi.location.z = -0.62 + 0.08 * math.sin(ang + 0.8)

        diffuser.rotation_euler = (0.72 + 0.10 * math.sin(ang), 0.35, -0.25 + ang)
        diffuser.location.z = 0.45 + 0.07 * math.cos(ang + 0.4)

        coanda_l.rotation_euler = (-0.08, -0.16, 0.15 + ang)
        coanda_l.location.z = -0.66 + 0.08 * math.cos(ang + 1.1)

        coanda_r.rotation_euler = (0.06, -0.22, -0.45 - ang)
        coanda_r.location.z = -0.58 + 0.08 * math.sin(ang + 2.2)

        conc.rotation_euler = (0.24 + 0.08 * math.cos(ang), -0.38, -0.30 + 0.45 * math.sin(ang))
        conc.location.z = 0.72 + 0.07 * math.sin(ang + 1.6)

        key.location.x = 5.2 + 1.2 * math.sin(ang)

    for fn in os.listdir(FRAMES_DIR):
        if fn.endswith(".png"):
            try:
                os.remove(os.path.join(FRAMES_DIR, fn))
            except OSError:
                pass

    if PREVIEW_ONLY:
        update(0.12)
        p_png = os.path.join(FRAMES_DIR, "frame_0001.png")
        scene.render.filepath = p_png
        bpy.ops.render.render(write_still=True)
        subprocess.run(
            ["ffmpeg", "-y", "-i", p_png, "-c:v", "libwebp", "-quality", "92", os.path.join(MEDIA_DIR, "poster_kit.webp")],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        print("Kit preview rendered: poster_kit.webp")
        return

    n_frames = 72
    for f in range(1, n_frames + 1):
        t = (f - 1) / float(n_frames)
        update(t)
        scene.render.filepath = os.path.join(FRAMES_DIR, f"frame_{f:04d}.png")
        bpy.ops.render.render(write_still=True)

    mp4_path = os.path.join(MEDIA_DIR, "kit_showcase.mp4")
    poster_path = os.path.join(MEDIA_DIR, "poster_kit.webp")
    subprocess.run(
        [
            "ffmpeg", "-y", "-framerate", "24",
            "-i", os.path.join(FRAMES_DIR, "frame_%04d.png"),
            "-c:v", "libx264", "-profile:v", "high", "-level", "4.0",
            "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-crf", "20", "-an",
            mp4_path,
        ],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    subprocess.run(
        ["ffmpeg", "-y", "-i", os.path.join(FRAMES_DIR, "frame_0010.png"), "-c:v", "libwebp", "-quality", "92", poster_path],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    print(f"Encoded kit_showcase.mp4 ({os.path.getsize(mp4_path)/1024:.0f} KB) + poster_kit.webp")


if __name__ == "__main__":
    main()
