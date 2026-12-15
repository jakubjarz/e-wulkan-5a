// src/audio/AudioEngine.ts
import { assetUrl } from '@/core/assets';

export const AUDIO_FILES = {
  loop_a: 'audio/loop_a_pozytywka.wav',
  loop_b: 'audio/loop_b_dance_rock.wav',
  loop_c: 'audio/loop_c_cube_arcade.wav',
  loop_d: 'audio/loop_d_vip_finale.wav',
  sfx_bar_creak: 'audio/sfx_bar_creak.wav',
  sfx_bar_unlock: 'audio/sfx_bar_unlock.wav',
  sfx_bot_bleep: 'audio/sfx_bot_bleep.wav',
  sfx_glitter_burst: 'audio/sfx_glitter_burst.wav',
  sfx_scratch_grain: 'audio/sfx_scratch_grain.wav',
  sfx_cube_whoosh: 'audio/sfx_cube_whoosh.wav',
  sfx_cat_purr_misia: 'audio/sfx_cat_purr_misia.wav',
  sfx_cat_meow_kuki: 'audio/sfx_cat_meow_kuki.wav',
  sfx_fuse_1905: 'audio/sfx_fuse_1905.wav',
  sfx_clay_squish: 'audio/sfx_clay_squish.wav',
  sfx_rhythm_hit: 'audio/sfx_rhythm_hit.wav',
  sfx_note_crinkle: 'audio/sfx_note_crinkle.wav',
  sfx_scanner_alert: 'audio/sfx_scanner_alert.wav',
  sfx_paddle_ceramic: 'audio/sfx_paddle_ceramic.wav',
} as const;

export type AudioKey = keyof typeof AUDIO_FILES;

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private loadingPromises = new Map<string, Promise<AudioBuffer>>();
  private loopSources = new Map<string, { src: AudioBufferSourceNode; gain: GainNode }>();
  private beatOriginSec = 0;
  private lastKnownTime = 0;
  private muted = false;
  private lastScratchPulseMs = 0;
  private lastCreakPulseMs = 0;

  /** WYWOŁYWAĆ WYŁĄCZNIE SYNCHRONICZNIE W HANDLERZE POINTERDOWN (AKT 0) */
  public unlockFromUserGesture(): void {
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession) {
      try {
        nav.audioSession.type = 'playback';
      } catch {
        // Ignoruj w nieobsługiwanych implementacjach
      }
    }

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.9;
      this.masterGain.connect(this.ctx.destination);
      this.bindVisibilityRecovery();
    }

    if (this.ctx.state !== 'running') {
      void this.ctx.resume().catch(() => undefined);
    }

    // 1-próbkowy cichy impuls rozruchowy dla WebKit
    try {
      const silent = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
      const src = this.ctx.createBufferSource();
      src.buffer = silent;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch {
      // Ignoruj w środowiskach bez aktywnego wyjścia audio
    }
  }

  private bindVisibilityRecovery(): void {
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.visibilityState === 'hidden') {
        this.lastKnownTime = this.ctx.currentTime;
        return;
      }
      // iOS Safari recovery: stan 'interrupted' oraz zamrożone currentTime (WebKit bug 263627)
      const state = this.ctx.state as AudioContextState | 'interrupted';
      const stalled = state === 'running' && this.ctx.currentTime === this.lastKnownTime;
      if (state === 'interrupted' || state === 'suspended' || stalled) {
        void this.ctx
          .suspend()
          .catch(() => undefined)
          .then(() => this.ctx?.resume())
          .catch(() => undefined);
      }
    });
  }

  public async loadBuffer(key: string, relPath: string): Promise<AudioBuffer> {
    const cached = this.buffers.get(key);
    if (cached) return cached;

    const inflight = this.loadingPromises.get(key);
    if (inflight) return inflight;

    if (!this.ctx) throw new Error('AudioContext not unlocked yet');

    const promise = (async () => {
      const res = await fetch(assetUrl(relPath));
      if (!res.ok) throw new Error(`Audio HTTP ${res.status}: ${relPath}`);
      const arr = await res.arrayBuffer();
      const decoded = await this.decodeSafe(arr);
      this.buffers.set(key, decoded);
      return decoded;
    })();

    this.loadingPromises.set(key, promise);
    try {
      return await promise;
    } finally {
      this.loadingPromises.delete(key);
    }
  }

  public async preloadKeys(keys: readonly AudioKey[]): Promise<void> {
    if (!this.ctx) return;
    const pending = keys.filter((k) => !this.buffers.has(k));
    let cursor = 0;
    const worker = async (): Promise<void> => {
      while (cursor < pending.length) {
        const key = pending[cursor]!;
        cursor += 1;
        await this.loadBuffer(key, AUDIO_FILES[key]).catch(() => undefined);
      }
    };
    await Promise.all([worker(), worker()]);
  }

  /** Obsługa zarówno Promise, jak i starszej formy callbackowej decodeAudioData w Safari */
  private decodeSafe(data: ArrayBuffer): Promise<AudioBuffer> {
    if (!this.ctx) return Promise.reject(new Error('No AudioContext'));
    return new Promise((resolve, reject) => {
      try {
        const maybePromise = this.ctx!.decodeAudioData(data, resolve, reject);
        if (maybePromise && typeof maybePromise.then === 'function') {
          maybePromise.then(resolve, reject);
        }
      } catch (err) {
        reject(err instanceof Error ? err : new Error('decodeAudioData failed'));
      }
    });
  }

  /** Kompensator priming samples (automatyczny przy ewentualnej podmianie WAV na AAC/M4A) */
  private detectLeadingSilenceSec(buffer: AudioBuffer): number {
    const threshold = 1e-4;
    const ch0 = buffer.getChannelData(0);
    const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : ch0;
    const maxScan = Math.min(ch0.length, Math.floor(buffer.sampleRate * 0.12));
    for (let i = 0; i < maxScan; i += 1) {
      if (Math.abs(ch0[i] ?? 0) > threshold || Math.abs(ch1[i] ?? 0) > threshold) {
        return i / buffer.sampleRate;
      }
    }
    return 0;
  }

  /** Uruchomienie pojedynczej bezszwowej pętli 120 BPM (Akt 1, Akt 3–4, Akt 5) */
  public startSingleLoop(key: AudioKey, targetGain = 0.85): void {
    if (!this.ctx || !this.masterGain) return;
    if (this.loopSources.size === 1 && this.loopSources.has(key)) return;

    this.stopAllLoops();
    const buf = this.buffers.get(key);
    if (!buf) {
      void this.loadBuffer(key, AUDIO_FILES[key])
        .then(() => {
          if (this.loopSources.size === 0) {
            this.startSingleLoop(key, targetGain);
          }
        })
        .catch(() => undefined);
      return;
    }

    const startAt = this.ctx.currentTime + 0.03;
    this.beatOriginSec = startAt;
    const gap = this.detectLeadingSilenceSec(buf);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.loopStart = gap;
    src.loopEnd = buf.duration;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, startAt);
    gain.gain.setTargetAtTime(targetGain, startAt, 0.05);
    src.connect(gain);
    gain.connect(this.masterGain);
    src.start(startAt, gap);
    this.loopSources.set(key, { src, gain });
  }

  /** Równoczesny start zsynchronizowanej pary pętli (Akt 2: Loop A + Loop B) */
  public startSyncedCrossfadePair(keyA: AudioKey, keyB: AudioKey): void {
    if (!this.ctx || !this.masterGain) return;
    this.stopAllLoops();

    const bufA = this.buffers.get(keyA);
    const bufB = this.buffers.get(keyB);
    if (!bufA || !bufB) {
      void this.preloadKeys([keyA, keyB]).then(() => {
        if (this.buffers.has(keyA) && this.buffers.has(keyB) && this.loopSources.size === 0) {
          this.startSyncedCrossfadePair(keyA, keyB);
        }
      });
      return;
    }

    const startAt = this.ctx.currentTime + 0.05;
    this.beatOriginSec = startAt;

    for (const [key, buf, initGain] of [
      [keyA, bufA, 1],
      [keyB, bufB, 0],
    ] as const) {
      const gap = this.detectLeadingSilenceSec(buf);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.loopStart = gap;
      src.loopEnd = buf.duration;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(initGain, startAt);
      src.connect(gain);
      gain.connect(this.masterGain);
      src.start(startAt, gap);
      this.loopSources.set(key, { src, gain });
    }
  }

  /** Bezszwowy Equal-Power Crossfade (cos/sin + setTargetAtTime bez klików) */
  public setEqualPowerMix(keyA: AudioKey, keyB: AudioKey, progress01: number): void {
    if (!this.ctx) return;
    const p = Math.min(1, Math.max(0, progress01));
    const gainA = Math.cos(p * Math.PI * 0.5);
    const gainB = Math.sin(p * Math.PI * 0.5);
    const now = this.ctx.currentTime;

    this.loopSources.get(keyA)?.gain.gain.setTargetAtTime(gainA, now, 0.045);
    this.loopSources.get(keyB)?.gain.gain.setTargetAtTime(gainB, now, 0.045);
  }

  /** Zwraca fazę beatu [0..1) przy 120 BPM (0,5 s / beat) dla Zegara Rytmu w Akcie 3 */
  public getBeatPhase120Bpm(): number {
    if (!this.ctx) {
      return ((performance.now() / 1000) / 0.5) % 1;
    }
    const elapsed = Math.max(0, this.ctx.currentTime - this.beatOriginSec);
    return (elapsed / 0.5) % 1;
  }

  public playSfx(key: AudioKey, volume = 0.85): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const buf = this.buffers.get(key);
    if (!buf) {
      void this.loadBuffer(key, AUDIO_FILES[key])
        .then((loaded) => {
          if (!this.ctx || !this.masterGain || this.muted) return;
          const s = this.ctx.createBufferSource();
          s.buffer = loaded;
          const g = this.ctx.createGain();
          g.gain.value = volume;
          s.connect(g);
          g.connect(this.masterGain);
          s.start();
        })
        .catch(() => undefined);
      return;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    src.connect(gain);
    gain.connect(this.masterGain);
    src.start();
  }

  public playThrottledScratch(): void {
    const now = performance.now();
    if (now - this.lastScratchPulseMs < 210) return;
    this.lastScratchPulseMs = now;
    this.playSfx('sfx_scratch_grain', 0.35);
  }

  public playThrottledCreak(): void {
    const now = performance.now();
    if (now - this.lastCreakPulseMs < 260) return;
    this.lastCreakPulseMs = now;
    this.playSfx('sfx_bar_creak', 0.55);
  }

  public stopAllLoops(): void {
    for (const { src, gain } of this.loopSources.values()) {
      try {
        src.stop();
        src.disconnect();
        gain.disconnect();
      } catch {
        // Już zatrzymane
      }
    }
    this.loopSources.clear();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.02);
    }
    return this.muted;
  }
}
