CREATE TABLE leads (
  id            TEXT PRIMARY KEY,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  name          TEXT NOT NULL,
  email         TEXT NOT NULL,
  company       TEXT,
  lead_type     TEXT NOT NULL CHECK (lead_type IN ('job', 'client', 'other')),
  message       TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'approved', 'replied', 'archived')),
  ai_draft      TEXT,          -- Phase 3 hook: only ever shown to the owner, never sent automatically
  approved_at   TEXT,
  notify_status TEXT NOT NULL DEFAULT 'pending' CHECK (notify_status IN ('pending', 'sent', 'mock', 'failed'))
);
CREATE INDEX leads_created_at ON leads (created_at DESC);
