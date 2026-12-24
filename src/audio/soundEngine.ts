/**
 * Web Audio API V2 Studio Soundscape & Tactile Hardware Synth:
 *  - Lush polyphonic Winter Celesta + Harp + Warm Felt Pad (evolves subtly between Rose & Plum moods)
 *  - Tactile hardware foley: Wax seal break + rising Fmaj9 harp glissando, dual-stage magnetic
 *    bayonet snap, 45° swivel hinge detent, continuous press-and-hold Airflow turbine synth,
 *    Cool Shot crystalline frost mist chime, and subtle chapter transition whisper.
 *  - Zero external audio files; instant mobile Safari/Chrome unlock on first touch.
 */

export type SoundMood = 'rose' | 'plum';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;

  private musicTimer: number | null = null;
  private noteIndex = 0;
  private muted = false;
  private unlocked = false;
  private musicPlaying = false;
  private mood: SoundMood = 'rose';

  // Active continuous turbine nodes for Hold-to-Feel Airflow
  private airflowSource: AudioBufferSourceNode | null = null;
  private airflowGain: GainNode | null = null;
  private airflowFilter: BiquadFilterNode | null = null;
  private airflowHum: OscillatorNode | null = null;
  private airflowHumGain: GainNode | null = null;

  // Bright winter-morning Fmaj9 celesta motif
  private readonly roseMelody: Array<number | null> = [
    523.25, 659.25, 783.99, 698.46, 659.25, 587.33, 523.25, null,
    440.0, 523.25, 659.25, 880.0, 783.99, 659.25, 587.33, null,
    440.0, 587.33, 698.46, 659.25, 523.25, 587.33, 523.25, null,
  ];
  private readonly roseBass = [174.61, 146.83, 196.0, 130.81, 174.61, 196.0];

  // Candlelit Velvet-Plum nocturnal Dmin9 / Bbmaj7 motif (deeper, velvety)
  private readonly plumMelody: Array<number | null> = [
    440.0, 523.25, 659.25, 587.33, 523.25, 440.0, 392.0, null,
    349.23, 440.0, 587.33, 659.25, 587.33, 523.25, 440.0, null,
    392.0, 440.0, 523.25, 587.33, 523.25, 440.0, 349.23, null,
  ];
  private readonly plumBass = [146.83, 116.54, 130.81, 146.83, 116.54, 164.81];

  public vibrate(pattern: number | number[]): void {
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore on unsupported browsers (iOS Safari)
    }
  }

  public unlock(): void {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.88;
    this.masterGain.connect(this.ctx.destination);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.22;

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.56;

    this.reverbNode = this.createConcertReverb(this.ctx, 2.8, 2.6);
    const wetGain = this.ctx.createGain();
    wetGain.gain.value = 0.46;

    this.musicGain.connect(this.masterGain);
    this.musicGain.connect(this.reverbNode);
    this.sfxGain.connect(this.masterGain);
    this.sfxGain.connect(this.reverbNode);
    this.reverbNode.connect(wetGain);
    wetGain.connect(this.masterGain);

    this.unlocked = true;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private createConcertReverb(ctx: AudioContext, durationSec: number, decay: number): ConvolverNode {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * durationSec);
    const impulse = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.42;
      }
    }
    const conv = ctx.createConvolver();
    conv.buffer = impulse;
    return conv;
  }

  public setMood(nextMood: SoundMood): void {
    this.mood = nextMood;
  }

  public startMusicBox(): void {
    this.unlock();
    if (!this.ctx || this.musicPlaying) return;
    this.musicPlaying = true;
    this.noteIndex = 0;

    const tick = () => {
      if (!this.ctx || !this.musicPlaying) return;
      if (this.ctx.state === 'running' && !this.muted) {
        const melody = this.mood === 'plum' ? this.plumMelody : this.roseMelody;
        const bass = this.mood === 'plum' ? this.plumBass : this.roseBass;
        const freq = melody[this.noteIndex % melody.length];
        if (freq) {
          const pan = Math.sin(this.noteIndex * 0.7) * 0.35;
          this.playCelestaNote(freq, 0.145, 2.2, this.musicGain!, pan);
        }
        if (this.noteIndex % 4 === 0) {
          const bFreq = bass[Math.floor(this.noteIndex / 4) % bass.length];
          this.playWarmFeltPad(bFreq, 0.085, 3.2, this.musicGain!);
        }
        this.noteIndex++;
      }
      this.musicTimer = window.setTimeout(tick, 720);
    };

    this.musicTimer = window.setTimeout(tick, 1050);
  }

  public stopMusicBox(): void {
    this.musicPlaying = false;
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.muted) {
      this.stopAirflow();
    }
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.88, now, 0.06);
    }
    return this.muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private playCelestaNote(
    freq: number,
    volume: number,
    duration: number,
    target: AudioNode,
    pan = 0,
  ): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const osc3 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, now);
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.11, now);
    g2.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.42);

    // Subtle crystalline 3x chime partial
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 3, now);
    const g3 = this.ctx.createGain();
    g3.gain.setValueAtTime(0.035, now);
    g3.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.25);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc1.connect(gain);
    osc2.connect(g2);
    g2.connect(gain);
    osc3.connect(g3);
    g3.connect(gain);

    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime(pan, now);
      gain.connect(panner);
      panner.connect(target);
    } else {
      gain.connect(target);
    }

    osc1.start(now);
    osc2.start(now);
    osc3.start(now);
    osc1.stop(now + duration + 0.06);
    osc2.stop(now + duration + 0.06);
    osc3.stop(now + duration + 0.06);
  }

  private playWarmFeltPad(freq: number, volume: number, duration: number, target: AudioNode): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 1.5, now); // soft fifth shimmer

    const g5 = this.ctx.createGain();
    g5.gain.value = 0.22;

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(380, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.42);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc1.connect(filter);
    osc2.connect(g5);
    g5.connect(filter);
    filter.connect(gain);
    gain.connect(target);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.08);
    osc2.stop(now + duration + 0.08);
  }

  /** Wax seal crack + satin silk sweep + rising winter harp Fmaj9 glissando */
  public playUnwrapChord(): void {
    this.unlock();
    this.vibrate([18, 40, 28]);
    if (!this.ctx || !this.sfxGain || this.muted) return;

    // Tactile wax seal break click
    const now = this.ctx.currentTime;
    const pop = this.ctx.createOscillator();
    const popG = this.ctx.createGain();
    pop.type = 'triangle';
    pop.frequency.setValueAtTime(320, now);
    pop.frequency.exponentialRampToValueAtTime(92, now + 0.045);
    popG.gain.setValueAtTime(0.24, now);
    popG.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    pop.connect(popG);
    popG.connect(this.sfxGain);
    pop.start(now);
    pop.stop(now + 0.06);

    // Silky ribbon glide
    this.playFilteredWhoosh(1.05, 580, 2900, 0.15);

    // Sweeping harp glissando (Fmaj9)
    const harp = [261.63, 329.63, 349.23, 440.0, 523.25, 587.33, 659.25, 783.99, 1046.5];
    harp.forEach((freq, i) => {
      window.setTimeout(() => {
        if (!this.ctx || !this.sfxGain || this.muted) return;
        const pan = -0.45 + (i / (harp.length - 1)) * 0.9;
        this.playCelestaNote(freq, 0.20 - i * 0.01, 2.5, this.sfxGain, pan);
      }, 60 + i * 62);
    });
  }

  /** Authentic dual-stage magnetic bayonet lock click + subtle warm gold chime */
  public playMagneticSnap(): void {
    this.unlock();
    this.vibrate(14);
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Stage 1: magnetic seating thud
    const o1 = this.ctx.createOscillator();
    const g1 = this.ctx.createGain();
    o1.type = 'sine';
    o1.frequency.setValueAtTime(220, now);
    o1.frequency.exponentialRampToValueAtTime(88, now + 0.04);
    g1.gain.setValueAtTime(0.24, now);
    g1.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    o1.connect(g1);
    g1.connect(this.sfxGain);
    o1.start(now);
    o1.stop(now + 0.055);

    // Stage 2: precision twist-lock latch click (+32ms)
    const o2 = this.ctx.createOscillator();
    const g2 = this.ctx.createGain();
    o2.type = 'triangle';
    o2.frequency.setValueAtTime(760, now + 0.032);
    o2.frequency.exponentialRampToValueAtTime(240, now + 0.075);
    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.setValueAtTime(0.22, now + 0.032);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    o2.connect(g2);
    g2.connect(this.sfxGain);
    o2.start(now + 0.03);
    o2.stop(now + 0.09);

    this.playCelestaNote(1046.5, 0.075, 0.55, this.sfxGain, 0.15);
  }

  /** Smooth 45° swivel collar mechanical detent */
  public playHingeFlex(): void {
    this.unlock();
    this.vibrate([10, 24, 12]);
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.16);
    g.gain.setValueAtTime(0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.22);
    this.playFilteredWhoosh(0.28, 320, 950, 0.07);
  }

  /** Continuous press-and-hold gentle Shark aerodynamic turbine breeze */
  public startAirflow(): void {
    this.unlock();
    this.vibrate(10);
    if (!this.ctx || !this.sfxGain || this.muted || this.airflowSource) return;

    const now = this.ctx.currentTime;
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.996 * b0 + w * 0.03;
      b1 = 0.984 * b1 + w * 0.035;
      b2 = 0.945 * b2 + w * 0.05;
      data[i] = (b0 + b1 + b2 + w * 0.06) * 1.3;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(1650, now + 0.45);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.28);

    // Whisper-soft high-speed brushless motor harmonic purr
    const hum = this.ctx.createOscillator();
    hum.type = 'sine';
    hum.frequency.setValueAtTime(290, now);
    hum.frequency.exponentialRampToValueAtTime(540, now + 0.45);
    const hg = this.ctx.createGain();
    hg.gain.setValueAtTime(0.0001, now);
    hg.gain.linearRampToValueAtTime(0.028, now + 0.25);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);

    hum.connect(hg);
    hg.connect(this.sfxGain);

    src.start(now);
    hum.start(now);

    this.airflowSource = src;
    this.airflowFilter = filter;
    this.airflowGain = g;
    this.airflowHum = hum;
    this.airflowHumGain = hg;
  }

  public stopAirflow(): void {
    if (!this.ctx || !this.airflowSource) return;
    const now = this.ctx.currentTime;
    try {
      this.airflowFilter?.frequency.setTargetAtTime(420, now, 0.12);
      this.airflowGain?.gain.setTargetAtTime(0.0001, now, 0.12);
      this.airflowHum?.frequency.setTargetAtTime(240, now, 0.12);
      this.airflowHumGain?.gain.setTargetAtTime(0.0001, now, 0.1);
      const src = this.airflowSource;
      const hum = this.airflowHum;
      window.setTimeout(() => {
        try { src.stop(); } catch { /* noop */ }
        try { hum?.stop(); } catch { /* noop */ }
      }, 360);
    } catch {
      // Ignore already stopped
    }
    this.airflowSource = null;
    this.airflowGain = null;
    this.airflowFilter = null;
    this.airflowHum = null;
    this.airflowHumGain = null;
  }

  /** Crystalline icy frost shimmer for Cool Shot burst */
  public playCoolShot(): void {
    this.unlock();
    this.vibrate(12);
    if (!this.ctx || !this.sfxGain || this.muted) return;
    this.playFilteredWhoosh(0.95, 1400, 3800, 0.13);
    const frost = [1174.66, 1318.51, 1567.98, 2093.0];
    frost.forEach((f, i) => {
      window.setTimeout(() => {
        if (!this.ctx || !this.sfxGain || this.muted) return;
        this.playCelestaNote(f, 0.11, 1.5, this.sfxGain, (i - 1.5) * 0.25);
      }, i * 50);
    });
  }

  /** Delicate sparkle chord for snow flurry & ritual steps */
  public playSparkleChime(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const notes = [880, 1046.5, 1318.5, 1567.98];
    notes.forEach((n, i) => {
      window.setTimeout(() => {
        if (!this.ctx || !this.sfxGain || this.muted) return;
        this.playCelestaNote(n, 0.12, 1.5, this.sfxGain, (i - 1.5) * 0.22);
      }, i * 58);
    });
  }

  /** Barely-there harmonic whisper when scrolling into a new tool chapter */
  public playChapterWhisper(index: number): void {
    if (!this.ctx || !this.sfxGain || this.muted || !this.unlocked) return;
    const notes = [523.25, 587.33, 659.25, 698.46, 783.99];
    const freq = notes[index % notes.length];
    this.playCelestaNote(freq, 0.055, 1.4, this.sfxGain, (index % 2 === 0 ? -0.25 : 0.25));
  }

  private playFilteredWhoosh(duration: number, startHz: number, peakHz: number, peakGain: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const sampleLen = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, sampleLen, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < sampleLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.08) * 1.4;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.5;
    filter.frequency.setValueAtTime(startHz, now);
    filter.frequency.exponentialRampToValueAtTime(peakHz, now + duration * 0.42);
    filter.frequency.exponentialRampToValueAtTime(startHz * 0.85, now + duration);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peakGain, now + duration * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + duration + 0.05);
  }
}
