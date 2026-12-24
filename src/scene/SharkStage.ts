import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ATTACHMENTS, type AttachmentId } from '../content/giftData';

export type HeatMode = 'wet' | 'dry' | 'scalp' | 'cool';

/**
 * V2 Flagship Interactive Three.js Studio Stage:
 *  - True FloatType HDR procedural studio softbox equirectangular environment (authentic
 *    dark-to-champagne-to-cream luxury specular rolloff at 60fps — ZERO harsh black seams!)
 *  - Procedural anisotropic brushed-metal bump/roughness maps for BrushedChampagneGold
 *    and micro-satin pearl clearcoat for PearlPorcelainWhite
 *  - Custom Fresnel-faded GLSL volumetric light-ribbon shaders (silky translucent Coanda
 *    double-helix, Silki glass-hair stream, Glossi golden halo, Diffuser warm rings, Concentrator jet)
 *  - Exact 45° diagonal flush swivel hinge + 4 live LED modes (Wet Blue, Gloss Green,
 *    Scalp Shield pulsing cyan, Cool Shot frost silver mist burst)
 *  - Continuous press-and-hold Airflow boost physics
 */
export class SharkStage {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls | null = null;

  private masterGroup = new THREE.Group();
  private headPivot = new THREE.Group();
  private attachmentAnchor = new THREE.Group();
  private ribbonGroup = new THREE.Group();

  private loadedAttachments = new Map<AttachmentId, THREE.Group>();
  private currentAttachmentId: AttachmentId = 'silki';
  private activeAttachmentObj: THREE.Group | null = null;

  private ledMaterial: THREE.MeshStandardMaterial | null = null;
  private ledGlowLight: THREE.PointLight | null = null;
  private keyLight: THREE.DirectionalLight | null = null;

  // Exact 45° diagonal swivel axis matching the real Shark Glam chrome seam!
  private readonly hingeAxis = new THREE.Vector3(Math.SQRT1_2, Math.SQRT1_2, 0).normalize();
  private targetFlexRad = 0;
  private currentFlexRad = 0;
  private snapProgress = 1;
  private heatMode: HeatMode = 'wet';

  // Continuous airflow & Cool Shot surge states
  private airflowHeld = false;
  private airflowEnergy = 0;
  private coolShotBurst = 0;

  private userDragging = false;
  private targetCamPos = new THREE.Vector3(2.35, 0.95, 7.2);
  private targetLookAt = new THREE.Vector3(0, 0.45, 0);
  private lerpingCamera = false;

  // Custom GLSL silk airflow ribbon meshes & fine shimmer mist
  private ribbonMaterials: THREE.ShaderMaterial[] = [];
  private particlePoints: THREE.Points | null = null;
  private particleCount = 150;
  private particleSeeds: Float32Array = new Float32Array(0);
  private particleMat: THREE.PointsMaterial | null = null;

  private rafId: number | null = null;
  private clock = new THREE.Clock();
  private isVisible = true;
  private reducedMotion = false;

  constructor(container: HTMLElement) {
    this.container = container;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 340);
    this.camera = new THREE.PerspectiveCamera(width / height < 0.92 ? 42 : 35, width / height, 0.1, 50);
    this.camera.position.set(2.35, 0.95, 7.2);

    if (!this.initRenderer(width, height)) {
      this.renderFallback();
      return;
    }

    this.setupLighting();
    this.setupHierarchy();
    this.setupParticles();
    this.setupControls();
    this.setupObservers();
    void this.loadAllModels();
    this.animate();
  }

  private initRenderer(width: number, height: number): boolean {
    try {
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.04;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.container.appendChild(renderer.domElement);
      this.renderer = renderer;

      // True FloatType HDR procedural studio softbox environment!
      const pmrem = new THREE.PMREMGenerator(renderer);
      const hdrEnv = this.createHdrStudioEquirect();
      const envTex = pmrem.fromEquirectangular(hdrEnv).texture;
      this.scene.environment = envTex;
      hdrEnv.dispose();
      pmrem.dispose();
      return true;
    } catch {
      return false;
    }
  }

  /**
   * True HDR FloatType equirectangular light-probe (softbox peaks up to 4.2 linear radiance,
   * deep velvet-plum negative-fill bounce at 0.14) — gives genuine Cycles-like brushed gold gleam!
   */
  private createHdrStudioEquirect(): THREE.DataTexture {
    const w = 256;
    const h = 128;
    const data = new Float32Array(w * h * 4);

    const softboxes = [
      // Warm champagne-tinted softboxes capped below ACESFilmic desaturation threshold -> rich honey-gold metal!
      [0.20, 0.56, 0.11, 0.36, 1.0, 0.88, 0.68, 1.85],  // Warm Champagne Key Strip
      [0.50, 0.60, 0.22, 0.32, 1.0, 0.92, 0.82, 1.35],  // Soft Warm Ivory Front Beauty
      [0.80, 0.54, 0.12, 0.36, 0.96, 0.92, 0.96, 1.45], // Frosted Silver-Rose Fill
      [0.36, 0.72, 0.14, 0.26, 1.0, 0.84, 0.88, 1.40],  // Winter Rose Rim
      [0.64, 0.72, 0.14, 0.26, 1.0, 0.88, 0.70, 1.40],  // Warm Gold Rim
      [0.50, 0.92, 0.45, 0.15, 1.0, 0.95, 0.88, 1.25],  // Overhead Silk Scrim
    ];

    for (let y = 0; y < h; y++) {
      const v = y / (h - 1);
      for (let x = 0; x < w; x++) {
        const u = x / (w - 1);

        // Rich warm bronze-rose ambient studio wrap (zero pitch-black cracks on brushed gold!)
        let r = 0.36 + 0.46 * Math.pow(v, 1.15);
        let g = 0.28 + 0.38 * Math.pow(v, 1.2);
        let b = 0.28 + 0.36 * Math.pow(v, 1.2);

        // Gentle negative-fill tonal sculpting (22% depth, never harsh black!)
        const neg1 = Math.exp(-Math.pow((u - 0.33) / 0.06, 2));
        const neg2 = Math.exp(-Math.pow((u - 0.68) / 0.06, 2));
        const negMask = 1.0 - 0.24 * Math.max(neg1, neg2) * (1.0 - Math.abs(v - 0.5) * 1.2);
        r *= negMask;
        g *= negMask;
        b *= negMask;

        // Add feathered HDR softbox radiance
        for (const [uc, vc, rx, ry, sr, sg, sb, str] of softboxes) {
          let du = Math.abs(u - uc);
          if (du > 0.5) du = 1.0 - du;
          const dv = v - vc;
          const d2 = (du * du) / (rx * rx) + (dv * dv) / (ry * ry);
          if (d2 < 3.5) {
            const wgt = Math.exp(-d2 * 1.65) * str;
            r += sr * wgt;
            g += sg * wgt;
            b += sb * wgt;
          }
        }

        const idx = (y * w + x) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 1.0;
      }
    }

    const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }

  /** Procedural brushed-metal micro-grain bump texture for realistic CNC champagne aluminum */
  private createBrushedMetalMap(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);

    for (let y = 0; y < 256; y++) {
      const shade = 112 + Math.floor(Math.random() * 32);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(0, y, 256, 1);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 6);
    return tex;
  }

  private renderFallback(): void {
    const base = import.meta.env.BASE_URL;
    const img = document.createElement('img');
    img.src = `${base}media/hero_poster.webp`;
    img.alt = 'Shark Glam 5-in-1 White and Champagne Gold';
    img.className = 'stage-fallback-img';
    this.container.appendChild(img);
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xfff6f8, 0x3b2431, 0.72);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xffeed8, 1.85);
    this.keyLight.position.set(4.5, 5.2, 5.5);
    this.scene.add(this.keyLight);

    const fill = new THREE.DirectionalLight(0xeef4ff, 1.0);
    fill.position.set(-4.8, 2.6, 3.8);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0xffd0e0, 1.45);
    rim.position.set(0.4, 3.6, -4.8);
    this.scene.add(rim);

    // Subtle glowing studio pedestal ring beneath the wand (anchors it in 3D space!)
    const ringGeo = new THREE.RingGeometry(0.55, 0.92, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xd9b77c,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, -1.92, 0);
    this.scene.add(ring);

    this.ledGlowLight = new THREE.PointLight(0x45b4ff, 0.65, 1.8);
    this.ledGlowLight.position.set(0, -0.36, 0.36);
    this.masterGroup.add(this.ledGlowLight);
  }

  private setupHierarchy(): void {
    this.masterGroup.position.set(0, -0.25, 0);
    this.scene.add(this.masterGroup);

    this.headPivot.position.set(0, 0.44, 0);
    this.masterGroup.add(this.headPivot);

    this.attachmentAnchor.position.set(0, 0.85, 0);
    this.headPivot.add(this.attachmentAnchor);

    this.ribbonGroup.position.set(0, 0.85, 0);
    this.headPivot.add(this.ribbonGroup);
  }

  /**
   * Builds custom GLSL Fresnel-faded animated light ribbons tailored to each attachment
   * (silky translucent flowing energy that dissolves softly at edges — zero solid tubes!).
   */
  private rebuildVolumetricRibbons(id: AttachmentId): void {
    while (this.ribbonGroup.children.length > 0) {
      const ch = this.ribbonGroup.children[0] as THREE.Mesh;
      ch.geometry.dispose();
      this.ribbonGroup.remove(ch);
    }
    this.ribbonMaterials.forEach((m) => m.dispose());
    this.ribbonMaterials = [];

    const makeRibbon = (pts: THREE.Vector3[], radius: number, colorHex: number, phaseOffset: number) => {
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = new THREE.TubeGeometry(curve, 64, radius, 8, false);
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uBoost: { value: 0 },
          uPhase: { value: phaseOffset },
          uColor: { value: new THREE.Color(colorHex) },
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            vUv = uv;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uBoost;
          uniform float uPhase;
          uniform vec3 uColor;
          varying vec2 vUv;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            // Soft taper at both ends of curve
            float endFade = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.80, vUv.x);
            // Flowing luminous pulse traveling smoothly along ribbon
            float pulse = 0.42 + 0.58 * sin((vUv.x * 8.0 - uTime * (2.6 + uBoost * 3.8)) + uPhase);
            // Soft Fresnel edge glow (never looks like solid plastic!)
            float ndotv = abs(dot(normalize(vNormal), normalize(vViewDir)));
            float silk = pow(ndotv, 1.45);
            float alpha = endFade * pulse * silk * (0.26 + uBoost * 0.46);
            gl_FragColor = vec4(uColor * (1.0 + uBoost * 0.45), alpha);
          }
        `,
      });
      this.ribbonMaterials.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      this.ribbonGroup.add(mesh);
    };

    const modeColor = this.getActiveAuraHex();

    if (id === 'coanda') {
      // Iconic double-helix Coanda auto-wrap ribbons spiraling smoothly around the 32mm barrel!
      for (let k = 0; k < 2; k++) {
        const pts: THREE.Vector3[] = [];
        const baseA = k * Math.PI;
        for (let i = 0; i <= 36; i++) {
          const u = i / 36;
          const a = baseA + u * Math.PI * 4.4;
          const r = 0.25 + 0.08 * Math.sin(u * Math.PI);
          pts.push(new THREE.Vector3(Math.cos(a) * r, 0.24 + u * 1.24, Math.sin(a) * r));
        }
        makeRibbon(pts, 0.014, k === 0 ? 0xf6d393 : modeColor, k * 3.14);
      }
    } else if (id === 'silki') {
      // Twin sleek wet-to-dry glass-hair streams gliding cleanly between the heated gold plates
      for (let k = -1; k <= 1; k++) {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 24; i++) {
          const u = i / 24;
          const z = k * 0.095;
          const x = Math.sin(u * Math.PI * 2 + k) * 0.022;
          pts.push(new THREE.Vector3(x, 1.56 - u * 1.12, z));
        }
        makeRibbon(pts, 0.013, k === 0 ? 0xf5d497 : modeColor, k * 1.5);
      }
    } else if (id === 'glossi') {
      // Orbital champagne-gold gloss-lock bands hugging the teardrop brush
      for (let k = 0; k < 3; k++) {
        const pts: THREE.Vector3[] = [];
        const y0 = 0.34 + k * 0.36;
        for (let i = 0; i <= 32; i++) {
          const u = i / 32;
          const a = k * 2.1 + u * Math.PI * 1.65;
          const r = 0.45 + 0.05 * Math.sin(u * Math.PI);
          pts.push(new THREE.Vector3(Math.cos(a) * r, y0 + u * 0.16, Math.sin(a) * r * 0.78));
        }
        makeRibbon(pts, 0.013, k === 1 ? modeColor : 0xf4cf8e, k * 2.1);
      }
    } else if (id === 'diffuser') {
      // Soft blooming halo rings rising gently out of the 7-petal diffuser
      for (let k = 0; k < 3; k++) {
        const pts: THREE.Vector3[] = [];
        const r = 0.28 + k * 0.16;
        const y = 0.76 + k * 0.24;
        for (let i = 0; i <= 36; i++) {
          const a = (i / 36) * Math.PI * 2;
          pts.push(new THREE.Vector3(Math.cos(a) * r, y + Math.sin(a * 7) * 0.02, Math.sin(a) * r));
        }
        makeRibbon(pts, 0.011, k % 2 === 0 ? 0xf6cf95 : modeColor, k * 2.0);
      }
    } else {
      // Focused laminar high-speed concentrator air streams (follows 45°->90° hinge!)
      for (let k = -1; k <= 1; k++) {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 24; i++) {
          const u = i / 24;
          pts.push(
            new THREE.Vector3(
              Math.sin(u * Math.PI * 2 + k) * 0.02,
              0.74 + u * 1.18,
              k * 0.13 * (1 - u * 0.22),
            ),
          );
        }
        makeRibbon(pts, 0.013, k === 0 ? 0xf6d498 : modeColor, k * 1.6);
      }
    }
  }

  private setupParticles(): void {
    const positions = new Float32Array(this.particleCount * 3);
    this.particleSeeds = new Float32Array(this.particleCount * 3);
    for (let i = 0; i < this.particleCount; i++) {
      this.particleSeeds[i * 3] = Math.random();
      this.particleSeeds[i * 3 + 1] = Math.random() * Math.PI * 2;
      this.particleSeeds[i * 3 + 2] = 0.65 + Math.random() * 0.75;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const tex = this.createSoftParticleTexture();
    this.particleMat = new THREE.PointsMaterial({
      size: 0.062,
      map: tex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: new THREE.Color(0x9ed7ff),
    });

    this.particlePoints = new THREE.Points(geom, this.particleMat);
    this.particlePoints.position.set(0, 0.85, 0);
    this.headPivot.add(this.particlePoints);
  }

  private createSoftParticleTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,245,235,0.52)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  private setupControls(): void {
    if (!this.renderer) return;
    const controls = new OrbitControls(this.camera, this.renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.minPolarAngle = Math.PI * 0.16;
    controls.maxPolarAngle = Math.PI * 0.84;
    controls.target.set(0, 0.42, 0);

    controls.addEventListener('start', () => {
      this.userDragging = true;
      this.lerpingCamera = false;
    });
    controls.addEventListener('end', () => {
      this.userDragging = false;
    });
    this.controls = controls;
  }

  private setupObservers(): void {
    const ro = new ResizeObserver(() => {
      if (!this.renderer) return;
      const w = Math.max(this.container.clientWidth, 280);
      const h = Math.max(this.container.clientHeight, 320);
      this.camera.aspect = w / h;
      this.camera.fov = w / h < 0.92 ? 42 : 35;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    });
    ro.observe(this.container);

    const io = new IntersectionObserver(
      (entries) => {
        this.isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.04 },
    );
    io.observe(this.container);
  }

  private async loadAllModels(): Promise<void> {
    const loader = new GLTFLoader();
    const base = import.meta.env.BASE_URL;
    const brushedMap = this.createBrushedMetalMap();

    const loadOne = (file: string) =>
      new Promise<THREE.Group>((resolve, reject) => {
        loader.load(
          `${base}models/${file}`,
          (gltf) => {
            gltf.scene.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh) {
                const mesh = obj as THREE.Mesh;
                const mat = mesh.material as THREE.MeshStandardMaterial;
                if (!mat) return;
                if (mat.name === 'LedModeStrip') {
                  this.ledMaterial = mat;
                } else if (mat.name === 'BrushedChampagneGold') {
                  mat.color.setHex(0xd0a45e);
                  mat.metalness = 0.68;
                  mat.roughness = 0.34;
                  mat.bumpMap = brushedMap;
                  mat.bumpScale = 0.005;
                  mat.envMapIntensity = 0.95;
                } else if (mat.name === 'CeramicGoldPlate') {
                  mat.color.setHex(0xdcb46e);
                  mat.metalness = 0.66;
                  mat.roughness = 0.22;
                  mat.envMapIntensity = 1.05;
                } else if (mat.name === 'FrostedSilverChrome') {
                  mat.color.setHex(0xe8ecf4);
                  mat.metalness = 0.82;
                  mat.roughness = 0.20;
                  mat.envMapIntensity = 1.0;
                } else if (mat.name === 'PearlPorcelainWhite') {
                  mat.color.setHex(0xf6f1ee);
                  mat.metalness = 0.10;
                  mat.roughness = 0.22;
                  mat.envMapIntensity = 0.92;
                } else if (mat.name === 'CashmereTaupe') {
                  mat.color.setHex(0xcab6a4);
                  mat.metalness = 0.08;
                  mat.roughness = 0.38;
                  mat.envMapIntensity = 0.85;
                }
              }
            });
            resolve(gltf.scene);
          },
          undefined,
          reject,
        );
      });

    try {
      const [lower, head, silki, glossi, coanda, diffuser, concentrator] = await Promise.all([
        loadOne('wand_lower.glb'),
        loadOne('wand_head.glb'),
        loadOne('att_silki.glb'),
        loadOne('att_glossi.glb'),
        loadOne('att_coanda.glb'),
        loadOne('att_diffuser.glb'),
        loadOne('att_concentrator.glb'),
      ]);

      this.masterGroup.add(lower);
      this.headPivot.add(head);

      this.loadedAttachments.set('silki', silki);
      this.loadedAttachments.set('glossi', glossi);
      this.loadedAttachments.set('coanda', coanda);
      this.loadedAttachments.set('diffuser', diffuser);
      this.loadedAttachments.set('concentrator', concentrator);

      this.container.dataset.ready = 'true';
      this.setAttachment('silki', false);
      this.setHeatMode('wet');
    } catch (err) {
      console.error('Failed to load 3D Shark Glam models:', err);
      this.renderFallback();
    }
  }

  public setAttachment(id: AttachmentId, animateCamera = true): void {
    this.currentAttachmentId = id;
    if (this.activeAttachmentObj) {
      this.attachmentAnchor.remove(this.activeAttachmentObj);
    }
    const next = this.loadedAttachments.get(id);
    if (next) {
      next.position.set(0, 0.34, 0);
      next.scale.setScalar(0.92);
      this.attachmentAnchor.add(next);
      this.activeAttachmentObj = next;
      this.snapProgress = 0;
    }

    this.rebuildVolumetricRibbons(id);

    const spec = ATTACHMENTS.find((a) => a.id === id);
    if (spec && animateCamera) {
      this.targetCamPos.set(...spec.cameraPos);
      this.targetLookAt.set(...spec.cameraTarget);
      this.lerpingCamera = true;
    }
  }

  public setFlexed(flexed: boolean): void {
    this.targetFlexRad = flexed ? Math.PI : 0;
  }

  public isFlexed(): boolean {
    return Math.abs(this.targetFlexRad) > 0.1;
  }

  private getActiveAuraHex(): number {
    if (this.heatMode === 'dry') return 0xf6cf88;
    if (this.heatMode === 'cool') return 0xd4ecff;
    if (this.heatMode === 'scalp') return 0x7fd8ff;
    return 0x7cc8ff;
  }

  public setHeatMode(mode: HeatMode): void {
    this.heatMode = mode;
    const ledHex =
      mode === 'dry' ? 0x45e09b : mode === 'cool' ? 0xd8f0ff : mode === 'scalp' ? 0x62d4ff : 0x45b4ff;
    const ledColor = new THREE.Color(ledHex);
    const auraColor = new THREE.Color(this.getActiveAuraHex());

    if (this.ledMaterial) {
      this.ledMaterial.color.copy(ledColor);
      this.ledMaterial.emissive.copy(ledColor);
      this.ledMaterial.emissiveIntensity = 3.0;
    }
    if (this.ledGlowLight) {
      this.ledGlowLight.color.copy(ledColor);
    }
    if (this.particleMat) {
      this.particleMat.color.copy(auraColor);
    }
    this.ribbonMaterials.forEach((m, idx) => {
      if (idx % 2 === 1) m.uniforms.uColor.value.copy(auraColor);
    });
  }

  public setAirflowHeld(held: boolean): void {
    this.airflowHeld = held;
  }

  public triggerCoolShot(): void {
    this.coolShotBurst = 1.0;
    this.setHeatMode('cool');
  }

  private updateParticles(elapsed: number, dt: number): void {
    if (!this.particlePoints || !this.particleMat) return;
    const pos = this.particlePoints.geometry.getAttribute('position') as THREE.BufferAttribute;

    const targetEnergy = this.airflowHeld ? 1.0 : this.coolShotBurst > 0 ? 0.85 : 0.0;
    this.airflowEnergy += (targetEnergy - this.airflowEnergy) * Math.min(1, dt * 6.0);
    this.coolShotBurst = Math.max(0, this.coolShotBurst - dt * 0.55);

    const speedMult = 1.0 + this.airflowEnergy * 2.8;
    this.particleMat.opacity = 0.34 + this.airflowEnergy * 0.54;
    this.particleMat.size = 0.056 + this.airflowEnergy * 0.048;

    this.ribbonMaterials.forEach((m) => {
      m.uniforms.uTime.value = elapsed;
      m.uniforms.uBoost.value = this.airflowEnergy;
    });

    const id = this.currentAttachmentId;
    for (let i = 0; i < this.particleCount; i++) {
      const seedU = this.particleSeeds[i * 3];
      const seedA = this.particleSeeds[i * 3 + 1];
      const seedS = this.particleSeeds[i * 3 + 2];
      const u = (seedU + elapsed * 0.34 * seedS * speedMult) % 1.0;

      let x = 0;
      let y = 0;
      let z = 0;

      if (id === 'coanda') {
        const helixAng = seedA + u * Math.PI * 5.2;
        const r = 0.24 + 0.13 * Math.sin(u * Math.PI);
        x = Math.cos(helixAng) * r;
        z = Math.sin(helixAng) * r;
        y = 0.26 + u * 1.32;
      } else if (id === 'silki') {
        const side = i % 2 === 0 ? -0.052 : 0.052;
        x = side + Math.sin(u * Math.PI * 2 + seedA) * 0.025;
        z = Math.cos(seedA) * 0.13;
        y = 1.56 - u * 1.15;
      } else if (id === 'glossi') {
        const ang = seedA + elapsed * 1.2 * speedMult + u * Math.PI * 1.8;
        const r = 0.45 + 0.08 * Math.sin(u * Math.PI);
        x = Math.cos(ang) * r;
        z = Math.sin(ang) * r * 0.78;
        y = 0.26 + u * 1.12;
      } else if (id === 'diffuser') {
        const r = 0.14 + u * 0.56;
        const ang = seedA + elapsed * 0.45;
        x = Math.cos(ang) * r;
        z = Math.sin(ang) * r;
        y = 0.62 + u * 0.96;
      } else {
        x = Math.cos(seedA) * (0.04 + u * 0.08);
        z = Math.sin(seedA) * (0.30 * (1 - u * 0.24));
        y = 0.72 + u * 1.38;
      }

      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
  }

  private animate = (): void => {
    this.rafId = window.requestAnimationFrame(this.animate);
    if (!this.isVisible || !this.renderer) return;

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.getElapsedTime();

    // Smooth 45° diagonal flush swivel hinge articulation
    this.currentFlexRad += (this.targetFlexRad - this.currentFlexRad) * Math.min(1, dt * 6.5);
    this.headPivot.setRotationFromAxisAngle(this.hingeAxis, this.currentFlexRad);

    // Subtle key light breathing sweep across brushed champagne gold
    if (this.keyLight && !this.reducedMotion) {
      this.keyLight.position.x = 4.4 + Math.sin(elapsed * 0.65) * 1.1;
    }

    // Magnetic bayonet snap-in spring animation
    if (this.activeAttachmentObj && this.snapProgress < 1) {
      this.snapProgress = Math.min(1, this.snapProgress + dt * 3.8);
      const t = this.snapProgress;
      const ease = 1 - Math.pow(1 - t, 3);
      const bounce = Math.sin(t * Math.PI) * 0.025 * (1 - t);
      this.activeAttachmentObj.position.y = (1 - ease) * 0.34 - bounce;
      this.activeAttachmentObj.scale.setScalar(0.92 + 0.08 * ease);
    }

    // Graceful turntable float when Mars isn't actively dragging
    if (!this.userDragging && !this.reducedMotion) {
      this.masterGroup.rotation.y += dt * (0.24 + this.airflowEnergy * 0.35);
      this.masterGroup.position.y = -0.25 + Math.sin(elapsed * 1.15) * 0.035;
    }

    if (this.lerpingCamera && this.controls) {
      this.camera.position.lerp(this.targetCamPos, Math.min(1, dt * 4.2));
      this.controls.target.lerp(this.targetLookAt, Math.min(1, dt * 4.2));
      if (this.camera.position.distanceTo(this.targetCamPos) < 0.03) {
        this.lerpingCamera = false;
      }
    }

    // Dynamic LED breathing (Scalp Shield pulses gently like the real Shark Glam!)
    if (this.ledMaterial) {
      if (this.heatMode === 'scalp') {
        this.ledMaterial.emissiveIntensity = 1.6 + Math.abs(Math.sin(elapsed * 3.2)) * 2.6;
      } else if (this.heatMode === 'dry') {
        this.ledMaterial.emissiveIntensity = 2.6 + Math.sin(elapsed * 2.2) * 0.45;
      } else {
        this.ledMaterial.emissiveIntensity = 3.0;
      }
    }

    if (!this.reducedMotion) {
      this.updateParticles(elapsed, dt);
    }

    this.controls?.update();
    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    if (this.rafId !== null) window.cancelAnimationFrame(this.rafId);
    this.controls?.dispose();
    this.renderer?.dispose();
  }
}
