import type { GolfClub } from './clubs';
import type { SurfaceType } from './courseManifest';

class GolfAudioManager {
  private ctx: AudioContext | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private loadingPromise: Promise<void> | null = null;
  private ambientStarted = false;
  private ambientMasterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private birdTimer: number | null = null;
  private _muted = false;

  public get muted(): boolean {
    return this._muted;
  }

  public set muted(val: boolean) {
    this._muted = val;
    if (this.ambientMasterGain && this.ctx) {
      this.ambientMasterGain.gain.setTargetAtTime(val ? 0.0 : 0.9, this.ctx.currentTime, 0.12);
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctor) this.ctx = new Ctor();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlockAndPreload(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (!this.ambientStarted) {
      this.startAmbientNature(ctx);
    }
    if (this.loadingPromise) return;
    const files: Record<string, string> = {
      driver: '/assets/audio/driver_hit_01.mp3',
      iron: '/assets/audio/golf_hit_generic_01.mp3',
      putter: '/assets/audio/putter_hit_01.mp3',
      hole: '/assets/audio/hole_01.mp3',
    };
    this.loadingPromise = Promise.all(
      Object.entries(files).map(async ([key, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arr);
          this.buffers.set(key, decoded);
        } catch {
          // graceful fallback if audio file unavailable
        }
      }),
    ).then(() => undefined);
  }

  private playBuffer(key: string, volume = 0.85, playbackRate = 1.0): boolean {
    if (this.muted) return false;
    const ctx = this.ensureContext();
    const buf = this.buffers.get(key);
    if (!ctx || !buf) return false;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = playbackRate;
    const gain = ctx.createGain();
    gain.gain.value = Math.max(0.05, Math.min(1.2, volume));
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(0);
    return true;
  }

  public playClubStrike(club: GolfClub, power01: number, lie: SurfaceType): void {
    this.unlockAndPreload();
    if (this.muted) return;
    const p = Math.max(0.2, Math.min(1.1, power01));
    if (club.audioProfile === 'putter') {
      const rate = 0.94 + p * 0.14;
      this.playBuffer('putter', 0.45 + p * 0.45, rate);
      return;
    }
    if (club.audioProfile === 'driver') {
      const rate = club.category === 'wood' ? 1.06 : 0.98;
      this.playBuffer('driver', 0.55 + p * 0.45, rate * (0.94 + p * 0.1));
    } else {
      // Subtle pitch progression from long irons (deeper) to high-loft wedges (crisper)
      const loftFactor = (club.loftDeg - 21) / 39;
      const rate = 0.92 + loftFactor * 0.22;
      this.playBuffer('iron', 0.52 + p * 0.48, rate);
    }
    if (lie === 'bunker') {
      this.playNoiseBurst(0.26, 950, 0.32 * p);
    }
  }

  public playBallBounce(surface: SurfaceType, impactSpeedMs: number): void {
    if (this.muted || impactSpeedMs < 0.7) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const intensity = Math.min(1, impactSpeedMs / 18);
    if (surface === 'water') {
      this.playNoiseBurst(0.45, 700, 0.48);
      return;
    }
    if (surface === 'bunker') {
      this.playNoiseBurst(0.2, 1100, 0.25 * intensity);
      return;
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = surface === 'rock' ? 'square' : 'triangle';
    const baseFreq =
      surface === 'rock' ? 540 : surface === 'bridge' ? 245 : surface === 'green' ? 115 : 145;
    osc.frequency.setValueAtTime(baseFreq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(surface === 'rock' ? 180 : 48, ctx.currentTime + 0.075);
    gain.gain.setValueAtTime((surface === 'rock' ? 0.28 : 0.22) * intensity, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.085);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.1);
  }

  public playHoleDrop(): void {
    this.unlockAndPreload();
    if (this.muted) return;
    if (!this.playBuffer('hole', 0.95, 1.0)) {
      this.playUiClick(880);
    }
  }

  public playUiClick(freq = 560): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.28, ctx.currentTime + 0.06);
    gain.gain.setValueAtTime(0.11, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.07);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.075);
  }

  /**
   * Modulates the looping pine-tree wind rustle smoothly to match live hole wind speed (m/s).
   */
  public setAmbientWindSpeed(speedMs: number): void {
    if (!this.ctx || !this.windGain || !this.windFilter) return;
    const norm = Math.max(0.15, Math.min(1.0, speedMs / 9.0));
    this.windGain.gain.setTargetAtTime(0.055 + norm * 0.11, this.ctx.currentTime, 0.35);
    this.windFilter.frequency.setTargetAtTime(280 + norm * 420, this.ctx.currentTime, 0.35);
  }

  /**
   * Synthesizes a rich, seamless looping alpine golf nature soundscape:
   * - Stereo gusting wind through pine trees (pink noise + dual organic LFO sweeps)
   * - Soft distant flowing alpine creek murmur
   * - Organic woodland songbird chirps & meadow trills panned naturally left/right
   */
  private startAmbientNature(ctx: AudioContext): void {
    this.ambientStarted = true;
    const master = ctx.createGain();
    master.gain.value = this._muted ? 0.0 : 0.9;
    master.connect(ctx.destination);
    this.ambientMasterGain = master;

    // Generate 6-second seamless stereo pink-noise loop buffer
    const len = ctx.sampleRate * 6;
    const noiseBuf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const out = noiseBuf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.045;
        b6 = w * 0.115926;
      }
      // Crossfade last 0.3s into start for a 100% click-free infinite loop
      const fadeN = Math.floor(ctx.sampleRate * 0.3);
      for (let i = 0; i < fadeN; i++) {
        const t = i / fadeN;
        out[i] = out[i] * t + out[len - fadeN + i] * (1 - t);
      }
    }

    // 1. Pine Trees Blowing in the Wind (organic gusting bandpass LFO)
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 420;
    windFilter.Q.value = 1.15;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.095;

    const gustLfo = ctx.createOscillator();
    gustLfo.type = 'sine';
    gustLfo.frequency.value = 0.11; // ~9-second natural alpine wind swell
    const gustDepth = ctx.createGain();
    gustDepth.gain.value = 165;
    gustLfo.connect(gustDepth);
    gustDepth.connect(windFilter.frequency);

    const gustAmpLfo = ctx.createOscillator();
    gustAmpLfo.type = 'sine';
    gustAmpLfo.frequency.value = 0.07;
    const gustAmpDepth = ctx.createGain();
    gustAmpDepth.gain.value = 0.032;
    gustAmpLfo.connect(gustAmpDepth);
    gustAmpDepth.connect(windGain.gain);

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    windSrc.start();
    gustLfo.start();
    gustAmpLfo.start();
    this.windGain = windGain;
    this.windFilter = windFilter;

    // 2. Soft Alpine Creek Babble Bed (delicate filtered stream shimmer)
    const creekSrc = ctx.createBufferSource();
    creekSrc.buffer = noiseBuf;
    creekSrc.loop = true;
    creekSrc.playbackRate.value = 1.35;
    const creekHp = ctx.createBiquadFilter();
    creekHp.type = 'bandpass';
    creekHp.frequency.value = 1850;
    creekHp.Q.value = 2.2;
    const creekGain = ctx.createGain();
    creekGain.gain.value = 0.018;
    creekSrc.connect(creekHp);
    creekHp.connect(creekGain);
    creekGain.connect(master);
    creekSrc.start();

    // 3. Organic Woodland Songbirds (varied natural chirps & melodic trills every 2.2 – 5.8s)
    const scheduleBird = () => {
      const delayMs = 2100 + Math.random() * 3800;
      this.birdTimer = window.setTimeout(() => {
        if (!this._muted && this.ctx && this.ctx.state === 'running' && this.ambientMasterGain) {
          this.playWoodlandBird(this.ctx, this.ambientMasterGain);
        }
        scheduleBird();
      }, delayMs);
    };
    scheduleBird();
  }

  private playWoodlandBird(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
    const pan = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    if (pan) {
      pan.pan.value = (Math.random() * 2 - 1) * 0.72;
      pan.connect(dest);
    }
    const target = pan ?? dest;

    // Pick among 3 natural alpine bird call patterns (robin phrase, sweet double-chirp, high trill)
    const pattern = Math.floor(Math.random() * 3);
    const basePitch = 2450 + Math.random() * 1450;
    const notes =
      pattern === 0
        ? [
            { t: 0.0, dur: 0.09, f0: basePitch, f1: basePitch * 1.28 },
            { t: 0.13, dur: 0.11, f0: basePitch * 1.18, f1: basePitch * 0.92 },
            { t: 0.29, dur: 0.14, f0: basePitch * 0.98, f1: basePitch * 1.35 },
          ]
        : pattern === 1
          ? [
              { t: 0.0, dur: 0.07, f0: basePitch * 1.15, f1: basePitch * 1.48 },
              { t: 0.11, dur: 0.08, f0: basePitch * 1.12, f1: basePitch * 1.44 },
            ]
          : [
              { t: 0.0, dur: 0.055, f0: basePitch * 1.3, f1: basePitch * 1.02 },
              { t: 0.075, dur: 0.055, f0: basePitch * 1.28, f1: basePitch * 1.0 },
              { t: 0.15, dur: 0.06, f0: basePitch * 1.32, f1: basePitch * 1.05 },
              { t: 0.23, dur: 0.09, f0: basePitch * 1.15, f1: basePitch * 1.42 },
            ];

    const vol = 0.018 + Math.random() * 0.02;
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.f0, now + n.t);
      osc.frequency.exponentialRampToValueAtTime(n.f1, now + n.t + n.dur);

      g.gain.setValueAtTime(0.0001, now + n.t);
      g.gain.linearRampToValueAtTime(vol, now + n.t + n.dur * 0.28);
      g.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.dur);

      osc.connect(g);
      g.connect(target);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.dur + 0.02);
    }
  }

  public dispose(): void {
    if (this.birdTimer !== null) {
      window.clearTimeout(this.birdTimer);
      this.birdTimer = null;
    }
  }

  private playNoiseBurst(durSec: number, cutoffHz: number, volume: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const sampleCount = Math.floor(ctx.sampleRate * durSec);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.35));
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = cutoffHz;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }
}

export const golfAudio = new GolfAudioManager();
