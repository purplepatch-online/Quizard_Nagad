-- Track questions served to players, including questions they saw but did not answer.
-- The timestamp is a Bangladesh-local wall-clock value, matching the application DB convention.
create table if not exists quizapp_tournament_question_history (
  id bigserial primary key,
  summary_id bigint not null,
  user_id bigint not null,
  portal_id integer not null,
  event_id integer not null,
  question_id bigint not null,
  presented_at timestamp without time zone not null,
  unique (summary_id, question_id)
);

create index if not exists quizapp_tournament_question_history_recent_idx
  on quizapp_tournament_question_history (user_id, portal_id, presented_at desc);

create index if not exists quizapp_tournament_question_history_question_idx
  on quizapp_tournament_question_history (question_id, presented_at desc);

-- Seed the recent window for tournament questions answered before this table existed.
insert into quizapp_tournament_question_history
  (summary_id, user_id, portal_id, event_id, question_id, presented_at)
select distinct a.summary_id, a.user_id, a.portal_id, a.event_id, a.question_id, a.answered_at
from quizapp_quizanswerreview a
join cms_rules r on r.id = a.event_id
where lower(r.event_type) = 'tournament'
  and a.answered_at >= (now() at time zone 'Asia/Dhaka') - interval '7 days'
on conflict (summary_id, question_id) do nothing;
