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
  private seagullTimer: number | null = null;
  private waveTimer: number | null = null;
  private ambientNoiseBuf: AudioBuffer | null = null;
  private ambientScheduledSources: AudioScheduledSourceNode[] = [];
  private ambientCleanupNodes: AudioNode[] = [];
  private sfxNoiseBuf: AudioBuffer | null = null;
  private lastCamZoomMs = 0;
  private lastBounceMs = 0;
  private _muted = false;
  private deviceListenerBound = false;
  private rebindTimer: number | null = null;

  private handleDeviceChange = () => {
    if (this.rebindTimer !== null) window.clearTimeout(this.rebindTimer);
    this.rebindTimer = window.setTimeout(() => {
      this.rebindTimer = null;
      this.recoverOutputDevice();
    }, 250);
  };

  public get muted(): boolean {
    return this._muted;
  }

  public set muted(val: boolean) {
    this._muted = val;
    if (this.ambientMasterGain && this.ctx && this.ctx.state !== 'closed') {
      try {
        this.ambientMasterGain.gain.setTargetAtTime(val ? 0.0 : 0.9, this.ctx.currentTime, 0.12);
      } catch {
        // ignore audio param errors
      }
    }
  }

  private bindDeviceChangeRecovery(): void {
    if (this.deviceListenerBound || typeof navigator === 'undefined') return;
    const md = navigator.mediaDevices;
    if (!md || typeof md.addEventListener !== 'function') return;
    this.deviceListenerBound = true;
    md.addEventListener('devicechange', this.handleDeviceChange);
  }

  /** Rebinds Web Audio to the current OS default output device after Windows/Realtek/HDMI switches. */
  public recoverOutputDevice(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (ctx.state === 'closed') {
      this.resetContextForRebuild();
      return;
    }
    const sinkCtx = ctx as AudioContext & { setSinkId?: (id: string) => Promise<void> };
    if (typeof sinkCtx.setSinkId === 'function') {
      void sinkCtx.setSinkId('').catch(() => {});
    }
    if (!this._muted && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  }

  private resetContextForRebuild(): void {
    this.dispose();
    this.ctx = null;
    this.buffers.clear();
    this.loadingPromise = null;
    this.ambientNoiseBuf = null;
    this.sfxNoiseBuf = null;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx && this.ctx.state === 'closed') {
      this.resetContextForRebuild();
    }
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctor) {
        try {
          this.ctx = new Ctor();
          this.ctx.onstatechange = () => {
            if (this.ctx && this.ctx.state === 'closed') {
              this.resetContextForRebuild();
            }
          };
          this.bindDeviceChangeRecovery();
        } catch {
          return null;
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended' && !this._muted) {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /**
   * Returns the AudioContext ONLY when it is actively 'running' (never queues unbounded
   * AudioNodes while suspended — prevents node accumulation and simultaneous resume bursts!).
   */
  private getRunningContext(): AudioContext | null {
    if (this._muted) return null;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return null;
    return ctx;
  }

  /** Reuses ONE pre-generated 1.0s filtered noise AudioBuffer across all camera zooms & impact bursts! */
  private getSharedSfxNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
    if (this.sfxNoiseBuf && this.sfxNoiseBuf.sampleRate === ctx.sampleRate) {
      return this.sfxNoiseBuf;
    }
    try {
      const sampleCount = Math.max(256, Math.floor(ctx.sampleRate * 1.0));
      const buf = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let lpState = 0;
      for (let i = 0; i < sampleCount; i++) {
        lpState = lpState * 0.62 + (Math.random() * 2 - 1) * 0.38;
        data[i] = lpState;
      }
      this.sfxNoiseBuf = buf;
      return buf;
    } catch {
      return null;
    }
  }

  /** Pauses audio processing cleanly when browser tab is hidden/minimized (saves CPU/driver load). */
  public suspend(): void {
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => {});
    }
  }

  /** Resumes audio processing cleanly when browser tab becomes active again. */
  public resume(): void {
    if (this.ctx && this.ctx.state === 'suspended' && !this._muted) {
      void this.ctx.resume().catch(() => {});
    }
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
    let loadedAny = false;
    this.loadingPromise = Promise.all(
      Object.entries(files).map(async ([key, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          if (this.ctx !== ctx || (ctx.state as string) === 'closed') return;
          const decoded = await ctx.decodeAudioData(arr);
          if (this.ctx !== ctx || (ctx.state as string) === 'closed') return;
          this.buffers.set(key, decoded);
          loadedAny = true;
        } catch {
          // graceful fallback if audio file unavailable
        }
      }),
    ).then(() => {
      if (!loadedAny && this.ctx === ctx) {
        this.loadingPromise = null;
      }
    });
  }

  private playBuffer(key: string, volume = 0.85, playbackRate = 1.0): boolean {
    const ctx = this.getRunningContext();
    const buf = this.buffers.get(key);
    if (!ctx || !buf) return false;
    const safeVol = Number.isFinite(volume) ? Math.max(0.05, Math.min(1.2, volume)) : 0.85;
    const safeRate = Number.isFinite(playbackRate) ? Math.max(0.25, Math.min(4.0, playbackRate)) : 1.0;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = safeRate;
      const gain = ctx.createGain();
      gain.gain.value = safeVol;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.onended = () => {
        try {
          src.disconnect();
          gain.disconnect();
        } catch {
          // already disconnected
        }
      };
      src.start(0);
      return true;
    } catch {
      return false;
    }
  }

  public playClubStrike(club: GolfClub, power01: number, lie: SurfaceType): void {
    this.unlockAndPreload();
    if (this.muted) return;
    const safePower = Number.isFinite(power01) ? power01 : 0.8;
    const p = Math.max(0.2, Math.min(1.1, safePower));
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
    if (this.muted || !Number.isFinite(impactSpeedMs) || impactSpeedMs < 0.7) return;
    const nowMs = performance.now();
    if (nowMs - this.lastBounceMs < 45) return;
    this.lastBounceMs = nowMs;

    const ctx = this.getRunningContext();
    if (!ctx) return;
    const intensity = Math.max(0.05, Math.min(1, impactSpeedMs / 18));
    if (surface === 'water') {
      this.playNoiseBurst(0.45, 700, 0.48);
      return;
    }
    if (surface === 'bunker') {
      this.playNoiseBurst(0.2, 1100, 0.25 * intensity);
      return;
    }
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = surface === 'rock' ? 'square' : 'triangle';
      const baseFreq =
        surface === 'rock' ? 540 : surface === 'bridge' ? 245 : surface === 'green' ? 115 : 145;
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(surface === 'rock' ? 180 : 48, now + 0.075);
      gain.gain.setValueAtTime(Math.max(0.002, (surface === 'rock' ? 0.28 : 0.22) * intensity), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // already disconnected
        }
      };
      osc.start(now);
      osc.stop(now + 0.1);
    } catch {
      // ignore audio graph errors
    }
  }

  public playHoleDrop(): void {
    this.unlockAndPreload();
    if (this.muted) return;
    if (!this.playBuffer('hole', 0.95, 1.0)) {
      this.playUiClick(880);
    }
  }

  /**
   * Subtle, sleek futuristic drone/lens-servo zoom whoosh for automated camera moves & transitions.
   * Layered with an airy filtered sweep + delicate glassy harmonic glide (zero harshness, auto-disconnects!).
   */
  public playCameraZoom(kind: 'in' | 'out' | 'sweep' | 'orbit' = 'sweep'): void {
    if (this._muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastCamZoomMs < 180) return;
    this.lastCamZoomMs = nowMs;

    const ctx = this.getRunningContext();
    if (!ctx) return;
    const noiseBuf = this.getSharedSfxNoiseBuffer(ctx);
    if (!noiseBuf) return;

    try {
      const now = ctx.currentTime;
      const dur =
        kind === 'sweep' ? 0.56 : kind === 'orbit' ? 0.52 : kind === 'out' ? 0.36 : 0.32;

      // 1. Airy silk-filtered futuristic whoosh layer (reuses pooled AudioBuffer — zero allocation!)
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = kind === 'orbit' ? 3.2 : 2.4;
      if (kind === 'out') {
        bp.frequency.setValueAtTime(340, now);
        bp.frequency.exponentialRampToValueAtTime(1280, now + dur * 0.85);
      } else if (kind === 'in') {
        bp.frequency.setValueAtTime(1180, now);
        bp.frequency.exponentialRampToValueAtTime(320, now + dur * 0.85);
      } else if (kind === 'orbit') {
        bp.frequency.setValueAtTime(380, now);
        bp.frequency.exponentialRampToValueAtTime(1450, now + dur * 0.55);
        bp.frequency.exponentialRampToValueAtTime(640, now + dur);
      } else {
        bp.frequency.setValueAtTime(320, now);
        bp.frequency.exponentialRampToValueAtTime(1120, now + dur * 0.45);
        bp.frequency.exponentialRampToValueAtTime(420, now + dur);
      }

      const noiseGain = ctx.createGain();
      const noisePeak = kind === 'sweep' ? 0.055 : 0.048;
      noiseGain.gain.setValueAtTime(0.0001, now);
      noiseGain.gain.linearRampToValueAtTime(noisePeak, now + dur * 0.24);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      noiseSrc.connect(bp);
      bp.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noiseSrc.onended = () => {
        try {
          noiseSrc.disconnect();
          bp.disconnect();
          noiseGain.disconnect();
        } catch {
          // already disconnected
        }
      };
      noiseSrc.start(now, Math.random() * 0.3);
      noiseSrc.stop(now + dur + 0.03);

      // 2. Subtle glassy futuristic servo harmonic glide
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'triangle';

      const fStart = kind === 'out' ? 270 : kind === 'in' ? 460 : kind === 'orbit' ? 310 : 290;
      const fEnd = kind === 'out' ? 460 : kind === 'in' ? 275 : kind === 'orbit' ? 540 : 410;

      osc1.frequency.setValueAtTime(fStart, now);
      osc1.frequency.exponentialRampToValueAtTime(fEnd, now + dur * 0.88);
      osc2.frequency.setValueAtTime(fStart * 1.498, now);
      osc2.frequency.exponentialRampToValueAtTime(fEnd * 1.498, now + dur * 0.88);

      const toneFilter = ctx.createBiquadFilter();
      toneFilter.type = 'lowpass';
      toneFilter.frequency.setValueAtTime(1600, now);

      const toneGain = ctx.createGain();
      const tonePeak = kind === 'orbit' ? 0.026 : 0.021;
      toneGain.gain.setValueAtTime(0.0001, now);
      toneGain.gain.linearRampToValueAtTime(tonePeak, now + dur * 0.22);
      toneGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc1.connect(toneFilter);
      osc2.connect(toneFilter);
      toneFilter.connect(toneGain);
      toneGain.connect(ctx.destination);

      osc1.onended = () => {
        try {
          osc1.disconnect();
          osc2.disconnect();
          toneFilter.disconnect();
          toneGain.disconnect();
        } catch {
          // already disconnected
        }
      };
      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + dur + 0.03);
      osc2.stop(now + dur + 0.03);
    } catch {
      // ignore audio graph errors
    }
  }

  public playUiClick(freq = 560): void {
    const ctx = this.getRunningContext();
    if (!ctx) return;
    const safeFreq = Number.isFinite(freq) ? Math.max(80, Math.min(4000, freq)) : 560;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(safeFreq, now);
      osc.frequency.exponentialRampToValueAtTime(safeFreq * 1.28, now + 0.06);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // already disconnected
        }
      };
      osc.start(now);
      osc.stop(now + 0.075);
    } catch {
      // ignore audio graph errors
    }
  }

  /**
   * Modulates the looping pine-tree wind rustle smoothly to match live hole wind speed (m/s).
   */
  public setAmbientWindSpeed(speedMs: number): void {
    if (!this.ctx || this.ctx.state === 'closed' || !this.windGain || !this.windFilter) return;
    if (!Number.isFinite(speedMs)) return;
    const norm = Math.max(0.15, Math.min(1.0, speedMs / 9.0));
    try {
      this.windGain.gain.setTargetAtTime(0.055 + norm * 0.11, this.ctx.currentTime, 0.35);
      this.windFilter.frequency.setTargetAtTime(280 + norm * 420, this.ctx.currentTime, 0.35);
    } catch {
      // ignore
    }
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
    this.ambientScheduledSources.push(windSrc, gustLfo, gustAmpLfo);
    this.ambientCleanupNodes.push(master, windFilter, windGain, gustDepth, gustAmpDepth);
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
    this.ambientScheduledSources.push(creekSrc);
    this.ambientCleanupNodes.push(creekHp, creekGain);

    this.ambientNoiseBuf = noiseBuf;

    // 3. Distant Coastal Ocean Surf & Crashing Waves (deep low-rumble base + rhythmic shore-break swells!)
    const oceanBaseSrc = ctx.createBufferSource();
    oceanBaseSrc.buffer = noiseBuf;
    oceanBaseSrc.loop = true;
    oceanBaseSrc.playbackRate.value = 0.62;
    const oceanBaseLp = ctx.createBiquadFilter();
    oceanBaseLp.type = 'lowpass';
    oceanBaseLp.frequency.value = 240;
    oceanBaseLp.Q.value = 0.7;
    const oceanBaseGain = ctx.createGain();
    oceanBaseGain.gain.value = 0.065;
    oceanBaseSrc.connect(oceanBaseLp);
    oceanBaseLp.connect(oceanBaseGain);
    oceanBaseGain.connect(master);
    oceanBaseSrc.start();
    this.ambientScheduledSources.push(oceanBaseSrc);
    this.ambientCleanupNodes.push(oceanBaseLp, oceanBaseGain);

    const scheduleSeaWave = () => {
      // Natural ocean wave interval (6.5s – 11.5s) with organic surge, cresting foam & receding wash!
      const delayMs = 6500 + Math.random() * 5000;
      this.waveTimer = window.setTimeout(() => {
        try {
          if (!this._muted && this.ctx && this.ctx.state === 'running' && this.ambientMasterGain) {
            this.playDistantSeaWave(this.ctx, this.ambientMasterGain);
          }
        } catch {
          // ignore transient OS audio device switch errors
        }
        if (this.ambientStarted) scheduleSeaWave();
      }, delayMs);
    };
    // Trigger first gentle distant wave soon after audio unlocks
    this.waveTimer = window.setTimeout(() => {
      try {
        if (!this._muted && this.ctx && this.ctx.state === 'running' && this.ambientMasterGain) {
          this.playDistantSeaWave(this.ctx, this.ambientMasterGain);
        }
      } catch {
        // ignore transient OS audio device switch errors
      }
      if (this.ambientStarted) scheduleSeaWave();
    }, 1800);

    // 4. Organic Woodland Songbirds (varied natural chirps & melodic trills every 2.2 – 5.8s)
    const scheduleBird = () => {
      const delayMs = 2100 + Math.random() * 3800;
      this.birdTimer = window.setTimeout(() => {
        try {
          if (!this._muted && this.ctx && this.ctx.state === 'running' && this.ambientMasterGain) {
            this.playWoodlandBird(this.ctx, this.ambientMasterGain);
          }
        } catch {
          // ignore transient OS audio device switch errors
        }
        if (this.ambientStarted) scheduleBird();
      }, delayMs);
    };
    scheduleBird();

    // 5. Occasional Distant Coastal Seagulls (natural sparse calls every 12 – 26s across the bay!)
    const scheduleSeagull = () => {
      const delayMs = 12000 + Math.random() * 14000;
      this.seagullTimer = window.setTimeout(() => {
        try {
          if (!this._muted && this.ctx && this.ctx.state === 'running' && this.ambientMasterGain) {
            this.playCoastalSeagull(this.ctx, this.ambientMasterGain);
          }
        } catch {
          // ignore transient OS audio device switch errors
        }
        if (this.ambientStarted) scheduleSeagull();
      }, delayMs);
    };
    this.seagullTimer = window.setTimeout(() => {
      try {
        if (!this._muted && this.ctx && this.ctx.state === 'running' && this.ambientMasterGain) {
          this.playCoastalSeagull(this.ctx, this.ambientMasterGain);
        }
      } catch {
        // ignore transient OS audio device switch errors
      }
      if (this.ambientStarted) scheduleSeagull();
    }, 5200);
  }

  private playDistantSeaWave(ctx: AudioContext, dest: AudioNode): void {
    if (!this.ambientNoiseBuf) return;
    const now = ctx.currentTime;
    const surgeDur = 1.9 + Math.random() * 0.9;
    const crashDur = 0.55 + Math.random() * 0.35;
    const recedeDur = 2.8 + Math.random() * 1.4;
    const totalDur = surgeDur + crashDur + recedeDur;

    const src = ctx.createBufferSource();
    src.buffer = this.ambientNoiseBuf;
    src.loop = true;
    src.playbackRate.value = 0.72 + Math.random() * 0.18;

    // Filter opens bright during crest/crash, then mellows softly as the surf recedes!
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.85;
    lp.frequency.setValueAtTime(190, now);
    lp.frequency.exponentialRampToValueAtTime(760 + Math.random() * 260, now + surgeDur);
    lp.frequency.exponentialRampToValueAtTime(520, now + surgeDur + crashDur);
    lp.frequency.exponentialRampToValueAtTime(160, now + totalDur);

    const g = ctx.createGain();
    const peakVol = 0.085 + Math.random() * 0.045;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peakVol * 0.65, now + surgeDur * 0.82);
    g.gain.linearRampToValueAtTime(peakVol, now + surgeDur + crashDur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0005, now + totalDur);

    const pan = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    src.connect(lp);
    lp.connect(g);
    if (pan) {
      // Gentle coastal stereo wash drifting slightly across the distant shoreline
      const startPan = (Math.random() * 2 - 1) * 0.55;
      pan.pan.setValueAtTime(startPan, now);
      pan.pan.linearRampToValueAtTime(startPan * 0.45, now + totalDur);
      g.connect(pan);
      pan.connect(dest);
    } else {
      g.connect(dest);
    }

    src.onended = () => {
      try {
        src.disconnect();
        lp.disconnect();
        g.disconnect();
        pan?.disconnect();
      } catch {
        // already disconnected
      }
    };
    src.start(now, Math.random() * 3.0);
    src.stop(now + totalDur + 0.1);
  }

  private playCoastalSeagull(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
    const pan = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    if (pan) {
      pan.pan.value = (Math.random() * 2 - 1) * 0.82;
      pan.connect(dest);
    }
    const target = pan ?? dest;

    // Distant coastal gull: 1 to 3 expressive nasal rising-then-falling cries ("keee-aaah!")
    const callCount = Math.random() < 0.45 ? 1 : Math.random() < 0.8 ? 2 : 3;
    const basePitch = 1320 + Math.random() * 320;
    const vol = 0.015 + Math.random() * 0.014; // Soft distant open-air level!

    let cursor = 0;
    for (let c = 0; c < callCount; c++) {
      const dur = 0.34 + Math.random() * 0.22;
      const t0 = now + cursor;
      const peakT = t0 + dur * (0.28 + Math.random() * 0.12);
      const tEnd = t0 + dur;
      const pitchScale = 1.0 - c * 0.07;

      // Dual slightly detuned oscillators through a vocal nasal formant bandpass -> authentic gull timbre!
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'triangle';
      osc2.type = 'sawtooth';

      osc1.frequency.setValueAtTime(basePitch * 0.82 * pitchScale, t0);
      osc1.frequency.exponentialRampToValueAtTime(basePitch * 1.44 * pitchScale, peakT);
      osc1.frequency.exponentialRampToValueAtTime(basePitch * 0.72 * pitchScale, tEnd);

      osc2.frequency.setValueAtTime(basePitch * 0.835 * pitchScale, t0);
      osc2.frequency.exponentialRampToValueAtTime(basePitch * 1.46 * pitchScale, peakT);
      osc2.frequency.exponentialRampToValueAtTime(basePitch * 0.73 * pitchScale, tEnd);

      const formant = ctx.createBiquadFilter();
      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(basePitch * 1.35, t0);
      formant.Q.value = 3.2;

      const g1 = ctx.createGain();
      g1.gain.value = 0.75;
      const g2 = ctx.createGain();
      g2.gain.value = 0.25;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(vol, t0 + dur * 0.18);
      env.gain.setValueAtTime(vol * 0.88, peakT);
      env.gain.exponentialRampToValueAtTime(0.0001, tEnd);

      osc1.connect(g1);
      osc2.connect(g2);
      g1.connect(formant);
      g2.connect(formant);
      formant.connect(env);
      env.connect(target);

      const isLastCall = c === callCount - 1;
      osc1.onended = () => {
        try {
          osc1.disconnect();
          osc2.disconnect();
          g1.disconnect();
          g2.disconnect();
          formant.disconnect();
          env.disconnect();
          if (isLastCall) pan?.disconnect();
        } catch {
          // already disconnected
        }
      };

      osc1.start(t0);
      osc2.start(t0);
      osc1.stop(tEnd + 0.04);
      osc2.stop(tEnd + 0.04);

      cursor += dur + 0.16 + Math.random() * 0.18;
    }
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
    for (let idx = 0; idx < notes.length; idx++) {
      const n = notes[idx];
      const isLastNote = idx === notes.length - 1;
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
      osc.onended = () => {
        try {
          osc.disconnect();
          g.disconnect();
          if (isLastNote) pan?.disconnect();
        } catch {
          // already disconnected
        }
      };
      osc.start(now + n.t);
      osc.stop(now + n.t + n.dur + 0.02);
    }
  }

  public dispose(): void {
    if (this.rebindTimer !== null) {
      window.clearTimeout(this.rebindTimer);
      this.rebindTimer = null;
    }
    if (this.deviceListenerBound && typeof navigator !== 'undefined' && navigator.mediaDevices) {
      try {
        navigator.mediaDevices.removeEventListener('devicechange', this.handleDeviceChange);
      } catch {
        // ignore
      }
      this.deviceListenerBound = false;
    }
    if (this.birdTimer !== null) {
      window.clearTimeout(this.birdTimer);
      this.birdTimer = null;
    }
    if (this.seagullTimer !== null) {
      window.clearTimeout(this.seagullTimer);
      this.seagullTimer = null;
    }
    if (this.waveTimer !== null) {
      window.clearTimeout(this.waveTimer);
      this.waveTimer = null;
    }
    for (const s of this.ambientScheduledSources) {
      try {
        s.stop();
        s.disconnect();
      } catch {
        // already stopped
      }
    }
    this.ambientScheduledSources = [];
    for (const node of this.ambientCleanupNodes) {
      try {
        node.disconnect();
      } catch {
        // already disconnected
      }
    }
    this.ambientCleanupNodes = [];
    this.ambientMasterGain = null;
    this.windGain = null;
    this.windFilter = null;
    this.ambientStarted = false;
  }

  private playNoiseBurst(durSec: number, cutoffHz: number, volume: number): void {
    const ctx = this.getRunningContext();
    if (!ctx) return;
    const safeDur = Number.isFinite(durSec) ? Math.max(0.04, Math.min(0.95, durSec)) : 0.25;
    const safeCut = Number.isFinite(cutoffHz) ? Math.max(80, Math.min(12000, cutoffHz)) : 900;
    const safeVol = Number.isFinite(volume) ? Math.max(0.005, Math.min(1.0, volume)) : 0.25;
    const noiseBuf = this.getSharedSfxNoiseBuffer(ctx);
    if (!noiseBuf) return;
    try {
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = safeCut;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(safeVol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + safeDur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.onended = () => {
        try {
          src.disconnect();
          filter.disconnect();
          gain.disconnect();
        } catch {
          // already disconnected
        }
      };
      src.start(now, Math.random() * 0.4);
      src.stop(now + safeDur + 0.02);
    } catch {
      // ignore audio graph errors
    }
  }
}

export const golfAudio = new GolfAudioManager();
