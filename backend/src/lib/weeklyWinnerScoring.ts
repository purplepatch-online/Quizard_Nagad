import sql from '../db'
import type { PendingQuery, Row } from 'postgres'

const BENCHMARK_DAILY_ROUNDS = 3

/** Shared scoring for the live board and settlement. Input contains eligible attempts. */
export const weeklyWinnerScoringCtes = (eligibleAttempts: PendingQuery<Row[]>) => sql`
  eligible_attempts as (${eligibleAttempts}),
  daily_attempts as (
    select q.*,
           regexp_replace(regexp_replace(q.msisdn, '^880', ''), '^0', '') as normalized_msisdn,
           q.date::date as play_date,
           greatest(0, least(coalesce(nullif(nullif(q.question_set::text, '')::integer, 0), 60), coalesce(q.right_count, 0)))::numeric as best_score,
           greatest(0, least(coalesce(nullif(q.allocated_time, 0), 180), coalesce(q.time_taken, 180)))::numeric as best_time,
           row_number() over (
             partition by q.event_id, q.portal_id,
               regexp_replace(regexp_replace(q.msisdn, '^880', ''), '^0', ''), q.date::date
             order by greatest(0, least(coalesce(nullif(nullif(q.question_set::text, '')::integer, 0), 60), coalesce(q.right_count, 0))) desc,
                      greatest(0, least(coalesce(nullif(q.allocated_time, 0), 180), coalesce(q.time_taken, 180))) asc,
                      q.created_at asc nulls last, q.user_id asc, q.id asc
           ) as attempt_rank
    from eligible_attempts q
  ), daily_rounds as (
    select d.*,
           row_number() over (
             partition by event_id, portal_id, normalized_msisdn
             order by best_score desc, best_time asc, play_date desc, user_id asc, id asc
           ) as daily_rank,
           count(*) over (
             partition by event_id, portal_id, normalized_msisdn
           ) as total_days_played
    from daily_attempts d
    where attempt_rank = 1
  ), evaluated as (
    select event_id, portal_id, normalized_msisdn,
           (array_agg(user_id order by daily_rank))[1] as user_id,
           (array_agg(msisdn order by daily_rank))[1] as msisdn,
           (array_agg(payer order by (payer is not null and upper(trim(payer)) not in ('', 'N/A', 'NA', 'NULL')) desc, daily_rank))[1] as payer,
           (array_agg(coalesce(nullif(to_jsonb(daily_rounds)->>'serviceType', ''), nullif(to_jsonb(daily_rounds)->>'servicetype', ''), 'Sports') order by daily_rank))[1] as service_type,
           (array_agg(category order by daily_rank))[1] as category,
           max(total_days_played)::int as days_played,
           count(*)::int as evaluated_days,
           max(coalesce((to_jsonb(daily_rounds)->>'passing_score')::numeric,0)) as passing_score,
           sum(best_score)::int as right_count,
           sum(best_time)::int as time_taken,
           coalesce(stddev_pop(best_score), 0) as score_stddev,
           coalesce(stddev_pop(best_time), 0) as time_stddev
    from daily_rounds
    where daily_rank <= ${BENCHMARK_DAILY_ROUNDS}
    group by event_id, portal_id, normalized_msisdn
  ), scored as (
    select e.*,
           round(greatest(0::numeric, right_count - score_stddev), 2) as effective_score,
           round(time_taken + time_stddev, 2) as effective_time,
           round(greatest(0::numeric, right_count - score_stddev) / greatest(evaluated_days, 1), 2) as effective_average_score
    from evaluated e
  ), ranked as (
    select s.*, row_number() over (
      partition by event_id, portal_id
      order by effective_score desc, effective_time asc, days_played desc,
               user_id asc, normalized_msisdn asc
    ) as serial_no
    from scored s
    where greatest(0::numeric, right_count - score_stddev) / greatest(evaluated_days, 1) >= passing_score
  )
`
