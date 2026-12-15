---
name: e-wulkan-nano-banana-assets
description: Generates and verifies transparent PNG sprites, seamless textures, ceramic glaze variants, and the 1200x630 Open Graph banner for e-WULKAN 5A using the built-in Nano Banana 3 image subagent. Use when creating or updating visual assets under public/assets/. Do not use for writing TypeScript gameplay logic or CSS layouts (use e-wulkan-mobile-qa-390x844 for browser verification).
---

# Generowanie i optymalizacja assetów w Nano Banana 3

## Protokół wykonania

1. **Sprawdź katalogi docelowe**: Upewnij się, że istnieją katalogi `public/assets/sprites/` oraz `public/assets/textures/`.
2. **Wywołuj subagenta Nano Banana 3 z dokładnymi kodami HEX**: Używaj wyłącznie palety projektu (`#141926`, `#2A3348`, `#F538A0`, `#FFB3DE`, `#1A73E8`, `#FCC934`, `#12B5CB`, `#81C995`, `#D93025`, `#C68B59`) i nazwanych fontów (`Plus Jakarta Sans`, `Space Mono`).
3. **Wymuszaj spójność wieloturową przez obrazy referencyjne**:
   - Najpierw wygeneruj `cat_misia_tortie.png`, a następnie przekaż ją jako obraz referencyjny przy generowaniu `cat_kuki_black.png`.
   - Najpierw wygeneruj `clay_cat_stage1_lump.png` -> `stage2` (z referencją `stage1`) -> `stage3_raw_bisque.png` (z referencją `stage2`) -> `clay_cat_glaze_pink.png` i `clay_cat_glaze_lipkow_blue.png` (oba z referencją `stage3_raw_bisque.png`), aby sylwetka kota pozostała identyczna przy szkliwieniu.
4. **Sprawdź przezroczystość i wymiary**:
   - Wszystkie sprajty (`sprites/*.png`) muszą mieć czysty kanał alfa (transparent PNG) bez białych obwódek i bez prostokątnego tła.
   - Tekstury ścian Kostki (`textures/*.png`) muszą mieć rozmiar `1024×1024` (potęga dwójki pod mipmapy WebGL).
   - `public/og-card.png` musi mieć dokładny rozmiar `1200×630` i rozmiar pliku **ściśle < 500 KB** (dla WhatsApp).
5. **Weryfikacja budżetu transferu**: Sprawdź łączny rozmiar plików w `public/assets/` (`du -sh public/assets`). Łączna waga grafik rozgrywki (bez audio) nie może przekroczyć **5,0 MB**.
