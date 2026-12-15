// worker/src/index.ts
// Anonimowy licznik odwiedzin i wydanych dyplomów zgodny z RODO art. 8 i PKE art. 399
// Zero cookies, zero zapisu adresów IP, atomowy SQLite UPSERT RETURNING w Cloudflare D1.

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = unknown>(): Promise<T | null>;
  all<T = unknown>(): Promise<{ results: T[] }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

export interface Env {
  DB: D1Database;
  ALLOWED_ORIGIN: string;
}

const VALID_METRICS = new Set(['visits', 'diplomas']);

// Nietrwały bezpiecznik w RAM izolatu przeciwko pętli błędnego klienta (zero zapisu IP)
let windowStartMs = Date.now();
let writesInWindow = 0;
const MAX_WRITES_PER_MINUTE_PER_ISOLATE = 120;

function corsHeaders(origin: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const reqOrigin = request.headers.get('Origin') ?? '';
    const isDevLocal = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(reqOrigin);
    const allowedOrigin = reqOrigin === env.ALLOWED_ORIGIN || isDevLocal ? reqOrigin : '';

    if (request.method === 'OPTIONS') {
      if (!allowedOrigin) return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: corsHeaders(allowedOrigin) });
    }

    if (!allowedOrigin) {
      return new Response(JSON.stringify({ error: 'origin_not_allowed' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }

    const headers = corsHeaders(allowedOrigin);

    try {
      if (request.method === 'GET' && url.pathname === '/api/stats') {
        const { results } = await env.DB.prepare(
          'SELECT metric_key, count FROM counters WHERE metric_key IN (?, ?)'
        )
          .bind('visits', 'diplomas')
          .all<{ metric_key: string; count: number }>();

        const stats = { visits: 0, diplomas: 0 };
        for (const row of results) {
          if (row.metric_key === 'visits') stats.visits = row.count;
          if (row.metric_key === 'diplomas') stats.diplomas = row.count;
        }
        return new Response(JSON.stringify(stats), {
          status: 200,
          headers: { ...headers, 'Cache-Control': 'public, max-age=15' },
        });
      }

      if (request.method === 'POST' && url.pathname === '/api/hit') {
        const now = Date.now();
        if (now - windowStartMs > 60_000) {
          windowStartMs = now;
          writesInWindow = 0;
        }
        if (writesInWindow >= MAX_WRITES_PER_MINUTE_PER_ISOLATE) {
          return new Response(JSON.stringify({ ok: false, throttled: true }), {
            status: 429,
            headers,
          });
        }
        writesInWindow += 1;

        const metric = url.searchParams.get('metric') ?? 'visits';
        if (!VALID_METRICS.has(metric)) {
          return new Response(JSON.stringify({ error: 'invalid_metric' }), {
            status: 400,
            headers,
          });
        }

        const row = await env.DB.prepare(
          `INSERT INTO counters (metric_key, count, updated_at)
           VALUES (?, 1, unixepoch())
           ON CONFLICT(metric_key) DO UPDATE SET
             count = count + 1,
             updated_at = unixepoch()
           RETURNING count`
        )
          .bind(metric)
          .first<{ count: number }>();

        return new Response(
          JSON.stringify({ ok: true, metric, count: row?.count ?? 0 }),
          { status: 200, headers }
        );
      }

      return new Response(JSON.stringify({ error: 'not_found' }), { status: 404, headers });
    } catch {
      return new Response(JSON.stringify({ error: 'internal_error' }), {
        status: 500,
        headers,
      });
    }
  },
};
