ALTER TABLE quizard_participant_rating_history ADD COLUMN IF NOT EXISTS source_summary_id bigint;
CREATE UNIQUE INDEX IF NOT EXISTS rating_history_source_summary ON quizard_participant_rating_history(source_summary_id) WHERE source_summary_id IS NOT NULL;
