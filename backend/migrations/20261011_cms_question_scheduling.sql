ALTER TABLE cms_questions
  ADD COLUMN IF NOT EXISTS scheduled_at timestamp without time zone;

CREATE INDEX IF NOT EXISTS idx_cms_questions_scheduled_approved
  ON cms_questions (category_id, company_id, scheduled_at)
  WHERE status = 'approved' AND scheduled_at IS NOT NULL;
