-- Speed up the revenue report's date constrained scans over raw provider evidence.
-- Run outside a transaction because PostgreSQL does not allow CONCURRENTLY in one.
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_webhook_time_stamp_analytics
  ON webhook_webhook ("timeStamp");

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_subscription_webhook_received_analytics
  ON subscription_webhook_events ("ReceivedAt");

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_payment_facts_portal_currency_period
  ON analytics_payment_facts (portal_id, currency, paid_at)
  INCLUDE (event_id, campaign_id, vendor_id, provider, status, kind, verified, amount_minor, user_id);
