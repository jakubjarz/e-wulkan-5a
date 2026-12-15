---
trigger: model_decision
description: "Stosuj podczas implementacji licznika odwiedzin (Cloudflare Worker + D1), telemetrii sesji, Dyplomu VIP, udostępniania linków, tekstów UI w Akcie 4/5 lub mikro-detali Sienkiewicza i Lipkowa."
---

# Reguły Prywatności (RODO art. 8, PKE art. 399), Licznika D1 i Języka

1. **Zero End-Device Storage (PKE art. 399)**: Zabronione jest używanie `document.cookie`, `localStorage`, `sessionStorage` oraz `IndexedDB` do zliczania wizyt, deduplikacji lub telemetrii. Deduplikację w obrębie otwartej karty realizuj wyłącznie zmienną w pamięci RAM.
2. **Zero danych osobowych dzieci (RODO art. 8)**: Brak pól imienia/nicku (Dyplom zawsze dla `UCZEŃ 5A`). Worker Cloudflare nie może zapisywać w D1 adresu IP, nagłówka User-Agent, ani żadnego hasha urządzenia.
3. **Cloudflare Worker + D1**:
   - Nie używaj instrukcji `BEGIN` / `COMMIT` w D1 (są odrzucane). Inkrementacja wyłącznie pojedynczym atomowym `INSERT ... ON CONFLICT(metric_key) DO UPDATE SET count = count + 1, updated_at = unixepoch() RETURNING count`.
   - Wymuszaj ścisłą białą listę `Origin` (`env.ALLOWED_ORIGIN` + localhost w dev). Nie polegaj na `caches.default` pod domeną `*.workers.dev`.
   - Klient `visitCounter.ts` musi degradować bezgłośnie (timeout ≤ 2500 ms, brak błędów w konsoli po awarii sieci).
4. **Dwa osobne przyciski w Akcie 5**:
   - Przycisk 1 wyłącznie do eksportu PNG 1024×1536.
   - Przycisk 2 wyłącznie do udostępniania URL (`navigator.share({ title, url })` BEZ parametru `text`, aby kopiowanie na iOS Safari kopiowało link, a nie sam opis).
5. **Język i mikro-detale**: W Akcie 4A (Skaner Ciszy) zero określeń typu „Aniołek” czy ocen zachowania. Zachowaj wszystkie 10 subtelnych mikro-detali Henryka Sienkiewicza i Lipkowa bez przekształcania gry w quiz szkolny.
