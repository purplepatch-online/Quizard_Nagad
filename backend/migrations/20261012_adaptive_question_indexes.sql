-- Optional performance indexes for adaptive allocation. No difficulty labels,
-- player ratings, subscriptions, or historical scores are rewritten.
create index if not exists cms_questions_approved_pool_idx
  on cms_questions (company_id, category_id, created_at desc)
  where status = 'approved';

create index if not exists quiz_question_history_player_question_idx
  on quizapp_tournament_question_history (user_id, portal_id, question_id, presented_at desc);

create index if not exists quiz_rating_history_selection_idx
  on quizard_participant_rating_history (user_id, portal_id, event_id, created_at desc, id desc);
