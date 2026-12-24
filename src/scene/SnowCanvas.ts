/**
 * Subtle frosted-silver & champagne-gold winter bokeh snow overlay.
 * Respects prefers-reduced-motion and pauses cleanly when tab is hidden.
 */

interface Flake {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  swayAmp: number;
  swaySpeed: number;
  phase: number;
  alpha: number;
  gold: boolean;
  burst: boolean;
}

export class SnowCanvas {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private flakes: Flake[] = [];
  private rafId: number | null = null;
  private width = 0;
  private height = 0;
  private reducedMotion = false;
  private running = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.resize();
    this.seedFlakes(42);

    window.addEventListener('resize', () => this.resize(), { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.pause();
      } else if (this.running) {
        this.loop();
      }
    });
  }

  private resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    if (this.ctx) {
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  private seedFlakes(count: number): void {
    this.flakes = [];
    for (let i = 0; i < count; i++) {
      this.flakes.push(this.createFlake(false));
    }
  }

  private createFlake(isBurst: boolean, originX?: number, originY?: number): Flake {
    return {
      x: originX !== undefined ? originX + (Math.random() - 0.5) * 140 : Math.random() * this.width,
      y: originY !== undefined ? originY + (Math.random() - 0.5) * 60 : Math.random() * this.height,
      r: isBurst ? 1.8 + Math.random() * 3.4 : 1.1 + Math.random() * 2.5,
      vy: isBurst ? 0.55 + Math.random() * 1.1 : 0.22 + Math.random() * 0.45,
      vx: isBurst ? (Math.random() - 0.5) * 1.1 : (Math.random() - 0.5) * 0.16,
      swayAmp: 0.25 + Math.random() * 0.55,
      swaySpeed: 0.008 + Math.random() * 0.012,
      phase: Math.random() * Math.PI * 2,
      alpha: isBurst ? 0.62 + Math.random() * 0.34 : 0.20 + Math.random() * 0.36,
      gold: Math.random() > 0.58,
      burst: isBurst,
    };
  }

  public triggerBurst(originX?: number, originY?: number): void {
    if (this.reducedMotion) return;
    const cx = originX ?? this.width * 0.5;
    const cy = originY ?? this.height * 0.42;
    for (let i = 0; i < 34; i++) {
      this.flakes.push(this.createFlake(true, cx, cy));
    }
    if (this.flakes.length > 130) {
      this.flakes.splice(42, this.flakes.length - 130);
    }
  }

  public start(): void {
    if (this.reducedMotion) {
      this.drawFrame(0);
      return;
    }
    this.running = true;
    this.loop();
  }

  public pause(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private loop = (): void => {
    this.drawFrame(performance.now() * 0.001);
    this.rafId = window.requestAnimationFrame(this.loop);
  };

  private drawFrame(t: number): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    for (let i = this.flakes.length - 1; i >= 0; i--) {
      const f = this.flakes[i];
      if (!this.reducedMotion) {
        f.phase += f.swaySpeed;
        f.y += f.vy;
        f.x += f.vx + Math.sin(f.phase) * f.swayAmp;
        if (f.burst) {
          f.alpha *= 0.992;
        }
      }

      if (f.burst && (f.alpha < 0.02 || f.y > this.height + 20)) {
        this.flakes.splice(i, 1);
        continue;
      }

      if (f.y > this.height + 10) {
        f.y = -10;
        f.x = Math.random() * this.width;
      }
      if (f.x < -12) f.x = this.width + 12;
      if (f.x > this.width + 12) f.x = -12;

      const twinkle = 0.72 + 0.28 * Math.sin(t * 2.1 + f.phase * 3);
      const a = f.alpha * twinkle;

      const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 2.6);
      if (f.gold) {
        grad.addColorStop(0, `rgba(222, 184, 118, ${a})`);
        grad.addColorStop(0.55, `rgba(235, 206, 152, ${a * 0.42})`);
        grad.addColorStop(1, 'rgba(235, 206, 152, 0)');
      } else {
        grad.addColorStop(0, `rgba(255, 255, 255, ${a})`);
        grad.addColorStop(0.55, `rgba(218, 226, 238, ${a * 0.45})`);
        grad.addColorStop(1, 'rgba(218, 226, 238, 0)');
      }

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r * 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
