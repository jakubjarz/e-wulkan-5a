// src/acts/act0/Act0BootBar.ts
import { ACT_IMAGE_BUNDLES, assetUrl, preloadImages } from '@/core/assets';
import type { SessionTelemetry } from '@/core/telemetry';
import { fetchAnonymousStats, recordAnonymousHit } from '@/core/visitCounter';
import type { AudioEngine } from '@/audio/AudioEngine';

export interface Act0Callbacks {
  onComplete: () => void;
}

export class Act0BootBar {
  private root: HTMLElement;
  private audio: AudioEngine;
  private telemetry: SessionTelemetry;
  private callbacks: Act0Callbacks;
  private rafId = 0;
  private hintTimer = 0;
  private completeTimer = 0;
  private destroyed = false;
  private unlockedGestureDone = false;
  private barCompleted = false;
  private tapCount = 0;

  constructor(
    container: HTMLElement,
    audio: AudioEngine,
    telemetry: SessionTelemetry,
    callbacks: Act0Callbacks
  ) {
    this.root = document.createElement('section');
    this.root.id = 'act0-boot-screen';
    this.root.className = 'act-screen act0-screen';
    this.audio = audio;
    this.telemetry = telemetry;
    this.callbacks = callbacks;
    container.appendChild(this.root);
    this.render();
  }

  private render(): void {
    this.root.innerHTML = `
      <header class="sys-topbar">
        <span class="sys-build-tag" id="act0-build-tag">LITWOS-OS v5A • SEKTOR 05-082</span>
        <button type="button" class="mute-chip" id="act0-mute-btn" aria-label="Wycisz lub włącz dźwięk">
          ${this.audio.isMuted() ? '🔇 Dźwięk OFF' : '🔊 Dźwięk ON'}
        </button>
      </header>

      <div class="act0-center-card">
        <div class="act0-logo-wrap">
          <img
            src="${assetUrl('assets/sprites/logo_ewulkan_5a.png')}"
            alt="Logo e-WULKAN 5A"
            class="act0-logo-img"
            width="156"
            height="156"
          />
        </div>

        <h1 class="act0-title">e-WULKAN 5A</h1>
        <p class="act0-subtitle" id="act0-status-label">Ładowanie modułu lekcji klasy 5A...</p>

        <div class="boot-bar-zone" id="act0-bar-zone">
          <div class="boot-bar-header">
            <span class="boot-bar-module">MODUŁ_DZIENNIK.SYS</span>
            <span class="boot-bar-pct" id="act0-pct-text">0%</span>
          </div>

          <div class="boot-track" id="act0-boot-track" role="slider" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" tabindex="0">
            <div class="boot-fill" id="act0-boot-fill"></div>
            <button
              type="button"
              class="boot-thumb"
              id="act0-boot-thumb"
              aria-label="Uchwyt zaciętego paska 99 procent — przeciągnij w prawo albo stuknij 3 razy"
            >
              <span class="boot-thumb-arrows">❯❯</span>
            </button>
          </div>

          <div class="boot-spark-toast" id="act0-galileo-toast" aria-live="polite"></div>
          <p class="boot-hint" id="act0-hint-text"></p>
        </div>

        <div class="act0-stats-badge" id="act0-stats-badge" hidden></div>
      </div>

      <footer class="privacy-footer" id="act0-privacy-footer">
        Gra nie używa plików cookies, nie zapisuje danych w telefonie i nie zbiera danych osobowych — liczy wyłącznie anonimowe uruchomienia klasy 5A.
      </footer>
    `;

    const muteBtn = this.root.querySelector<HTMLButtonElement>('#act0-mute-btn');
    muteBtn?.addEventListener('click', () => {
      this.audio.unlockFromUserGesture();
      const muted = this.audio.toggleMute();
      muteBtn.textContent = muted ? '🔇 Dźwięk OFF' : '🔊 Dźwięk ON';
    });

    // Opcjonalne pobranie anonimowego licznika (cicha degradacja)
    void fetchAnonymousStats().then((stats) => {
      if (this.destroyed || !stats) return;
      const badge = this.root.querySelector<HTMLElement>('#act0-stats-badge');
      if (badge && stats.visits > 0) {
        badge.textContent = `Anonimowe uruchomienia 5A: ${stats.visits} • Wydane Dyplomy VIP: ${stats.diplomas}`;
        badge.hidden = false;
      }
    });

    this.startBootAnimation();
  }

  private startBootAnimation(): void {
    const fill = this.root.querySelector<HTMLElement>('#act0-boot-fill');
    const thumb = this.root.querySelector<HTMLButtonElement>('#act0-boot-thumb');
    const pctText = this.root.querySelector<HTMLElement>('#act0-pct-text');
    const statusLabel = this.root.querySelector<HTMLElement>('#act0-status-label');
    const track = this.root.querySelector<HTMLElement>('#act0-boot-track');
    const hintText = this.root.querySelector<HTMLElement>('#act0-hint-text');

    if (!fill || !thumb || !pctText || !statusLabel || !track || !hintText) return;

    const startMs = performance.now();
    const durationMs = 1100;

    const setVisualPct = (pct: number) => {
      const clamped = Math.max(0, Math.min(100, pct));
      const visualFill = clamped < 100 ? Math.min(clamped * 0.82, 82) : 100;
      fill.style.width = `${visualFill}%`;
      thumb.style.left = `${visualFill}%`;
      track.setAttribute('aria-valuenow', String(Math.round(clamped)));
    };

    const step = (now: number) => {
      if (this.destroyed) return;
      const t = Math.min(1, (now - startMs) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const currentPct = Math.min(99, Math.floor(eased * 99));
      setVisualPct(currentPct);
      pctText.textContent = `${currentPct}%`;

      if (t < 1) {
        this.rafId = requestAnimationFrame(step);
      } else {
        setVisualPct(99);
        pctText.textContent = '99% (ZACIĘCIE SYSTEMU)';
        pctText.classList.add('is-jammed');
        track.classList.add('is-jammed');
        thumb.classList.add('is-jammed');
        statusLabel.textContent = 'UWAGA: Zacięcie paska postępu na 99%!';
        this.bindJamInteractions(track, thumb, fill, pctText, hintText);

        this.hintTimer = window.setTimeout(() => {
          if (this.destroyed || this.barCompleted) return;
          hintText.textContent =
            'Pasek utknął! Chwyć go i popchnij w prawo palcem (albo stuknij 3 razy)';
          hintText.classList.add('is-visible');
        }, 1500);
      }
    };

    this.rafId = requestAnimationFrame(step);
  }

  private triggerFirstUserGestureSideEffects(): void {
    if (this.unlockedGestureDone) return;
    this.unlockedGestureDone = true;

    // Preload audio dla Aktu 0/1/2 oraz grafik Aktu 2 w tle + jednorazowy anonimowy hit
    void this.audio.preloadKeys([
      'sfx_bar_creak',
      'sfx_bar_unlock',
      'sfx_bot_bleep',
      'sfx_glitter_burst',
      'loop_a',
      'loop_b',
      'sfx_scratch_grain',
    ]);
    preloadImages(ACT_IMAGE_BUNDLES.act2);
    void recordAnonymousHit('visits');
  }

  private bindJamInteractions(
    track: HTMLElement,
    thumb: HTMLButtonElement,
    fill: HTMLElement,
    pctText: HTMLElement,
    hintText: HTMLElement
  ): void {
    let dragging = false;
    let startX = 0;
    let lastX = 0;
    let lastTimeMs = 0;
    let maxVxPxPerSec = 0;
    let maxDx = 0;

    const finishUnlock = (method: 'drag' | 'tap_boost', speedPxPerSec: number) => {
      if (this.barCompleted || this.destroyed) return;
      this.barCompleted = true;
      window.clearTimeout(this.hintTimer);

      this.telemetry.startPushMethod = method;
      this.telemetry.startPushSpeedPxPerSec = Math.max(240, Math.round(speedPxPerSec));

      track.classList.remove('is-jammed');
      thumb.classList.remove('is-jammed');
      track.classList.add('is-unlocked');
      fill.style.width = '100%';
      thumb.style.left = '100%';
      pctText.classList.remove('is-jammed');
      pctText.classList.add('is-unlocked');
      pctText.textContent = '100% — ODBLOKOWANO!';
      hintText.textContent = '';

      this.audio.playSfx('sfx_bar_unlock', 0.9);
      this.spawnSparks(track);

      // Mikro-detal #1: cytat Galileusza z przemówienia noblowskiego Sienkiewicza (10.12.1905) przez 900 ms
      const toast = this.root.querySelector<HTMLElement>('#act0-galileo-toast');
      if (toast) {
        toast.textContent = '„E pur si muove...”';
        toast.classList.add('is-visible');
      }

      this.completeTimer = window.setTimeout(() => {
        if (!this.destroyed) {
          this.callbacks.onComplete();
        }
      }, 920);
    };

    const onPointerDown = (ev: PointerEvent) => {
      // KRYTYCZNE DLA iOS SAFARI: synchroniczne wywołanie w pierwszej linii pointerdown!
      this.audio.unlockFromUserGesture();
      this.triggerFirstUserGestureSideEffects();

      if (this.barCompleted) return;
      dragging = true;
      startX = ev.clientX;
      lastX = ev.clientX;
      lastTimeMs = performance.now();
      maxVxPxPerSec = 0;
      maxDx = 0;

      try {
        (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
      } catch {
        // Ignoruj przy syntetycznych zdarzeniach testowych
      }
      this.audio.playThrottledCreak();
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (!dragging || this.barCompleted) return;
      const now = performance.now();
      const dxTotal = Math.max(0, ev.clientX - startX);
      const dtSec = Math.max(0.004, (now - lastTimeMs) / 1000);
      const instVx = (ev.clientX - lastX) / dtSec;

      if (instVx > maxVxPxPerSec) maxVxPxPerSec = instVx;
      if (dxTotal > maxDx) maxDx = dxTotal;
      lastX = ev.clientX;
      lastTimeMs = now;

      const extraPct = Math.min(18, (dxTotal / 72) * 18);
      fill.style.width = `${82 + extraPct}%`;
      thumb.style.left = `${82 + extraPct}%`;

      if (dxTotal > 12) {
        this.audio.playThrottledCreak();
      }

      if (dxTotal >= 72 || (dxTotal >= 28 && maxVxPxPerSec >= 420)) {
        dragging = false;
        finishUnlock('drag', Math.max(maxVxPxPerSec, (dxTotal / 0.16)));
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (!dragging || this.barCompleted) return;
      dragging = false;
      const dxTotal = Math.max(maxDx, ev.clientX - startX);

      if (dxTotal >= 72 || (dxTotal >= 28 && maxVxPxPerSec >= 420)) {
        finishUnlock('drag', Math.max(maxVxPxPerSec, 520));
        return;
      }

      // Alternatywa dostępnościowa: 3 szybkie stuknięcia (+34% energii pchnięcia każde)
      if (dxTotal < 18) {
        this.tapCount += 1;
        const boostVisual = Math.min(18, this.tapCount * 6);
        fill.style.width = `${82 + boostVisual}%`;
        thumb.style.left = `${82 + boostVisual}%`;
        hintText.textContent = `Impuls stuknięcia ${this.tapCount}/3 — jeszcze ${Math.max(0, 3 - this.tapCount)}!`;
        hintText.classList.add('is-visible');

        if (this.tapCount >= 3) {
          finishUnlock('tap_boost', 640);
          return;
        }
      } else {
        // Cofnij sprężyście do 99% jeśli pchnięcie było za krótkie
        fill.style.width = '82%';
        thumb.style.left = '82%';
      }
    };

    track.addEventListener('pointerdown', onPointerDown);
    track.addEventListener('pointermove', onPointerMove);
    track.addEventListener('pointerup', onPointerUp);
    track.addEventListener('pointercancel', onPointerUp);

    track.addEventListener('keydown', (ev: KeyboardEvent) => {
      if (ev.key === 'ArrowRight' || ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        this.audio.unlockFromUserGesture();
        this.triggerFirstUserGestureSideEffects();
        finishUnlock('tap_boost', 700);
      }
    });
  }

  private spawnSparks(anchor: HTMLElement): void {
    for (let i = 0; i < 12; i += 1) {
      const sp = document.createElement('span');
      sp.className = 'boot-spark-dot';
      const angle = (Math.PI * 2 * i) / 12;
      const dist = 26 + (i % 3) * 16;
      sp.style.setProperty('--dx', `${Math.round(Math.cos(angle) * dist)}px`);
      sp.style.setProperty('--dy', `${Math.round(Math.sin(angle) * dist)}px`);
      anchor.appendChild(sp);
      window.setTimeout(() => sp.remove(), 750);
    }
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.hintTimer);
    window.clearTimeout(this.completeTimer);
    this.root.remove();
  }
}
