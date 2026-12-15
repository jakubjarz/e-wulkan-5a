// src/acts/act4/Act4Arcade.ts
// Pojedynczy lekki ekran Canvas 2D (DPR <= 2): Faza 4A (Skaner Ciszy) + Faza 4B (Parkiet Odbić Zakazów)
// Wyłącznie pozytywny, szpiegowski język + paletka w wybranym kolorze szkliwa z Aktu 3 + releaseCanvas() na wyjściu.

import { ACT_IMAGE_BUNDLES, loadImage, preloadImages } from '@/core/assets';
import { getCappedDpr, releaseCanvas } from '@/core/canvasMemory';
import { GLAZES, type SessionTelemetry } from '@/core/telemetry';
import type { AudioEngine } from '@/audio/AudioEngine';

export interface Act4Callbacks {
  onComplete: () => void;
}

type ScannerLight = 'green' | 'yellow' | 'red';

interface BanDisc {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  label: string;
  color: string;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  glyph?: string;
}

const BAN_LABELS = [
  'ZAKAZ BROKATU',
  'ZERO TAŃCA',
  'TYLKO SZARY',
  'CISZA NA PRZERWIE',
  'BEZ KOTÓW IT',
] as const;

const STATUE_PRAISES = [
  'Perfekcyjny Tryb Posągu!',
  'Zero drgań na radarze!',
  'Kamuflaż Ławkowy 100%!',
] as const;

export class Act4Arcade {
  private root: HTMLElement;
  private audio: AudioEngine;
  private telemetry: SessionTelemetry;
  private callbacks: Act4Callbacks;

  private canvas: HTMLCanvasElement | null = null;
  private rafId = 0;
  private lastFrameMs = performance.now();
  private destroyed = false;

  private viewW = 390;
  private viewH = 844;
  private dpr = 1;

  // Obrazy sprajtów
  private eyeGreenImg: HTMLImageElement | null = null;
  private eyeRedImg: HTMLImageElement | null = null;
  private paddleImg: HTMLImageElement | null = null;

  // Stan Fazy 4A (Skaner Ciszy) vs Fazy 4B (Parkiet Odbić)
  private phase: '4A' | '4B' = '4A';
  private energyPct = 0;
  private scannerState: ScannerLight = 'green';
  private stateTimerSec = 0;
  private greenDurationSec = 2.6;
  private readonly yellowWarningSec = 0.65; // Dokładnie 0,65 s ostrzeżenia przed czerwonym światłem
  private readonly redDurationSec = 1.65;
  private redCatchCooldownSec = 0;
  private redCleanCycle = true;
  private praiseIdx = 0;

  // Stan Fazy 4B (Parkiet Odbić Zakazów)
  private paddleX = 195;
  private readonly paddleWidth = 128;
  private readonly paddleHeight = 32;
  private discs: BanDisc[] = [];
  private particles: SparkParticle[] = [];
  private spawnTimerSec = 0.25;
  private banIndex = 0;
  private currentCombo = 0;
  private readonly targetBounces = 8;
  private toastText = '';
  private toastTimerSec = 0;

  constructor(
    container: HTMLElement,
    audio: AudioEngine,
    telemetry: SessionTelemetry,
    callbacks: Act4Callbacks
  ) {
    this.root = document.createElement('section');
    this.root.id = 'act4-arcade-screen';
    this.root.className = 'act-screen act4-screen';
    this.audio = audio;
    this.telemetry = telemetry;
    this.callbacks = callbacks;

    this.telemetry.scannerCaught = 0;
    this.telemetry.pingpongHits = 0;
    this.telemetry.pingpongMaxCombo = 0;

    container.appendChild(this.root);

    // Preload zasobów Aktu 5 w tle podczas gry w Akcie 4
    preloadImages(ACT_IMAGE_BUNDLES.act5);
    void this.audio.preloadKeys(['loop_c', 'loop_d', 'sfx_scanner_alert', 'sfx_paddle_ceramic']);
    this.audio.startSingleLoop('loop_c', 0.8);

    this.renderShell();
    void this.loadSprites();
    this.initCanvas();
  }

  private renderShell(): void {
    const glazeSpec = GLAZES[this.telemetry.selectedGlaze];
    this.root.innerHTML = `
      <header class="act4-hud-top">
        <div class="act4-hud-row">
          <span class="act4-micro-hud" id="act4-micro-hud">QUO VADIS, KURSORZE? • TRYB 1896</span>
          <span class="act4-glaze-chip" id="act4-glaze-chip" style="--glaze-hex: ${glazeSpec.primaryHex}">
            ${glazeSpec.label}
          </span>
        </div>
        <div class="act4-phase-banner" id="act4-phase-banner">
          RYTM ON — STUKAJ LUB PRZESUWAJ PALCEM!
        </div>
      </header>

      <div class="act4-canvas-wrap" id="act4-canvas-wrap"></div>
    `;
  }

  private async loadSprites(): Promise<void> {
    const glazeSpec = GLAZES[this.telemetry.selectedGlaze];
    try {
      const [green, red, paddle] = await Promise.all([
        loadImage('assets/sprites/scanner_eye_green.png'),
        loadImage('assets/sprites/scanner_eye_red.png'),
        loadImage(glazeSpec.paddleSpritePath),
      ]);
      if (this.destroyed) return;
      this.eyeGreenImg = green;
      this.eyeRedImg = red;
      this.paddleImg = paddle;
    } catch {
      // Proceduralny rysunek awaryjny w draw() zapewnia ciągłość gry
    }
  }

  private initCanvas(): void {
    const wrap = this.root.querySelector<HTMLElement>('#act4-canvas-wrap');
    if (!wrap) return;

    this.viewW = Math.max(320, window.innerWidth || 390);
    this.viewH = Math.max(520, window.innerHeight || 844);
    this.dpr = getCappedDpr();
    this.paddleX = this.viewW * 0.5;

    const c = document.createElement('canvas');
    c.id = 'act4-arcade-canvas';
    c.className = 'act4-canvas';
    c.width = Math.round(this.viewW * this.dpr);
    c.height = Math.round(this.viewH * this.dpr);
    c.style.width = `${this.viewW}px`;
    c.style.height = `${this.viewH}px`;
    wrap.appendChild(c);
    this.canvas = c;

    this.bindInput(c);
    window.addEventListener('resize', this.handleResize);

    this.lastFrameMs = performance.now();
    const loop = (now: number) => {
      if (this.destroyed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
      this.lastFrameMs = now;
      this.update(dt);
      this.draw();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  private handleResize = (): void => {
    if (this.destroyed || !this.canvas) return;
    this.viewW = Math.max(320, window.innerWidth || 390);
    this.viewH = Math.max(520, window.innerHeight || 844);
    this.dpr = getCappedDpr();
    this.canvas.width = Math.round(this.viewW * this.dpr);
    this.canvas.height = Math.round(this.viewH * this.dpr);
    this.canvas.style.width = `${this.viewW}px`;
    this.canvas.style.height = `${this.viewH}px`;
    this.paddleX = Math.min(this.viewW - 60, Math.max(60, this.paddleX));
  };

  private setBanner(text: string, mode: 'green' | 'yellow' | 'red' | 'arcade'): void {
    const banner = this.root.querySelector<HTMLElement>('#act4-phase-banner');
    if (!banner) return;
    banner.textContent = text;
    banner.dataset.mode = mode;
  }

  private showCanvasToast(text: string, sec = 1.35): void {
    this.toastText = text;
    this.toastTimerSec = sec;
  }

  private bindInput(c: HTMLCanvasElement): void {
    let down = false;
    let lastX = 0;
    let lastY = 0;

    const handleActivity4A = (x: number, y: number, deltaBoost: number) => {
      if (this.scannerState === 'red') {
        if (this.redCatchCooldownSec <= 0) {
          this.redCatchCooldownSec = 0.65;
          this.redCleanCycle = false;
          this.telemetry.scannerCaught += 1;
          this.energyPct = Math.max(0, this.energyPct - 10);
          this.audio.playSfx('sfx_scanner_alert', 0.85);
          this.showCanvasToast('Radar złapał stukot trampka! (-10%)', 1.3);
        }
        return;
      }

      // Zielone lub żółte światło — ładujemy Energię 5A!
      this.energyPct = Math.min(100, this.energyPct + deltaBoost);
      this.spawnParticles(x, y, 3, '#81C995', '♪');

      if (this.energyPct >= 100) {
        this.enterPhase4B();
      }
    };

    const movePaddle4B = (clientX: number) => {
      const rect = c.getBoundingClientRect();
      const localX = clientX - rect.left;
      const half = this.paddleWidth * 0.5 + 8;
      this.paddleX = Math.max(half, Math.min(this.viewW - half, localX));
    };

    c.addEventListener('pointerdown', (ev: PointerEvent) => {
      this.audio.unlockFromUserGesture();
      down = true;
      const rect = c.getBoundingClientRect();
      lastX = ev.clientX - rect.left;
      lastY = ev.clientY - rect.top;
      try {
        c.setPointerCapture(ev.pointerId);
      } catch {
        // ignore
      }

      if (this.phase === '4A') {
        handleActivity4A(lastX, lastY, 11.5);
      } else {
        movePaddle4B(ev.clientX);
      }
    });

    c.addEventListener('pointermove', (ev: PointerEvent) => {
      const rect = c.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;

      if (this.phase === '4B') {
        if (down || ev.pointerType === 'mouse') {
          movePaddle4B(ev.clientX);
        }
        return;
      }

      if (!down) return;
      const moved = Math.hypot(x - lastX, y - lastY);
      if (moved >= 7) {
        lastX = x;
        lastY = y;
        handleActivity4A(x, y, Math.min(6.5, moved * 0.18));
      }
    });

    const endPtr = () => {
      down = false;
    };
    c.addEventListener('pointerup', endPtr);
    c.addEventListener('pointercancel', endPtr);
  }

  private enterPhase4B(): void {
    if (this.phase === '4B') return;
    this.phase = '4B';
    this.audio.playSfx('sfx_bar_unlock', 0.9);
    const glazeSpec = GLAZES[this.telemetry.selectedGlaze];
    this.setBanner(
      `PARKIET ODBIĆ: ODBIJ 8 ZAKAZÓW (0/${this.targetBounces})!`,
      'arcade'
    );
    this.showCanvasToast(`Skaner przeciążony! Paletka: ${glazeSpec.label}`, 1.8);
    this.spawnBanDisc();
  }

  private spawnBanDisc(): void {
    const label = BAN_LABELS[this.banIndex % BAN_LABELS.length]!;
    this.banIndex += 1;
    const margin = 64;
    const x = margin + Math.random() * Math.max(40, this.viewW - margin * 2);
    const dir = Math.random() < 0.5 ? -1 : 1;
    this.discs.push({
      x,
      y: 122,
      vx: dir * (75 + Math.random() * 65),
      vy: 235 + Math.random() * 55,
      radius: 36,
      label,
      color: this.banIndex % 2 === 0 ? '#F538A0' : '#12B5CB',
    });
  }

  private spawnParticles(
    x: number,
    y: number,
    count: number,
    color: string,
    glyph?: string
  ): void {
    for (let i = 0; i < count; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 130;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        life: 0.75,
        color,
        glyph,
      });
    }
  }

  private getPaddleCenterY(): number {
    // Paletka uniesiona 68 px ponad dolny pasek Home Indicator
    return this.viewH - 86;
  }

  private update(dt: number): void {
    if (this.toastTimerSec > 0) {
      this.toastTimerSec = Math.max(0, this.toastTimerSec - dt);
    }

    // Aktualizacja cząsteczek
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i]!;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }

    if (this.phase === '4A') {
      if (this.redCatchCooldownSec > 0) {
        this.redCatchCooldownSec = Math.max(0, this.redCatchCooldownSec - dt);
      }

      this.stateTimerSec += dt;
      if (this.scannerState === 'green' && this.stateTimerSec >= this.greenDurationSec) {
        this.scannerState = 'yellow';
        this.stateTimerSec = 0;
        this.audio.playSfx('sfx_scanner_alert', 0.65);
        this.setBanner('UWAGA — SKANER ZARAZ PATRZY!', 'yellow');
      } else if (this.scannerState === 'yellow' && this.stateTimerSec >= this.yellowWarningSec) {
        this.scannerState = 'red';
        this.stateTimerSec = 0;
        this.redCleanCycle = true;
        this.setBanner('TRYB POSĄGU — ZASTYGNIJ!', 'red');
      } else if (this.scannerState === 'red' && this.stateTimerSec >= this.redDurationSec) {
        if (this.redCleanCycle) {
          const praise = STATUE_PRAISES[this.praiseIdx % STATUE_PRAISES.length]!;
          this.praiseIdx += 1;
          this.showCanvasToast(praise, 1.25);
        }
        this.scannerState = 'green';
        this.stateTimerSec = 0;
        this.greenDurationSec = 2.3 + Math.random() * 0.7;
        this.setBanner('RYTM ON — RUSZAJ SIĘ!', 'green');
      }
      return;
    }

    // Faza 4B: Parkiet Odbić Zakazów w rytmie 120 BPM (co 1.0 s = 2 beaty)
    const glazeSpec = GLAZES[this.telemetry.selectedGlaze];
    this.spawnTimerSec -= dt;
    if (this.spawnTimerSec <= 0 && this.discs.length < 3) {
      this.spawnTimerSec = 0.95;
      this.spawnBanDisc();
    }

    const paddleY = this.getPaddleCenterY();
    const halfW = this.paddleWidth * 0.5;
    const halfH = this.paddleHeight * 0.5;

    for (let i = this.discs.length - 1; i >= 0; i -= 1) {
      const d = this.discs[i]!;
      d.x += d.vx * dt;
      d.y += d.vy * dt;

      if (d.x - d.radius < 14) {
        d.x = 14 + d.radius;
        d.vx = Math.abs(d.vx);
      } else if (d.x + d.radius > this.viewW - 14) {
        d.x = this.viewW - 14 - d.radius;
        d.vx = -Math.abs(d.vx);
      }

      // Kolizja z ceramiczną paletką
      const hitX = Math.abs(d.x - this.paddleX) <= halfW + d.radius * 0.85;
      const hitY = d.y + d.radius >= paddleY - halfH && d.y - d.radius <= paddleY + halfH;
      if (d.vy > 0 && hitX && hitY) {
        this.discs.splice(i, 1);
        this.telemetry.pingpongHits += 1;
        this.currentCombo += 1;
        if (this.currentCombo > this.telemetry.pingpongMaxCombo) {
          this.telemetry.pingpongMaxCombo = this.currentCombo;
        }

        this.audio.playSfx('sfx_paddle_ceramic', 0.9);
        this.spawnParticles(d.x, paddleY - 12, 10, glazeSpec.sparkleHex, '♫');
        this.spawnParticles(d.x, paddleY - 8, 6, glazeSpec.primaryHex);

        this.setBanner(
          `PARKIET ODBIĆ: ODBITO ${this.telemetry.pingpongHits}/${this.targetBounces}!`,
          'arcade'
        );

        if (this.currentCombo >= 3) {
          this.showCanvasToast(`PAROL KAWALERSKI! COMBO ×${this.currentCombo}`, 1.2);
        }

        if (this.telemetry.pingpongHits >= this.targetBounces) {
          this.completeAct4();
          return;
        }
        continue;
      }

      // Przepuszczenie dysku zeruje wyłącznie bieżące combo bez utraty żyć
      if (d.y - d.radius > this.viewH + 20) {
        this.discs.splice(i, 1);
        this.currentCombo = 0;
      }
    }
  }

  private draw(): void {
    if (!this.canvas) return;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;

    const w = this.viewW;
    const h = this.viewH;
    const glazeSpec = GLAZES[this.telemetry.selectedGlaze];

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Tło parkietu szkolnego 5A
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#141926');
    bg.addColorStop(0.6, '#1B2336');
    bg.addColorStop(1, '#131824');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    if (this.phase === '4A') {
      this.drawPhase4A(ctx, w, h);
    } else {
      this.drawPhase4B(ctx, w, h, glazeSpec.primaryHex, glazeSpec.sparkleHex);
    }

    // Cząsteczki nut i iskier
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 0.75));
      ctx.fillStyle = p.color;
      if (p.glyph) {
        ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(p.glyph, p.x, p.y);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // Mikro-toast na płótnie
    if (this.toastTimerSec > 0 && this.toastText) {
      ctx.fillStyle = 'rgba(20, 25, 38, 0.92)';
      ctx.strokeStyle = glazeSpec.primaryHex;
      ctx.lineWidth = 2;
      const boxW = Math.min(w - 32, 332);
      const boxX = (w - boxW) * 0.5;
      const boxY = h * 0.5 - 24;
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, 46, 14);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFF4FA';
      ctx.font = '800 14px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.toastText, w * 0.5, boxY + 23);
    }

    ctx.restore();
  }

  private drawPhase4A(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    // Wiązka stożkowa Skanera Ciszy
    const beamColor =
      this.scannerState === 'green'
        ? 'rgba(129, 201, 149, 0.20)'
        : this.scannerState === 'yellow'
          ? 'rgba(252, 201, 52, 0.25)'
          : 'rgba(217, 48, 37, 0.27)';

    ctx.fillStyle = beamColor;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 165);
    ctx.lineTo(16, h - 70);
    ctx.lineTo(w - 16, h - 70);
    ctx.closePath();
    ctx.fill();

    // Oko Skanera Ciszy
    const eyeImg = this.scannerState === 'red' ? this.eyeRedImg : this.eyeGreenImg;
    const eyeSize = 136;
    if (eyeImg) {
      ctx.drawImage(eyeImg, w * 0.5 - eyeSize * 0.5, 96, eyeSize, eyeSize);
    } else {
      ctx.fillStyle =
        this.scannerState === 'red'
          ? '#D93025'
          : this.scannerState === 'yellow'
            ? '#FCC934'
            : '#81C995';
      ctx.beginPath();
      ctx.arc(w * 0.5, 164, 48, 0, Math.PI * 2);
      ctx.fill();
    }

    // Strefa dotykowa parkietu + Pasek Energii 5A
    const padTop = 264;
    const padH = h - padTop - 115;
    ctx.strokeStyle =
      this.scannerState === 'red'
        ? '#D93025'
        : this.scannerState === 'yellow'
          ? '#FCC934'
          : '#81C995';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.roundRect(24, padTop, w - 48, Math.max(160, padH), 22);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    const centerMsg =
      this.scannerState === 'green'
        ? '💃 STUKAJ / MACHAJ PALCEM PO PARKIECIE!'
        : this.scannerState === 'yellow'
          ? '⚠️ 0,65 s — PRZYGOTUJ TRYB POSĄGU!'
          : '🗿 TRYB POSĄGU — NIE RUSZAJ PALCEM!';
    ctx.fillText(centerMsg, w * 0.5, padTop + Math.max(160, padH) * 0.48);

    // Pasek Energii 5A u dołu
    const barW = w - 56;
    const barX = 28;
    const barY = h - 78;
    ctx.fillStyle = '#2A3348';
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, 28, 14);
    ctx.fill();

    const fillW = Math.max(0, (barW * this.energyPct) / 100);
    if (fillW > 2) {
      const g = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      g.addColorStop(0, '#12B5CB');
      g.addColorStop(1, '#F538A0');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(barX, barY, fillW, 28, 14);
      ctx.fill();
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 13px "Space Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`ENERGIA 5A: ${Math.round(this.energyPct)}%`, w * 0.5, barY + 14);
  }

  private drawPhase4B(
    ctx: CanvasRenderingContext2D,
    w: number,
    _h: number,
    primaryHex: string,
    sparkleHex: string
  ): void {
    // Spadające dyski zakazów
    for (const d of this.discs) {
      ctx.fillStyle = '#232C40';
      ctx.strokeStyle = d.color;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 10px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const words = d.label.split(' ');
      if (words.length >= 2) {
        ctx.fillText(words[0]!, d.x, d.y - 6);
        ctx.fillText(words.slice(1).join(' '), d.x, d.y + 7);
      } else {
        ctx.fillText(d.label, d.x, d.y);
      }
    }

    // Ceramiczna paletka uniesiona 68 px ponad Home Indicator w kolorze szkliwa z Aktu 3!
    const py = this.getPaddleCenterY();
    const pw = this.paddleWidth;
    const ph = this.paddleHeight;

    // Poświata szkliwa pod paletką
    ctx.fillStyle = primaryHex;
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.roundRect(this.paddleX - pw * 0.52, py - ph * 0.5 + 6, pw * 1.04, ph, 18);
    ctx.fill();
    ctx.globalAlpha = 1;

    if (this.paddleImg) {
      ctx.drawImage(this.paddleImg, this.paddleX - pw * 0.5, py - ph * 0.85, pw, ph * 1.7);
    } else {
      ctx.fillStyle = primaryHex;
      ctx.strokeStyle = sparkleHex;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(this.paddleX - pw * 0.5, py - ph * 0.5, pw, ph, 16);
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(182, 196, 218, 0.8)';
    ctx.font = '700 11px "Space Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      `PRZESUWAJ CERAMICZNĄ PALETKĘ PALCEM • COMBO ×${this.currentCombo}`,
      w * 0.5,
      py + 40
    );
  }

  private completeAct4(): void {
    if (this.destroyed) return;
    this.releaseAll();
    this.callbacks.onComplete();
  }

  private releaseAll(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    releaseCanvas(this.canvas);
    this.canvas = null;
    this.root.remove();
  }

  public destroy(): void {
    this.releaseAll();
  }
}
