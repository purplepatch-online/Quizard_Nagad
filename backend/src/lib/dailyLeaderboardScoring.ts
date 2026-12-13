import sql from '../db'
import type {PendingQuery, Row} from 'postgres'

// Public leaderboard and personal profile use the same best-attempt and tie rules.
export const dailyLeaderboardScoringCtes = (attempts: PendingQuery<Row[]>) => sql`
  eligible as (${attempts}),
  daily_attempts as (
    select q.*, count(*) over (
      partition by event_id,portal_id,regexp_replace(regexp_replace(msisdn, '^880', ''), '^0', '')
    )::int as rounds_played, row_number() over (
      partition by event_id, portal_id,
        regexp_replace(regexp_replace(msisdn, '^880', ''), '^0', '')
      order by right_count desc, time_taken asc nulls last, id asc
    ) as attempt_rank from eligible q
  ), ranked as (
    select d.*, row_number() over (
      partition by event_id, portal_id
      order by right_count desc, time_taken asc nulls last, id asc
    ) as user_rank from daily_attempts d where attempt_rank=1
  )
`
