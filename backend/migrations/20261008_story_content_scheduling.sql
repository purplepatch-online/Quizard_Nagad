alter table quizard_content_items
  add column if not exists scheduled_at timestamp without time zone;

create index if not exists quizard_content_items_scheduled_idx
  on quizard_content_items (scheduled_at, id)
  where status = 'draft' and scheduled_at is not null;
