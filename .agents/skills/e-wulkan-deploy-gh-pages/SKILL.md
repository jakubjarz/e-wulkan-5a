---
name: e-wulkan-deploy-gh-pages
description: Prepares, validates, and deploys the e-WULKAN 5A static build to GitHub Pages via GitHub Actions and deploys the Cloudflare Worker + D1 anonymous counter. Use when finalizing release builds, testing VITE_ASSET_BASE_URL, or deploying Cloudflare D1 migrations. Do not use during early act prototyping.
---

# Publikacja produkcyjna (GitHub Pages + Cloudflare Worker D1)

## Kroki wdrożenia

1. **Weryfikacja statyczna**: Uruchom `npm run typecheck && npm run build`. Sprawdź wagę katalogu `dist/` — musi być znacznie poniżej 1 GB (cel całkowity: ok. 13 MB), a żaden pojedynczy plik nie może przekraczać 25 MB.
2. **Test zaworu VITE_ASSET_BASE_URL**: Uruchom lokalnie testowy build z `VITE_ASSET_BASE_URL="https://cdn-test.example.com/assets-root/" npm run build` i potwierdź w `dist/assets/*.js`, że resolver `assetUrl()` poprawnie prefiksuje ścieżki, po czym przywróć domyślny build dla GitHub Pages.
3. **Walidacja Open Graph**: Potwierdź, że `dist/og-card.png` ma wymiary 1200×630 oraz rozmiar **< 500 KB**, a w `dist/index.html` tagi `og:image`, `og:title` i `twitter:card` używają pełnych adresów HTTPS.
4. **Wdrożenie Cloudflare Worker + D1**:
   - Utwórz bazę: `cd worker && npx wrangler d1 create ewulkan-5a-db` i wpisz `database_id` do `worker/wrangler.jsonc`.
   - Zastosuj migrację na produkcji (OBOWIĄZKOWO z flagą `--remote`): `npx wrangler d1 migrations apply ewulkan-5a-db --remote`.
   - Wdróż Workera: `npx wrangler deploy`.
   - Zapisz adres URL Workera jako GitHub Repository Variable `VITE_COUNTER_API_URL`.
5. **GitHub Pages**: W ustawieniach repozytorium GitHub (`Settings -> Pages -> Source`) wybierz **GitHub Actions** i wypchnij branch `main`, weryfikując zielony status workflow `.github/workflows/deploy.yml`.
