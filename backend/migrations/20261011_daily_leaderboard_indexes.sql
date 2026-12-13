-- Execute each statement outside a transaction. CONCURRENTLY keeps normal
-- quiz reads and writes available while these lookup indexes are built.
create index concurrently if not exists quizplaysummery_daily_leaderboard_idx
  on quizapp_quizplaysummery (portal_id, event_id, date)
  include (id, user_id, msisdn, right_count, time_taken)
  where is_valid = true and nullif(msisdn, '') is not null;

create index concurrently if not exists participantdetail_leaderboard_user_idx
  on quizapp_participantdetail
  (user_id, name_is_custom desc nulls last, updated_at desc nulls last, id desc);

create index concurrently if not exists auth_user_leaderboard_username_idx
  on auth_user (username);
