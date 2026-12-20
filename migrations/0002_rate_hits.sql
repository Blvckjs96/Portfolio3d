-- Per-IP rate limit. Workers isolates have no shared memory, so hits live in D1 (hashed IP, pruned on write).
CREATE TABLE rate_hits (
  ip_hash TEXT NOT NULL,
  ts      INTEGER NOT NULL
);
CREATE INDEX rate_hits_ip_ts ON rate_hits (ip_hash, ts);
