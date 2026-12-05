// All sounds are synthesized with the Web Audio API, so there are no audio files.

type AudioCtor = typeof AudioContext;

export class PunchAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private muted = false;

  /** Must be called from a user gesture (click/tap) so browsers allow playback. */
  unlock(): void {
    if (!this.ctx) {
      const Ctor: AudioCtor | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.8;
      master.connect(ctx.destination);

      // Half a second of white noise, reused for every punch and whoosh.
      const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

      this.ctx = ctx;
      this.master = master;
      this.noise = buffer;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.8, this.ctx.currentTime, 0.01);
    }
  }

  /** Noise burst (the slap) plus a pitch-dropping sine (the thump). */
  punch(multiplier = 1, golden = false): void {
    const { ctx, master, noise } = this;
    if (!ctx || !master || !noise || this.muted) return;
    const t = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = noise;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(4000, t);
    lp.frequency.exponentialRampToValueAtTime(350, t + 0.12);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.9, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    src.connect(lp).connect(ng).connect(master);
    src.start(t, Math.random() * 0.3, 0.15);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140 + multiplier * 14, t);
    osc.frequency.exponentialRampToValueAtTime(40, t + 0.2);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(1, t + 0.006);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    osc.connect(og).connect(master);
    osc.start(t);
    osc.stop(t + 0.28);

    if (golden) {
      [1318.5, 1760].forEach((freq, i) => this.tone(freq, t + 0.05 + i * 0.07, 0.35, 0.25, 'triangle'));
    }
  }

  /** Soft whoosh for a missed swing. */
  whiff(): void {
    const { ctx, master, noise } = this;
    if (!ctx || !master || !noise || this.muted) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(600, t);
    bp.frequency.exponentialRampToValueAtTime(2400, t + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    src.connect(bp).connect(g).connect(master);
    src.start(t, Math.random() * 0.3, 0.18);
  }

  /** Boxing-ring bell: ding-ding. */
  bell(): void {
    const { ctx } = this;
    if (!ctx || this.muted) return;
    const t = ctx.currentTime;
    for (const offset of [0, 0.28]) {
      this.tone(880, t + offset, 0.9, 0.35, 'triangle');
      this.tone(2210, t + offset, 0.5, 0.12, 'sine');
    }
  }

  private tone(freq: number, start: number, duration: number, volume: number, type: OscillatorType): void {
    const { ctx, master } = this;
    if (!ctx || !master) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(volume, start + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(g).connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }
}

/** One shared instance for the whole app. */
export const audio = new PunchAudio();
