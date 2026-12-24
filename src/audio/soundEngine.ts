/**
 * Pure Web Audio API winter celesta music-box + tactile product SFX engine.
 * Zero external MP3 dependencies, instant mobile unlock on first user gesture.
 */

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

  // Warm winter celesta melody in F major / D minor pentatonic-maj7 (cosy, calm, never shrill)
  private readonly melodyHz: Array<number | null> = [
    523.25, // C5
    659.25, // E5
    783.99, // G5
    698.46, // F5
    659.25, // E5
    587.33, // D5
    523.25, // C5
    null,
    440.0,  // A4
    523.25, // C5
    659.25, // E5
    587.33, // D5
    523.25, // C5
    440.0,  // A4
    392.0,  // G4
    null,
    440.0,  // A4
    587.33, // D5
    698.46, // F5
    659.25, // E5
    523.25, // C5
    587.33, // D5
    523.25, // C5
    null,
  ];

  // Warm soft bass pad notes cycling underneath every 4 beats
  private readonly bassHz: number[] = [174.61, 146.83, 196.0, 130.81, 174.61, 196.0];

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
    this.masterGain.gain.value = this.muted ? 0 : 0.85;
    this.masterGain.connect(this.ctx.destination);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.24;

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.55;

    this.reverbNode = this.createSoftReverb(this.ctx, 2.4, 2.8);
    const wetGain = this.ctx.createGain();
    wetGain.gain.value = 0.42;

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

  private createSoftReverb(ctx: AudioContext, durationSec: number, decay: number): ConvolverNode {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * durationSec);
    const impulse = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.45;
      }
    }
    const conv = ctx.createConvolver();
    conv.buffer = impulse;
    return conv;
  }

  public startMusicBox(): void {
    this.unlock();
    if (!this.ctx || this.musicPlaying) return;
    this.musicPlaying = true;
    this.noteIndex = 0;

    const tick = () => {
      if (!this.ctx || !this.musicPlaying) return;
      if (this.ctx.state === 'running' && !this.muted) {
        const freq = this.melodyHz[this.noteIndex % this.melodyHz.length];
        if (freq) {
          this.playCelestaNote(freq, 0.16, 1.9, this.musicGain!);
        }
        if (this.noteIndex % 4 === 0) {
          const bFreq = this.bassHz[Math.floor(this.noteIndex / 4) % this.bassHz.length];
          this.playWarmPad(bFreq, 0.08, 2.8, this.musicGain!);
        }
        this.noteIndex++;
      }
      this.musicTimer = window.setTimeout(tick, 680);
    };

    // Slight gentle pause after unwrap shimmer before celesta begins
    this.musicTimer = window.setTimeout(tick, 900);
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
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.85, now, 0.06);
    }
    return this.muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private playCelestaNote(freq: number, volume: number, duration: number, target: AudioNode): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    // Subtle bell overtone (2x harmonic, soft)
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, now);
    const overGain = this.ctx.createGain();
    overGain.gain.setValueAtTime(0.14, now);
    overGain.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.45);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc1.connect(gain);
    osc2.connect(overGain);
    overGain.connect(gain);
    gain.connect(target);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.05);
    osc2.stop(now + duration + 0.05);
  }

  private playWarmPad(freq: number, volume: number, duration: number, target: AudioNode): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(target);
    osc.start(now);
    osc.stop(now + duration + 0.08);
  }

  /** Silk-ribbon pull + warm rising champagne-bell chord */
  public playUnwrapChord(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;

    // Satin ribbon shimmer whoosh
    this.playFilteredWhoosh(0.85, 700, 2600, 0.14);

    // Rising Fmaj9 winter chime arpeggio
    const chord = [349.23, 440.0, 523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, i) => {
      window.setTimeout(() => {
        if (!this.ctx || !this.sfxGain || this.muted) return;
        this.playCelestaNote(freq, 0.22 - i * 0.015, 2.2, this.sfxGain);
      }, i * 85);
    });
  }

  /** Tactile magnetic snap click when swapping attachments */
  public playMagneticSnap(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Crisp mechanical detent click
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.055);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);

    // Subtle metallic chime accent
    this.playCelestaNote(987.77, 0.09, 0.45, this.sfxGain);
  }

  /** Smooth articulated hinge detent when toggling 90° dryer flex */
  public playHingeFlex(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(410, now + 0.12);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  /** Soft aerodynamic Coanda / airflow stream pulse */
  public playAirflowPulse(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    this.playFilteredWhoosh(1.25, 420, 1850, 0.18);
  }

  /** Delicate snow-sparkle chime */
  public playSparkleChime(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const notes = [880, 1046.5, 1318.5, 1567.98];
    notes.forEach((n, i) => {
      window.setTimeout(() => {
        if (!this.ctx || !this.sfxGain || this.muted) return;
        this.playCelestaNote(n, 0.14, 1.4, this.sfxGain);
      }, i * 65);
    });
  }

  private playFilteredWhoosh(duration: number, startHz: number, peakHz: number, peakGain: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const sampleLen = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, sampleLen, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Soft pink-ish noise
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
    filter.Q.value = 1.6;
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
