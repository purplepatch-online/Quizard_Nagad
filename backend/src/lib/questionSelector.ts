import type { Sql, TransactionSql } from 'postgres'
import sql from '../db'
import { chooseQuestionCandidates, difficultyMix, difficultyQuotas, selectionRating, type QuestionCandidate, type QuestionSelectionMode } from './questionSelectionPolicy'

type SelectionOptions = {
  userId: number; portalId: number; eventId: number; count: number
  categoryIds: number[]; trial: boolean; tournament: boolean; mode: QuestionSelectionMode
}
export type SelectedQuestion = QuestionCandidate & {
  question: string; option1: string; option2: string; option3: string | null; option4: string | null
  options_nub: number; category_id: number | null; answer: string; weightage: unknown
}

export async function selectQuizQuestions(options: SelectionOptions, query: Sql | TransactionSql = sql): Promise<SelectedQuestion[]> {
  const { userId, portalId, eventId, count, categoryIds, trial, tournament, mode } = options
  if (!Number.isSafeInteger(count) || count < 1 || count > 1000) throw new Error('Question count must be between 1 and 1000')
  const ratingsRequest = !trial && mode === 'adaptive' ? query<{ rating_after: unknown }[]>`
    select rating_after from quizard_participant_rating_history
    where user_id = ${userId} and portal_id = ${portalId} and event_id = ${eventId}
    order by created_at desc, id desc limit 3
  ` : Promise.resolve([])
  const categoryFilter = categoryIds.length ? sql`and q.category_id in ${sql(categoryIds)}` : sql``
  // At most 2 * round size candidates per difficulty reach the application.
  // SQL handles eligibility, freshness-weighted randomness and category balance.
  const candidatesRequest = query<SelectedQuestion[]>`
    with eligible as (
      select q.id, q.question, q.option1, q.option2, q.option3, q.option4,
        q.options_nub, q.category_id, q.ans as answer, q.weightage,
        case when coalesce(q.weightage::text, '') ~ '^[[:space:]]*([1-6]|[[][[:space:]]*[1-6]([[:space:]]*,[[:space:]]*[1-6])*[[:space:]]*[]])[[:space:]]*$'
          then (select round(avg(m[1]::numeric))::int from regexp_matches(q.weightage::text, '[1-6]', 'g') m)
          else 2 end as difficulty,
        coalesce(q.scheduled_at, q.created_at, timestamp '1970-01-01') as fresh_at,
        exists (
          select 1 from quizapp_tournament_question_history h
          join cms_rules played_rule on played_rule.id = h.event_id
          where h.question_id = q.id and h.user_id = ${userId} and h.portal_id = ${portalId}
            and h.presented_at >= (now() at time zone 'Asia/Dhaka') - interval '7 days'
            and (h.event_id = ${eventId} or (${tournament} and lower(played_rule.event_type) = 'tournament'))
        ) as recently_seen
      from cms_questions q
      where q.status = 'approved'
        and (q.scheduled_at is null or q.scheduled_at <= (now() at time zone 'Asia/Dhaka'))
        and (q.company_id = ${portalId} or q.company_id is null)
        ${categoryFilter}
    ), weighted as (
      select *, -ln(greatest(random(), 0.000000000001)) /
        (case when ${mode === 'random'} then 1 else
          1 + 3 * power(0.5, greatest(0, extract(epoch from ((now() at time zone 'Asia/Dhaka') - fresh_at))) / (30.0 * 86400))
        end) as priority
      from eligible where (not ${trial} or difficulty <= 2)
    ), category_order as (
      select *, row_number() over (
        partition by difficulty, recently_seen, category_id order by priority, id
      ) as category_position from weighted
    ), ranked as (
      select *, row_number() over (
        partition by difficulty order by recently_seen, category_position, priority, id
      ) as level_position from category_order
    )
    select * from ranked where level_position <= ${count * 2}
    order by difficulty, level_position
  `
  const [ratings, candidates] = await Promise.all([ratingsRequest, candidatesRequest])
  const quotas = difficultyQuotas(count, difficultyMix(selectionRating(ratings), trial, mode))
  return chooseQuestionCandidates(candidates, quotas)
}
