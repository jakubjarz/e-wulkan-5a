// src/acts/act2/Act2GlitterScratch.ts
import { ACT_IMAGE_BUNDLES, loadImage, preloadImages } from '@/core/assets';
import { getCappedDpr, releaseCanvas } from '@/core/canvasMemory';
import type { SessionTelemetry } from '@/core/telemetry';
import type { AudioEngine } from '@/audio/AudioEngine';
import { ScratchCoverageGrid } from './scratchGrid';

export interface Act2TransitionSnapshot {
  frontSquareCanvas: HTMLCanvasElement;
  topFlapCanvas: HTMLCanvasElement | null;
  bottomFlapCanvas: HTMLCanvasElement | null;
  viewportWidth: number;
  viewportHeight: number;
}

export interface Act2Callbacks {
  onOpenCube: (snapshot: Act2TransitionSnapshot) => void;
}

export class Act2GlitterScratch {
  private root: HTMLElement;
  private audio: AudioEngine;
  private telemetry: SessionTelemetry;
  private callbacks: Act2Callbacks;
  private grid = new ScratchCoverageGrid();

  private baseCanvas: HTMLCanvasElement | null = null;
  private staffCanvas: HTMLCanvasElement | null = null;
  private glitterCanvas: HTMLCanvasElement | null = null;

  private destroyed = false;
  private unlockReady = false;
  private isOpeningCube = false;
  private autoOpenTimer = 0;
  private youngPlayerFallbackUnlocked = false;
  private fallbackTimer = 0;
  private viewW = 390;
  private viewH = 844;
  private dpr = 1;

  // Zmniejszony, realistyczny rozmiar opuszka palca (~5.5x mniejsza powierzchnia stempla niż wcześniej!)
  private readonly mainRadiusCss = 17;
  private readonly staffRadiusCss = 17 * 0.68; // 0.68x promienia głównego zgodnie z Master Blueprint

  constructor(
    container: HTMLElement,
    audio: AudioEngine,
    telemetry: SessionTelemetry,
    callbacks: Act2Callbacks
  ) {
    this.root = document.createElement('section');
    this.root.id = 'act2-scratch-screen';
    this.root.className = 'act-screen act2-screen';
    this.audio = audio;
    this.telemetry = telemetry;
    this.callbacks = callbacks;
    container.appendChild(this.root);

    // Progresywny, kolejkowany preload zasobów Aktu 3 w tle podczas zdrapywania
    preloadImages(ACT_IMAGE_BUNDLES.act3);
    void this.audio.preloadKeys([
      'loop_a',
      'loop_b',
      'loop_c',
      'sfx_cube_whoosh',
      'sfx_cat_purr_misia',
      'sfx_cat_meow_kuki',
      'sfx_fuse_1905',
      'sfx_clay_squish',
      'sfx_rhythm_hit',
      'sfx_note_crinkle',
    ]);

    this.renderShell();
    void this.initializeLayers();
  }

  private renderShell(): void {
    this.root.innerHTML = `
      <div class="act2-canvas-stack" id="act2-canvas-stack"></div>

      <header class="act2-hud-top">
        <div class="act2-banner-pill">
          <span class="act2-banner-title" id="act2-banner-title">ZDRAP BROKAT W ŚRODKU EKRANU, ŻEBY ODSŁONIĆ KOSTKĘ 5A!</span>
        </div>
        <div class="act2-progress-row">
          <span class="act2-micro-tag">MODUŁ 1846–1916 • PROTOKÓŁ 1998</span>
          <span class="act2-pct-badge" id="act2-pct-badge">Zdrapano: 0%</span>
        </div>
      </header>

      <div class="act2-cta-dock" id="act2-cta-dock">
        <button
          type="button"
          class="open-cube-btn"
          id="act2-open-cube-btn"
          hidden
        >
          ✨ OTWÓRZ KOSTKĘ 5A →
        </button>
      </div>
    `;

    const openBtn = this.root.querySelector<HTMLButtonElement>('#act2-open-cube-btn');
    const onTriggerOpen = (ev: Event) => {
      ev.preventDefault();
      ev.stopPropagation();
      this.handleOpenCube();
    };
    openBtn?.addEventListener('click', onTriggerOpen);
    openBtn?.addEventListener('pointerup', onTriggerOpen);
  }

  private async initializeLayers(): Promise<void> {
    const stack = this.root.querySelector<HTMLElement>('#act2-canvas-stack');
    if (!stack || this.destroyed) return;

    this.viewW = Math.max(320, window.innerWidth || 390);
    this.viewH = Math.max(480, Math.round(window.visualViewport?.height || window.innerHeight || 844));
    this.dpr = getCappedDpr();
    this.grid.configureZone(this.viewW, this.viewH);

    const createFullCanvas = (id: string, zIndex: number): HTMLCanvasElement => {
      const c = document.createElement('canvas');
      c.id = id;
      c.className = 'act2-layer-canvas';
      c.width = Math.round(this.viewW * this.dpr);
      c.height = Math.round(this.viewH * this.dpr);
      c.style.width = `${this.viewW}px`;
      c.style.height = `${this.viewH}px`;
      c.style.zIndex = String(zIndex);
      stack.appendChild(c);
      return c;
    };

    this.baseCanvas = createFullCanvas('act2-layer-metal', 1);
    this.staffCanvas = createFullCanvas('act2-layer-staff', 2);
    this.glitterCanvas = createFullCanvas('act2-layer-glitter', 3);

    this.paintFallbackLayers();

    // Start zsynchronizowanej pary pętli Loop A (pozytywka) + Loop B (dance/rock 5A) w tej samej próbce t0!
    this.audio.startSyncedCrossfadePair('loop_a', 'loop_b');
    this.audio.setEqualPowerMix('loop_a', 'loop_b', 0);

    try {
      const [metalImg, staffImg, glitterImg] = await Promise.all([
        loadImage('assets/textures/act2_metal_base.png'),
        loadImage('assets/textures/act2_music_staff.png'),
        loadImage('assets/textures/act2_glitter_top.png'),
      ]);
      if (this.destroyed) return;
      this.paintLoadedTextures(metalImg, staffImg, glitterImg);
    } catch {
      // Fallback proceduralny już narysowany
    }

    this.bindScratchGestures();

    // Po 18 s obniż próg aktywacji przycisku do ≥45% dla młodszych graczy
    this.fallbackTimer = window.setTimeout(() => {
      if (this.destroyed) return;
      this.youngPlayerFallbackUnlocked = true;
      this.evaluateUnlockThreshold(false);
    }, 18_000);
  }

  private paintFallbackLayers(): void {
    if (!this.baseCanvas || !this.staffCanvas || !this.glitterCanvas) return;
    const w = this.viewW;
    const h = this.viewH;

    const bCtx = this.baseCanvas.getContext('2d');
    if (bCtx) {
      bCtx.save();
      bCtx.scale(this.dpr, this.dpr);
      bCtx.fillStyle = '#141926';
      bCtx.fillRect(0, 0, w, h);
      bCtx.restore();
    }

    const gCtx = this.glitterCanvas.getContext('2d');
    if (gCtx) {
      gCtx.save();
      gCtx.scale(this.dpr, this.dpr);
      const grad = gCtx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#F538A0');
      grad.addColorStop(0.5, '#FF7AC6');
      grad.addColorStop(1, '#D82789');
      gCtx.fillStyle = grad;
      gCtx.fillRect(0, 0, w, h);
      gCtx.restore();
    }
  }

  private paintLoadedTextures(
    metalImg: HTMLImageElement,
    staffImg: HTMLImageElement,
    glitterImg: HTMLImageElement
  ): void {
    if (!this.baseCanvas || !this.staffCanvas || !this.glitterCanvas) return;
    const w = this.viewW;
    const h = this.viewH;
    const sqSize = Math.min(w, h);
    const sqX = (w - sqSize) * 0.5;
    const sqY = (h - sqSize) * 0.5;

    // 1. Spodnia metalowa matryca Kostki: centralny kwadrat W×W odpowiada ścianie +Z Kostki 3D co do piksela!
    const bCtx = this.baseCanvas.getContext('2d');
    if (bCtx) {
      bCtx.save();
      bCtx.scale(this.dpr, this.dpr);
      const bezelGrad = bCtx.createLinearGradient(0, 0, 0, h);
      bezelGrad.addColorStop(0, '#121724');
      bezelGrad.addColorStop(0.5, '#1D2537');
      bezelGrad.addColorStop(1, '#121724');
      bCtx.fillStyle = bezelGrad;
      bCtx.fillRect(0, 0, w, h);

      if (sqY > 2) {
        bCtx.drawImage(metalImg, 0, 0, 1024, 220, sqX, 0, sqSize, sqY);
        bCtx.drawImage(metalImg, 0, 804, 1024, 220, sqX, sqY + sqSize, sqSize, h - (sqY + sqSize));
        bCtx.fillStyle = 'rgba(20, 25, 38, 0.45)';
        bCtx.fillRect(0, 0, w, sqY);
        bCtx.fillRect(0, sqY + sqSize, w, h - (sqY + sqSize));
      }

      bCtx.drawImage(metalImg, sqX, sqY, sqSize, sqSize);

      // Wyraźny grawer mikro-detalu #4 na dolnej ramce centralnego kwadratu
      bCtx.font = '700 11px "Space Mono", monospace';
      bCtx.fillStyle = 'rgba(182, 196, 218, 0.86)';
      bCtx.textAlign = 'center';
      bCtx.fillText('MODUŁ 1846–1916 • PROTOKÓŁ 1998', w * 0.5, sqY + sqSize - 12);
      bCtx.restore();
    }

    // 2. Środkowa warstwa pięciolinii i nut (transparent PNG)
    const sCtx = this.staffCanvas.getContext('2d');
    if (sCtx) {
      sCtx.save();
      sCtx.scale(this.dpr, this.dpr);
      sCtx.clearRect(0, 0, w, h);
      const tile = Math.max(w, sqSize);
      for (let y = -tile * 0.25; y < h; y += tile * 0.85) {
        sCtx.drawImage(staffImg, (w - tile) * 0.5, y, tile, tile);
      }
      sCtx.restore();
    }

    // 3. Wierzchnia warstwa różowego brokatu + delikatna ramka wskazująca centralny kwadrat Kostki
    const gCtx = this.glitterCanvas.getContext('2d');
    if (gCtx) {
      gCtx.save();
      gCtx.scale(this.dpr, this.dpr);
      gCtx.clearRect(0, 0, w, h);
      const tile = Math.max(w, 420);
      for (let y = 0; y < h; y += tile) {
        for (let x = 0; x < w; x += tile) {
          gCtx.drawImage(glitterImg, x, y, tile, tile);
        }
      }

      // Subtelny obrys strefy Kostki pod brokatem, żeby gracz widział gdzie zdrapywać
      const guidePad = sqSize * 0.06;
      gCtx.strokeStyle = 'rgba(255, 244, 250, 0.45)';
      gCtx.lineWidth = 2;
      gCtx.setLineDash([10, 8]);
      gCtx.beginPath();
      gCtx.roundRect(sqX + guidePad, sqY + guidePad, sqSize - guidePad * 2, sqSize - guidePad * 2, 22);
      gCtx.stroke();
      gCtx.setLineDash([]);

      gCtx.fillStyle = 'rgba(20, 25, 38, 0.42)';
      gCtx.beginPath();
      gCtx.roundRect(w * 0.5 - 138, h * 0.5 - 30, 276, 60, 18);
      gCtx.fill();
      gCtx.font = '800 15px "Plus Jakarta Sans", sans-serif';
      gCtx.fillStyle = '#FFF4FA';
      gCtx.textAlign = 'center';
      gCtx.textBaseline = 'middle';
      gCtx.fillText('✨ ZDRAPUJ PALCEM TUTAJ ✨', w * 0.5, h * 0.5);
      gCtx.restore();
    }
  }

  private eraseStrokeSegment(
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    radiusCss: number
  ): void {
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = radiusCss * 2;

    ctx.strokeStyle = 'rgba(0, 0, 0, 0.96)';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    ctx.fillStyle = 'rgba(0, 0, 0, 1)';
    ctx.beginPath();
    ctx.arc(x1, y1, radiusCss * 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private bindScratchGestures(): void {
    const surface = this.glitterCanvas;
    if (!surface) return;

    let isDown = false;
    let prevX = 0;
    let prevY = 0;

    const getLocalPos = (ev: PointerEvent): { x: number; y: number } => {
      const rect = surface.getBoundingClientRect();
      return {
        x: ev.clientX - rect.left,
        y: ev.clientY - rect.top,
      };
    };

    const applyScratch = (x0: number, y0: number, x1: number, y1: number) => {
      if (this.isOpeningCube) return;
      const gCtx = this.glitterCanvas?.getContext('2d');
      const sCtx = this.staffCanvas?.getContext('2d');
      if (gCtx) {
        this.eraseStrokeSegment(gCtx, x0, y0, x1, y1, this.mainRadiusCss);
      }
      if (sCtx) {
        this.eraseStrokeSegment(sCtx, x0, y0, x1, y1, this.staffRadiusCss);
      }

      const progress01 = this.grid.stampSegment(x0, y0, x1, y1, this.mainRadiusCss);
      const pct = Math.min(100, Math.round(progress01 * 100));

      // Mapowanie 0%..78% zdrapania na pełny zakres 0.0..1.0 equal-power crossfade
      const mix01 = Math.min(1, progress01 / 0.78);
      this.audio.setEqualPowerMix('loop_a', 'loop_b', mix01);
      this.audio.playThrottledScratch();

      const badge = this.root.querySelector<HTMLElement>('#act2-pct-badge');
      if (badge) {
        badge.textContent = `Zdrapano: ${pct}%`;
      }
      this.evaluateUnlockThreshold(false);
    };

    surface.addEventListener('pointerdown', (ev: PointerEvent) => {
      this.audio.unlockFromUserGesture();
      if (this.isOpeningCube) return;
      isDown = true;
      const pos = getLocalPos(ev);
      prevX = pos.x;
      prevY = pos.y;
      try {
        surface.setPointerCapture(ev.pointerId);
      } catch {
        // Ignoruj dla syntetycznych zdarzeń
      }
      applyScratch(pos.x, pos.y, pos.x + 0.5, pos.y + 0.5);
    });

    surface.addEventListener('pointermove', (ev: PointerEvent) => {
      if (!isDown || this.isOpeningCube) return;
      const pos = getLocalPos(ev);
      applyScratch(prevX, prevY, pos.x, pos.y);
      prevX = pos.x;
      prevY = pos.y;
    });

    const endStroke = () => {
      if (!isDown) return;
      isDown = false;
      this.evaluateUnlockThreshold(true);
    };

    surface.addEventListener('pointerup', endStroke);
    surface.addEventListener('pointercancel', endStroke);
  }

  private evaluateUnlockThreshold(fingerReleased: boolean): void {
    if (this.isOpeningCube || this.destroyed) return;
    const pct = this.grid.getPercentage();
    const threshold = this.youngPlayerFallbackUnlocked ? 45 : 65;

    if (!this.unlockReady && pct >= threshold) {
      this.unlockReady = true;
      const openBtn = this.root.querySelector<HTMLButtonElement>('#act2-open-cube-btn');
      const bannerTitle = this.root.querySelector<HTMLElement>('#act2-banner-title');
      if (openBtn) {
        openBtn.hidden = false;
        openBtn.classList.add('is-ready');
      }
      if (bannerTitle) {
        bannerTitle.textContent = 'KOSTKA ODSŁONIĘTA! KLIKNIJ PRZYCISK LUB ZDRAP DO KOŃCA!';
      }
    }

    // Automatyczne przejście do Aktu 3 po zdrapaniu brokatu (>= 78% po puszczeniu palca lub >= 85% w trakcie zdrapywania)
    if ((fingerReleased && pct >= 78) || pct >= 85) {
      if (this.autoOpenTimer === 0) {
        const bannerTitle = this.root.querySelector<HTMLElement>('#act2-banner-title');
        if (bannerTitle) {
          bannerTitle.textContent = '✨ BROKAT ZDRAPANY! OTWIERAM KOSTKĘ 3D...';
        }
        this.autoOpenTimer = window.setTimeout(() => {
          this.handleOpenCube();
        }, 320);
      }
    }
  }

  private buildCompositeRegionCanvas(
    srcXCss: number,
    srcYCss: number,
    srcWCss: number,
    srcHCss: number,
    outW: number,
    outH: number
  ): HTMLCanvasElement {
    const out = document.createElement('canvas');
    out.width = outW;
    out.height = outH;
    const ctx = out.getContext('2d');
    if (!ctx) return out;

    const sx = Math.max(0, Math.round(srcXCss * this.dpr));
    const sy = Math.max(0, Math.round(srcYCss * this.dpr));
    const sw = Math.max(1, Math.round(srcWCss * this.dpr));
    const sh = Math.max(1, Math.round(srcHCss * this.dpr));

    for (const layer of [this.baseCanvas, this.staffCanvas, this.glitterCanvas]) {
      if (layer && layer.width > 0 && layer.height > 0) {
        ctx.drawImage(layer, sx, sy, sw, sh, 0, 0, outW, outH);
      }
    }
    return out;
  }

  private handleOpenCube(): void {
    if (this.destroyed || this.isOpeningCube) return;
    this.isOpeningCube = true;
    window.clearTimeout(this.fallbackTimer);
    window.clearTimeout(this.autoOpenTimer);
    this.telemetry.scratchPct = Math.round(this.grid.getPercentage());
    this.audio.playSfx('sfx_cube_whoosh', 0.9);

    const w = this.viewW;
    const h = this.viewH;
    const sqSize = Math.min(w, h);
    const sqX = (w - sqSize) * 0.5;
    const sqY = (h - sqSize) * 0.5;

    // 1. Kompozytowy zrzut centralnego kwadratu 1024x1024 dla frontowej ściany (+Z) Kostki 3D
    const frontSquareCanvas = this.buildCompositeRegionCanvas(sqX, sqY, sqSize, sqSize, 1024, 1024);

    // 2. Klapka górna i dolna UV dopełniające pionowy viewport (H > W) na klatce t = 0
    let topFlapCanvas: HTMLCanvasElement | null = null;
    let bottomFlapCanvas: HTMLCanvasElement | null = null;
    if (sqY > 2) {
      topFlapCanvas = this.buildCompositeRegionCanvas(0, 0, w, sqY, 512, 256);
      bottomFlapCanvas = this.buildCompositeRegionCanvas(
        0,
        sqY + sqSize,
        w,
        h - (sqY + sqSize),
        512,
        256
      );
    }

    // KRYTYCZNE DLA SAFARI / iOS JETSAM: zwolnij wszystkie pełnoekranowe bufory 2D Aktu 2 PRZED startem WebGL!
    this.releaseScreenCanvases();

    this.callbacks.onOpenCube({
      frontSquareCanvas,
      topFlapCanvas,
      bottomFlapCanvas,
      viewportWidth: w,
      viewportHeight: h,
    });
  }

  private releaseScreenCanvases(): void {
    releaseCanvas(this.glitterCanvas);
    releaseCanvas(this.staffCanvas);
    releaseCanvas(this.baseCanvas);
    this.glitterCanvas = null;
    this.staffCanvas = null;
    this.baseCanvas = null;
  }

  public destroy(): void {
    this.destroyed = true;
    window.clearTimeout(this.fallbackTimer);
    window.clearTimeout(this.autoOpenTimer);
    this.releaseScreenCanvases();
    this.root.remove();
  }
}
