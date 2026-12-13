ALTER TABLE quizapp_dailywinnerhistorytemp
  ADD COLUMN IF NOT EXISTS selection_category text NOT NULL DEFAULT 'legacy_ranked';
ALTER TABLE quizapp_dailywinnerhistorytemp
  ADD COLUMN IF NOT EXISTS selection_rank integer;
ALTER TABLE quizapp_dailywinnerhistorytemp
  ALTER COLUMN selection_category SET DEFAULT 'legacy_ranked';

ALTER TABLE quizapp_weeklywinnerhistorytemp
  ADD COLUMN IF NOT EXISTS selection_category text NOT NULL DEFAULT 'legacy_ranked';
ALTER TABLE quizapp_weeklywinnerhistorytemp
  ADD COLUMN IF NOT EXISTS selection_rank integer;
ALTER TABLE quizapp_weeklywinnerhistorytemp
  ALTER COLUMN selection_category SET DEFAULT 'legacy_ranked';

ALTER TABLE quiz_winner_awards
  ADD COLUMN IF NOT EXISTS selection_category text NOT NULL DEFAULT 'legacy_ranked';
ALTER TABLE quiz_winner_awards
  ALTER COLUMN selection_category SET DEFAULT 'legacy_ranked';

CREATE INDEX IF NOT EXISTS quiz_weekly_history_first_time_lookup
  ON quizapp_weeklywinnerhistorytemp (portal_id, event_id, user_id, week_start_date)
  WHERE status IN (1, 2, 3) OR legacy_published = true;
