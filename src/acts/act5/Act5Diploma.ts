// src/acts/act5/Act5Diploma.ts
// Holograficzny Dyplom VIP zawsze dla „UCZEŃ 5A” (RODO art. 8), żyroskop z kliknięcia + fallback,
// 6 neutralnych pozytywnych rang, 3 dowody z telemetrii oraz 2 OSOBNE przyciski (PNG 1024×1536 i Link).

import { assetUrl } from '@/core/assets';
import {
  buildTelemetryProofs,
  evaluateVipRank,
  GLAZES,
  type SessionTelemetry,
} from '@/core/telemetry';
import { fetchAnonymousStats, recordAnonymousHit } from '@/core/visitCounter';
import type { AudioEngine } from '@/audio/AudioEngine';
import { renderDiplomaPng1024x1536 } from './diplomaCanvas';

export interface Act5Callbacks {
  onReplay: () => void;
}

function isEmbeddedWebView(): boolean {
  const ua = navigator.userAgent || '';
  return /FBAN|FBAV|Instagram|WhatsApp|Messenger|Line\/|wv\)/i.test(ua);
}

function isMobileTouchDevice(): boolean {
  const ua = navigator.userAgent || '';
  return /iPhone|iPad|iPod|Android/i.test(ua);
}

export class Act5Diploma {
  private root: HTMLElement;
  private audio: AudioEngine;
  private telemetry: SessionTelemetry;
  private callbacks: Act5Callbacks;

  private destroyed = false;
  private idleRaf = 0;
  private gyroActive = false;
  private pointerControlling = false;
  private toastTimer = 0;

  constructor(
    container: HTMLElement,
    audio: AudioEngine,
    telemetry: SessionTelemetry,
    callbacks: Act5Callbacks
  ) {
    this.root = document.createElement('section');
    this.root.id = 'act5-diploma-screen';
    this.root.className = 'act-screen act5-screen';
    this.audio = audio;
    this.telemetry = telemetry;
    this.callbacks = callbacks;
    container.appendChild(this.root);

    this.audio.startSingleLoop('loop_d', 0.82);
    void recordAnonymousHit('diplomas');

    this.render();
    this.startParallaxLoop();
  }

  private render(): void {
    const rank = evaluateVipRank(this.telemetry);
    const proofs = buildTelemetryProofs(this.telemetry);
    const glazeSpec = GLAZES[this.telemetry.selectedGlaze];
    const hasDeviceOrientation = typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;

    this.root.innerHTML = `
      <div class="act5-scroll-shell">
        <header class="act5-top-row">
          <span class="sys-build-tag">FINAŁ MISJI • KLASA 5A</span>
          ${
            hasDeviceOrientation
              ? `<button type="button" class="gyro-chip" id="act5-gyro-chip">✨ Włącz efekt żyroskopu</button>`
              : ''
          }
        </header>

        <article
          class="vip-card"
          id="act5-vip-card"
          style="--glaze-primary: ${glazeSpec.primaryHex}; --glaze-accent: ${glazeSpec.accentHex}; --tilt-x: 0deg; --tilt-y: 0deg; --holo-x: 50%; --holo-y: 50%;"
        >
          <div class="vip-card-holo" aria-hidden="true"></div>

          <div class="vip-card-header">
            <span class="vip-eyebrow">HOLOGRAFICZNY DYPLOM VIP</span>
            <h1 class="vip-recipient" id="act5-recipient-name">UCZEŃ 5A</h1>
          </div>

          <div class="vip-medallion-row">
            <div class="vip-medallion">
              <img
                src="${assetUrl(glazeSpec.catSpritePath)}"
                alt="Poszkliwiony kot ceramiczny z Lipkowa"
                class="vip-cat-img"
                width="104"
                height="104"
              />
            </div>
            <div class="vip-rank-block">
              <span class="vip-rank-label">RANGA HONOROWA</span>
              <h2 class="vip-rank-title" id="act5-rank-title">${rank.title}</h2>
              <p class="vip-rank-note">${rank.honorNote}</p>
            </div>
          </div>

          <div class="vip-proofs-list" id="act5-proofs-list">
            ${proofs
              .map(
                (p, idx) => `
              <div class="vip-proof-tile" id="act5-proof-${idx + 1}">
                <span class="vip-proof-head">${p.heading}</span>
                <p class="vip-proof-detail">${p.detail}</p>
              </div>
            `
              )
              .join('')}
          </div>

          <footer class="vip-seal-footer">
            <div class="vip-seal-micro" id="act5-seal-micro">
              LIPKÓW • OBLĘGOREK 1900 • 5A • 1905
            </div>
            <img
              src="${assetUrl('assets/sprites/vip_seal_1905.png')}"
              alt="Pieczęć 5A VIP 1905"
              class="vip-seal-img"
              width="62"
              height="62"
            />
          </footer>
        </article>

        <div class="act5-actions-stack">
          <button type="button" class="vip-btn vip-btn--png" id="act5-save-png-btn">
            📥 Zapisz Dyplom PNG (1024×1536)
          </button>

          <button type="button" class="vip-btn vip-btn--link" id="act5-share-link-btn">
            🔗 Udostępnij Link do Gry
          </button>

          <button type="button" class="vip-replay-btn" id="act5-replay-btn">
            🔄 Zagraj jeszcze raz
          </button>
        </div>

        <p class="act5-counter-note" id="act5-counter-note" hidden></p>
      </div>

      <div class="act5-toast" id="act5-toast" aria-live="polite"></div>

      <div class="png-modal-backdrop" id="act5-png-modal" hidden>
        <div class="png-modal-card" role="dialog" aria-label="Podgląd Dyplomu PNG 1024x1536">
          <div class="png-modal-head">
            <span class="png-modal-title">Dyplom VIP PNG (1024×1536)</span>
            <button type="button" class="png-modal-close" id="act5-png-modal-close" aria-label="Zamknij podgląd">✕</button>
          </div>
          <p class="png-modal-tip">
            Przytrzymaj obrazek palcem i wybierz <strong>Zapisz obraz</strong> (lub użyj pobranego pliku PNG).
          </p>
          <div class="png-modal-img-wrap">
            <img id="act5-png-modal-img" alt="Wygenerowany Dyplom VIP 1024x1536 PNG" />
          </div>
        </div>
      </div>
    `;

    this.bindInteractions();

    void fetchAnonymousStats().then((stats) => {
      if (this.destroyed || !stats) return;
      const note = this.root.querySelector<HTMLElement>('#act5-counter-note');
      if (note && (stats.diplomas > 0 || stats.visits > 0)) {
        note.textContent = `Licznik klasy 5A: ${stats.diplomas} wydanych Dyplomów VIP • ${stats.visits} uruchomień`;
        note.hidden = false;
      }
    });
  }

  private showToast(msg: string): void {
    const toast = this.root.querySelector<HTMLElement>('#act5-toast');
    if (!toast) return;
    window.clearTimeout(this.toastTimer);
    toast.textContent = msg;
    toast.classList.add('is-visible');
    this.toastTimer = window.setTimeout(() => {
      toast.classList.remove('is-visible');
    }, 2600);
  }

  private applyCardTilt(normX: number, normY: number): void {
    const card = this.root.querySelector<HTMLElement>('#act5-vip-card');
    if (!card) return;
    const clampedX = Math.max(-1, Math.min(1, normX));
    const clampedY = Math.max(-1, Math.min(1, normY));
    const rotY = clampedX * 11;
    const rotX = -clampedY * 11;
    const holoX = 50 + clampedX * 36;
    const holoY = 50 + clampedY * 36;

    card.style.setProperty('--tilt-x', `${rotX.toFixed(2)}deg`);
    card.style.setProperty('--tilt-y', `${rotY.toFixed(2)}deg`);
    card.style.setProperty('--holo-x', `${holoX.toFixed(1)}%`);
    card.style.setProperty('--holo-y', `${holoY.toFixed(1)}%`);
  }

  private handleOrientation = (ev: DeviceOrientationEvent): void => {
    if (ev.gamma === null || ev.beta === null) return;
    this.gyroActive = true;
    const nx = Math.max(-1, Math.min(1, ev.gamma / 28));
    const ny = Math.max(-1, Math.min(1, (ev.beta - 42) / 28));
    this.applyCardTilt(nx, ny);
  };

  private bindInteractions(): void {
    const card = this.root.querySelector<HTMLElement>('#act5-vip-card');
    const gyroChip = this.root.querySelector<HTMLButtonElement>('#act5-gyro-chip');
    const savePngBtn = this.root.querySelector<HTMLButtonElement>('#act5-save-png-btn');
    const shareLinkBtn = this.root.querySelector<HTMLButtonElement>('#act5-share-link-btn');
    const replayBtn = this.root.querySelector<HTMLButtonElement>('#act5-replay-btn');
    const modal = this.root.querySelector<HTMLElement>('#act5-png-modal');
    const modalClose = this.root.querySelector<HTMLButtonElement>('#act5-png-modal-close');

    // 1. Opcjonalny chip żyroskopu (wyłącznie z kliknięcia gracza + 800 ms sensor fallback)
    gyroChip?.addEventListener('click', async () => {
      this.audio.unlockFromUserGesture();
      const DOE = DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      try {
        if (typeof DOE.requestPermission === 'function') {
          const state = await DOE.requestPermission();
          if (state !== 'granted') {
            this.showToast('Połysk karty działa dotykowo — przesuwaj palcem po Dyplomie!');
            return;
          }
        }
        window.addEventListener('deviceorientation', this.handleOrientation);
        gyroChip.textContent = '✨ Żyroskop aktywny';
        gyroChip.disabled = true;

        window.setTimeout(() => {
          if (!this.gyroActive && !this.destroyed) {
            this.showToast('Brak sensora w tej przeglądarce — aktywny połysk dotykowy!');
          }
        }, 800);
      } catch {
        this.showToast('Połysk reaguje na dotyk palca!');
      }
    });

    // 2. Fallback na pointermove po karcie Dyplomu VIP
    card?.addEventListener('pointermove', (ev: PointerEvent) => {
      if (this.gyroActive) return;
      this.pointerControlling = true;
      const rect = card.getBoundingClientRect();
      const nx = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = ((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      this.applyCardTilt(nx, ny);
    });
    card?.addEventListener('pointerleave', () => {
      this.pointerControlling = false;
    });

    // 3. PRZYCISK 1: Wyłącznie eksport Dyplomu PNG 1024×1536 (3-stopniowa kaskada)
    savePngBtn?.addEventListener('click', async () => {
      this.audio.unlockFromUserGesture();
      this.audio.playSfx('sfx_glitter_burst', 0.65);
      savePngBtn.disabled = true;
      const origLabel = savePngBtn.textContent;
      savePngBtn.textContent = '⏳ Generowanie PNG 1024×1536...';

      try {
        const { dataUrl, file } = await renderDiplomaPng1024x1536(this.telemetry);
        if (this.destroyed) return;

        const openDataUrlModal = () => {
          const img = this.root.querySelector<HTMLImageElement>('#act5-png-modal-img');
          if (img && modal) {
            img.src = dataUrl;
            modal.hidden = false;
          }
        };

        // Krok 1: W osadzonych WebView (WhatsApp/Messenger/Instagram/wv) od razu czysty modal Data URL
        if (isEmbeddedWebView()) {
          openDataUrlModal();
          return;
        }

        // Krok 2: Na urządzeniach mobilnych z obsługą Web Share Level 2 dla plików
        if (
          isMobileTouchDevice() &&
          typeof navigator.share === 'function' &&
          typeof navigator.canShare === 'function' &&
          navigator.canShare({ files: [file] })
        ) {
          try {
            await navigator.share({
              files: [file],
              title: 'Dyplom VIP — e-WULKAN 5A',
            });
            this.showToast('Dyplom VIP PNG gotowy!');
            return;
          } catch (err) {
            if ((err as DOMException)?.name === 'AbortError') return;
            openDataUrlModal();
            return;
          }
        }

        // Krok 3: Pełna przeglądarka — pobranie same-origin <a download> + modal podglądu Data URL PNG
        const blobUrl = URL.createObjectURL(file);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = 'dyplom-ewulkan-5a.png';
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000);
        openDataUrlModal();
        this.showToast('Pobrano dyplom-ewulkan-5a.png (1024×1536)!');
      } catch {
        this.showToast('Nie udało się wygenerować obrazu PNG.');
      } finally {
        if (!this.destroyed) {
          savePngBtn.disabled = false;
          savePngBtn.textContent = origLabel;
        }
      }
    });

    modalClose?.addEventListener('click', () => {
      if (modal) modal.hidden = true;
    });
    modal?.addEventListener('click', (ev) => {
      if (ev.target === modal) modal.hidden = true;
    });

    // 4. PRZYCISK 2: Wyłącznie udostępnianie Linku do Gry (CELOWO BEZ pola `text` dla iOS Safari!)
    shareLinkBtn?.addEventListener('click', async () => {
      this.audio.unlockFromUserGesture();
      this.audio.playSfx('sfx_bar_unlock', 0.65);
      const shareUrl = new URL(import.meta.env.BASE_URL, window.location.origin).href;

      if (isMobileTouchDevice() && typeof navigator.share === 'function') {
        try {
          await navigator.share({
            title: 'e-WULKAN 5A',
            url: shareUrl,
          });
          return;
        } catch (err) {
          if ((err as DOMException)?.name === 'AbortError') return;
        }
      }

      await this.copyUrlFallback(shareUrl);
      this.showToast('Link skopiowany! Wyślij go znajomym z 5A');
    });

    replayBtn?.addEventListener('click', () => {
      this.audio.playSfx('sfx_bar_unlock', 0.7);
      this.callbacks.onReplay();
    });
  }

  private async copyUrlFallback(url: string): Promise<void> {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(url);
        return;
      }
    } catch {
      // Przejdź do fallbacku textarea
    }
    const ta = document.createElement('textarea');
    ta.value = url;
    ta.setAttribute('readonly', 'true');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
    } catch {
      // ignore
    }
    ta.remove();
  }

  private startParallaxLoop(): void {
    const startMs = performance.now();
    const step = (now: number) => {
      if (this.destroyed) return;
      if (!this.gyroActive && !this.pointerControlling) {
        const t = (now - startMs) / 1000;
        const idleX = Math.sin(t * 1.15) * 0.32;
        const idleY = Math.cos(t * 0.85) * 0.24;
        this.applyCardTilt(idleX, idleY);
      }
      this.idleRaf = requestAnimationFrame(step);
    };
    this.idleRaf = requestAnimationFrame(step);
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.idleRaf);
    window.clearTimeout(this.toastTimer);
    window.removeEventListener('deviceorientation', this.handleOrientation);
    this.root.remove();
  }
}
