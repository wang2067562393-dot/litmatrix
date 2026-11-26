CREATE TABLE app.qca_locks (
 lock_key text PRIMARY KEY,
 holder uuid,
 lease_until text,
 record text,
 version integer NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE app.extract_jobs (
 request_id uuid PRIMARY KEY,
 fingerprint text NOT NULL,
 status text NOT NULL DEFAULT 'new',
 session_id text,
 event_id text,
 result text,
 error text,
 version integer NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE app.usage_days (
 day text PRIMARY KEY,
 count integer NOT NULL DEFAULT 0,
 version integer NOT NULL DEFAULT 1
);