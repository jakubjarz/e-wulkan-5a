// src/core/visitCounter.ts
// Zero End-Device Storage (PKE art. 399) + Zero PII (RODO art. 8)
// Deduplikacja wyłącznie w ulotnej pamięci RAM otwartej karty.

export type CounterMetric = 'visits' | 'diplomas';

export interface CounterStats {
  visits: number;
  diplomas: number;
}

let hasSentVisit = false;
let hasSentDiploma = false;

function getCounterBaseUrl(): string {
  const raw = (import.meta.env.VITE_COUNTER_API_URL as string | undefined)?.trim() ?? '';
  return raw.replace(/\/+$/, '');
}

export async function recordAnonymousHit(metric: CounterMetric): Promise<number | null> {
  if (metric === 'visits') {
    if (hasSentVisit) return null;
    hasSentVisit = true;
  } else {
    if (hasSentDiploma) return null;
    hasSentDiploma = true;
  }

  const baseUrl = getCounterBaseUrl();
  if (!baseUrl) return null;

  try {
    const res = await fetch(`${baseUrl}/api/hit?metric=${encodeURIComponent(metric)}`, {
      method: 'POST',
      credentials: 'omit',
      cache: 'no-store',
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; count?: number };
    return typeof data.count === 'number' ? data.count : null;
  } catch {
    // Cicha degradacja bez ostrzeżeń w konsoli
    return null;
  }
}

export async function fetchAnonymousStats(): Promise<CounterStats | null> {
  const baseUrl = getCounterBaseUrl();
  if (!baseUrl) return null;

  try {
    const res = await fetch(`${baseUrl}/api/stats`, {
      method: 'GET',
      credentials: 'omit',
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<CounterStats>;
    if (typeof data.visits !== 'number' || typeof data.diplomas !== 'number') {
      return null;
    }
    return { visits: data.visits, diplomas: data.diplomas };
  } catch {
    return null;
  }
}
