/**
 * Procedural Web Audio engine:
 * - Soft romantic fairytale music-box / gentle piano waltz in 3/4 D major
 * - Leather book open creak + airy paper whoosh
 * - Crisp parchment page turn rustle
 * - Tactile Polaroid + washi-tape stick sound
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private isMuted = false;
  private isMusicPlaying = false;
  private musicTimer: number | null = null;
  private stepIndex = 0;

  // 3/4 romantic waltz pattern in D major (frequencies in Hz)
  // Progression: D - Bm - G - A7 - F#m - Bm - Em7 - A7
  private readonly waltzBars: Array<{ bass: number; chord: [number, number, number]; melody: number[] }> = [
    { bass: 146.83, chord: [293.66, 369.99, 440.0], melody: [587.33, 659.25, 739.99] }, // D
    { bass: 123.47, chord: [246.94, 293.66, 369.99], melody: [587.33, 554.37, 493.88] }, // Bm
    { bass: 196.0, chord: [246.94, 293.66, 392.0], melody: [493.88, 587.33, 659.25] }, // G
    { bass: 110.0, chord: [220.0, 277.18, 329.63], melody: [554.37, 493.88, 440.0] }, // A7
    { bass: 185.0, chord: [277.18, 369.99, 440.0], melody: [739.99, 659.25, 587.33] }, // F#m
    { bass: 123.47, chord: [246.94, 369.99, 493.88], melody: [587.33, 493.88, 440.0] }, // Bm
    { bass: 164.81, chord: [246.94, 329.63, 392.0], melody: [493.88, 554.37, 587.33] }, // Em7
    { bass: 110.0, chord: [220.0, 277.18, 392.0], melody: [659.25, 554.37, 440.0] }, // A7
  ];

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.isMuted ? 0 : 1;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.14;
      this.musicGain.connect(this.masterGain);

      this.reverbNode = this.createSoftReverb(this.ctx);
      if (this.reverbNode) {
        const wetGain = this.ctx.createGain();
        wetGain.gain.value = 0.38;
        this.reverbNode.connect(wetGain);
        wetGain.connect(this.musicGain);
      }

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createSoftReverb(ctx: AudioContext): ConvolverNode {
    const length = Math.floor(ctx.sampleRate * 1.9);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const decay = Math.pow(1 - i / length, 2.4);
        data[i] = (Math.random() * 2 - 1) * decay * 0.45;
      }
    }
    const convolver = ctx.createConvolver();
    convolver.buffer = impulse;
    return convolver;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 1.5);
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    const ctx = this.ensureContext();
    if (ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.isMuted ? 0 : 1, ctx.currentTime, 0.06);
    }
    return this.isMuted;
  }

  public startMusic(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isMusicPlaying) return;
    this.isMusicPlaying = true;
    this.stepIndex = 0;

    const beatMs = 540; // ~111 BPM gentle 3/4 waltz
    const tick = () => {
      if (!this.isMusicPlaying) return;
      this.playWaltzBeat(this.stepIndex);
      this.stepIndex = (this.stepIndex + 1) % (this.waltzBars.length * 3);
      this.musicTimer = window.setTimeout(tick, beatMs);
    };

    this.musicTimer = window.setTimeout(tick, 220);
  }

  public stopMusic(): void {
    this.isMusicPlaying = false;
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private playWaltzBeat(step: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;

    const barIdx = Math.floor(step / 3);
    const beatInBar = step % 3;
    const bar = this.waltzBars[barIdx];
    const now = ctx.currentTime + 0.02;

    if (beatInBar === 0) {
      // Warm soft piano bass
      this.triggerBellNote(bar.bass, now, 1.35, 0.24, 'triangle');
    } else {
      // Gentle arpeggiated accompaniment
      const chordNote = bar.chord[beatInBar];
      this.triggerBellNote(chordNote, now, 0.85, 0.13, 'sine');
    }

    // Music-box melody note
    const melFreq = bar.melody[beatInBar];
    if (melFreq) {
      this.triggerBellNote(melFreq, now, 1.15, 0.18, 'sine');
      // Subtle octave sparkle on beat 1
      if (beatInBar === 0) {
        this.triggerBellNote(melFreq * 2, now + 0.01, 0.75, 0.045, 'sine');
      }
    }
  }

  private triggerBellNote(
    freq: number,
    startTime: number,
    duration: number,
    peakGain: number,
    type: OscillatorType
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + 0.018);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(env);
    env.connect(this.musicGain);
    if (this.reverbNode) {
      env.connect(this.reverbNode);
    }

    osc.start(startTime);
    osc.stop(startTime + duration + 0.05);
  }

  public playBookOpen(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const now = ctx.currentTime;

    // Low warm leather thud & creak
    const thudOsc = ctx.createOscillator();
    const thudEnv = ctx.createGain();
    thudOsc.type = 'triangle';
    thudOsc.frequency.setValueAtTime(95, now);
    thudOsc.frequency.exponentialRampToValueAtTime(42, now + 0.24);
    thudEnv.gain.setValueAtTime(0.001, now);
    thudEnv.gain.linearRampToValueAtTime(0.18, now + 0.02);
    thudEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    thudOsc.connect(thudEnv);
    thudEnv.connect(this.masterGain);
    thudOsc.start(now);
    thudOsc.stop(now + 0.3);

    // Airy paper whoosh
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, now + 0.08);
    filter.frequency.exponentialRampToValueAtTime(1450, now + 0.38);
    filter.frequency.exponentialRampToValueAtTime(600, now + 0.72);
    filter.Q.value = 1.2;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now + 0.08);
    env.gain.linearRampToValueAtTime(0.16, now + 0.26);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.76);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);
    src.start(now + 0.08);
    src.stop(now + 0.8);
  }

  public playPageTurn(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + 0.18);
    filter.frequency.exponentialRampToValueAtTime(700, now + 0.52);
    filter.Q.value = 1.5;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.17, now + 0.09);
    env.gain.linearRampToValueAtTime(0.09, now + 0.28);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.58);
  }

  public playPhotoStick(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const now = ctx.currentTime;

    // Soft tactile tap
    const tapOsc = ctx.createOscillator();
    const tapEnv = ctx.createGain();
    tapOsc.type = 'sine';
    tapOsc.frequency.setValueAtTime(210, now);
    tapOsc.frequency.exponentialRampToValueAtTime(85, now + 0.07);
    tapEnv.gain.setValueAtTime(0.14, now);
    tapEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    tapOsc.connect(tapEnv);
    tapEnv.connect(this.masterGain);
    tapOsc.start(now);
    tapOsc.stop(now + 0.09);

    // Subtle tape press rustle
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1800;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now + 0.05);
    env.gain.linearRampToValueAtTime(0.075, now + 0.08);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);
    src.start(now + 0.05);
    src.stop(now + 0.22);
  }
}
