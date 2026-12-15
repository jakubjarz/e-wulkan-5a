// src/core/GameDirector.ts
import { ACT_IMAGE_BUNDLES, preloadImages } from '@/core/assets';
import {
  createInitialTelemetry,
  type GlazeId,
  type SessionTelemetry,
} from '@/core/telemetry';
import { AudioEngine } from '@/audio/AudioEngine';
import { Act0BootBar } from '@/acts/act0/Act0BootBar';
import { Act1AlgorithmFight } from '@/acts/act1/Act1AlgorithmFight';
import {
  Act2GlitterScratch,
  type Act2TransitionSnapshot,
} from '@/acts/act2/Act2GlitterScratch';
import { Act4Arcade } from '@/acts/act4/Act4Arcade';
import { Act5Diploma } from '@/acts/act5/Act5Diploma';

interface DestroyableAct {
  destroy(): void;
}

export class GameDirector {
  private readonly container: HTMLElement;
  private readonly audio = new AudioEngine();
  private telemetry: SessionTelemetry = createInitialTelemetry();
  private currentAct: DestroyableAct | null = null;

  constructor(container: HTMLElement) {
    this.container = container;
    preloadImages(ACT_IMAGE_BUNDLES.act0);
  }

  public start(): void {
    // Skróty ?act= i ?glaze= aktywne WYŁĄCZNIE w trybie deweloperskim (import.meta.env.DEV)
    if (import.meta.env.DEV) {
      const params = new URLSearchParams(window.location.search);
      const glazeParam = params.get('glaze');
      if (glazeParam === 'pink_glitter' || glazeParam === 'lipkow_blue') {
        this.telemetry.selectedGlaze = glazeParam as GlazeId;
      }

      const actParam = params.get('act');
      if (actParam === '1') {
        this.mountAct1();
        return;
      }
      if (actParam === '2') {
        this.mountAct2();
        return;
      }
      if (actParam === '3') {
        void this.mountAct3(null);
        return;
      }
      if (actParam === '4') {
        this.mountAct4();
        return;
      }
      if (actParam === '5') {
        this.mountAct5();
        return;
      }
    }

    this.mountAct0();
  }

  private clearCurrentAct(): void {
    if (this.currentAct) {
      this.currentAct.destroy();
      this.currentAct = null;
    }
    this.container.innerHTML = '';
  }

  private mountAct0(): void {
    this.clearCurrentAct();
    this.telemetry = createInitialTelemetry();
    this.currentAct = new Act0BootBar(this.container, this.audio, this.telemetry, {
      onComplete: () => this.mountAct1(),
    });
  }

  private mountAct1(): void {
    this.clearCurrentAct();
    this.currentAct = new Act1AlgorithmFight(
      this.container,
      this.audio,
      this.telemetry,
      {
        onComplete: () => this.mountAct2(),
      }
    );
  }

  private mountAct2(): void {
    this.clearCurrentAct();
    this.currentAct = new Act2GlitterScratch(
      this.container,
      this.audio,
      this.telemetry,
      {
        onOpenCube: (snapshot) => {
          void this.mountAct3(snapshot);
        },
      }
    );
  }

  private async mountAct3(snapshot: Act2TransitionSnapshot | null): Promise<void> {
    this.clearCurrentAct();
    try {
      // Leniwe ładowanie paczki Three.js r187 (z jednokrotnym ponowieniem przy chwilowym zakłóceniu sieci)
      let mod: typeof import('@/acts/act3/Act3Cube');
      try {
        mod = await import('@/acts/act3/Act3Cube');
      } catch {
        await new Promise((r) => window.setTimeout(r, 300));
        mod = await import('@/acts/act3/Act3Cube');
      }
      this.currentAct = new mod.Act3Cube(
        this.container,
        this.audio,
        this.telemetry,
        snapshot,
        {
          onEnterCore: () => this.mountAct4(),
        }
      );
    } catch (err) {
      console.warn('Fallback przejścia do Aktu 4 po braku WebGL:', err);
      this.mountAct4();
    }
  }

  private mountAct4(): void {
    this.clearCurrentAct();
    this.currentAct = new Act4Arcade(this.container, this.audio, this.telemetry, {
      onComplete: () => this.mountAct5(),
    });
  }

  private mountAct5(): void {
    this.clearCurrentAct();
    this.currentAct = new Act5Diploma(this.container, this.audio, this.telemetry, {
      onReplay: () => this.mountAct0(),
    });
  }
}
