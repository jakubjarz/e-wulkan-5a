// src/acts/act3/clayWorkshop.ts
// 3-etapowe ręczne lepienie i szkliwienie kota z gliny (Pracownia Ceramiczna Lipków 1792)

import { assetUrl } from '@/core/assets';
import { GLAZES, type GlazeId, type SessionTelemetry } from '@/core/telemetry';
import type { AudioEngine } from '@/audio/AudioEngine';

export interface ClayWorkshopCallbacks {
  onStateChanged: (stageIndex: number, glaze: GlazeId | null, completed: boolean) => void;
  onClose: () => void;
}

export class ClayWorkshopDrawer {
  private el: HTMLElement;
  private audio: AudioEngine;
  private telemetry: SessionTelemetry;
  private callbacks: ClayWorkshopCallbacks;

  private step: 1 | 2 | 3 | 4 = 1; // 1: ugniatanie, 2: formowanie 3 detali, 3: szkliwienie, 4: wypalone!
  private kneadProgress = 0; // 0..100
  private formedParts = new Set<'ears' | 'tail' | 'face'>();
  private chosenGlaze: GlazeId = 'pink_glitter';
  private brushProgress = 0; // 0..100

  constructor(
    parent: HTMLElement,
    audio: AudioEngine,
    telemetry: SessionTelemetry,
    callbacks: ClayWorkshopCallbacks,
    alreadyDone: boolean
  ) {
    this.audio = audio;
    this.telemetry = telemetry;
    this.callbacks = callbacks;
    this.chosenGlaze = telemetry.selectedGlaze;
    if (alreadyDone) {
      this.step = 4;
      this.kneadProgress = 100;
      this.brushProgress = 100;
    }

    this.el = document.createElement('div');
    this.el.className = 'clay-drawer-backdrop';
    this.el.id = 'act3-clay-drawer';
    parent.appendChild(this.el);
    this.render();
  }

  private getPreviewSprite(): string {
    if (this.step === 1) return assetUrl('assets/sprites/clay_cat_stage1_lump.png');
    if (this.step === 2) {
      return this.formedParts.size >= 2
        ? assetUrl('assets/sprites/clay_cat_stage3_raw_bisque.png')
        : assetUrl('assets/sprites/clay_cat_stage2_sculpted.png');
    }
    if (this.step === 3 && this.brushProgress < 50) {
      return assetUrl('assets/sprites/clay_cat_stage3_raw_bisque.png');
    }
    return assetUrl(GLAZES[this.chosenGlaze].catSpritePath);
  }

  private render(): void {
    const glazeSpec = GLAZES[this.chosenGlaze];
    const stepSubtitle =
      this.step === 1
        ? 'Etap 1/3: Ugniataj kulkę gliny okrężnym ruchem palca!'
        : this.step === 2
          ? 'Etap 2/3: Uformuj uszy, ogon i pyszczek 3 pociągnięciami!'
          : this.step === 3
            ? 'Etap 3/3: Wybierz szkliwo i pomaluj figurkę pędzlem!'
            : `Gotowe! Wypalono: ${glazeSpec.label}`;

    this.el.innerHTML = `
      <div class="clay-drawer-card" role="dialog" aria-label="Pracownia Ceramiczna Lipków 1792">
        <div class="clay-drawer-head">
          <div>
            <span class="clay-micro-stamp">LIPKÓW • SZETKIEWICZ 1880</span>
            <h2 class="clay-drawer-title">Pracownia Ceramiczna</h2>
          </div>
          <button type="button" class="clay-close-btn" id="clay-close-btn" aria-label="Zamknij pracownię">✕</button>
        </div>

        <p class="clay-step-desc" id="clay-step-desc">${stepSubtitle}</p>

        <div class="clay-turntable" id="clay-turntable">
          <img
            src="${this.getPreviewSprite()}"
            alt="Gliniany kot z Lipkowa"
            class="clay-preview-img ${this.step === 4 ? 'is-fired' : ''}"
            id="clay-preview-img"
            draggable="false"
          />
          <div class="clay-kiln-flash" id="clay-kiln-flash"></div>
        </div>

        <div class="clay-controls-area" id="clay-controls-area"></div>
      </div>
    `;

    this.el.querySelector('#clay-close-btn')?.addEventListener('click', () => {
      this.callbacks.onClose();
    });

    this.bindStageControls();
  }

  private bindStageControls(): void {
    const area = this.el.querySelector<HTMLElement>('#clay-controls-area');
    const turntable = this.el.querySelector<HTMLElement>('#clay-turntable');
    if (!area || !turntable) return;

    if (this.step === 1) {
      area.innerHTML = `
        <div class="clay-meter-track">
          <div class="clay-meter-fill" id="clay-knead-fill" style="width: ${this.kneadProgress}%"></div>
        </div>
        <p class="clay-touch-tip">Masuj glinę palcem na kole garncarskim powyżej (${Math.round(this.kneadProgress)}%)</p>
      `;

      let down = false;
      let lx = 0;
      let ly = 0;
      const advanceKnead = (delta: number) => {
        this.kneadProgress = Math.min(100, this.kneadProgress + delta);
        const fill = area.querySelector<HTMLElement>('#clay-knead-fill');
        const tip = area.querySelector<HTMLElement>('.clay-touch-tip');
        if (fill) fill.style.width = `${this.kneadProgress}%`;
        if (tip) tip.textContent = `Ugniatanie gliny z Lipkowa: ${Math.round(this.kneadProgress)}%`;

        if (this.kneadProgress >= 100) {
          this.audio.playSfx('sfx_clay_squish', 0.85);
          this.step = 2;
          this.callbacks.onStateChanged(2, null, false);
          this.render();
        }
      };

      turntable.addEventListener('pointerdown', (ev) => {
        down = true;
        lx = ev.clientX;
        ly = ev.clientY;
        try {
          turntable.setPointerCapture(ev.pointerId);
        } catch {
          // ignore
        }
        this.audio.playSfx('sfx_clay_squish', 0.65);
        advanceKnead(35);
      });
      turntable.addEventListener('pointermove', (ev) => {
        if (!down || this.step !== 1) return;
        const dist = Math.hypot(ev.clientX - lx, ev.clientY - ly);
        lx = ev.clientX;
        ly = ev.clientY;
        if (dist > 3) {
          advanceKnead(dist * 0.42);
        }
      });
      turntable.addEventListener('pointerup', () => {
        down = false;
      });
      return;
    }

    if (this.step === 2) {
      const parts: Array<{ key: 'ears' | 'tail' | 'face'; label: string }> = [
        { key: 'ears', label: '🐱 Wyciągnij uszy' },
        { key: 'tail', label: '〰️ Zawiń ogonek' },
        { key: 'face', label: '😺 Wyrzeźb pyszczek' },
      ];

      area.innerHTML = `
        <div class="clay-guides-row">
          ${parts
            .map(
              (p) => `
            <button
              type="button"
              class="clay-guide-btn ${this.formedParts.has(p.key) ? 'is-done' : ''}"
              data-part="${p.key}"
              id="clay-part-${p.key}"
            >
              ${this.formedParts.has(p.key) ? '✓ ' : ''}${p.label}
            </button>
          `
            )
            .join('')}
        </div>
      `;

      const markPart = (partKey: 'ears' | 'tail' | 'face') => {
        if (this.formedParts.has(partKey)) return;
        this.formedParts.add(partKey);
        this.audio.playSfx('sfx_clay_squish', 0.8);
        if (this.formedParts.size >= 3) {
          this.step = 3;
          this.callbacks.onStateChanged(3, null, false);
        }
        this.render();
      };

      area.querySelectorAll<HTMLButtonElement>('.clay-guide-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const k = btn.dataset.part as 'ears' | 'tail' | 'face';
          markPart(k);
        });
      });

      // Przeciągnięcie bezpośrednio po figurce również formuje kolejny detal
      turntable.addEventListener('pointerdown', () => {
        const next = parts.find((p) => !this.formedParts.has(p.key));
        if (next) markPart(next.key);
      });
      return;
    }

    if (this.step === 3) {
      area.innerHTML = `
        <div class="glaze-picker-row">
          <button
            type="button"
            class="glaze-swatch-btn ${this.chosenGlaze === 'pink_glitter' ? 'is-selected' : ''}"
            id="glaze-btn-pink"
          >
            <span class="glaze-dot glaze-dot--pink"></span>
            <span>Różowy Brokat 5A</span>
          </button>
          <button
            type="button"
            class="glaze-swatch-btn ${this.chosenGlaze === 'lipkow_blue' ? 'is-selected' : ''}"
            id="glaze-btn-lipkow"
          >
            <span class="glaze-dot glaze-dot--blue"></span>
            <span>Błękit Lipkowski (Persjarnia 1792)</span>
          </button>
        </div>

        <div class="clay-meter-track">
          <div class="clay-meter-fill clay-meter-fill--glaze" id="clay-glaze-fill" style="width: ${this.brushProgress}%"></div>
        </div>

        <button type="button" class="clay-fire-btn" id="clay-fire-btn">
          🖌️ Nałóż szkliwo i wypal w piecu!
        </button>
      `;

      area.querySelector('#glaze-btn-pink')?.addEventListener('click', () => {
        this.chosenGlaze = 'pink_glitter';
        this.telemetry.selectedGlaze = 'pink_glitter';
        this.render();
      });

      area.querySelector('#glaze-btn-lipkow')?.addEventListener('click', () => {
        this.chosenGlaze = 'lipkow_blue';
        this.telemetry.selectedGlaze = 'lipkow_blue';
        this.render();
      });

      const completeFiring = () => {
        if (this.step === 4) return;
        this.telemetry.selectedGlaze = this.chosenGlaze;
        this.brushProgress = 100;
        this.step = 4;
        this.audio.playSfx('sfx_clay_squish', 0.9);
        this.callbacks.onStateChanged(4, this.chosenGlaze, true);
        this.render();

        const flash = this.el.querySelector<HTMLElement>('#clay-kiln-flash');
        flash?.classList.add('is-flashing');
      };

      area.querySelector('#clay-fire-btn')?.addEventListener('click', completeFiring);

      let brushing = false;
      turntable.addEventListener('pointerdown', (ev) => {
        brushing = true;
        try {
          turntable.setPointerCapture(ev.pointerId);
        } catch {
          // ignore
        }
        this.brushProgress = Math.min(100, this.brushProgress + 40);
        const fill = area.querySelector<HTMLElement>('#clay-glaze-fill');
        if (fill) fill.style.width = `${this.brushProgress}%`;
        const img = this.el.querySelector<HTMLImageElement>('#clay-preview-img');
        if (img && this.brushProgress >= 50) {
          img.src = assetUrl(GLAZES[this.chosenGlaze].catSpritePath);
        }
        if (this.brushProgress >= 100) completeFiring();
      });
      turntable.addEventListener('pointermove', () => {
        if (!brushing || this.step !== 3) return;
        this.brushProgress = Math.min(100, this.brushProgress + 8);
        const fill = area.querySelector<HTMLElement>('#clay-glaze-fill');
        if (fill) fill.style.width = `${this.brushProgress}%`;
        if (this.brushProgress >= 100) completeFiring();
      });
      turntable.addEventListener('pointerup', () => {
        brushing = false;
      });
      return;
    }

    // Step 4 (wypalone — gracz może zmienić szkliwo albo wrócić do Kostki)
    area.innerHTML = `
      <div class="glaze-picker-row">
        <button
          type="button"
          class="glaze-swatch-btn ${this.chosenGlaze === 'pink_glitter' ? 'is-selected' : ''}"
          id="glaze-switch-pink"
        >
          <span class="glaze-dot glaze-dot--pink"></span>
          <span>Różowy Brokat 5A</span>
        </button>
        <button
          type="button"
          class="glaze-swatch-btn ${this.chosenGlaze === 'lipkow_blue' ? 'is-selected' : ''}"
          id="glaze-switch-lipkow"
        >
          <span class="glaze-dot glaze-dot--blue"></span>
          <span>Błękit Lipkowski (1792)</span>
        </button>
      </div>
      <button type="button" class="clay-done-btn" id="clay-done-return-btn">
        ✓ Wróć do Kostki 3D (Szkliwo zapisane!)
      </button>
    `;

    area.querySelector('#glaze-switch-pink')?.addEventListener('click', () => {
      this.chosenGlaze = 'pink_glitter';
      this.telemetry.selectedGlaze = 'pink_glitter';
      this.callbacks.onStateChanged(4, 'pink_glitter', true);
      this.render();
    });
    area.querySelector('#glaze-switch-lipkow')?.addEventListener('click', () => {
      this.chosenGlaze = 'lipkow_blue';
      this.telemetry.selectedGlaze = 'lipkow_blue';
      this.callbacks.onStateChanged(4, 'lipkow_blue', true);
      this.render();
    });
    area.querySelector('#clay-done-return-btn')?.addEventListener('click', () => {
      this.callbacks.onClose();
    });
  }

  public destroy(): void {
    this.el.remove();
  }
}
