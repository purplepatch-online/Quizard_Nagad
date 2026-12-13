create table if not exists quizard_content_topics (
  id bigserial primary key,
  category_slug text not null references quizard_content_categories(slug) on update cascade on delete restrict,
  series_name text not null default '',
  topic_number integer not null check (topic_number > 0),
  title text not null,
  status text not null default 'unwritten' check (status in ('unwritten', 'written')),
  written_at timestamp without time zone,
  created_at timestamp without time zone not null default (now() at time zone 'Asia/Dhaka'),
  updated_at timestamp without time zone not null default (now() at time zone 'Asia/Dhaka'),
  unique (category_slug, topic_number),
  check ((status = 'unwritten' and written_at is null) or (status = 'written' and written_at is not null))
);

alter table quizard_content_topics
  add column if not exists series_name text not null default '';

create index if not exists quizard_content_topics_unwritten_idx
  on quizard_content_topics (category_slug, status, topic_number);
