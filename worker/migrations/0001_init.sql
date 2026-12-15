-- worker/migrations/0001_init.sql
CREATE TABLE IF NOT EXISTS counters (
  metric_key TEXT PRIMARY KEY NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

INSERT OR IGNORE INTO counters (metric_key, count) VALUES ('visits', 0);
INSERT OR IGNORE INTO counters (metric_key, count) VALUES ('diplomas', 0);
