// src/acts/act0/Act0BootBar.ts
import { ACT_IMAGE_BUNDLES, assetUrl, preloadImages } from '@/core/assets';
import type { SessionTelemetry } from '@/core/telemetry';
import { fetchAnonymousStats, recordAnonymousHit } from '@/core/visitCounter';
import type { AudioEngine } from '@/audio/AudioEngine';

export interface Act0Callbacks {
  onComplete: () => void;
}

const REQUIRED_PUSHES = 4;
const MAX_JAM_DURATION_MS = 25_000; // Gwarantowane powodzenie maksymalnie po 25 sekundach
const PUSH_STROKE_MIN_PX = 42; // Wymagane przesunięcie w prawo dla pojedynczego pchnięcia

const PUSH_MESSAGES: readonly string[] = [
  'Pasek się cofa! Chwyć uchwyt i popchnij go mocno w prawo 4 razy (0/4)',
  'System spycha pasek w tył! Popchnij jeszcze raz! (1/4)',
  'Sprężyna regulaminu trzeszczy! Jeszcze 2 mocne pchnięcia! (2/4)',
  'Już prawie pęka! Ostatnie, czwarte pchnięcie w prawo! (3/4)',
];

export class Act0BootBar {
  private root: HTMLElement;
  private audio: AudioEngine;
  private telemetry: SessionTelemetry;
  private callbacks: Act0Callbacks;

  private rafId = 0;
  private physicsRafId = 0;
  private completeTimer = 0;
  private destroyed = false;
  private unlockedGestureDone = false;
  private barCompleted = false;

  private pushesDone = 0;
  private jamStartedAtMs = 0;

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
            width="148"
            height="148"
          />
        </div>

        <h1 class="act0-title">e-WULKAN 5A</h1>
        <p class="act0-subtitle" id="act0-status-label">Ładowanie modułu lekcji klasy 5A...</p>

        <div class="boot-bar-zone" id="act0-bar-zone">
          <div class="boot-bar-header">
            <span class="boot-bar-module" id="act0-push-counter">MODUŁ_DZIENNIK.SYS</span>
            <span class="boot-bar-pct" id="act0-pct-text">0%</span>
          </div>

          <div
            class="boot-track"
            id="act0-boot-track"
            role="slider"
            aria-valuemin="0"
            aria-valuemax="100"
            aria-valuenow="0"
            tabindex="0"
          >
            <div class="boot-fill" id="act0-boot-fill"></div>
            <button
              type="button"
              class="boot-thumb"
              id="act0-boot-thumb"
              aria-label="Uchwyt zaciętego paska 99 procent — popchnij 4 razy w prawo"
            >
              <span class="boot-thumb-arrows">❯❯</span>
            </button>
          </div>

          <div class="boot-push-dots" id="act0-push-dots" hidden aria-hidden="true">
            <span class="boot-push-dot" data-idx="0"></span>
            <span class="boot-push-dot" data-idx="1"></span>
            <span class="boot-push-dot" data-idx="2"></span>
            <span class="boot-push-dot" data-idx="3"></span>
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
    const pushDots = this.root.querySelector<HTMLElement>('#act0-push-dots');
    const pushCounter = this.root.querySelector<HTMLElement>('#act0-push-counter');

    if (!fill || !thumb || !pctText || !statusLabel || !track || !hintText) return;

    const startMs = performance.now();
    const durationMs = 1100;

    // Pasek startowo dojeżdża do 99% (wizualnie 62% szerokości toru, aby było miejsce na walkę i cofanie!)
    const setTrackVisual = (visualWidthPct: number, ariaPct: number) => {
      const clampedW = Math.max(8, Math.min(100, visualWidthPct));
      fill.style.width = `${clampedW.toFixed(1)}%`;
      thumb.style.left = `${clampedW.toFixed(1)}%`;
      track.setAttribute('aria-valuenow', String(Math.round(ariaPct)));
    };

    const step = (now: number) => {
      if (this.destroyed) return;
      const t = Math.min(1, (now - startMs) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const currentPct = Math.min(99, Math.floor(eased * 99));
      setTrackVisual(currentPct * 0.62, currentPct);
      pctText.textContent = `${currentPct}%`;

      if (t < 1) {
        this.rafId = requestAnimationFrame(step);
      } else {
        setTrackVisual(60, 99);
        pctText.textContent = '99% (OPÓR SYSTEMU!)';
        pctText.classList.add('is-jammed');
        track.classList.add('is-jammed');
        thumb.classList.add('is-jammed');
        statusLabel.textContent = 'ZACIĘCIE NA 99% — PASEK SIĘ COFA!';
        if (pushDots) pushDots.hidden = false;
        if (pushCounter) pushCounter.textContent = `PCHNIĘCIA: 0/${REQUIRED_PUSHES}`;
        hintText.textContent = PUSH_MESSAGES[0]!;
        hintText.classList.add('is-visible');

        this.bindFourPushStruggle(
          track,
          thumb,
          fill,
          pctText,
          hintText,
          statusLabel,
          pushCounter
        );
      }
    };

    this.rafId = requestAnimationFrame(step);
  }

  private triggerFirstUserGestureSideEffects(): void {
    if (this.unlockedGestureDone) return;
    this.unlockedGestureDone = true;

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

  private updatePushDots(): void {
    this.root.querySelectorAll<HTMLElement>('.boot-push-dot').forEach((dot) => {
      const idx = Number(dot.dataset.idx ?? 0);
      dot.classList.toggle('is-filled', idx < this.pushesDone);
    });
  }

  private bindFourPushStruggle(
    track: HTMLElement,
    thumb: HTMLButtonElement,
    fill: HTMLElement,
    pctText: HTMLElement,
    hintText: HTMLElement,
    statusLabel: HTMLElement,
    pushCounter: HTMLElement | null
  ): void {
    this.jamStartedAtMs = performance.now();

    let dragging = false;
    let strokeCounted = false;
    let startX = 0;
    let lastX = 0;
    let lastMoveMs = performance.now();
    let dragOffsetPct = 0;
    let currentVisualPct = 60;
    let recoilKickPct = 0;
    let peakSpeedPxPerSec = 420;
    let lastFrameMs = performance.now();

    // Bazowa pozycja, do której sprężyna cofa pasek (z każdym pchnięciem lekko wyżej, ale ciągle stawia opór i cofa!)
    const getRestBasePct = (): number => {
      return 48 + this.pushesDone * 9; // 0->48%, 1->57%, 2->66%, 3->75%
    };

    const finishUnlock = (method: 'drag' | 'tap_boost', speedPxPerSec: number, byTimeout = false) => {
      if (this.barCompleted || this.destroyed) return;
      this.barCompleted = true;
      cancelAnimationFrame(this.physicsRafId);

      this.pushesDone = REQUIRED_PUSHES;
      this.updatePushDots();
      if (pushCounter) pushCounter.textContent = `PCHNIĘCIA: ${REQUIRED_PUSHES}/${REQUIRED_PUSHES} ✓`;

      this.telemetry.startPushMethod = method;
      this.telemetry.startPushSpeedPxPerSec = Math.max(260, Math.round(speedPxPerSec));

      track.classList.remove('is-jammed', 'is-recoiling');
      thumb.classList.remove('is-jammed');
      track.classList.add('is-unlocked');
      fill.style.transition = 'width 0.18s ease-out';
      fill.style.width = '100%';
      thumb.style.left = '100%';
      pctText.classList.remove('is-jammed');
      pctText.classList.add('is-unlocked');
      pctText.textContent = '100% — ODBLOKOWANO!';
      statusLabel.textContent = byTimeout
        ? 'Sprężyna oporu przegrzana po 25 s — przełamano 99%!'
        : 'Opór przełamany po 4 pchnięciach!';
      hintText.textContent = '';

      this.audio.playSfx('sfx_bar_unlock', 0.92);
      this.spawnSparks(track);

      // Mikro-detal #1: cytat Galileusza z przemówienia noblowskiego Sienkiewicza (10.12.1905)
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

    const registerSuccessfulPush = (method: 'drag' | 'tap_boost') => {
      if (this.barCompleted) return;
      this.pushesDone += 1;
      this.updatePushDots();

      if (pushCounter) {
        pushCounter.textContent = `PCHNIĘCIA: ${Math.min(REQUIRED_PUSHES, this.pushesDone)}/${REQUIRED_PUSHES}`;
      }

      if (this.pushesDone >= REQUIRED_PUSHES) {
        finishUnlock(method, peakSpeedPxPerSec, false);
        return;
      }

      // Pchnięcie 1..3: iskry + mocny odrzut sprężyny próbującej cofnąć pasek w lewo!
      this.audio.playSfx('sfx_bot_bleep', 0.65);
      this.spawnSparks(track);
      recoilKickPct = 15;
      dragOffsetPct = 0;
      track.classList.add('is-recoiling');
      window.setTimeout(() => track.classList.remove('is-recoiling'), 360);

      const msg = PUSH_MESSAGES[this.pushesDone] ?? PUSH_MESSAGES[PUSH_MESSAGES.length - 1]!;
      hintText.textContent = msg;
      pctText.textContent = `99.${this.pushesDone * 3}% (COFA SIĘ!)`;
    };

    // Pętla fizyki oporu i cofania paska + gwarantowany limit 25 sekund
    const physicsStep = (now: number) => {
      if (this.destroyed || this.barCompleted) return;
      const dt = Math.min(0.05, Math.max(0.004, (now - lastFrameMs) / 1000));
      lastFrameMs = now;

      const elapsedJamMs = now - this.jamStartedAtMs;
      if (elapsedJamMs >= MAX_JAM_DURATION_MS) {
        finishUnlock('drag', peakSpeedPxPerSec, true);
        return;
      }

      // W ostatnich 8 sekundach pokaż odliczanie awaryjnego puszczenia blokady
      if (elapsedJamMs >= 17_000) {
        const remSec = Math.max(1, Math.ceil((MAX_JAM_DURATION_MS - elapsedJamMs) / 1000));
        statusLabel.textContent = `ZACIĘCIE 99% — awaryjne przepalenie oporu za ${remSec} s!`;
      }

      // Stały, pulsujący opór spychający pasek w lewo
      const tugOscillation = Math.sin(now * 0.0055) * 3.8 + Math.cos(now * 0.013) * 1.6;
      if (recoilKickPct > 0.1) {
        recoilKickPct = Math.max(0, recoilKickPct - dt * 26);
      }

      if (dragging && !strokeCounted) {
        // Nawet podczas trzymania palca system delikatnie ciągnie w lewo
        dragOffsetPct = Math.max(0, dragOffsetPct - dt * 5.5);
        const target = Math.min(96, getRestBasePct() + dragOffsetPct - recoilKickPct * 0.4);
        currentVisualPct += (target - currentVisualPct) * Math.min(1, dt * 18);
      } else {
        // Po puszczeniu lub po zaliczeniu pchnięcia pasek wyraźnie cofa się w lewo!
        const targetRest = Math.max(36, getRestBasePct() - 5 - recoilKickPct + tugOscillation);
        currentVisualPct += (targetRest - currentVisualPct) * Math.min(1, dt * 7.5);
      }

      fill.style.transition = 'none';
      fill.style.width = `${currentVisualPct.toFixed(1)}%`;
      thumb.style.left = `${currentVisualPct.toFixed(1)}%`;

      this.physicsRafId = requestAnimationFrame(physicsStep);
    };

    this.physicsRafId = requestAnimationFrame(physicsStep);

    const onPointerDown = (ev: PointerEvent) => {
      // KRYTYCZNE DLA iOS SAFARI: synchroniczne odblokowanie AudioContext w pierwszej linii pointerdown!
      this.audio.unlockFromUserGesture();
      this.triggerFirstUserGestureSideEffects();

      if (this.barCompleted) return;
      dragging = true;
      strokeCounted = false;
      startX = ev.clientX;
      lastX = ev.clientX;
      lastMoveMs = performance.now();
      dragOffsetPct = 0;

      try {
        (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
      } catch {
        // Ignoruj przy syntetycznych zdarzeniach
      }
      this.audio.playThrottledCreak();
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (!dragging || this.barCompleted || strokeCounted) return;
      const now = performance.now();
      const dxTotal = Math.max(0, ev.clientX - startX);
      const dtSec = Math.max(0.004, (now - lastMoveMs) / 1000);
      const instVx = (ev.clientX - lastX) / dtSec;
      if (instVx > peakSpeedPxPerSec) peakSpeedPxPerSec = instVx;

      lastX = ev.clientX;
      lastMoveMs = now;

      const trackWidth = Math.max(180, track.getBoundingClientRect().width);
      dragOffsetPct = Math.min(34, (dxTotal / trackWidth) * 68);

      if (dxTotal > 10) {
        this.audio.playThrottledCreak();
      }

      // Zaliczenie 1 z 4 pchnięć po wyraźnym przesunięciu uchwytu w prawo (>= 42 px)
      if (dxTotal >= PUSH_STROKE_MIN_PX) {
        strokeCounted = true;
        registerSuccessfulPush('drag');
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (!dragging || this.barCompleted) return;
      const dxTotal = Math.max(0, ev.clientX - startX);
      dragging = false;

      if (!strokeCounted) {
        if (dxTotal >= PUSH_STROKE_MIN_PX * 0.82) {
          strokeCounted = true;
          registerSuccessfulPush('drag');
        } else {
          // Za krótkie pchnięcie / samo stuknięcie — pasek sprężyście odpycha palec w lewo
          recoilKickPct = 9;
          this.audio.playThrottledCreak();
          hintText.textContent = `Przeciągnij uchwyt mocniej w prawo! (${this.pushesDone}/${REQUIRED_PUSHES})`;
        }
      }
      dragOffsetPct = 0;
    };

    track.addEventListener('pointerdown', onPointerDown);
    track.addEventListener('pointermove', onPointerMove);
    track.addEventListener('pointerup', onPointerUp);
    track.addEventListener('pointercancel', onPointerUp);

    // Dostępność klawiaturowa: 4 naciśnięcia strzałki w prawo / spacji / Entera = 4 pchnięcia
    track.addEventListener('keydown', (ev: KeyboardEvent) => {
      if (ev.key === 'ArrowRight' || ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        this.audio.unlockFromUserGesture();
        this.triggerFirstUserGestureSideEffects();
        registerSuccessfulPush('tap_boost');
      }
    });
  }

  private spawnSparks(anchor: HTMLElement): void {
    for (let i = 0; i < 10; i += 1) {
      const sp = document.createElement('span');
      sp.className = 'boot-spark-dot';
      const angle = (Math.PI * 2 * i) / 10;
      const dist = 24 + (i % 3) * 14;
      sp.style.setProperty('--dx', `${Math.round(Math.cos(angle) * dist)}px`);
      sp.style.setProperty('--dy', `${Math.round(Math.sin(angle) * dist)}px`);
      anchor.appendChild(sp);
      window.setTimeout(() => sp.remove(), 700);
    }
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    cancelAnimationFrame(this.physicsRafId);
    window.clearTimeout(this.completeTimer);
    this.root.remove();
  }
}
