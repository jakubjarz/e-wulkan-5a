---
name: e-wulkan-mobile-qa-390x844
description: Runs structured mobile viewport (390x844) QA verification for e-WULKAN 5A using the /browser subagent, checking touch interactions, zero console errors, WebGL disposal, polish diacritics, and Walkthrough screenshot evidence. Use after completing any implementation phase. Do not use for generating image assets (use e-wulkan-nano-banana-assets).
---

# Mobilne QA gry e-WULKAN 5A na viewporcie 390×844

## Checklista weryfikacji /browser

1. **Uruchom serwer lokalny**: Wystartuj `npm run dev` na `http://127.0.0.1:5173` (upewnij się, że `server.forwardConsole` jest aktywny).
2. **Ustaw viewport mobilny**: Przełącz okno `/browser` dokładnie na szerokość **390 px** i wysokość **844 px**.
3. **Sprawdź układ i brak overflow**: Zweryfikuj `document.documentElement.scrollWidth <= 390` na każdym testowanym ekranie. Upewnij się, że żaden przycisk nie wchodzi w górne 20 px ani dolne 24 px.
4. **Zweryfikuj czystość konsoli i sieci**:
   - **0** nieobsłużonych wyjątków JS, **0** błędów WebGL, **0** ostrzeżeń o brakujących zasobach (404).
   - **0** żądań do `fonts.googleapis.com`, `fonts.gstatic.com`, `goatcounter.com` lub innych zewnętrznych trackerów.
   - **0** wpisów w `document.cookie`, `localStorage` i `sessionStorage`.
5. **Zweryfikuj kluczowe przejścia**:
   - Akt 0→1: fizyczne przeciągnięcie paska 99% uruchamia przejście i wyświetla polskie znaki (`ą ć ę ł ń ś ź ż ó`).
   - Akt 2→3: przejście do Kostki bez przeskoku skali; sprawdź `renderer.info.memory` po wejściu.
   - Akt 3→4: po wejściu do Aktu 4 potwierdź brak aktywnego `<canvas>` WebGL w DOM (pełny dispose).
   - Akt 4→5: potwierdź, że paletka ma kolor szkliwa wybranego w Akcie 3, a w Akcie 4A nigdzie nie pojawia się słowo „Aniołek”.
   - Akt 5: potwierdź napis `UCZEŃ 5A`, 3 kafelki dowodów z telemetrii oraz 2 osobne przyciski („Zapisz Dyplom PNG” i „Udostępnij Link”).
6. **Zapisz dowody w Walkthrough**: Dołącz do artefaktu Walkthrough zrzuty ekranu 390×844 dla każdego zweryfikowanego stanu wraz z podsumowaniem czystości konsoli.
