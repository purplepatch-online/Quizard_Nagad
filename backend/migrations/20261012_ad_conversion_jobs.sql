BEGIN;
ALTER TABLE subscription_subscriptions ADD COLUMN IF NOT EXISTS request_data JSONB;
CREATE TABLE IF NOT EXISTS ad_conversion_jobs (
  id BIGSERIAL PRIMARY KEY,
  subscription_id BIGINT NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('tiktok', 'snap', 'reddit')),
  event_id TEXT NOT NULL,
  payload JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  attempts INTEGER NOT NULL DEFAULT 0,
  available_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka'),
  created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka'),
  updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka'),
  last_error TEXT,
  UNIQUE (subscription_id, provider)
);
CREATE INDEX IF NOT EXISTS ad_conversion_jobs_pending ON ad_conversion_jobs (available_at, id) WHERE status = 'queued';
COMMIT;
