# e-WULKAN 5A (v4.1) — Misja Specjalna Klasy 5A

Publiczny link do gry (GitHub Pages): **https://jakubjarz.github.io/e-wulkan-5a/**

Przeglądarkowa, 6-aktowa gra mobilna stworzona dla społeczności klasy 5A (z dyskretnymi ukłonami w stronę Henryka Sienkiewicza, Starych Babic i Lipkowa), zaprojektowana w architekturze **Mobile-First (390×844 px)** z rygorystycznym budżetem pamięci dla **iOS Safari / WKWebView** oraz **Android Chrome / WebView**.

## Stos technologiczny

- **Bundler**: `vite@8.4.2` (Rolldown, `codeSplitting.groups`, `server.forwardConsole`)
- **Język**: `typescript@6.0.3` (`strict: true`, `target: "es2025"`, `verbatimModuleSyntax: true`)
- **Grafika 3D (Akt 3)**: `three@0.187.0` (`THREE.WebGLRenderer`, `THREE.Timer`, `SRGBColorSpace`, pełny `disposeThreeScene()`)
- **Typografia**: lokalne pakiety `@fontsource/plus-jakarta-sans` oraz `@fontsource/space-mono` (`latin` + `latin-ext`, zero połączeń z Google Fonts CDN)
- **Audio**: Web Audio API — bezszwowe pętle 16-bit PCM WAV 120 BPM (0 próbek *encoder delay*) + *equal-power crossfade*
- **Prywatność (RODO art. 8 i PKE art. 399)**: Zero cookies, zero `localStorage` / `sessionStorage` / `IndexedDB`, zero danych osobowych (Dyplom VIP zawsze dla `UCZEŃ 5A`), opcjonalny anonimowy licznik na `Cloudflare Worker + D1` (`worker/`).

## 6 aktów rozgrywki

- **Akt 0**: Zacięty na 99% pasek postępu systemu `LITWOS-OS v5A • SEKTOR 05-082` (fizyczne popchnięcie palcem lub 3 tapnięcia, synchroniczne odblokowanie Web Audio na iOS i mikro-toast *„E pur si muove...”*).
- **Akt 1**: Kłótnia z `Dzienniko-Botem 5A` o klasę muzyczną (`ERR #1879: PROTO_JANKO_MUZYKANT_OVERRIDE`) i Turniej Tańca + pulsujący przycisk pokusy brokatu.
- **Akt 2**: Trójwarstwowa zdrapka różowego brokatu na Canvas 2D z siatką `Uint8Array(32×32)` w RAM i bezszwowym *equal-power crossfade* między pozytywką a beatem 5A.
- **Akt 3**: Pixel-perfect przejście 2D → Kostka 3D (`zStart` → `zOrbit` z zawiasowymi klapkami UV), Serwerownia z Misią i Kukim + `FUSE-1905 (10.12)`, 3-etapowa Pracownia Ceramiczna z Lipkowa (2 szkliwa: *Różowy Brokat 5A* i *Błękit Lipkowski 1792*), Parkietowy Zegar Rytmu 120 BPM oraz ukryta karteczka z tyłu Kostki.
- **Akt 4**: Faza 4A (*Skaner Ciszy* — *Tryb Posągu*) oraz Faza 4B (*Parkiet Odbić Zakazów* z ceramiczną paletką w wybranym szkliwie z Aktu 3).
- **Akt 5**: Kolekcjonerski, holograficzny **Dyplom VIP** dla `UCZEŃ 5A` (6 neutralnych płciowo, wyłącznie pozytywnych rang, 3 dowody z telemetrii sesji, eksport obrazu PNG `1024×1536` oraz osobny przycisk udostępniania linku).

## Uruchomienie lokalne

```bash
npm install
npm run dev       # http://127.0.0.1:5173/e-wulkan-5a/
npm run typecheck # Weryfikacja TypeScript 6.0.3
npm run build     # Produkcyjny build do katalogu dist/
```

## Opcjonalne wdrożenie anonimowego licznika Cloudflare Worker + D1

Gra działa w pełni samodzielnie na GitHub Pages (cicha degradacja licznika przy braku `VITE_COUNTER_API_URL`). Aby podpiąć licznik D1:

```bash
cd worker
npm install
npx wrangler d1 create ewulkan-5a-db
# Wpisz zwrócony database_id do worker/wrangler.jsonc, a następnie:
npx wrangler d1 migrations apply ewulkan-5a-db --remote
npx wrangler deploy
```

Po wdrożeniu zapisz adres URL Workera w ustawieniach repozytorium GitHub (`Settings -> Secrets and variables -> Actions -> Variables`) jako `VITE_COUNTER_API_URL`.
