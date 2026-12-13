-- Apply outside a transaction. These indexes support the original-payment lookup
-- without scanning the webhook tables once for each winner.
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_webhook_sub_id
  ON webhook_webhook ("subscriptionId");
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_webhook_req_id
  ON webhook_webhook ("subscriptionRequestId");
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_sub_webhook_sub_id
  ON subscription_webhook_events ("SubscriptionId");
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_sub_webhook_req_id
  ON subscription_webhook_events ("SubscriptionRequestId");
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_daily_winner_portal_date
  ON quizapp_dailywinnerhistorytemp (portal_id, date, event_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_weekly_winner_portal_dates
  ON quizapp_weeklywinnerhistorytemp (portal_id, week_end_date, week_start_date, event_id);

