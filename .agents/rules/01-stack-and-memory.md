---
trigger: glob
globs: "src/**/*.ts, vite.config.ts, tsconfig.json, index.html, src/styles/**/*.css"
description: "Reguły dla Vite 8.4.2, TypeScript 6.0.3, budżetu RAM/VRAM na iOS Safari/Android WebView oraz zaworu VITE_ASSET_BASE_URL."
---

# Reguły Stosu i Pamięci Mobilnej

1. **Vite 8.4.2 + Rolldown**: Nie używaj `build.rollupOptions` ani `output.manualChunks`. Dziel chunki wyłącznie przez `build.rolldownOptions.output.codeSplitting.groups`.
2. **Zawór zasobów**: Nigdy nie wpisuj na sztywno ścieżek `"/assets/..."` ani `"/audio/..."` w `fetch`, `Image.src` lub `TextureLoader`. Zawsze używaj `assetUrl('assets/...')` z `src/core/assets.ts`.
3. **Safari Canvas Memory**: Każdy pomocniczy lub ekranowy `<canvas>` po zakończeniu fazy musi zostać zwolniony funkcją `releaseCanvas()` (`width=1; height=1; clearRect; width=0; height=0; remove()`).
4. **Canvas 2D Scratch Performance**: W Akcie 2 ZABRANIA SIĘ wywoływania `ctx.getImageData()` w pętli `pointermove` na pełnoekranowym płótnie. Pokrycie zdrapki zliczaj wyłącznie w siatce `Uint8Array(32 * 32)` w RAM.
5. **Viewport iOS**: `index.html` musi posiadać `viewport-fit=cover`. W CSS dla `html, body` stosuj `height: 100vh; overflow: hidden; touch-action: none; overscroll-behavior: none;` (nie `100%` ani `100dvh`), a rozmiary canvasów wyliczaj z `window.innerWidth` / `window.innerHeight`.
6. **Eksport PNG w WebView**: Zawsze eksportuj `'image/png'` (nigdy `'image/webp'`). Przed rysowaniem Dyplomu 1024×1536 wywołaj `await document.fonts.ready`. W fallbacku dla WebView wyświetlaj `<img src="data:image/png;base64,...">` (Data URL, nigdy `blob:` URL).
