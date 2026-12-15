# e-WULKAN 5A (v4.1) — Kontrakt Architektoniczny Google Antigravity

## 1. Tożsamość projektu i sztywne wersje stosu

Budujesz przeglądarkową grę mobilną **„e-WULKAN 5A” (v4.1)** dla uczniów klasy 5A (Szkoła Podstawowa im. Henryka Sienkiewicza w Starych Babicach / nawiązania do Lipkowa).

- **Bundler**: `vite@8.4.2` (Rolldown). ZAKAZ używania `build.rollupOptions` oraz `manualChunks` — używaj wyłącznie `build.rolldownOptions.output.codeSplitting.groups`.
- **Język**: `typescript@6.0.3` (`strict: true`, `rootDir: "./src"`, `types: ["vite/client"]`, bez `baseUrl`/`es5`/`outFile`).
- **3D (wyłącznie Akt 3)**: `three@0.187.0` (`@types/three@0.187.0`), wyłącznie `THREE.WebGLRenderer` (ZAKAZ `WebGPURenderer` z uwagi na Android WebView i iOS WKWebView), `THREE.Timer` (ZAKAZ `THREE.Clock`), `THREE.PCFShadowMap` (ZAKAZ usuniętego `PCFSoftShadowMap`), importy z `three/addons/...`.
- **Czcionki**: wyłącznie self-hosted `@fontsource/plus-jakarta-sans` i `@fontsource/space-mono` (zestawy `latin` + `latin-ext` dla polskich znaków `ą ć ę ł ń ś ź ż ó`). ZAKAZ ładowania czcionek z Google Fonts CDN.

## 2. Niezmienniki prawne i językowe (ZERO WYJĄTKÓW)

- **RODO art. 8 (dzieci <16 lat w Polsce)**: ZERO zbierania danych osobowych (PII), ZERO pól do wpisywania imienia dziecka (Dyplom VIP zawsze dla `UCZEŃ 5A`), ZERO logowania adresów IP, ZERO fingerprintingu.
- **PKE art. 399 (urządzenie końcowe)**: ZERO plików cookie, ZERO zapisu i odczytu `localStorage`, `sessionStorage` oraz `IndexedDB` na potrzeby licznika, telemetrii lub analityki. Cała telemetria (`SessionTelemetry`) żyje wyłącznie w ulotnej pamięci RAM karty.
- **Kultura języka**: ZAKAZ używania słów „Aniołek”, „grzeczny/niegrzeczny”, „przegrany” oraz etykiet nacechowanych płciowo męskoosobowo w rangach Dyplomu VIP. Wszystkie 6 rang muszą być w 100% neutralne płciowo i wyłącznie pozytywne (`VIP KOTÓW IT`, `TALENT CERAMICZNY Z LIPKOWA`, `LEGENDA BROKATU`, `GWIAZDA PARKIETU 5A`, `IKONA KAMUFLAŻU`, `ENERGIA e-WULKANU 5A`).
- **Parodia (art. 29¹ pr. aut.)**: Używaj wyłącznie oryginalnej marki `e-WULKAN 5A` i `Dzienniko-Bot`. ZAKAZ kopiowania zastrzeżonych logo lub nazw komercyjnych dzienników elektronicznych.

## 3. Budżet pamięci i mobilny UX (390x844 Mobile-First)

- Szczyt RAM+VRAM w Akcie 3 musi pozostać < 160 MB (cel budżetowy: 134 MB; bezpieczny sufit mobilny: 256 MB).
- Zawsze ograniczaj DPR: `Math.min(window.devicePixelRatio || 1, 2)`.
- Po każdym zakończonym akcie 2D wywołuj `releaseCanvas(canvas)` przed przejściem dalej.
- Przy wyjściu z Aktu 3 obowiązkowo wywołuj pełny `disposeThreeScene(renderer, scene)` z `forceContextLoss()` i usunięciem `<canvas>` z DOM przed alokacją Aktu 4.
- Wszystkie ścieżki do mediów muszą przechodzić przez `assetUrl()` (zawór `VITE_ASSET_BASE_URL`).
- Każdy ekran musi działać bez poziomego scrolla na viewporcie 390×844 z poszanowaniem `viewport-fit=cover` i `env(safe-area-inset-*)`.

## 4. Protokół pracy i weryfikacji

- Każdą fazę rozpoczynaj od `/plan` i zatrzymaj się na przegląd Implementation Plan przed edycją kodu.
- Po każdej fazie uruchom `npm run build` (musi przejść bez błędów TS 6 i Vite 8) oraz zweryfikuj aplikację przez `/browser` na viewporcie 390×844 bez błędów w konsoli.
