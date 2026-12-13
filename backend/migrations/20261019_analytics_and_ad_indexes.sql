-- Migration: 20261019_analytics_and_ad_indexes.sql
-- Optimizes subscription webhook lookups, ad tracking recovery, campaign funnel analytics,
-- and subscription reporting.

-- 1. Index for subscription webhook events lookups by SubscriptionRequestId
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_sub_webhook_req_id
  ON subscription_webhook_events ("SubscriptionRequestId");

-- 2. Index for subscription webhook events lookups by SubscriptionId
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_sub_webhook_sub_id
  ON subscription_webhook_events ("SubscriptionId");

-- 3. Partial index on subscription_subscriptions for ad tracking rows
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_sub_ad_tracking_id
  ON subscription_subscriptions (id)
  WHERE ((request_data ->> 'ad_tracking_version') = '1');

-- 4. Composite index on campaign_campaign for portal 15 filtering and sorting
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_campaign_service_id
  ON campaign_campaign (service, id DESC);

-- 5. Portal & user index on subscription_subscriptions for fast active subscriber mapping
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_sub_portal_user
  ON subscription_subscriptions (company_id, user_id, id DESC);

-- 6. Index on webhook_webhook for subscriptionRequestId lookups
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_webhook_req_id
  ON webhook_webhook ("subscriptionRequestId");

-- 7. Partial timestamp index on webhook_webhook for positive payment scans
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_webhook_timestamp
  ON webhook_webhook ("timeStamp")
  WHERE (amount > 0);
