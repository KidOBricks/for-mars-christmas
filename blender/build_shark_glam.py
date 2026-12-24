"""
Photorealistic industrial-design 3D model builder for the Shark Glam 5-in-1 Multistyler
(HD6052SEU — Pearl White, Brushed Champagne Gold, Frosted Silver & Cashmere Taupe).

Verified directly against multi-angle Shark Glam HD6052SEU product photography:
  - Exact 45° diagonal chrome swivel hinge (rotates 180° around normal n=(0.7071, 0, 0.7071)
    to transform seamlessly from 0° wand to 90° hair dryer with ZERO gap!)
  - Exact front satin capsule control panel order: Cool Shot -> LED strip -> Airflow + 3 dots
    -> Temp + 3 dots -> Recessed Gold Slide Switch
  - Side/back recessed micro-perforated filter sleeve (clean, never protruding)
  - Organic sculpted Silki twin-arm clamshell hugging the wand collar
  - Teardrop Glossi ceramic-blade + staggered-bristle blowout brush
  - Clean architectural Coanda 32mm louvered barrel (flush flush-machined vents, zero blocky bricks)
  - 7-petal scalloped Curl-Defining Diffuser with recessed dome vents & tapering prongs
  - Flared beveled Cashmere Styling Concentrator

Run with:
  blender -b -P blender/build_shark_glam.py
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_DIR = os.path.dirname(SCRIPT_DIR)
MODELS_DIR = os.path.join(PROJECT_DIR, "public", "models")
os.makedirs(MODELS_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_smooth(obj):
    if obj.type != "MESH":
        return
    mesh = obj.data
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()


def make_studio_material(
    name,
    base_color,
    metallic=0.0,
    roughness=0.25,
    coat_weight=0.0,
    coat_roughness=0.06,
    anisotropic=0.0,
    bump_scale=0.0,
    bump_strength=0.0,
    brush_axis=None,
    emission_color=None,
    emission_strength=0.0,
):
    """Build photoreal Cycles/glTF-compatible PBR shader with optional procedural brushed-metal or satin grain."""
    mat = bpy.data.materials.new(name=name)
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness

    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat_weight
        bsdf.inputs["Coat Roughness"].default_value = coat_roughness
    if "Anisotropic" in bsdf.inputs and anisotropic > 0:
        bsdf.inputs["Anisotropic"].default_value = anisotropic
    if emission_color is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission_color, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    # Procedural micro-surface realism for Cycles renders (glTF safely exports base Principled inputs)
    if bump_scale > 0 and bump_strength > 0:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        mapping = nt.nodes.new("ShaderNodeMapping")
        if brush_axis == "Z":
            mapping.inputs["Scale"].default_value = (18.0, 18.0, 1.4)
        elif brush_axis == "RING":
            mapping.inputs["Scale"].default_value = (2.0, 2.0, 42.0)
        else:
            mapping.inputs["Scale"].default_value = (1.0, 1.0, 1.0)

        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = bump_scale
        noise.inputs["Detail"].default_value = 6.0
        noise.inputs["Roughness"].default_value = 0.6

        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = bump_strength
        bump.inputs["Distance"].default_value = 0.002

        # Slight roughness micro-variation
        map_r = nt.nodes.new("ShaderNodeMapRange")
        map_r.inputs["From Min"].default_value = 0.3
        map_r.inputs["From Max"].default_value = 0.7
        map_r.inputs["To Min"].default_value = max(0.04, roughness - 0.05)
        map_r.inputs["To Max"].default_value = min(0.95, roughness + 0.06)

        nt.links.new(tc.outputs["Object"], mapping.inputs["Vector"])
        nt.links.new(mapping.outputs["Vector"], noise.inputs["Vector"])
        nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
        nt.links.new(noise.outputs["Fac"], map_r.inputs["Value"])
        nt.links.new(map_r.outputs["Result"], bsdf.inputs["Roughness"])

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def create_materials():
    return {
        "pearl_white": make_studio_material(
            "PearlPorcelainWhite",
            (0.93, 0.91, 0.88),
            metallic=0.14,
            roughness=0.22,
            coat_weight=0.78,
            coat_roughness=0.05,
            bump_scale=220.0,
            bump_strength=0.006,
        ),
        "pearl_panel": make_studio_material(
            "PearlControlPanel",
            (0.96, 0.94, 0.92),
            metallic=0.04,
            roughness=0.28,
            coat_weight=0.40,
            coat_roughness=0.09,
        ),
        "champagne_gold": make_studio_material(
            "BrushedChampagneGold",
            (0.84, 0.71, 0.45),
            metallic=0.95,
            roughness=0.22,
            coat_weight=0.22,
            coat_roughness=0.08,
            anisotropic=0.55,
            bump_scale=48.0,
            bump_strength=0.016,
            brush_axis="RING",
        ),
        "gold_ceramic": make_studio_material(
            "CeramicGoldPlate",
            (0.86, 0.74, 0.48),
            metallic=0.84,
            roughness=0.09,
            coat_weight=0.95,
            coat_roughness=0.03,
        ),
        "silver_chrome": make_studio_material(
            "FrostedSilverChrome",
            (0.92, 0.93, 0.96),
            metallic=1.0,
            roughness=0.07,
            coat_weight=0.15,
            coat_roughness=0.03,
        ),
        "cashmere_taupe": make_studio_material(
            "CashmereTaupe",
            (0.69, 0.60, 0.51),
            metallic=0.08,
            roughness=0.38,
            coat_weight=0.12,
            coat_roughness=0.20,
            bump_scale=180.0,
            bump_strength=0.012,
        ),
        "cashmere_dark": make_studio_material(
            "CashmereDark",
            (0.42, 0.35, 0.29),
            metallic=0.10,
            roughness=0.48,
        ),
        "charcoal": make_studio_material(
            "MatteCharcoal",
            (0.055, 0.052, 0.058),
            metallic=0.06,
            roughness=0.40,
            bump_scale=160.0,
            bump_strength=0.010,
        ),
        "bristle_black": make_studio_material(
            "BristleBlack",
            (0.025, 0.025, 0.030),
            metallic=0.04,
            roughness=0.20,
            coat_weight=0.35,
            coat_roughness=0.10,
        ),
        "intake_dark": make_studio_material(
            "IntakeRecess",
            (0.015, 0.015, 0.018),
            metallic=0.15,
            roughness=0.65,
        ),
        "led_wet_blue": make_studio_material(
            "LedModeStrip",
            (0.22, 0.72, 1.0),
            metallic=0.0,
            roughness=0.12,
            emission_color=(0.18, 0.72, 1.0),
            emission_strength=4.2,
        ),
        "dot_red": make_studio_material(
            "TempDotRed",
            (0.86, 0.24, 0.26),
            metallic=0.0,
            roughness=0.2,
            emission_color=(0.95, 0.28, 0.28),
            emission_strength=1.4,
        ),
        "dot_cool": make_studio_material(
            "CoolDotCyan",
            (0.24, 0.68, 0.85),
            metallic=0.0,
            roughness=0.2,
            emission_color=(0.24, 0.70, 0.90),
            emission_strength=1.2,
        ),
        "button_pearl": make_studio_material(
            "ButtonPearl",
            (0.90, 0.89, 0.87),
            metallic=0.18,
            roughness=0.24,
            coat_weight=0.5,
        ),
    }


def new_collection(name):
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def add_mesh_object(name, bm, mat, col, location=(0, 0, 0), rotation=(0, 0, 0)):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = rotation
    if mat is not None:
        obj.data.materials.append(mat)
    col.objects.link(obj)
    set_smooth(obj)
    return obj


def make_lathe_bmesh(profile_rz, segments=64, cap_bottom=True, cap_top=True):
    bm = bmesh.new()
    rings = []
    for r, z in profile_rz:
        ring = []
        for i in range(segments):
            ang = 2.0 * math.pi * i / segments
            ring.append(bm.verts.new((r * math.cos(ang), r * math.sin(ang), z)))
        rings.append(ring)
    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        for i in range(segments):
            ni = (i + 1) % segments
            bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
    if cap_bottom and profile_rz[0][0] > 1e-4:
        c = bm.verts.new((0.0, 0.0, profile_rz[0][1]))
        for i in range(segments):
            ni = (i + 1) % segments
            bm.faces.new((c, rings[0][ni], rings[0][i]))
    if cap_top and profile_rz[-1][0] > 1e-4:
        c = bm.verts.new((0.0, 0.0, profile_rz[-1][1]))
        for i in range(segments):
            ni = (i + 1) % segments
            bm.faces.new((c, rings[-1][i], rings[-1][ni]))
    return bm


def make_slanted_cylinder_bmesh(
    r_bot, r_top, z_bot, z_top, slope_x_bot=0.0, slope_x_top=0.0, segments=72
):
    """Exact 45° diagonal cut cylinder (slope = 1.0 -> perfect flush 180° swivel to 90° dryer!)."""
    bm = bmesh.new()
    n_rings = 14
    rings = []
    for k in range(n_rings + 1):
        t = k / n_rings
        r = r_bot + (r_top - r_bot) * t
        z_base = z_bot + (z_top - z_bot) * t
        slope = slope_x_bot + (slope_x_top - slope_x_bot) * t
        ring = []
        for i in range(segments):
            ang = 2.0 * math.pi * i / segments
            x = r * math.cos(ang)
            y = r * math.sin(ang)
            z = z_base + x * slope
            ring.append(bm.verts.new((x, y, z)))
        rings.append(ring)
    for k in range(n_rings):
        r0, r1 = rings[k], rings[k + 1]
        for i in range(segments):
            ni = (i + 1) % segments
            bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
    cb = bm.verts.new((0.0, 0.0, z_bot))
    ct = bm.verts.new((0.0, 0.0, z_top))
    for i in range(segments):
        ni = (i + 1) % segments
        bm.faces.new((cb, rings[0][ni], rings[0][i]))
        bm.faces.new((ct, rings[-1][i], rings[-1][ni]))
    return bm


def make_rounded_box_bmesh(sx, sy, sz, bevel_width=0.022, segments=4):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    bmesh.ops.bevel(
        bm,
        geom=list(bm.edges),
        offset=bevel_width,
        segments=segments,
        affect="EDGES",
        clamp_overlap=True,
    )
    return bm


def make_cylinder_bmesh(r1, r2, h, segments=32, z_offset=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=r1,
        radius2=r2,
        depth=h,
        matrix=Matrix.Translation((0, 0, z_offset)),
    )
    return bm


# ---------------------------------------------------------------------------
# 1. LOWER WAND HANDLE (FRONT = -Y, HINGE CENTER = Z=0.44, EXACT 45° SLOPE_X = -1.0)
#    Wait: slope_x = -1.0 means z = 0.44 - x -> plane normal n = (0.7071, 0, 0.7071).
#    Rotating wand_head 180° around n bends +Z cleanly to +X (90° hair dryer!) with ZERO GAP!
# ---------------------------------------------------------------------------
def build_wand_lower(mats):
    col = new_collection("wand_lower")

    # Main Pearl-Porcelain white cylinder with exact 45° cut (slope_x = -1.0)
    bm_body = make_slanted_cylinder_bmesh(
        r_bot=0.198,
        r_top=0.208,
        z_bot=-1.26,
        z_top=0.425,
        slope_x_bot=0.0,
        slope_x_top=-1.0,
        segments=72,
    )
    add_mesh_object("WandLowerPorcelain", bm_body, mats["pearl_white"], col)

    # Exact 45° gleaming Frosted Silver Chrome swivel collar ring
    bm_seam = make_slanted_cylinder_bmesh(
        r_bot=0.212,
        r_top=0.212,
        z_bot=0.415,
        z_top=0.440,
        slope_x_bot=-1.0,
        slope_x_top=-1.0,
        segments=72,
    )
    add_mesh_object("WandDiagonalChromeSeam", bm_seam, mats["silver_chrome"], col)

    # Flush internal swivel bearing collar (black anodized core inside the 45° plane)
    bm_core = make_slanted_cylinder_bmesh(
        r_bot=0.184,
        r_top=0.184,
        z_bot=0.38,
        z_top=0.46,
        slope_x_bot=-1.0,
        slope_x_top=-1.0,
        segments=56,
    )
    add_mesh_object("WandSwivelBearing", bm_core, mats["charcoal"], col)

    # Bottom silver chrome chamfered cap + pearl cord relief
    bm_base = make_lathe_bmesh(
        [
            (0.068, -1.36),
            (0.150, -1.355),
            (0.186, -1.32),
            (0.200, -1.28),
            (0.200, -1.24),
            (0.194, -1.23),
        ],
        segments=72,
    )
    add_mesh_object("WandBottomCollar", bm_base, mats["silver_chrome"], col)

    bm_cord = make_lathe_bmesh(
        [
            (0.045, -1.62),
            (0.049, -1.52),
            (0.060, -1.42),
            (0.074, -1.355),
        ],
        segments=36,
    )
    add_mesh_object("WandCordRelief", bm_cord, mats["pearl_white"], col)

    # Side & back recessed micro-perforated filter collar (matches ref_controls_hinge.jpg!)
    # Recessed dark backing cylinder slightly inside surface + flush clean holes ONLY on sides/back (skip front control panel!)
    bm_filter_back = make_cylinder_bmesh(0.193, 0.193, 0.42, 64, z_offset=-1.01)
    add_mesh_object("WandFilterBacking", bm_filter_back, mats["intake_dark"], col)

    bm_holes = bmesh.new()
    for row in range(8):
        z = -1.19 + row * 0.048
        for k in range(36):
            ang = 2.0 * math.pi * k / 36.0
            # Skip front control panel arc around -Y (ang near -pi/2 = 270 deg)
            y_dir = math.sin(ang)
            x_dir = math.cos(ang)
            if y_dir < -0.58 and abs(x_dir) < 0.78:
                continue
            r_dot = 0.1995
            x = r_dot * x_dir
            y = r_dot * y_dir
            mat_t = (
                Matrix.Translation((x, y, z))
                @ Matrix.Rotation(ang + math.pi / 2, 4, "Z")
                @ Matrix.Rotation(math.pi / 2, 4, "X")
            )
            # Flush ultra-thin dark recess disk (0.002 depth so it NEVER pokes out like pins!)
            bmesh.ops.create_cone(
                bm_holes,
                cap_ends=True,
                segments=12,
                radius1=0.0115,
                radius2=0.0115,
                depth=0.003,
                matrix=mat_t,
            )
    add_mesh_object("WandFilterPerforations", bm_holes, mats["intake_dark"], col)

    # FRONT (-Y) EXACT SHARK GLAM SATIN CAPSULE CONTROL PANEL (from ref_controls_hinge.jpg!)
    bm_panel = make_rounded_box_bmesh(0.145, 0.022, 1.06, 0.068, 5)
    add_mesh_object(
        "ControlCapsulePanel",
        bm_panel,
        mats["pearl_panel"],
        col,
        location=(0.0, -0.196, -0.62),
    )

    # 1. Top: COOL SHOT oval pill button + cyan dot
    bm_cool_ring = make_rounded_box_bmesh(0.080, 0.022, 0.048, 0.022, 4)
    add_mesh_object("CoolShotBezel", bm_cool_ring, mats["charcoal"], col, location=(0.0, -0.201, -0.20))
    bm_cool = make_rounded_box_bmesh(0.072, 0.026, 0.042, 0.019, 4)
    add_mesh_object("CoolShotButton", bm_cool, mats["button_pearl"], col, location=(0.0, -0.204, -0.20))
    bm_cdot = make_cylinder_bmesh(0.009, 0.009, 0.010, 16)
    add_mesh_object("CoolShotDot", bm_cdot, mats["dot_cool"], col, location=(0.0, -0.214, -0.20), rotation=(math.pi / 2, 0, 0))

    # 2. Glowing Vertical LED Mode Strip (Wet Blue / Dry Green!)
    bm_led = make_rounded_box_bmesh(0.022, 0.020, 0.132, 0.009, 3)
    add_mesh_object("LedModeStrip", bm_led, mats["led_wet_blue"], col, location=(0.0, -0.207, -0.37))

    # 3. Airflow oval button + 3 tiny indicator dots above it
    for dx in (-0.022, 0.0, 0.022):
        bm_ad = make_cylinder_bmesh(0.005, 0.005, 0.008, 12)
        add_mesh_object("AirflowDot", bm_ad, mats["pearl_panel"], col, location=(dx, -0.210, -0.55), rotation=(math.pi / 2, 0, 0))
    bm_air_ring = make_rounded_box_bmesh(0.080, 0.022, 0.048, 0.022, 4)
    add_mesh_object("AirflowBezel", bm_air_ring, mats["charcoal"], col, location=(0.0, -0.201, -0.60))
    bm_air = make_rounded_box_bmesh(0.072, 0.026, 0.042, 0.019, 4)
    add_mesh_object("AirflowButton", bm_air, mats["button_pearl"], col, location=(0.0, -0.204, -0.60))

    # 4. Temperature oval button + 3 red heat dots above it
    for dx in (-0.022, 0.0, 0.022):
        bm_td = make_cylinder_bmesh(0.0055, 0.0055, 0.008, 12)
        add_mesh_object("TempDot", bm_td, mats["dot_red"], col, location=(dx, -0.210, -0.70), rotation=(math.pi / 2, 0, 0))
    bm_tmp_ring = make_rounded_box_bmesh(0.080, 0.022, 0.048, 0.022, 4)
    add_mesh_object("TempBezel", bm_tmp_ring, mats["charcoal"], col, location=(0.0, -0.201, -0.75))
    bm_tmp = make_rounded_box_bmesh(0.072, 0.026, 0.042, 0.019, 4)
    add_mesh_object("TempButton", bm_tmp, mats["button_pearl"], col, location=(0.0, -0.204, -0.75))
    bm_tdot_btn = make_cylinder_bmesh(0.009, 0.009, 0.010, 16)
    add_mesh_object("TempBtnDot", bm_tdot_btn, mats["dot_red"], col, location=(0.0, -0.214, -0.75), rotation=(math.pi / 2, 0, 0))

    # 5. Bottom: Recessed dark slide track + Sculpted Brushed Champagne-Gold Power/Wet-Dry Slide Switch!
    bm_track = make_rounded_box_bmesh(0.082, 0.024, 0.145, 0.030, 4)
    add_mesh_object("PowerSlideTrack", bm_track, mats["charcoal"], col, location=(0.0, -0.199, -0.95))
    bm_knob = make_rounded_box_bmesh(0.074, 0.036, 0.056, 0.022, 4)
    add_mesh_object("PowerSlideGoldKnob", bm_knob, mats["champagne_gold"], col, location=(0.0, -0.208, -0.91))

    return col


# ---------------------------------------------------------------------------
# 2. UPPER ROTATING HEAD (local origin at hinge center Z=0.44!)
#    Exact 45° bottom cut (slope_x = -1.0) matching WandLowerPorcelain 100% flush!
# ---------------------------------------------------------------------------
def build_wand_head(mats):
    col = new_collection("wand_head")

    # Brushed Champagne-Gold barrel matching exact 45° diagonal cut
    bm_gold = make_slanted_cylinder_bmesh(
        r_bot=0.208,
        r_top=0.212,
        z_bot=0.002,
        z_top=0.80,
        slope_x_bot=-1.0,
        slope_x_top=0.0,
        segments=72,
    )
    add_mesh_object("WandHeadGoldBarrel", bm_gold, mats["champagne_gold"], col)

    # Matching 45° upper chrome trim edge
    bm_lower_trim = make_slanted_cylinder_bmesh(
        r_bot=0.211,
        r_top=0.211,
        z_bot=-0.002,
        z_top=0.018,
        slope_x_bot=-1.0,
        slope_x_top=-1.0,
        segments=72,
    )
    add_mesh_object("WandHeadLowerChromeTrim", bm_lower_trim, mats["silver_chrome"], col)

    # Top bayonet Frosted Silver Chrome ring collar
    bm_ring = make_lathe_bmesh(
        [
            (0.212, 0.785),
            (0.217, 0.800),
            (0.217, 0.844),
            (0.204, 0.862),
            (0.168, 0.862),
            (0.168, 0.805),
        ],
        segments=72,
        cap_bottom=False,
        cap_top=False,
    )
    add_mesh_object("WandHeadSilverCollar", bm_ring, mats["silver_chrome"], col)

    # Concentric turbine outlet grille inside nozzle tip
    bm_inner = make_cylinder_bmesh(0.168, 0.168, 0.06, 48, z_offset=0.81)
    add_mesh_object("WandNozzleInterior", bm_inner, mats["intake_dark"], col)

    bm_fins = bmesh.new()
    for r_ring in [0.058, 0.108, 0.148]:
        bmesh.ops.create_cone(
            bm_fins,
            cap_ends=False,
            segments=40,
            radius1=r_ring,
            radius2=r_ring,
            depth=0.024,
            matrix=Matrix.Translation((0, 0, 0.836)),
        )
    for k in range(10):
        ang = math.pi * k / 10
        m = Matrix.Translation((0, 0, 0.836)) @ Matrix.Rotation(ang, 4, "Z")
        bmesh.ops.create_cube(bm_fins, size=1.0, matrix=m @ Matrix.Diagonal((0.31, 0.009, 0.022, 1.0)))
    add_mesh_object("WandTurbineGrille", bm_fins, mats["charcoal"], col)

    # Recessed metallic attachment lock latch on back (+Y)
    bm_latch_rec = make_rounded_box_bmesh(0.072, 0.024, 0.105, 0.020, 4)
    add_mesh_object("ReleaseLatchRecess", bm_latch_rec, mats["charcoal"], col, location=(0.0, 0.202, 0.67))
    bm_latch = make_rounded_box_bmesh(0.058, 0.028, 0.088, 0.018, 4)
    add_mesh_object("ReleaseLatch", bm_latch, mats["champagne_gold"], col, location=(0.0, 0.207, 0.67))

    return col


# ---------------------------------------------------------------------------
# 3. ATTACHMENT 1 — SHARK SILKI™ CERAMIC AIR STRAIGHTENER (Sculpted Clamshell!)
#    Matches ref_studio_angle.jpg: organic tapered gold paddles + smooth charcoal yoke
# ---------------------------------------------------------------------------
def build_att_silki(mats):
    col = new_collection("att_silki")

    # Smooth sculptural charcoal bayonet yoke curving seamlessly into the twin arms
    bm_yoke = make_lathe_bmesh(
        [
            (0.180, -0.02),
            (0.214, 0.02),
            (0.224, 0.12),
            (0.218, 0.24),
            (0.185, 0.34),
            (0.135, 0.42),
        ],
        segments=64,
    )
    add_mesh_object("SilkiSculptedYoke", bm_yoke, mats["charcoal"], col)

    def make_sculpted_paddle(sgn, width_scale=1.0, z_start=0.06, z_end=1.64, x_base=0.14):
        """Lofted organic clamshell straightener arm — tapered waist flowing into broad curved ceramic paddle."""
        bm = bmesh.new()
        segs = 32
        n_rows = 24
        rings = []
        for k in range(n_rows + 1):
            t = k / n_rows  # 0 bottom collar -> 1 rounded tip
            z = z_start + t * (z_end - z_start)

            # Width (Y): narrow sculptural waist near bottom, broadening smoothly for ceramic plate!
            if t < 0.35:
                u = t / 0.35
                half_y = 0.095 + 0.062 * (u * u * (3 - 2 * u))
            elif t < 0.92:
                half_y = 0.157
            else:
                u = (t - 0.92) / 0.08
                half_y = 0.157 * math.cos(u * math.pi * 0.44)

            # Thickness (X): slim chamfered aerodynamic blade
            half_x = (0.044 if t < 0.92 else 0.044 * (1 - 0.55 * ((t - 0.92) / 0.08))) * width_scale
            # Gentle ergonomic S-curve outward then parallel across ceramic plates
            x_center = sgn * (x_base + 0.028 * math.sin(min(1.0, t * 1.4) * math.pi * 0.5) - 0.042 * (t ** 1.6))

            ring = []
            for i in range(segs):
                a = 2.0 * math.pi * i / segs
                ca, sa = math.cos(a), math.sin(a)
                # Superellipse cross-section: flat inner face, softly crowned outer gold back!
                sx = math.copysign(abs(ca) ** 0.65, ca)
                sy = math.copysign(abs(sa) ** 0.52, sa)
                px = x_center + sx * half_x
                # Slightly flatter on the inner plate-facing side
                if sx * sgn < 0:
                    px = x_center + sx * half_x * 0.55
                py = sy * half_y * width_scale
                ring.append(bm.verts.new((px, py, z)))
            rings.append(ring)

        for k in range(n_rows):
            for i in range(segs):
                ni = (i + 1) % segs
                bm.faces.new((rings[k][i], rings[k][ni], rings[k + 1][ni], rings[k + 1][i]))
        # Cap bottom & rounded top smoothly
        cb = bm.verts.new((sgn * x_base, 0.0, z_start))
        ct = bm.verts.new((sgn * (x_base - 0.015), 0.0, z_end + 0.012))
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((cb, rings[0][ni], rings[0][i]))
            bm.faces.new((ct, rings[-1][i], rings[-1][ni]))
        return bm

    for side, sgn in [("Left", -1.0), ("Right", 1.0)]:
        # Outer brushed champagne-gold sculpted paddle
        bm_shell = make_sculpted_paddle(sgn, width_scale=1.0, z_start=0.08, z_end=1.62, x_base=0.148)
        add_mesh_object(f"SilkiGoldPaddle_{side}", bm_shell, mats["champagne_gold"], col)

        # Matte charcoal inner bezel cradling the heated ceramic plate
        bm_frame = make_sculpted_paddle(sgn, width_scale=0.86, z_start=0.22, z_end=1.65, x_base=0.106)
        add_mesh_object(f"SilkiInnerCradle_{side}", bm_frame, mats["charcoal"], col)

        # High-gloss heated Champagne-Gold Ceramic Plate facing inward
        bm_plate = make_rounded_box_bmesh(0.022, 0.245, 0.96, 0.009, 4)
        add_mesh_object(
            f"SilkiCeramicPlate_{side}",
            bm_plate,
            mats["gold_ceramic"],
            col,
            location=(sgn * 0.068, 0.0, 1.09),
            rotation=(0.0, sgn * 0.024, 0.0),
        )

    # Recessed champagne-gold lock slider button on front paddle waist
    bm_lock = make_rounded_box_bmesh(0.036, 0.044, 0.095, 0.014, 4)
    add_mesh_object("SilkiLockSlide", bm_lock, mats["silver_chrome"], col, location=(0.186, 0.0, 0.54))

    return col


# ---------------------------------------------------------------------------
# 4. ATTACHMENT 2 — SHARK GLOSSI™ HOT TOOL & AIR GLOSSER (Teardrop Brush!)
# ---------------------------------------------------------------------------
def build_att_glossi(mats):
    col = new_collection("att_glossi")

    bm_mount = make_lathe_bmesh(
        [(0.180, 0.00), (0.205, 0.02), (0.212, 0.14), (0.194, 0.18)],
        segments=64,
    )
    add_mesh_object("GlossiMountCollar", bm_mount, mats["charcoal"], col)

    def make_teardrop_prism(z_bot, z_top, scale_xy=1.0, segs=64):
        bm = bmesh.new()
        rings = []
        z_levels = [z_bot, z_bot + 0.015, z_top - 0.015, z_top]
        for idx, z in enumerate(z_levels):
            ring = []
            shrink = 0.96 if idx in (0, 3) else 1.0
            for i in range(segs):
                a = 2.0 * math.pi * i / segs
                rx = 0.34 * math.cos(a)
                ry = 0.21 * math.sin(a) * (1.0 - 0.28 * math.cos(a))
                ring.append(bm.verts.new((rx * scale_xy * shrink, ry * scale_xy * shrink, z)))
            rings.append(ring)
        for k in range(len(rings) - 1):
            for i in range(segs):
                ni = (i + 1) % segs
                bm.faces.new((rings[k][i], rings[k][ni], rings[k + 1][ni], rings[k + 1][i]))
        cb = bm.verts.new((0.0, 0.0, z_bot))
        ct = bm.verts.new((0.0, 0.0, z_top))
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((cb, rings[0][ni], rings[0][i]))
            bm.faces.new((ct, rings[-1][i], rings[-1][ni]))
        return bm

    add_mesh_object("GlossiBottomGoldCap", make_teardrop_prism(0.17, 0.26, 1.03), mats["champagne_gold"], col)
    add_mesh_object("GlossiCoreBody", make_teardrop_prism(0.26, 1.24, 0.96), mats["charcoal"], col)
    add_mesh_object("GlossiTopGoldCap", make_teardrop_prism(1.24, 1.33, 1.03), mats["champagne_gold"], col)

    # Cool-touch champagne gold + chrome cap tip
    bm_tip = make_lathe_bmesh([(0.114, 1.32), (0.110, 1.48), (0.098, 1.51), (0.088, 1.52)], segments=48)
    add_mesh_object("GlossiGoldTip", bm_tip, mats["champagne_gold"], col)
    bm_tip_cap = make_cylinder_bmesh(0.088, 0.082, 0.026, 48, z_offset=1.525)
    add_mesh_object("GlossiSilverTipTop", bm_tip_cap, mats["silver_chrome"], col)

    # Heated ceramic gold smoothing fins tucked into sculpted charcoal teeth (-X edge)
    bm_ribs_gold = bmesh.new()
    bm_ribs_black = bmesh.new()
    for r_idx in range(16):
        z = 0.31 + r_idx * 0.059
        m_g = Matrix.Translation((-0.30, 0.0, z))
        bmesh.ops.create_cube(bm_ribs_gold, size=1.0, matrix=m_g @ Matrix.Diagonal((0.18, 0.19, 0.019, 1.0)))
        m_b = Matrix.Translation((-0.33, 0.0, z + 0.029))
        bmesh.ops.create_cube(bm_ribs_black, size=1.0, matrix=m_b @ Matrix.Diagonal((0.15, 0.16, 0.015, 1.0)))
    bmesh.ops.bevel(bm_ribs_gold, geom=list(bm_ribs_gold.edges), offset=0.006, segments=2, affect="EDGES", clamp_overlap=True)
    bmesh.ops.bevel(bm_ribs_black, geom=list(bm_ribs_black.edges), offset=0.005, segments=2, affect="EDGES", clamp_overlap=True)
    add_mesh_object("GlossiCeramicGoldRibs", bm_ribs_gold, mats["gold_ceramic"], col)
    add_mesh_object("GlossiCombGuards", bm_ribs_black, mats["charcoal"], col)

    # Staggered long ball-tip detangling pins + short boar-bristle tufts on +X curved side
    bm_bristles = bmesh.new()
    for row in range(14):
        z = 0.31 + row * 0.066
        for col_i in range(-4, 5):
            a = col_i * 0.24
            rx = 0.31 * math.cos(a)
            ry = 0.20 * math.sin(a) * (1.0 - 0.28 * math.cos(a))
            nx, ny = math.cos(a), math.sin(a)
            p_base = Vector((rx, ry, z))
            p_mid = p_base + Vector((nx * 0.088, ny * 0.088, 0.0))
            rot_z = math.atan2(ny, nx)
            m = Matrix.Translation(p_mid) @ Matrix.Rotation(rot_z, 4, "Z") @ Matrix.Rotation(math.pi / 2, 4, "Y")
            bmesh.ops.create_cone(bm_bristles, cap_ends=True, segments=6, radius1=0.010, radius2=0.0055, depth=0.175, matrix=m)
            p_tip = p_base + Vector((nx * 0.172, ny * 0.172, 0.0))
            bmesh.ops.create_icosphere(bm_bristles, subdivisions=1, radius=0.0105, matrix=Matrix.Translation(p_tip))
    add_mesh_object("GlossiBristles", bm_bristles, mats["bristle_black"], col)

    return col


# ---------------------------------------------------------------------------
# 5. ATTACHMENT 3 — 1.25" COANDA AUTO-WRAP CURLER (Clean Architectural Cylinder!)
#    Matches ref_studio_angle.jpg: razor-crisp flush barrel with precision recessed slots!
# ---------------------------------------------------------------------------
def build_att_coanda(mats):
    col = new_collection("att_coanda")

    # Crisp continuous outer architectural cylinder with subtle machined tier bevels (NO puffy blocks!)
    profile = [
        (0.180, 0.00),
        (0.194, 0.02),
        (0.194, 0.15),
        (0.228, 0.17),
        (0.228, 0.23),
        (0.174, 0.255),
        # Lower barrel section
        (0.170, 0.27),
        (0.170, 0.51),
        (0.163, 0.518),
        (0.170, 0.528),
        (0.170, 0.77),
        # Center flush collar band
        (0.174, 0.785),
        (0.174, 0.875),
        # Upper barrel section
        (0.170, 0.89),
        (0.170, 1.13),
        (0.163, 1.138),
        (0.170, 1.148),
        (0.170, 1.38),
        (0.150, 1.415),
        (0.115, 1.425),
    ]
    bm_barrel = make_lathe_bmesh(profile, segments=72)
    add_mesh_object("CoandaBarrelShell", bm_barrel, mats["cashmere_taupe"], col)

    # Flush machined directional Coanda vertical air-slit louvers (thin sleek dark vents, zero bulk!)
    bm_vents = bmesh.new()
    for z_bot, z_top in [(0.29, 0.49), (0.55, 0.75), (0.91, 1.11), (1.17, 1.36)]:
        z_mid = (z_bot + z_top) * 0.5
        h = z_top - z_bot
        for k in range(6):
            ang = 2.0 * math.pi * k / 6.0 + (0.26 if z_mid > 0.8 else 0.0)
            x = 0.169 * math.cos(ang)
            y = 0.169 * math.sin(ang)
            m = Matrix.Translation((x, y, z_mid)) @ Matrix.Rotation(ang, 4, "Z")
            bmesh.ops.create_cube(bm_vents, size=1.0, matrix=m @ Matrix.Diagonal((0.012, 0.018, h, 1.0)))
    add_mesh_object("CoandaPrecisionVents", bm_vents, mats["cashmere_dark"], col)

    # Brushed Champagne-Gold + Frosted Silver stepped cool-touch tip
    bm_tip_g = make_lathe_bmesh([(0.108, 1.415), (0.104, 1.57), (0.095, 1.595)], segments=48)
    add_mesh_object("CoandaGoldTip", bm_tip_g, mats["champagne_gold"], col)
    bm_tip_s = make_lathe_bmesh([(0.095, 1.59), (0.091, 1.635), (0.072, 1.65)], segments=48)
    add_mesh_object("CoandaSilverCap", bm_tip_s, mats["silver_chrome"], col)

    return col


# ---------------------------------------------------------------------------
# 6. ATTACHMENT 4 — CURL-DEFINING DIFFUSER (7-Petal Wavy Cashmere Bowl)
# ---------------------------------------------------------------------------
def build_att_diffuser(mats):
    col = new_collection("att_diffuser")

    bm_neck = make_lathe_bmesh([(0.180, 0.00), (0.205, 0.02), (0.205, 0.15), (0.235, 0.24)], segments=64)
    add_mesh_object("DiffuserNeck", bm_neck, mats["cashmere_taupe"], col)

    bm_bowl = bmesh.new()
    segs = 96
    n_rings = 18
    outer_rings, inner_rings = [], []

    for k in range(n_rings + 1):
        t = k / n_rings
        base_r = 0.22 + 0.45 * math.pow(t, 0.70)
        base_z = 0.20 + 0.49 * t
        ring_o, ring_i = [], []
        for i in range(segs):
            a = 2.0 * math.pi * i / segs
            petal = math.sin(7.0 * a)
            wavy_r = base_r + 0.056 * (t ** 2.1) * petal
            wavy_z = base_z + 0.076 * (t ** 2.3) * petal
            ring_o.append(bm_bowl.verts.new((wavy_r * math.cos(a), wavy_r * math.sin(a), wavy_z)))
            r_in = max(0.14, wavy_r - 0.032)
            z_in = wavy_z + (0.012 if k == n_rings else 0.016 * (1.0 - t))
            ring_i.append(bm_bowl.verts.new((r_in * math.cos(a), r_in * math.sin(a), z_in)))
        outer_rings.append(ring_o)
        inner_rings.append(ring_i)

    for k in range(n_rings):
        for i in range(segs):
            ni = (i + 1) % segs
            bm_bowl.faces.new((outer_rings[k][i], outer_rings[k][ni], outer_rings[k + 1][ni], outer_rings[k + 1][i]))
            bm_bowl.faces.new((inner_rings[k][ni], inner_rings[k][i], inner_rings[k + 1][i], inner_rings[k + 1][ni]))
    for i in range(segs):
        ni = (i + 1) % segs
        bm_bowl.faces.new((outer_rings[-1][i], outer_rings[-1][ni], inner_rings[-1][ni], inner_rings[-1][i]))
    c_floor = bm_bowl.verts.new((0.0, 0.0, 0.32))
    for i in range(segs):
        ni = (i + 1) % segs
        bm_bowl.faces.new((c_floor, inner_rings[0][i], inner_rings[0][ni]))

    add_mesh_object("DiffuserPetalBowl", bm_bowl, mats["cashmere_taupe"], col)

    # Flush recessed vent dots on dome floor (thin disks, never protruding!)
    bm_holes = bmesh.new()
    for ring_r, count, z_h in [(0.13, 12, 0.325), (0.24, 22, 0.365), (0.36, 30, 0.425), (0.47, 36, 0.495)]:
        for i in range(count):
            a = 2.0 * math.pi * i / count
            bmesh.ops.create_cone(
                bm_holes,
                cap_ends=True,
                segments=10,
                radius1=0.011,
                radius2=0.011,
                depth=0.006,
                matrix=Matrix.Translation((ring_r * math.cos(a), ring_r * math.sin(a), z_h)),
            )
    add_mesh_object("DiffuserVentHoles", bm_holes, mats["intake_dark"], col)

    bm_prongs = bmesh.new()
    prong_specs = [(0.0, 0.0, 0.34, 0.35, 0.0)]
    for i in range(6):
        a = 2.0 * math.pi * i / 6
        prong_specs.append((0.20 * math.cos(a), 0.20 * math.sin(a), 0.36, 0.36, 0.08))
    for i in range(12):
        a = 2.0 * math.pi * i / 12 + 0.15
        prong_specs.append((0.40 * math.cos(a), 0.40 * math.sin(a), 0.43, 0.34, 0.14))

    for px, py, pz, plen, tilt in prong_specs:
        ang = math.atan2(py, px)
        m = Matrix.Translation((px, py, pz + plen * 0.5)) @ Matrix.Rotation(ang, 4, "Z") @ Matrix.Rotation(tilt, 4, "Y")
        bmesh.ops.create_cone(bm_prongs, cap_ends=True, segments=18, radius1=0.034, radius2=0.018, depth=plen, matrix=m)
    add_mesh_object("DiffuserProngs", bm_prongs, mats["cashmere_taupe"], col)

    return col


# ---------------------------------------------------------------------------
# 7. ATTACHMENT 5 — STYLING CONCENTRATOR (Crisp Architectural Flared Nozzle)
# ---------------------------------------------------------------------------
def build_att_concentrator(mats):
    col = new_collection("att_concentrator")

    bm = bmesh.new()
    segs = 64
    sections = [
        (0.00, 0.184, 0.184, 0.022),
        (0.18, 0.204, 0.204, 0.024),
        (0.27, 0.222, 0.195, 0.024),
        (0.36, 0.355, 0.115, 0.022),
        (0.54, 0.382, 0.078, 0.020),
        (0.74, 0.388, 0.062, 0.018),
    ]
    o_rings, i_rings = [], []
    for z, rx, ry, wall in sections:
        ro, ri = [], []
        for i in range(segs):
            a = 2.0 * math.pi * i / segs
            ca, sa = math.cos(a), math.sin(a)
            sq = 0.42 if z >= 0.36 else 0.0
            cx = math.copysign(abs(ca) ** (1.0 - sq), ca)
            cy = math.copysign(abs(sa) ** (1.0 - sq), sa)
            ro.append(bm.verts.new((rx * cx, ry * cy, z)))
            ri.append(bm.verts.new(((rx - wall) * cx, (ry - wall) * cy, z)))
        o_rings.append(ro)
        i_rings.append(ri)

    for k in range(len(sections) - 1):
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((o_rings[k][i], o_rings[k][ni], o_rings[k + 1][ni], o_rings[k + 1][i]))
            bm.faces.new((i_rings[k][ni], i_rings[k][i], i_rings[k + 1][i], i_rings[k + 1][ni]))
    for i in range(segs):
        ni = (i + 1) % segs
        bm.faces.new((o_rings[-1][i], o_rings[-1][ni], i_rings[-1][ni], i_rings[-1][i]))
        bm.faces.new((i_rings[0][i], i_rings[0][ni], o_rings[0][ni], o_rings[0][i]))

    add_mesh_object("ConcentratorNozzle", bm, mats["cashmere_taupe"], col)

    bm_vane = make_rounded_box_bmesh(0.68, 0.014, 0.14, 0.005, 2)
    add_mesh_object("ConcentratorInnerVane", bm_vane, mats["intake_dark"], col, location=(0.0, 0.0, 0.64))

    # Signature horizontal breather slots on cylindrical neck (matches ref_studio_angle.jpg!)
    bm_slots = bmesh.new()
    for ang_deg in (-30, 0, 30, 150, 180, 210):
        a = math.radians(ang_deg)
        m = Matrix.Translation((0.208 * math.cos(a), 0.208 * math.sin(a), 0.22)) @ Matrix.Rotation(a, 4, "Z")
        bmesh.ops.create_cube(bm_slots, size=1.0, matrix=m @ Matrix.Diagonal((0.012, 0.068, 0.014, 1.0)))
    add_mesh_object("ConcentratorNeckSlots", bm_slots, mats["intake_dark"], col)

    return col


def export_collection_glb(col, filename):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in col.objects:
        obj.select_set(True)
    out_path = os.path.join(MODELS_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
        export_normals=True,
    )
    size_kb = os.path.getsize(out_path) / 1024.0
    print(f"Exported {filename}: {size_kb:.1f} KB")


def main():
    clear_scene()
    mats = create_materials()
    cols = {
        "wand_lower": build_wand_lower(mats),
        "wand_head": build_wand_head(mats),
        "att_silki": build_att_silki(mats),
        "att_glossi": build_att_glossi(mats),
        "att_coanda": build_att_coanda(mats),
        "att_diffuser": build_att_diffuser(mats),
        "att_concentrator": build_att_concentrator(mats),
    }

    for name, col in cols.items():
        export_collection_glb(col, f"{name}.glb")

    blend_path = os.path.join(SCRIPT_DIR, "shark_glam_assets.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"Saved photoreal master blend: {blend_path}")


if __name__ == "__main__":
    main()
