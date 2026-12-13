-- Keep legacy public history distinct from new pending approval candidates.
ALTER TABLE quizapp_dailywinnerhistorytemp ADD COLUMN IF NOT EXISTS legacy_published boolean NOT NULL DEFAULT false;
ALTER TABLE quizapp_weeklywinnerhistorytemp ADD COLUMN IF NOT EXISTS legacy_published boolean NOT NULL DEFAULT false;
