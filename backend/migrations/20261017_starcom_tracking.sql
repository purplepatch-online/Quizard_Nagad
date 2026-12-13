BEGIN;
CREATE TABLE IF NOT EXISTS starcom_clicks (
  qcid BIGINT NOT NULL,
  click_id VARCHAR(512) NOT NULL,
  clicked_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka'),
  PRIMARY KEY (qcid, click_id)
);
CREATE TABLE IF NOT EXISTS starcom_attributions (
  user_id BIGINT PRIMARY KEY,
  qcid BIGINT NOT NULL,
  click_id VARCHAR(512) NOT NULL,
  clicked_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
  updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka')
);
CREATE TABLE IF NOT EXISTS starcom_conversion_jobs (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL UNIQUE,
  subscription_id BIGINT NOT NULL,
  qcid BIGINT NOT NULL,
  order_id TEXT NOT NULL UNIQUE,
  conversion_id TEXT,
  request_body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','sending','sent','accepted_missing_receipt','failed','expired')),
  is_test BOOLEAN NOT NULL DEFAULT false,
  attempts INTEGER NOT NULL DEFAULT 0,
  http_status INTEGER,
  last_error TEXT,
  available_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka'),
  expires_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
  created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka'),
  updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka')
);
CREATE INDEX IF NOT EXISTS starcom_jobs_pending ON starcom_conversion_jobs(available_at, id) WHERE status='queued';
CREATE TABLE IF NOT EXISTS starcom_delivery_attempts (
  id BIGSERIAL PRIMARY KEY,
  job_id BIGINT NOT NULL REFERENCES starcom_conversion_jobs(id),
  attempt INTEGER NOT NULL,
  http_status INTEGER,
  conversion_id TEXT,
  error TEXT,
  created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka'),
  UNIQUE(job_id, attempt)
);
-- Existing campaign storage must also preserve the complete Starcom click ID.
ALTER TABLE subscription_subscriptions ALTER COLUMN click_id TYPE TEXT;
ALTER TABLE campaign_visits ALTER COLUMN click_id TYPE TEXT;
COMMIT;
