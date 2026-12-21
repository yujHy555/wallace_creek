import type { GolfClub } from './clubs';
import type { SurfaceType } from './courseManifest';

class GolfAudioManager {
  private ctx: AudioContext | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private loadingPromise: Promise<void> | null = null;
  public muted = false;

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
    if (!ctx || this.loadingPromise) return;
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
