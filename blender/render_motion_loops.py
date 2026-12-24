"""
Photorealistic Cycles GPU (RTX 4070 OptiX + AI Denoiser) studio cinematography renderer
for the Shark Glam 5-in-1 (HD6052SEU — Pearl White & Brushed Champagne Gold).

Pass 2 Polish:
  - High-key luxury beauty studio lighting: luminous Pearl Porcelain White & bright
    radiant Brushed Champagne Gold (never muddy grey or dark bronze!)
  - Exact generous framing on all 6 shots (zero clipped tips, zero floating cut barrels)
  - True 45° diagonal flush swivel hinge animation in demo_concentrator
  - Seamless infinite Winter Rose & Deep Velvet Plum Light-Path studio worlds
"""

import math
import os
import sys
import subprocess
import tempfile
import bpy
import bmesh
from mathutils import Vector, Quaternion

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_DIR = os.path.dirname(SCRIPT_DIR)
BLEND_ASSETS = os.path.join(SCRIPT_DIR, "shark_glam_assets.blend")
MEDIA_DIR = os.path.join(PROJECT_DIR, "public", "media")
FRAMES_ROOT = os.path.join(tempfile.gettempdir(), "shark_glam_cycles_frames")
os.makedirs(MEDIA_DIR, exist_ok=True)
os.makedirs(FRAMES_ROOT, exist_ok=True)

PREVIEW_ONLY = "--preview-only" in sys.argv
HINGE_AXIS = Vector((math.sqrt(0.5), 0.0, math.sqrt(0.5))).normalized()


def setup_cycles_optix(scene, width, height, samples=48):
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
    scene.cycles.transmission_bounces = 4
    scene.cycles.transparent_max_bounces = 4

    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.fps = 24

    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = 0.72


def setup_photoreal_studio_world(scene, mood="rose"):
    """Light-Path separated luxury studio world: bright radiant blush-rose or deep velvet plum."""
    world = bpy.data.worlds.new(f"CyclesStudio_{mood}")
    scene.world = world
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputWorld")
    lp = nt.nodes.new("ShaderNodeLightPath")
    mix_cam = nt.nodes.new("ShaderNodeMixShader")

    # 1. Camera-visible infinite smooth radial gradient (zero horizon edge!)
    bg_cam = nt.nodes.new("ShaderNodeBackground")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    grad = nt.nodes.new("ShaderNodeTexGradient")
    grad.gradient_type = "SPHERICAL"
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Location"].default_value = (-1.0, -0.92, 0.0)
    mp.inputs["Scale"].default_value = (1.85, 1.85, 1.0)

    ramp_cam = nt.nodes.new("ShaderNodeValToRGB")
    ramp_cam.color_ramp.interpolation = "B_SPLINE"
    if mood == "plum":
        ramp_cam.color_ramp.elements[0].position = 0.0
        ramp_cam.color_ramp.elements[0].color = (0.042, 0.024, 0.036, 1.0)
        e_m = ramp_cam.color_ramp.elements.new(0.55)
        e_m.color = (0.095, 0.055, 0.080, 1.0)
        ramp_cam.color_ramp.elements[1].position = 1.0
        ramp_cam.color_ramp.elements[1].color = (0.175, 0.108, 0.145, 1.0)
        bg_cam.inputs["Strength"].default_value = 0.92
    elif mood == "rose_deep":
        ramp_cam.color_ramp.elements[0].position = 0.0
        ramp_cam.color_ramp.elements[0].color = (0.64, 0.45, 0.52, 1.0)
        e_m = ramp_cam.color_ramp.elements.new(0.52)
        e_m.color = (0.80, 0.64, 0.70, 1.0)
        ramp_cam.color_ramp.elements[1].position = 1.0
        ramp_cam.color_ramp.elements[1].color = (0.94, 0.84, 0.88, 1.0)
        bg_cam.inputs["Strength"].default_value = 0.78
    else:
        # Luminous Winter Rose Silk (matches #FAF1F4 / #F3DFE6 website surfaces!)
        ramp_cam.color_ramp.elements[0].position = 0.0
        ramp_cam.color_ramp.elements[0].color = (0.68, 0.52, 0.58, 1.0)
        e_m = ramp_cam.color_ramp.elements.new(0.52)
        e_m.color = (0.84, 0.72, 0.77, 1.0)
        ramp_cam.color_ramp.elements[1].position = 1.0
        ramp_cam.color_ramp.elements[1].color = (0.97, 0.90, 0.93, 1.0)
        bg_cam.inputs["Strength"].default_value = 0.80

    nt.links.new(tc.outputs["Window"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], grad.inputs["Vector"])
    nt.links.new(grad.outputs["Fac"], ramp_cam.inputs["Fac"])
    nt.links.new(ramp_cam.outputs["Color"], bg_cam.inputs["Color"])

    # 2. High-Key Bright Beauty Reflection Dome (makes Pearl White luminous & Champagne Gold radiant!)
    bg_env = nt.nodes.new("ShaderNodeBackground")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp_env = nt.nodes.new("ShaderNodeValToRGB")
    ramp_env.color_ramp.interpolation = "EASE"
    ramp_env.color_ramp.elements[0].position = 0.18
    ramp_env.color_ramp.elements[0].color = (0.14, 0.10, 0.12, 1.0)
    e_h = ramp_env.color_ramp.elements.new(0.50)
    e_h.color = (0.68, 0.58, 0.60, 1.0)
    ramp_env.color_ramp.elements[1].position = 0.86
    ramp_env.color_ramp.elements[1].color = (1.0, 0.96, 0.92, 1.0)

    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp_env.inputs["Fac"])
    nt.links.new(ramp_env.outputs["Color"], bg_env.inputs["Color"])
    bg_env.inputs["Strength"].default_value = 1.35 if mood == "plum" else 1.55

    nt.links.new(lp.outputs["Is Camera Ray"], mix_cam.inputs["Fac"])
    nt.links.new(bg_env.outputs["Background"], mix_cam.inputs[1])
    nt.links.new(bg_cam.outputs["Background"], mix_cam.inputs[2])
    nt.links.new(mix_cam.outputs["Shader"], out.inputs["Surface"])


def add_softbox_strip(scene, name, loc, target, sx, sy, color, strength):
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, 1.0), verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    direction = Vector(target) - Vector(loc)
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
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


def add_negative_fill_flag(scene, name, loc, target, sx, sy):
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, 1.0), verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    direction = Vector(target) - Vector(loc)
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    obj.visible_camera = False

    mat = bpy.data.materials.new(f"{name}_FlagMat")
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (0.04, 0.025, 0.032, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.96
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    obj.data.materials.append(mat)
    scene.collection.objects.link(obj)
    return obj


def setup_jewelry_lighting_rig(scene, target=(0, 0, 0.5), mood="rose"):
    """Bright editorial luxury beauty lighting: radiant Champagne Gold + crisp Pearl Porcelain White."""
    # Broad front-high beauty dish softbox (eliminates grey dullness on Pearl White!)
    beauty = add_softbox_strip(
        scene, "FrontBeautySoftbox", (0.6, -5.2, 2.6), target,
        sx=3.4, sy=3.8, color=(1.0, 0.97, 0.94), strength=14.0,
    )
    # Tall champagne key strip (right-front) -> long luminous specular highlight down gold barrel
    key = add_softbox_strip(
        scene, "KeyStrip", (3.8, -3.2, 2.0), target,
        sx=1.8, sy=6.0, color=(1.0, 0.95, 0.86), strength=22.0,
    )
    # Tall frosted silver fill strip (left-front)
    fill = add_softbox_strip(
        scene, "FillStrip", (-4.0, -2.8, 1.6), target,
        sx=2.0, sy=5.5, color=(0.94, 0.96, 1.0), strength=15.0,
    )
    # Rose-gold rim behind-left & champagne rim behind-right
    rim_l = add_softbox_strip(
        scene, "RimLeft", (-2.8, 3.2, 2.8), target,
        sx=1.8, sy=5.0, color=(1.0, 0.87, 0.92), strength=18.0 if mood == "plum" else 14.0,
    )
    rim_r = add_softbox_strip(
        scene, "RimRight", (3.0, 3.0, 2.6), target,
        sx=1.6, sy=4.6, color=(1.0, 0.92, 0.78), strength=16.0,
    )
    # Overhead diffused soft scrim
    top = add_softbox_strip(
        scene, "TopScrim", (0.0, -0.5, 5.4), target,
        sx=4.2, sy=3.8, color=(1.0, 0.98, 0.95), strength=9.5,
    )
    # Subtle side negative-fill flags (far enough to preserve bright fronts while sculpting crisp gold rolloff!)
    add_negative_fill_flag(scene, "NegFlagLeft", (-4.4, 0.4, 0.8), target, sx=1.2, sy=5.0)
    add_negative_fill_flag(scene, "NegFlagRight", (4.4, 0.4, 0.8), target, sx=1.2, sy=5.0)

    return key, beauty, fill, rim_l, rim_r, top


def add_cinema_camera(scene, loc, target, lens=72, fstop=3.2):
    cd = bpy.data.cameras.new("CinemaCam")
    cd.lens = lens
    cd.dof.use_dof = True
    cd.dof.focus_distance = (Vector(target) - Vector(loc)).length
    cd.dof.aperture_fstop = fstop
    cam = bpy.data.objects.new("CinemaCam", cd)
    cam.location = loc
    direction = Vector(target) - Vector(loc)
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(cam)
    scene.camera = cam
    return cam


def hide_source_collections():
    for col in bpy.data.collections:
        col.hide_render = True
        col.hide_viewport = True


def instance_collection(scene, col_name, parent=None, location=(0, 0, 0), rotation=(0, 0, 0), scale=(1, 1, 1)):
    src_col = bpy.data.collections[col_name]
    root = bpy.data.objects.new(f"Root_{col_name}", None)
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


def load_fresh_assets():
    bpy.ops.wm.open_mainfile(filepath=BLEND_ASSETS)
    hide_source_collections()
    return bpy.context.scene


def encode_clip(frame_dir, mp4_name, poster_name, fps=24):
    mp4_path = os.path.join(MEDIA_DIR, mp4_name)
    poster_path = os.path.join(MEDIA_DIR, poster_name)
    pattern = os.path.join(frame_dir, "frame_%04d.png")

    subprocess.run(
        [
            "ffmpeg", "-y",
            "-framerate", str(fps),
            "-i", pattern,
            "-c:v", "libx264",
            "-profile:v", "high",
            "-level", "4.0",
            "-pix_fmt", "yuv420p",
            "-movflags", "+faststart",
            "-crf", "20",
            "-an",
            mp4_path,
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    poster_src = os.path.join(frame_dir, "frame_0010.png")
    if not os.path.exists(poster_src):
        poster_src = os.path.join(frame_dir, "frame_0001.png")
    subprocess.run(
        ["ffmpeg", "-y", "-i", poster_src, "-c:v", "libwebp", "-quality", "92", poster_path],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    print(
        f"Encoded {mp4_name} ({os.path.getsize(mp4_path)/1024:.0f} KB) + "
        f"{poster_name} ({os.path.getsize(poster_path)/1024:.0f} KB)"
    )


def render_clip(scene, clip_name, n_frames, mp4_name, poster_name, update_fn, preview_t=0.14):
    out_dir = os.path.join(FRAMES_ROOT, clip_name)
    os.makedirs(out_dir, exist_ok=True)
    for fn in os.listdir(out_dir):
        if fn.endswith(".png"):
            try:
                os.remove(os.path.join(out_dir, fn))
            except OSError:
                pass

    if PREVIEW_ONLY:
        update_fn(preview_t)
        preview_png = os.path.join(out_dir, "frame_0001.png")
        scene.render.filepath = preview_png
        bpy.ops.render.render(write_still=True)
        poster_path = os.path.join(MEDIA_DIR, poster_name)
        subprocess.run(
            ["ffmpeg", "-y", "-i", preview_png, "-c:v", "libwebp", "-quality", "92", poster_path],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        print(f"Preview rendered: {poster_name}")
        return

    for f in range(1, n_frames + 1):
        t = (f - 1) / float(n_frames)
        update_fn(t)
        scene.render.filepath = os.path.join(out_dir, f"frame_{f:04d}.png")
        bpy.ops.render.render(write_still=True)

    encode_clip(out_dir, mp4_name, poster_name, fps=24)


# ---------------------------------------------------------------------------
# CLIP 1: HERO REVEAL (Full Shark Glam HD6052SEU — zero clipping + optical bokeh!)
# ---------------------------------------------------------------------------
def render_hero_reveal():
    scene = load_fresh_assets()
    setup_cycles_optix(scene, 960, 960, samples=48)
    setup_photoreal_studio_world(scene, mood="rose")
    key, *_ = setup_jewelry_lighting_rig(scene, target=(0, 0, 0.30), mood="rose")
    # Pull back generously (-9.8) so ENTIRE Silki tip through bottom collar sits in luxury negative space!
    add_cinema_camera(scene, (0.0, -9.8, 0.55), (0.0, 0.0, 0.30), lens=72, fstop=2.8)

    hero_rig = bpy.data.objects.new("HeroRig", None)
    scene.collection.objects.link(hero_rig)

    wand = bpy.data.objects.new("WandHero", None)
    wand.parent = hero_rig
    wand.location = (0.0, 0.0, -0.52)
    scene.collection.objects.link(wand)

    instance_collection(scene, "wand_lower", parent=wand, location=(0, 0, 0))
    head = instance_collection(scene, "wand_head", parent=wand, location=(0, 0, 0.44))
    instance_collection(scene, "att_silki", parent=head, location=(0, 0, 0.85))

    glossi = instance_collection(
        scene, "att_glossi", parent=hero_rig,
        location=(-1.62, 1.05, -0.45), rotation=(0.14, 0.24, 0.35), scale=(0.76, 0.76, 0.76),
    )
    coanda = instance_collection(
        scene, "att_coanda", parent=hero_rig,
        location=(1.55, 1.05, -0.55), rotation=(-0.10, -0.22, -0.28), scale=(0.76, 0.76, 0.76),
    )
    diffuser = instance_collection(
        scene, "att_diffuser", parent=hero_rig,
        location=(1.42, 1.25, 1.28), rotation=(0.62, -0.32, 0.25), scale=(0.70, 0.70, 0.70),
    )

    def update(t):
        ang = t * 2.0 * math.pi
        wand.rotation_euler = (0.06 * math.sin(ang), 0.14 * math.cos(ang), -0.42 + ang)
        wand.location.z = -0.52 + 0.06 * math.sin(ang * 2.0)

        glossi.location.z = -0.45 + 0.08 * math.sin(ang + 0.7)
        glossi.rotation_euler = (0.14, 0.24, 0.35 + ang)
        coanda.location.z = -0.55 + 0.08 * math.cos(ang + 0.4)
        coanda.rotation_euler = (-0.10, -0.22, -0.28 - ang)
        diffuser.location.z = 1.28 + 0.08 * math.sin(ang + 1.9)
        diffuser.rotation_euler = (0.62 + 0.08 * math.sin(ang), -0.32, ang)
        key.location.x = 3.8 + 0.85 * math.sin(ang)

    render_clip(scene, "hero_reveal", 72, "hero_reveal.mp4", "hero_poster.webp", update, preview_t=0.05)


# ---------------------------------------------------------------------------
# CLIP 2: SILKI CERAMIC AIR STRAIGHTENER (Sweeping 3/4 Broad Paddle Showcase!)
# ---------------------------------------------------------------------------
def render_demo_silki():
    scene = load_fresh_assets()
    setup_cycles_optix(scene, 800, 800, samples=48)
    setup_photoreal_studio_world(scene, mood="rose")
    key, *_ = setup_jewelry_lighting_rig(scene, target=(0, 0, 0.92), mood="rose")
    add_cinema_camera(scene, (0.0, -5.6, 1.12), (0.0, 0.0, 0.92), lens=74, fstop=3.2)

    rig = bpy.data.objects.new("SilkiRig", None)
    scene.collection.objects.link(rig)
    instance_collection(scene, "wand_lower", parent=rig, location=(0, 0, -1.02))
    instance_collection(scene, "wand_head", parent=rig, location=(0, 0, -0.58))
    instance_collection(scene, "att_silki", parent=rig, location=(0, 0, 0.27))

    def update(t):
        ang = t * 2.0 * math.pi
        # Sweeping 3/4 editorial showcase showing broad brushed champagne-gold paddle + inner ceramic plates!
        rig.rotation_euler = (0.06 * math.sin(ang), -0.10 + 0.06 * math.cos(ang), -0.95 + 0.85 * math.sin(ang))
        rig.location.z = 0.04 * math.sin(ang)
        key.location.x = 3.6 + 1.1 * math.sin(ang)

    render_clip(scene, "demo_silki", 60, "demo_silki.mp4", "poster_silki.webp", update, preview_t=0.05)


# ---------------------------------------------------------------------------
# CLIP 3: GLOSSI HOT TOOL & AIR GLOSSER (Deep Velvet Plum Jewelry Macro)
# ---------------------------------------------------------------------------
def render_demo_glossi():
    scene = load_fresh_assets()
    setup_cycles_optix(scene, 800, 800, samples=48)
    setup_photoreal_studio_world(scene, mood="plum")
    key, *_ = setup_jewelry_lighting_rig(scene, target=(0, 0, 0.85), mood="plum")
    add_cinema_camera(scene, (0.0, -5.5, 1.02), (0.0, 0.0, 0.85), lens=74, fstop=3.2)

    rig = bpy.data.objects.new("GlossiRig", None)
    scene.collection.objects.link(rig)
    instance_collection(scene, "wand_lower", parent=rig, location=(0, 0, -1.02))
    instance_collection(scene, "wand_head", parent=rig, location=(0, 0, -0.58))
    instance_collection(scene, "att_glossi", parent=rig, location=(0, 0, 0.27))

    def update(t):
        ang = t * 2.0 * math.pi
        rig.rotation_euler = (0.12, 0.06 * math.sin(ang), -0.30 + ang)
        rig.location.z = 0.04 * math.sin(ang * 2.0)
        key.location.x = 3.6 + 0.85 * math.cos(ang)

    render_clip(scene, "demo_glossi", 60, "demo_glossi.mp4", "poster_glossi.webp", update, preview_t=0.04)


# ---------------------------------------------------------------------------
# CLIP 4: COANDA AUTO-WRAP CURLERS (Twin Architectural Barrels in Rose Studio)
# ---------------------------------------------------------------------------
def render_demo_coanda():
    scene = load_fresh_assets()
    setup_cycles_optix(scene, 800, 800, samples=48)
    setup_photoreal_studio_world(scene, mood="rose_deep")
    key, *_ = setup_jewelry_lighting_rig(scene, target=(0, 0, 0.88), mood="rose")
    add_cinema_camera(scene, (0.0, -5.8, 1.05), (0.0, 0.0, 0.88), lens=74, fstop=2.8)

    rig = bpy.data.objects.new("CoandaRig", None)
    scene.collection.objects.link(rig)

    left_group = bpy.data.objects.new("CoandaLeft", None)
    left_group.parent = rig
    left_group.location = (-0.42, 0.0, 0.0)
    scene.collection.objects.link(left_group)
    instance_collection(scene, "wand_lower", parent=left_group, location=(0, 0, -1.02))
    instance_collection(scene, "wand_head", parent=left_group, location=(0, 0, -0.58))
    instance_collection(scene, "att_coanda", parent=left_group, location=(0, 0, 0.27))

    right_barrel = instance_collection(
        scene, "att_coanda", parent=rig,
        location=(0.60, 0.55, 0.20), rotation=(0.05, -0.10, 0.0), scale=(0.90, 0.90, 0.90),
    )

    def update(t):
        ang = t * 2.0 * math.pi
        left_group.rotation_euler = (0.04 * math.sin(ang), 0.06, ang)
        right_barrel.rotation_euler = (0.05, -0.10, -ang)
        right_barrel.location.z = 0.20 + 0.07 * math.sin(ang)
        key.location.x = 3.8 + 0.9 * math.sin(ang)

    render_clip(scene, "demo_coanda", 60, "demo_coanda.mp4", "poster_coanda.webp", update, preview_t=0.08)


# ---------------------------------------------------------------------------
# CLIP 5: CURL-DEFINING DIFFUSER (Full Wand + 7-Petal Sculptural Beauty Orbit)
# ---------------------------------------------------------------------------
def render_demo_diffuser():
    scene = load_fresh_assets()
    setup_cycles_optix(scene, 800, 800, samples=48)
    setup_photoreal_studio_world(scene, mood="rose")
    key, *_ = setup_jewelry_lighting_rig(scene, target=(0, 0, 0.35), mood="rose")
    add_cinema_camera(scene, (0.0, -4.4, 2.55), (0.0, 0.0, 0.35), lens=72, fstop=3.2)

    rig = bpy.data.objects.new("DiffuserRig", None)
    scene.collection.objects.link(rig)
    # Full wand assembled underneath -> zero floating diagonal cut!
    instance_collection(scene, "wand_lower", parent=rig, location=(0, 0, -1.06))
    instance_collection(scene, "wand_head", parent=rig, location=(0, 0, -0.62))
    instance_collection(scene, "att_diffuser", parent=rig, location=(0, 0, 0.23))

    def update(t):
        ang = t * 2.0 * math.pi
        rig.rotation_euler = (0.10 * math.sin(ang), 0.08 * math.cos(ang), ang)
        key.location.x = 3.4 + 1.0 * math.sin(ang)

    render_clip(scene, "demo_diffuser", 60, "demo_diffuser.mp4", "poster_diffuser.webp", update, preview_t=0.12)


# ---------------------------------------------------------------------------
# CLIP 6: STYLING CONCENTRATOR + EXACT 45° FLUSH SWIVEL HINGE TRANSFORMATION!
# ---------------------------------------------------------------------------
def render_demo_concentrator():
    scene = load_fresh_assets()
    setup_cycles_optix(scene, 800, 800, samples=48)
    setup_photoreal_studio_world(scene, mood="plum")
    key, *_ = setup_jewelry_lighting_rig(scene, target=(0.24, 0, 0.08), mood="plum")
    add_cinema_camera(scene, (0.18, -6.5, 0.35), (0.24, 0.0, 0.08), lens=72, fstop=3.2)

    rig = bpy.data.objects.new("FlexRig", None)
    scene.collection.objects.link(rig)

    instance_collection(scene, "wand_lower", parent=rig, location=(-0.40, 0, -0.36))
    hinge = bpy.data.objects.new("HingePivot", None)
    hinge.location = (-0.40, 0, 0.08)
    hinge.rotation_mode = "QUATERNION"
    hinge.parent = rig
    scene.collection.objects.link(hinge)

    head = instance_collection(scene, "wand_head", parent=hinge, location=(0, 0, 0))
    # Oriented so wide sculpted duckbill fan reads clearly from front 3/4 view!
    instance_collection(scene, "att_concentrator", parent=head, location=(0, 0, 0.85), rotation=(0, 0, 0.0))

    def update(t):
        ang = t * 2.0 * math.pi
        swivel_t = 0.5 - 0.5 * math.cos(ang)
        swivel_eased = swivel_t * swivel_t * (3.0 - 2.0 * swivel_t)
        hinge.rotation_quaternion = Quaternion(HINGE_AXIS, swivel_eased * math.pi)
        rig.rotation_euler = (0.04 * math.sin(ang), 0.0, -0.26 + 0.24 * math.sin(ang))
        key.location.x = 3.8 + 0.9 * math.sin(ang)

    render_clip(scene, "demo_concentrator", 60, "demo_concentrator.mp4", "poster_concentrator.webp", update, preview_t=0.50)


def main():
    render_hero_reveal()
    render_demo_silki()
    render_demo_glossi()
    render_demo_coanda()
    render_demo_diffuser()
    render_demo_concentrator()
    print("CYCLES OPTIX PASS 2 COMPLETE!")


if __name__ == "__main__":
    main()
