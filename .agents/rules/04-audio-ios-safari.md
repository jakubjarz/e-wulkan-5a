---
trigger: glob
globs: "src/audio/**/*.ts, public/audio/*"
description: "Reguły bezszwowego Web Audio API (120 BPM WAV), equal-power crossfade oraz niezawodności na iOS Safari."
---

# Reguły Web Audio API i iOS Safari

1. **Synchroniczne odblokowanie**: `audioEngine.unlockFromUserGesture()` musi zostać wywołane synchronicznie w pierwszym zdarzeniu `pointerdown` podczas pchania paska 99% w Akcie 0 — nigdy po `await`.
2. **AudioSession iOS 16.4+**: Przy odblokowaniu ustawiaj bezpiecznie `if ('audioSession' in navigator) navigator.audioSession.type = 'playback'`.
3. **Recovery po minimalizacji / blokadzie ekranu**: Nasłuchuj `visibilitychange`; obsługuj zarówno stan `'interrupted'`, jak i zamrożone `currentTime` na iOS przez bezpieczną sekwencję `suspend()` -> `resume()`.
4. **Zero przerw w pętlach**: Pętle muzyczne korzystają z 16-bit PCM WAV 32 kHz (16,000 s / 8,000 s @ 120 BPM) bez encoder delay. Zawsze owijaj `decodeAudioData` w obsługę Promise + legacy callback dla Safari.
5. **Equal-Power Crossfade bez klików**: W Akcie 2 startuj `loop_a_pozytywka` i `loop_b_dance_rock` w jednej próbce `t0`. Steruj głośnością wyłącznie wzorem `cos(p * PI/2)` i `sin(p * PI/2)` przez `gain.setTargetAtTime(..., 0.045)` — nigdy bezpośrednim przypisaniem `gain.value = x`.
