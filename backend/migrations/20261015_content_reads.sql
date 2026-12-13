-- Qualified reads are separate from historical link clicks.
ALTER TABLE quizard_content_items ADD COLUMN IF NOT EXISTS read_count BIGINT NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS quizard_content_reads (
  content_item_id BIGINT NOT NULL REFERENCES quizard_content_items(id) ON DELETE CASCADE,
  report_date DATE NOT NULL,
  reader_hash TEXT NOT NULL,
  created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka'),
  PRIMARY KEY (content_item_id, report_date, reader_hash)
);
CREATE INDEX IF NOT EXISTS idx_content_reads_report_date ON quizard_content_reads (report_date, content_item_id);
