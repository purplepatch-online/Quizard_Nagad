-- Run outside a transaction, separately for each environment.
-- The existing positive-amount partial index cannot serve failed payment evidence.
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_webhook_timestamp_all ON webhook_webhook ("timeStamp");
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_quiz_summary_report_day ON quizapp_quizplaysummery (portal_id, date, event_id) WHERE is_valid = true AND question_count > 0;
