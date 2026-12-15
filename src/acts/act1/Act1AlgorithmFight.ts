// src/acts/act1/Act1AlgorithmFight.ts
import { ACT_IMAGE_BUNDLES, preloadImages } from '@/core/assets';
import type { SessionTelemetry } from '@/core/telemetry';
import type { AudioEngine } from '@/audio/AudioEngine';

export interface Act1Callbacks {
  onComplete: () => void;
}

export class Act1AlgorithmFight {
  private root: HTMLElement;
  private audio: AudioEngine;
  private telemetry: SessionTelemetry;
  private callbacks: Act1Callbacks;
  private destroyed = false;
  private timers: number[] = [];
  private temptationRaf = 0;

  constructor(
    container: HTMLElement,
    audio: AudioEngine,
    telemetry: SessionTelemetry,
    callbacks: Act1Callbacks
  ) {
    this.root = document.createElement('section');
    this.root.id = 'act1-bot-screen';
    this.root.className = 'act-screen act1-screen';
    this.audio = audio;
    this.telemetry = telemetry;
    this.callbacks = callbacks;
    container.appendChild(this.root);

    // Start pętli pozytywki ("sztywny dziennik") + dogranie zasobów Aktu 2/3 w tle
    this.audio.startSingleLoop('loop_a', 0.72);
    preloadImages(ACT_IMAGE_BUNDLES.act2);
    this.render();
  }

  private schedule(fn: () => void, ms: number): void {
    const id = window.setTimeout(() => {
      if (!this.destroyed) fn();
    }, ms);
    this.timers.push(id);
  }

  private render(): void {
    this.root.innerHTML = `
      <header class="sys-topbar">
        <span class="sys-build-tag">LITWOS-OS v5A • SEKTOR 05-082</span>
        <span class="bot-status-pill" id="act1-bot-pill">DZIENNIKO-BOT 5A: AKTYWNY</span>
      </header>

      <div class="bot-terminal" id="act1-terminal">
        <div class="bot-header-card">
          <div class="bot-avatar" id="act1-bot-avatar" aria-hidden="true">🤖</div>
          <div class="bot-header-meta">
            <h1 class="bot-name">Dzienniko-Bot 5A</h1>
            <p class="bot-role">Algorytm Sztywnego Regulaminu</p>
          </div>
        </div>

        <div class="bot-chat-feed" id="act1-chat-feed" aria-live="polite"></div>

        <div class="bot-actions-dock" id="act1-actions-dock"></div>
      </div>

      <div class="glitter-burst-overlay" id="act1-burst-overlay" hidden></div>
    `;

    this.runRound1();
  }

  private appendBubble(sender: 'bot' | 'player' | 'error', text: string): void {
    const feed = this.root.querySelector<HTMLElement>('#act1-chat-feed');
    if (!feed) return;
    const item = document.createElement('div');
    item.className = `chat-bubble chat-bubble--${sender}`;
    item.textContent = text;
    feed.appendChild(item);
    feed.scrollTop = feed.scrollHeight;
  }

  private setChoiceButtons(
    choices: ReadonlyArray<{ id: string; label: string; variant?: 'primary' | 'muted'; onSelect: () => void }>
  ): void {
    const dock = this.root.querySelector<HTMLElement>('#act1-actions-dock');
    if (!dock) return;
    dock.innerHTML = '';

    for (const choice of choices) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = choice.id;
      btn.className = `bot-choice-btn ${choice.variant === 'muted' ? 'bot-choice-btn--muted' : ''}`;
      btn.textContent = choice.label;
      btn.addEventListener('click', () => {
        dock.innerHTML = '';
        choice.onSelect();
      });
      dock.appendChild(btn);
    }
  }

  private triggerBotGlitch(): void {
    const terminal = this.root.querySelector<HTMLElement>('#act1-terminal');
    terminal?.classList.remove('is-glitching');
    void terminal?.offsetWidth;
    terminal?.classList.add('is-glitching');
    this.audio.playSfx('sfx_bot_bleep', 0.8);
  }

  private runRound1(): void {
    this.audio.playSfx('sfx_bot_bleep', 0.65);
    this.appendBubble(
      'bot',
      'Wykryto nadmiar rytmu! Przełączam 5A na tryb: Monotonne Kserówki.'
    );

    this.setChoiceButtons([
      {
        id: 'act1-r1-music-class',
        label: '🎵 Hej, jesteśmy klasą muzyczną!',
        onSelect: () => this.handleRound1Reply('Hej, jesteśmy klasą muzyczną!'),
      },
      {
        id: 'act1-r1-check-plan',
        label: '🎶 Sprawdź plan — tu gra muzyka!',
        onSelect: () => this.handleRound1Reply('Sprawdź plan — tu gra muzyka!'),
      },
    ]);
  }

  private handleRound1Reply(replyText: string): void {
    this.appendBubble('player', replyText);
    this.schedule(() => {
      this.triggerBotGlitch();
      // Mikro-detal #3: 1879 — publikacja noweli "Janko Muzykant" przez Henryka Sienkiewicza (Litwosa)
      this.appendBubble('error', 'ERR #1879: PROTO_JANKO_MUZYKANT_OVERRIDE');
      this.schedule(() => this.runRound2(), 520);
    }, 260);
  }

  private runRound2(): void {
    this.appendBubble(
      'bot',
      'Odwołuję Turniej Tańca! Parkiet służy wyłącznie do chodzenia gęsiego!'
    );

    this.setChoiceButtons([
      {
        id: 'act1-r2-save-dance',
        label: '💃 Ratujemy Turniej Tańca 5A!',
        onSelect: () => this.handleRound2Reply('Ratujemy Turniej Tańca 5A!', true),
      },
      {
        id: 'act1-r2-floor-ours',
        label: '🕺 Parkiet jest nasz — włączaj beat!',
        onSelect: () => this.handleRound2Reply('Parkiet jest nasz — włączaj beat!', true),
      },
      {
        id: 'act1-r2-quiet-joke',
        label: '🤫 A może jednak cisza?',
        variant: 'muted',
        onSelect: () => this.handleRound2Reply('A może jednak cisza?', false),
      },
    ]);
  }

  private handleRound2Reply(replyText: string, wonMusicFight: boolean): void {
    this.telemetry.musicFightWon = wonMusicFight;
    this.appendBubble('player', replyText);

    this.schedule(() => {
      this.triggerBotGlitch();
      if (wonMusicFight) {
        this.appendBubble(
          'bot',
          'BŁĄD REGULAMINU! Uruchamiam awaryjną blokadę anty-imprezową!'
        );
      } else {
        this.appendBubble(
          'bot',
          'Miła próba, ale czujniki i tak wykryły brokat! Włączam blokadę!'
        );
      }
      this.schedule(() => this.runRound3Temptation(), 450);
    }, 260);
  }

  private runRound3Temptation(): void {
    const dock = this.root.querySelector<HTMLElement>('#act1-actions-dock');
    const pill = this.root.querySelector<HTMLElement>('#act1-bot-pill');
    if (!dock) return;

    if (pill) {
      pill.textContent = 'ALARM BROKATOWY!';
      pill.classList.add('is-alert');
    }

    const temptationStartMs = performance.now();
    const maxWaitMs = 4500;
    let resolved = false;

    dock.innerHTML = `
      <div class="temptation-wrap">
        <button type="button" class="temptation-btn" id="act1-temptation-btn">
          <span class="temptation-btn-main">NIE KLIKAJ: BROKAT ALARMOWY ✨</span>
          <span class="temptation-btn-timer" id="act1-temptation-timer">Bezpiecznik wytrzyma jeszcze 4,5 s...</span>
        </button>
      </div>
    `;

    const btn = dock.querySelector<HTMLButtonElement>('#act1-temptation-btn');
    const timerLabel = dock.querySelector<HTMLElement>('#act1-temptation-timer');

    const detonateIntoAct2 = (clicked: boolean, elapsedMs: number) => {
      if (resolved || this.destroyed) return;
      resolved = true;
      cancelAnimationFrame(this.temptationRaf);

      this.telemetry.temptationClicked = clicked;
      this.telemetry.temptationWaitMs = Math.min(maxWaitMs, Math.max(80, Math.round(elapsedMs)));

      if (!clicked) {
        this.appendBubble(
          'bot',
          'Stalowe nerwy przez 4,5 s! O nie — bezpiecznik brokatowy pęka sam!'
        );
      }

      this.audio.playSfx('sfx_glitter_burst', 0.92);
      this.playGlitterFloodTransition();
    };

    btn?.addEventListener('click', () => {
      detonateIntoAct2(true, performance.now() - temptationStartMs);
    });

    const tick = (now: number) => {
      if (resolved || this.destroyed) return;
      const elapsed = now - temptationStartMs;
      const remSec = Math.max(0, (maxWaitMs - elapsed) / 1000);
      if (timerLabel) {
        timerLabel.textContent = `Bezpiecznik wytrzyma jeszcze ${remSec.toFixed(1).replace('.', ',')} s...`;
      }
      if (elapsed >= maxWaitMs) {
        detonateIntoAct2(false, maxWaitMs);
        return;
      }
      this.temptationRaf = requestAnimationFrame(tick);
    };

    this.temptationRaf = requestAnimationFrame(tick);
  }

  private playGlitterFloodTransition(): void {
    const overlay = this.root.querySelector<HTMLElement>('#act1-burst-overlay');
    if (overlay) {
      overlay.hidden = false;
      for (let i = 0; i < 26; i += 1) {
        const piece = document.createElement('span');
        piece.className = 'glitter-confetti-piece';
        piece.style.left = `${(i * 19) % 100}%`;
        piece.style.animationDelay = `${(i % 6) * 35}ms`;
        overlay.appendChild(piece);
      }
      overlay.classList.add('is-flooding');
    }

    this.schedule(() => {
      this.callbacks.onComplete();
    }, 680);
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.temptationRaf);
    for (const id of this.timers) {
      window.clearTimeout(id);
    }
    this.timers = [];
    this.root.remove();
  }
}
