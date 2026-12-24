import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ATTACHMENTS, type AttachmentId } from '../content/giftData';

export type HeatMode = 'wet' | 'dry';

export class SharkStage {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls | null = null;

  private masterGroup = new THREE.Group();
  private headPivot = new THREE.Group();
  private attachmentAnchor = new THREE.Group();

  private loadedAttachments = new Map<AttachmentId, THREE.Group>();
  private currentAttachmentId: AttachmentId = 'silki';
  private activeAttachmentObj: THREE.Group | null = null;

  private ledMaterial: THREE.MeshStandardMaterial | null = null;
  private ledGlowLight: THREE.PointLight | null = null;

  // Exact 45° diagonal swivel axis matching the real Shark Glam chrome seam!
  // Rotating 0 -> PI around (sqrt(1/2), sqrt(1/2), 0) transforms vertical wand (+Y) -> 90° dryer (+X) with ZERO gap!
  private readonly hingeAxis = new THREE.Vector3(Math.SQRT1_2, Math.SQRT1_2, 0).normalize();
  private targetFlexRad = 0;
  private currentFlexRad = 0;
  private snapProgress = 1;
  private heatMode: HeatMode = 'wet';
  private airflowBoost = 0;
  private userDragging = false;
  private targetCamPos = new THREE.Vector3(2.3, 1.05, 6.2);
  private targetLookAt = new THREE.Vector3(0, 0.35, 0);
  private lerpingCamera = false;

  // Dynamic 3D airflow particles parented to headPivot so they follow 90° flex!
  private particlePoints: THREE.Points | null = null;
  private particleCount = 180;
  private particleSeeds: Float32Array = new Float32Array(0);
  private particleMat: THREE.PointsMaterial | null = null;

  private rafId: number | null = null;
  private clock = new THREE.Clock();
  private isVisible = true;
  private reducedMotion = false;

  constructor(container: HTMLElement) {
    this.container = container;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 360);
    this.camera = new THREE.PerspectiveCamera(width / height < 0.95 ? 42 : 36, width / height, 0.1, 40);
    this.camera.position.set(2.4, 1.0, 7.2);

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
      renderer.toneMappingExposure = 0.96;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.container.appendChild(renderer.domElement);
      this.renderer = renderer;

      // Custom silky 360° procedural studio equirectangular HDRI (zero black seams on gold/chrome!)
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromEquirectangular(this.createSilkyEquirectEnv()).texture;
      this.scene.environment = envTex;
      pmrem.dispose();
      return true;
    } catch {
      return false;
    }
  }

  private renderFallback(): void {
    const base = import.meta.env.BASE_URL;
    const img = document.createElement('img');
    img.src = `${base}media/hero_poster.webp`;
    img.alt = 'Shark Glam 5-in-1 White and Champagne Gold';
    img.className = 'stage-fallback-img';
    this.container.appendChild(img);
  }

  private createSilkyEquirectEnv(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d')!;

    // Continuous smooth vertical studio lighting gradient (warm rose-ivory sky -> champagne horizon -> velvet-bronze floor)
    const bg = ctx.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0.0, '#fff7f2');
    bg.addColorStop(0.32, '#f3e1e6');
    bg.addColorStop(0.54, '#c7a48a');
    bg.addColorStop(0.74, '#7d5b68');
    bg.addColorStop(1.0, '#462e3a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 256);

    // Feathered longitudinal commercial softbox strips (gives silky champagne specular streaks!)
    const drawSoftbox = (cx: number, cy: number, rx: number, ry: number, inner: string, outer: string) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(rx, ry);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, inner);
      g.addColorStop(0.55, outer);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    drawSoftbox(110, 110, 52, 92, 'rgba(255,252,244,0.95)', 'rgba(255,240,214,0.45)');
    drawSoftbox(255, 95, 78, 84, 'rgba(255,250,248,0.88)', 'rgba(248,225,233,0.35)');
    drawSoftbox(395, 115, 55, 90, 'rgba(244,248,255,0.92)', 'rgba(232,220,234,0.40)');
    // Subtle deeper plum contrast bands between strips so brushed gold has luxury tonal rolloff
    drawSoftbox(182, 130, 28, 95, 'rgba(78,52,64,0.45)', 'rgba(78,52,64,0.12)');
    drawSoftbox(330, 130, 28, 95, 'rgba(78,52,64,0.42)', 'rgba(78,52,64,0.10)');

    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xfff6f8, 0x563c48, 0.85);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffe9c8, 1.65);
    key.position.set(4.5, 5.0, 5.5);
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0xeef4ff, 1.05);
    fill.position.set(-4.8, 2.8, 4.0);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0xffd6e4, 1.35);
    rim.position.set(0.4, 3.5, -4.8);
    this.scene.add(rim);

    // Subtle LED reflection light right on the front control strip
    this.ledGlowLight = new THREE.PointLight(0x4eb4ff, 0.55, 1.5);
    this.ledGlowLight.position.set(0, -0.35, 0.36);
    this.masterGroup.add(this.ledGlowLight);
  }

  private setupHierarchy(): void {
    // Center wand comfortably in frame
    this.masterGroup.position.set(0, -0.25, 0);
    this.scene.add(this.masterGroup);

    // Hinge pivot sits at exact Blender Z=0.44 (Three.js Y=0.44)
    this.headPivot.position.set(0, 0.44, 0);
    this.masterGroup.add(this.headPivot);

    // Attachment bayonet mount sits at head local Y=0.85
    this.attachmentAnchor.position.set(0, 0.85, 0);
    this.headPivot.add(this.attachmentAnchor);
  }

  private setupParticles(): void {
    const positions = new Float32Array(this.particleCount * 3);
    this.particleSeeds = new Float32Array(this.particleCount * 3);
    for (let i = 0; i < this.particleCount; i++) {
      this.particleSeeds[i * 3] = Math.random(); // phase u [0..1]
      this.particleSeeds[i * 3 + 1] = Math.random() * Math.PI * 2; // angle
      this.particleSeeds[i * 3 + 2] = 0.65 + Math.random() * 0.7; // speed factor
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const tex = this.createSoftParticleTexture();
    this.particleMat = new THREE.PointsMaterial({
      size: 0.075,
      map: tex,
      transparent: true,
      opacity: 0.58,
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
    g.addColorStop(0.45, 'rgba(255,245,235,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  private setupControls(): void {
    if (!this.renderer) return;
    const controls = new OrbitControls(this.camera, this.renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.enableZoom = false; // Keep vertical scroll smooth on mobile!
    controls.minPolarAngle = Math.PI * 0.16;
    controls.maxPolarAngle = Math.PI * 0.84;
    controls.target.set(0, 0.35, 0);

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
      const w = Math.max(this.container.clientWidth, 300);
      const h = Math.max(this.container.clientHeight, 340);
      this.camera.aspect = w / h;
      this.camera.fov = w / h < 0.95 ? 42 : 36;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    });
    ro.observe(this.container);

    const io = new IntersectionObserver(
      (entries) => {
        this.isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 },
    );
    io.observe(this.container);
  }

  private async loadAllModels(): Promise<void> {
    const loader = new GLTFLoader();
    const base = import.meta.env.BASE_URL;
    const loadOne = (file: string) =>
      new Promise<THREE.Group>((resolve, reject) => {
        loader.load(
          `${base}models/${file}`,
          (gltf) => {
            gltf.scene.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh) {
                const mesh = obj as THREE.Mesh;
                const mat = mesh.material as THREE.MeshStandardMaterial;
                if (mat && mat.name === 'LedModeStrip') {
                  this.ledMaterial = mat;
                }
                if (mat && mat.name === 'BrushedChampagneGold') {
                  mat.color.setHex(0xc89f5c);
                  mat.metalness = 0.78;
                  mat.roughness = 0.34;
                  mat.envMapIntensity = 0.92;
                }
                if (mat && mat.name === 'CeramicGoldPlate') {
                  mat.color.setHex(0xd4ad6a);
                  mat.metalness = 0.72;
                  mat.roughness = 0.22;
                  mat.envMapIntensity = 1.0;
                }
                if (mat && mat.name === 'FrostedSilverChrome') {
                  mat.metalness = 0.88;
                  mat.roughness = 0.18;
                  mat.envMapIntensity = 1.0;
                }
                if (mat && mat.name === 'PearlPorcelainWhite') {
                  mat.color.setHex(0xf2edea);
                  mat.metalness = 0.06;
                  mat.roughness = 0.28;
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
      next.position.set(0, 0.32, 0);
      next.scale.setScalar(0.92);
      this.attachmentAnchor.add(next);
      this.activeAttachmentObj = next;
      this.snapProgress = 0;
    }

    const spec = ATTACHMENTS.find((a) => a.id === id);
    if (spec && animateCamera) {
      this.targetCamPos.set(...spec.cameraPos);
      this.targetLookAt.set(...spec.cameraTarget);
      this.lerpingCamera = true;
    }
  }

  public setFlexed(flexed: boolean): void {
    // Swivel 180° around the exact 45° diagonal chrome seam -> sleek flush 90° hair dryer!
    this.targetFlexRad = flexed ? Math.PI : 0;
  }

  public isFlexed(): boolean {
    return Math.abs(this.targetFlexRad) > 0.1;
  }

  public setHeatMode(mode: HeatMode): void {
    this.heatMode = mode;
    const isWet = mode === 'wet';
    const ledColor = isWet ? new THREE.Color(0x45b4ff) : new THREE.Color(0x45e09b);
    const particleColor = isWet ? new THREE.Color(0x9bd7ff) : new THREE.Color(0xffdfa8);

    if (this.ledMaterial) {
      this.ledMaterial.color.copy(ledColor);
      this.ledMaterial.emissive.copy(ledColor);
      this.ledMaterial.emissiveIntensity = 2.8;
    }
    if (this.ledGlowLight) {
      this.ledGlowLight.color.copy(ledColor);
    }
    if (this.particleMat) {
      this.particleMat.color.copy(particleColor);
    }
  }

  public triggerAirflowPulse(): void {
    this.airflowBoost = 1.0;
  }

  private updateParticles(elapsed: number, dt: number): void {
    if (!this.particlePoints || !this.particleMat) return;
    const pos = this.particlePoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const speedMult = 1.0 + this.airflowBoost * 2.4;
    this.airflowBoost = Math.max(0, this.airflowBoost - dt * 0.65);

    this.particleMat.opacity = 0.48 + this.airflowBoost * 0.44;
    this.particleMat.size = 0.068 + this.airflowBoost * 0.042;

    const id = this.currentAttachmentId;
    for (let i = 0; i < this.particleCount; i++) {
      const seedU = this.particleSeeds[i * 3];
      const seedA = this.particleSeeds[i * 3 + 1];
      const seedS = this.particleSeeds[i * 3 + 2];
      const u = (seedU + elapsed * 0.32 * seedS * speedMult) % 1.0;

      let x = 0;
      let y = 0;
      let z = 0;

      if (id === 'coanda') {
        // Double-helix Coanda auto-wrap vortex spiraling cleanly around barrel!
        const helixAng = seedA + u * Math.PI * 5.2;
        const r = 0.24 + 0.14 * Math.sin(u * Math.PI);
        x = Math.cos(helixAng) * r;
        z = Math.sin(helixAng) * r;
        y = 0.28 + u * 1.32;
      } else if (id === 'silki') {
        // Laminar twin silk streams flowing smoothly between ceramic plates
        const side = i % 2 === 0 ? -0.055 : 0.055;
        x = side + Math.sin(u * Math.PI * 2 + seedA) * 0.03;
        z = (Math.cos(seedA) * 0.14);
        y = 1.55 - u * 1.15;
      } else if (id === 'glossi') {
        // Gloss-lock golden orbital shimmer around the teardrop brush
        const ang = seedA + elapsed * 1.2 * speedMult + u * Math.PI * 1.8;
        const r = 0.44 + 0.08 * Math.sin(u * Math.PI);
        x = Math.cos(ang) * r;
        z = Math.sin(ang) * r * 0.78;
        y = 0.26 + u * 1.12;
      } else if (id === 'diffuser') {
        // Soft buoyant rings blooming upward out of the 7-petal diffuser bowl
        const r = 0.14 + u * 0.56;
        const ang = seedA + elapsed * 0.4;
        x = Math.cos(ang) * r;
        z = Math.sin(ang) * r;
        y = 0.62 + u * 0.95;
      } else {
        // Focused high-velocity concentrator ribbon jet
        x = Math.cos(seedA) * (0.04 + u * 0.08);
        z = Math.sin(seedA) * (0.30 * (1 - u * 0.25));
        y = 0.72 + u * 1.35;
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

    // Smooth 45° diagonal swivel hinge articulation (100% flush at every degree!)
    this.currentFlexRad += (this.targetFlexRad - this.currentFlexRad) * Math.min(1, dt * 6.5);
    this.headPivot.setRotationFromAxisAngle(this.hingeAxis, this.currentFlexRad);

    // Magnetic attachment snap-in spring animation
    if (this.activeAttachmentObj && this.snapProgress < 1) {
      this.snapProgress = Math.min(1, this.snapProgress + dt * 3.8);
      const t = this.snapProgress;
      // Smooth ease-out with subtle magnetic click overshoot
      const ease = 1 - Math.pow(1 - t, 3);
      const bounce = Math.sin(t * Math.PI) * 0.025 * (1 - t);
      this.activeAttachmentObj.position.y = (1 - ease) * 0.30 - bounce;
      this.activeAttachmentObj.scale.setScalar(0.92 + 0.08 * ease);
    }

    // Gentle idle turntable presentation when Mars isn't actively dragging
    if (!this.userDragging && !this.reducedMotion) {
      this.masterGroup.rotation.y += dt * 0.24;
      this.masterGroup.position.y = -0.25 + Math.sin(elapsed * 1.15) * 0.035;
    }

    // Smooth camera framing lerp on preset changes
    if (this.lerpingCamera && this.controls) {
      this.camera.position.lerp(this.targetCamPos, Math.min(1, dt * 4.2));
      this.controls.target.lerp(this.targetLookAt, Math.min(1, dt * 4.2));
      if (this.camera.position.distanceTo(this.targetCamPos) < 0.03) {
        this.lerpingCamera = false;
      }
    }

    if (this.ledMaterial) {
      const pulse = this.heatMode === 'dry' ? 2.6 + Math.sin(elapsed * 2.4) * 0.45 : 2.8;
      this.ledMaterial.emissiveIntensity = pulse;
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
