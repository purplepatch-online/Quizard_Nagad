import { winnerWhitelistFilter, winnerSubscription, winnerWhitelistCacheVersion, loadWinnerPaymentCoverage, winnerWeeklyEligibility, winnerWeeklyMetrics } from '../lib/winnerEligibility'
import { dailyLeaderboardScoringCtes } from '../lib/dailyLeaderboardScoring'
import type { Context } from 'hono'
import sql from '../db'
import { weeklyWinnerScoringCtes } from '../lib/weeklyWinnerScoring'
import { getAuthenticatedUser } from './authControllers'
import { normalizeMsisdn } from '../lib/subscriptionAccess'
import { limitParam } from '../lib/requestAuth'
import { getRedisClient } from '../lib/quizSessionStore'
import { requireAdmin } from '../lib/requestAuth'
import { getPreviousDhakaDate, runDailyWinnerJob } from '../jobs/dailyWinnerJob'
import { getCurrentDhakaWeek, getPreviousDhakaWeek, runWeeklyWinnerJob } from '../jobs/weeklyWinnerJob'

const intQuery = (value: string | undefined, fallback: number) => {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback
}

const leaderboardCacheTtlSeconds = Math.max(5, Number(process.env.LEADERBOARD_CACHE_TTL_SECONDS ?? 15) || 15)

const leaderboardCacheKey = (eventId: number, portalId: number, limit: number, dateOverride?: string) =>
  `quizard:leaderboard:v3:${eventId}:${portalId}:${dateOverride ?? 'today'}:${limit}`

type LeaderboardRow = {
  msisdn: string
  [key: string]: unknown
}

const ratingBand = (rating: number) => rating <= 19 ? 'Brainy'
  : rating <= 29 ? 'Thinker'
    : rating <= 39 ? 'Specialist'
      : rating <= 49 ? 'Expert'
        : rating <= 59 ? 'Master' : 'Grandmaster'

const loadLeaderboard = async (eventId: number, portalId: number, limit: number, dateOverride?: string): Promise<LeaderboardRow[]> => {
  const leaderboardDate = dateOverride ?? new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date())
  const cacheKey = leaderboardCacheKey(eventId, portalId, limit, leaderboardDate)
  try {
    const cached = await (await getRedisClient()).get(cacheKey)
    if (cached) {
      const parsed: unknown = JSON.parse(cached)
      if (Array.isArray(parsed)) return parsed as LeaderboardRow[]
    }
  } catch {
    // Redis is an optimization; PostgreSQL remains the source of truth.
  }

  const eventFilter = eventId > 0 ? sql`and q.event_id = ${eventId}` : sql``
  const portalFilter = portalId > 0 ? sql`and q.portal_id = ${portalId}` : sql``
  const attempts = sql`
      select q.id, q.user_id, q.msisdn, q.event_id, q.portal_id, q.right_count, q.time_taken
      from quizapp_quizplaysummery q
      where q.is_valid = true and nullif(q.msisdn, '') is not null
        and not (coalesce(question_count,0)=0 and coalesce(right_count,0)=0 and coalesce(time_taken,0)=0)
        and q.date >= ${leaderboardDate}::date
        and q.date < ${leaderboardDate}::date + interval '1 day'
        ${eventFilter} ${portalFilter}
  `
  const rows = await sql`
    with ${dailyLeaderboardScoringCtes(attempts)},
    top_ranks as (
      select * from ranked
      order by right_count desc, time_taken asc nulls last, id asc
      limit ${Math.max(limit * 2, 20)}
    )
    select e.msisdn,
           coalesce(nullif(trim(p.name), ''), u.username, e.msisdn) as name,
           e.event_id,
           e.right_count::int as score,
           e.right_count::int as point,
           e.right_count::int as total_right_count,
           e.time_taken::int as time_taken,
           e.time_taken::int as total_time_taken,
           coalesce(p.avatar_img, '') as avatar_img,
           p.avatar_id,
           coalesce(p.rating, u.rating, 0)::int as rating,
           coalesce(nullif(p.rating_band, ''), nullif(u.rating_band, ''), 'Brainy') as rating_band,
           greatest(coalesce(p.hightest, 0), coalesce(u.hightest, 0))::int as hightest
    from top_ranks e
    left join lateral (
      select au.id, au.username, au.rating, au.rating_band, au.hightest
      from auth_user au
      where au.id = e.user_id
      union all
      select au.id, au.username, au.rating, au.rating_band, au.hightest
      from auth_user au
      where e.user_id is null
        and au.username in (e.msisdn, regexp_replace(regexp_replace(e.msisdn, '^880', ''), '^0', ''))
      limit 1
    ) u on true
    left join lateral (
      select pd.name, pd.avatar_img, pd.avatar_id, pd.rating, pd.rating_band, pd.hightest,
             pd.name_is_custom, pd.updated_at, pd.id
      from quizapp_participantdetail pd
      where pd.user_id = coalesce(e.user_id, u.id)
      order by pd.name_is_custom desc nulls last, pd.updated_at desc nulls last, pd.id desc
      limit 1
    ) p on true
    order by e.right_count desc, e.time_taken asc nulls last, e.id asc
    limit ${limit}
  `

  const uniqueRows = rows.filter((row, index, allRows) => {
    const identity = normalizeMsisdn(String(row.msisdn ?? ''))
    return identity && allRows.findIndex((candidate) =>
      normalizeMsisdn(String(candidate.msisdn ?? '')) === identity
    ) === index
  })
  const topTenScore = Number(uniqueRows[9]?.score ?? 0)
  const result = uniqueRows.map((row, index) => ({
    msisdn: String(row.msisdn ?? ''),
    name: String(row.name ?? ''),
    event_id: Number(row.event_id ?? eventId),
    score: Number(row.score ?? 0),
    point: Number(row.point ?? row.score ?? 0),
    right_count: Number(row.score ?? 0),
    total_right_count: Number(row.total_right_count ?? row.score ?? 0),
    time_taken: Number(row.time_taken ?? 0),
    total_time_taken: Number(row.total_time_taken ?? row.time_taken ?? 0),
    avatar_img: row.avatar_img ?? '',
    avatar_id: row.avatar_id == null ? null : Number(row.avatar_id),
    user_rank: index + 1,
    rating: Number(row.rating ?? 0),
    rating_band: String(row.rating_band ?? ratingBand(Number(row.rating ?? 0))),
    hightest: Number(row.hightest ?? 0),
    played_today: true,
    points_to_top_10: Math.max(0, topTenScore - Number(row.score ?? 0)),
  }))

  try {
    await (await getRedisClient()).setEx(cacheKey, leaderboardCacheTtlSeconds, JSON.stringify(result))
  } catch {
    // Do not fail a leaderboard request because Redis is unavailable.
  }
  return result
}

export const getLeaderboard = async (c: Context) => {
  const eventId = intQuery(c.req.query('event_id'), 0)
  const portal = intQuery(c.req.query('portal'), 15)
  const limit = limitParam(c.req.query('limit'), 100)
  return c.json(await loadLeaderboard(eventId, portal, limit))
}

const loadWeeklyLeaderboard = async (eventId: number, portalId: number, limit: number): Promise<LeaderboardRow[]> => {
  const { weekStartDate, weekEndDate } = getCurrentDhakaWeek()
  const eventFilter = eventId > 0 ? sql`and q.event_id = ${eventId}` : sql``
  const portalFilter = portalId > 0 ? sql`and q.portal_id = ${portalId}` : sql``
  const eligibleAttempts = sql`
      select q.*, r.question_set, r.allocated_time, r.passing_score
      from quizapp_quizplaysummery q
      left join cms_rules r on r.id = q.event_id
      where q.is_valid = true
        and nullif(q.msisdn, '') is not null
        and q.date::date between ${weekStartDate}::date and ${weekEndDate}::date
        ${eventFilter}
        ${portalFilter}
  `
  const rows = await sql`
    with ${weeklyWinnerScoringCtes(eligibleAttempts)},
    top_ranked as (
      select * from ranked
      order by effective_score desc, effective_time asc, days_played desc, user_id asc, normalized_msisdn asc
      limit ${Math.max(limit * 2, 20)}
    )
    select r.msisdn, r.event_id, r.portal_id,
           r.effective_score as total_right_count, r.effective_time as total_time_taken, r.effective_average_score,
           r.serial_no as user_rank, r.days_played, r.right_count as raw_score,
           r.time_taken as raw_time, r.score_stddev, r.time_stddev,
           coalesce(nullif(trim(p.name), ''), u.username, r.msisdn) as name,
           coalesce(p.avatar_img, '') as avatar_img,
           p.avatar_id,
           coalesce(p.rating, u.rating, 0)::int as rating,
           coalesce(nullif(p.rating_band, ''), nullif(u.rating_band, ''), 'Brainy') as rating_band,
           greatest(coalesce(p.hightest, 0), coalesce(u.hightest, 0))::int as hightest
    from top_ranked r
    left join auth_user u on (r.user_id is not null and u.id = r.user_id)
      or (r.user_id is null and (u.username = r.msisdn or u.username = regexp_replace(regexp_replace(r.msisdn, '^880', ''), '^0', '')))
    left join lateral (
      select pd.name, pd.avatar_img, pd.avatar_id, pd.rating, pd.rating_band, pd.hightest,
             pd.name_is_custom, pd.updated_at, pd.id
      from quizapp_participantdetail pd
      where (r.user_id is not null and pd.user_id = r.user_id) or (u.id is not null and pd.user_id = u.id)
      order by pd.name_is_custom desc nulls last, pd.updated_at desc nulls last, pd.id desc
      limit 1
    ) p on true
    order by r.effective_score desc, r.effective_time asc, r.days_played desc,
             r.user_id asc, r.normalized_msisdn asc
    limit ${limit}
  `

  const uniqueRows = rows.filter((row, index, allRows) => {
    const identity = `${row.event_id}:${row.portal_id}:${normalizeMsisdn(String(row.msisdn ?? ''))}`
    return identity !== ':' && allRows.findIndex((candidate) =>
      `${candidate.event_id}:${candidate.portal_id}:${normalizeMsisdn(String(candidate.msisdn ?? ''))}` === identity
    ) === index
  })

  return uniqueRows.map((row) => ({
    msisdn: String(row.msisdn ?? ''),
    name: String(row.name ?? ''),
    event_id: Number(row.event_id ?? eventId),
    portal_id: Number(row.portal_id ?? portalId),
    score: Number(row.effective_average_score ?? 0),
    effective_average_score: Number(row.effective_average_score ?? 0),
    point: Number(row.total_right_count ?? 0),
    right_count: Number(row.total_right_count ?? 0),
    total_right_count: Number(row.total_right_count ?? 0),
    time_taken: Number(row.total_time_taken ?? 0),
    total_time_taken: Number(row.total_time_taken ?? 0),
    days_played: Number(row.days_played ?? 0),
    total_evaluated_score: Number(row.raw_score ?? 0),
    total_evaluated_time: Number(row.raw_time ?? 0),
    score_stddev: Number(Number(row.score_stddev ?? 0).toFixed(2)),
    time_stddev: Number(Number(row.time_stddev ?? 0).toFixed(2)),
    avatar_img: row.avatar_img ?? '',
    avatar_id: row.avatar_id == null ? null : Number(row.avatar_id),
    user_rank: Number(row.user_rank ?? 0),
    rating: Number(row.rating ?? 0),
    rating_band: String(row.rating_band ?? ratingBand(Number(row.rating ?? 0))),
    hightest: Number(row.hightest ?? 0),
    played_today: false,
    week_start_date: weekStartDate,
    week_end_date: weekEndDate,
    points_to_top_10: 0,
  }))
}

export const getWeeklyLeaderboard = async (c: Context) => {
  const eventId = intQuery(c.req.query('event_id'), 0)
  const portal = intQuery(c.req.query('portal'), 15)
  const limit = limitParam(c.req.query('limit'), 100)
  return c.json(await loadWeeklyLeaderboard(eventId, portal, limit))
}

export const getParticipantLeaderboard = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ error: 'Unauthorized' }, 401)
  const eventId = intQuery(c.req.query('event_id'), 0)
  const portal = intQuery(c.req.query('portal'), 15)
  const leaderboard = await loadLeaderboard(eventId, portal, 100)
  const currentUser = leaderboard.find((row) => normalizeMsisdn(row.msisdn) === normalizeMsisdn(user.username)) ?? null
  return c.json({
    leaderboard,
    current_user: currentUser,
    user_rank: currentUser?.user_rank ?? null,
  })
}

export const loadFrozenWinners = async (eventId: number, portalId: number, winnerDate: string, limit: number, database = sql) => {
  const eventFilter = eventId > 0 ? sql`and h.event_id = ${eventId}` : sql``
  const portalFilter = portalId > 0 ? sql`and h.portal_id = ${portalId}` : sql``
  const coverage = await loadWinnerPaymentCoverage(database)
  const rows = await database`
    select h.msisdn, h.event_id, h.portal_id, h.right_count, h.time_taken,
           h.serial_no, h.category, h.service_type, to_char(h.date, 'YYYY-MM-DD') as date,
           coalesce(nullif(trim(p.name), ''), u.username, h.msisdn) as name,
           coalesce(p.avatar_img, '') as avatar_img,
           p.avatar_id,
           coalesce(p.rating, u.rating, 0)::int as rating,
           coalesce(nullif(p.rating_band, ''), nullif(u.rating_band, ''), 'Brainy') as rating_band,
           greatest(coalesce(p.hightest, 0), coalesce(u.hightest, 0))::int as hightest
    from quizapp_dailywinnerhistorytemp h
    join cms_rules r on r.id = h.event_id
    left join auth_user u on u.id = h.user_id
    left join lateral (
      select pd.name, pd.avatar_img, pd.avatar_id, pd.rating, pd.rating_band, pd.hightest,
             pd.name_is_custom, pd.updated_at, pd.id
      from quizapp_participantdetail pd
      where pd.user_id = h.user_id
      order by pd.name_is_custom desc nulls last, pd.updated_at desc nulls last, pd.id desc
      limit 1
    ) p on true
    where h.date = ${winnerDate}::date
      and h.right_count >= coalesce(r.passing_score, 0)
      ${winnerWhitelistFilter('h')}
      and exists (${winnerSubscription('h', coverage)})
      and (h.status in (2, 3) or (h.status = 1 and h.legacy_published = true))
      ${eventFilter}
      ${portalFilter}
    order by h.event_id, h.portal_id, h.serial_no asc
    limit ${limit}
  `

  return rows.map((row) => ({
    msisdn: String(row.msisdn ?? ''),
    name: String(row.name ?? ''),
    event_id: Number(row.event_id ?? eventId),
    portal_id: Number(row.portal_id ?? portalId),
    score: Number(row.right_count ?? 0),
    point: Number(row.right_count ?? 0),
    right_count: Number(row.right_count ?? 0),
    total_right_count: Number(row.right_count ?? 0),
    time_taken: Number(row.time_taken ?? 0),
    total_time_taken: Number(row.time_taken ?? 0),
    avatar_img: row.avatar_img ?? '',
    avatar_id: row.avatar_id == null ? null : Number(row.avatar_id),
    user_rank: Number(row.serial_no ?? 0),
    rating: Number(row.rating ?? 0),
    rating_band: String(row.rating_band ?? ratingBand(Number(row.rating ?? 0))),
    hightest: Number(row.hightest ?? 0),
    played_today: false,
    winner_date: String(row.date ?? winnerDate),
    service_type: String(row.service_type ?? 'Daily'),
    category: row.category ?? null,
    points_to_top_10: 0,
  }))
}

export const getWinners = async (c: Context) => {
  const eventId = intQuery(c.req.query('event_id'), 0)
  const portal = intQuery(c.req.query('portal'), 15)
  const limit = limitParam(c.req.query('limit'), 50)
  const winnerDate = c.req.query('date') ?? getPreviousDhakaDate()
  const serviceTypeByEvent: Record<number, string> = {
    34: 'Daily',
    75: 'Sports',
    149: 'BCS',
    150: 'Tournament',
  }
  const rows = await loadFrozenWinners(eventId, portal, winnerDate, limit)
  return c.json(rows.map((row) => ({
    ...row,
    serial_no: row.user_rank,
    global_rank: row.user_rank,
    service_type: serviceTypeByEvent[row.event_id] ?? row.service_type ?? 'Daily',
  })))
}

export const getTournamentActiveLeaderboard = async (c: Context) => {
  const eventId = intQuery(c.req.query('event_id') ?? c.req.query('quizid'), 150)
  const portal = intQuery(c.req.query('portal'), 15)
  const limit = limitParam(c.req.query('numberOfWinner') ?? c.req.query('limit'), 50)
  return c.json(await loadLeaderboard(eventId, portal, limit))
}

export const getTournamentYesterdayWinners = async (c: Context) => {
  const eventId = intQuery(c.req.query('event_id') ?? c.req.query('quizid'), 150)
  const portal = intQuery(c.req.query('portal'), 15)
  const limit = limitParam(c.req.query('numberOfWinner') ?? c.req.query('limit'), 50)
  const winnerDate = getPreviousDhakaDate()
  return c.json(await loadFrozenWinners(eventId, portal, winnerDate, limit))
}

const addDaysForResponse = (value: string, days: number) => {
  const date = new Date(`${value}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export const loadFrozenWeeklyWinners = async (eventId: number, portalId: number, weekStartDate: string, limit: number, database = sql) => {
  const eventFilter = eventId > 0 ? sql`and h.event_id = ${eventId}` : sql``
  const portalFilter = portalId > 0 ? sql`and h.portal_id = ${portalId}` : sql``
  const coverage = await loadWinnerPaymentCoverage(database)
  const rows = await database`
    select h.msisdn, h.event_id, h.portal_id, weekly.right_count, weekly.time_taken, weekly.effective_score, weekly.effective_average_score, weekly.score_stddev, weekly.effective_time, weekly.days_played,
           h.serial_no,h.selection_category,h.selection_rank,h.category, h.service_type, to_char(h.week_start_date, 'YYYY-MM-DD') as week_start_date,
           to_char(h.week_end_date, 'YYYY-MM-DD') as week_end_date,
           coalesce(nullif(trim(p.name), ''), u.username, h.msisdn) as name,
           coalesce(p.avatar_img, '') as avatar_img,
           p.avatar_id,
           coalesce(p.rating, u.rating, 0)::int as rating,
           coalesce(nullif(p.rating_band, ''), nullif(u.rating_band, ''), 'Brainy') as rating_band,
           greatest(coalesce(p.hightest, 0), coalesce(u.hightest, 0))::int as hightest
    from quizapp_weeklywinnerhistorytemp h
    join cms_rules r on r.id = h.event_id
    join lateral (${winnerWeeklyMetrics(coverage)}) weekly on true
    left join auth_user u on u.id = h.user_id
    left join lateral (
      select pd.name, pd.avatar_img, pd.avatar_id, pd.rating, pd.rating_band, pd.hightest,
             pd.name_is_custom, pd.updated_at, pd.id
      from quizapp_participantdetail pd
      where pd.user_id = h.user_id
      order by pd.name_is_custom desc nulls last, pd.updated_at desc nulls last, pd.id desc
      limit 1
    ) p on true
    where h.week_start_date = ${weekStartDate}::date
      ${winnerWhitelistFilter('h')}
      and exists (${winnerSubscription('h', coverage)})
      and (h.status in (2, 3) or (h.status = 1 and h.legacy_published = true))
      ${eventFilter}
      ${portalFilter}
    order by h.event_id, h.portal_id, weekly.effective_score desc, weekly.effective_time asc, weekly.days_played desc,h.user_id asc
    limit ${limit}
  `

  return rows.map((row,index) => ({
    msisdn: String(row.msisdn ?? ''),
    name: String(row.name ?? ''),
    event_id: Number(row.event_id ?? eventId),
    portal_id: Number(row.portal_id ?? portalId),
    score: Number(row.right_count ?? 0),
    point: Number(row.right_count ?? 0),
    right_count: Number(row.right_count ?? 0),
    total_right_count: Number(row.right_count ?? 0),
    time_taken: Number(row.time_taken ?? 0),
    total_time_taken: Number(row.time_taken ?? 0),
    avatar_img: row.avatar_img ?? '',
    avatar_id: row.avatar_id == null ? null : Number(row.avatar_id),
    user_rank: index+1,
    prize_category:String(row.selection_category??'legacy_ranked'),
    prize_rank:Number(row.selection_rank??row.serial_no??index+1),
    effective_score: Number(row.effective_score),
    effective_average_score: Number(row.effective_average_score),
    score_stddev: Number(row.score_stddev),
    effective_time: Number(row.effective_time),
    rating: Number(row.rating ?? 0),
    rating_band: String(row.rating_band ?? ratingBand(Number(row.rating ?? 0))),
    hightest: Number(row.hightest ?? 0),
    played_today: false,
    winner_date: String(row.week_start_date ?? weekStartDate),
    week_start_date: String(row.week_start_date ?? weekStartDate),
    week_end_date: String(row.week_end_date ?? addDaysForResponse(weekStartDate, 6)),
    service_type: String(row.service_type ?? 'Sports'),
    category: row.category ?? null,
    points_to_top_10: 0,
  }))
}

export const loadTournamentTopWinners = async (eventId: number, portalId: number, limit: number, refresh = false, database = sql) => {
  const day = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
  const cacheKey = `quizard:tournament-top:v6:${winnerWhitelistCacheVersion()}:${eventId}:${portalId}:${limit}:${day}`
  if (!refresh && database === sql) {
    try {
      const value = await (await getRedisClient()).get(cacheKey)
      if (value) { const rows = JSON.parse(value); if (Array.isArray(rows)) return rows }
    } catch { /* PostgreSQL remains available without Redis. */ }
  }
  const eventFilter = eventId > 0 ? sql`and q.event_id = ${eventId}` : sql`and q.event_id = 150`
  const portalFilter = portalId > 0 ? sql`and q.portal_id = ${portalId}` : sql``
  const coverage = await loadWinnerPaymentCoverage(database)
  const rows = await database`
    with campaign_attempts as (
      select q.*, greatest(coalesce(r.round, 2), 1) as daily_round_limit,
             row_number() over (
               partition by q.event_id, q.portal_id, q.date::date,
                 regexp_replace(regexp_replace(q.msisdn, '^880', ''), '^0', '')
               order by q.right_count desc, q.time_taken asc nulls last, q.id asc
             ) as daily_round_rank
      from quizapp_quizplaysummery q
      join cms_rules r on r.id = q.event_id
      where q.is_valid = true
        and nullif(q.msisdn, '') is not null
        ${winnerWhitelistFilter('q')}
        and q.right_count >= coalesce(r.passing_score,0)
        and not (coalesce(q.question_count,0)=0 and coalesce(q.right_count,0)=0 and coalesce(q.time_taken,0)=0)
        and (r.sdate is null or q.date >= r.sdate)
        and (r.edate is null or q.date < r.edate + interval '1 day')
        and q.date < (now() at time zone 'Asia/Dhaka')::date + interval '1 day'
        ${eventFilter}
        ${portalFilter}
    ), aggregated as (
      select max(q.user_id) as user_id, q.event_id, q.portal_id,
             regexp_replace(regexp_replace(q.msisdn, '^880', ''), '^0', '') as normalized_msisdn,
             max(q.msisdn) as msisdn,
             sum(q.right_count)::int as right_count,
             sum(q.time_taken)::int as time_taken,
             min(q.created_at) as created_at
      from campaign_attempts q
      join cms_rules r on r.id=q.event_id
      where q.daily_round_rank <= q.daily_round_limit
        and exists (${winnerSubscription('q', coverage)})
      group by q.event_id, q.portal_id,
               regexp_replace(regexp_replace(q.msisdn, '^880', ''), '^0', '')
    ), ranked as (
      select *, row_number() over (
        partition by event_id, portal_id
        order by right_count desc, time_taken asc, created_at asc, user_id asc nulls last, normalized_msisdn asc
      ) as serial_no
      from aggregated
    ), top_ranked as (
      select * from ranked
      order by event_id, portal_id, serial_no
      limit ${limit}
    )
    select r.msisdn, r.event_id, r.portal_id, r.right_count, r.time_taken, r.serial_no,
           coalesce(nullif(trim(p.name), ''), u.username, r.msisdn) as name,
           coalesce(p.avatar_img, '') as avatar_img, p.avatar_id,
           coalesce(p.rating, u.rating, 0)::int as rating,
           coalesce(nullif(p.rating_band, ''), nullif(u.rating_band, ''), 'Brainy') as rating_band,
           greatest(coalesce(p.hightest, 0), coalesce(u.hightest, 0))::int as hightest
    from top_ranked r
    left join lateral (
      select au.id, au.username, au.rating, au.rating_band, au.hightest
      from auth_user au
      where au.id = r.user_id
      union all
      select au.id, au.username, au.rating, au.rating_band, au.hightest
      from auth_user au
      where r.user_id is null and au.username in
        (r.normalized_msisdn, '0' || r.normalized_msisdn, '880' || r.normalized_msisdn)

      limit 1
    ) u on true
    left join lateral (
      select pd.name, pd.avatar_img, pd.avatar_id, pd.rating, pd.rating_band, pd.hightest,
             pd.name_is_custom, pd.updated_at, pd.id
      from quizapp_participantdetail pd
      where pd.user_id = coalesce(r.user_id, u.id)
      order by pd.name_is_custom desc nulls last, pd.updated_at desc nulls last, pd.id desc
      limit 1
    ) p on true
    order by r.event_id, r.portal_id, r.serial_no
  `

  const result = rows.map((row) => ({
    msisdn: String(row.msisdn ?? ''),
    name: String(row.name ?? ''),
    event_id: Number(row.event_id ?? eventId),
    portal_id: Number(row.portal_id ?? portalId),
    score: Number(row.right_count ?? 0),
    point: Number(row.right_count ?? 0),
    right_count: Number(row.right_count ?? 0),
    total_right_count: Number(row.right_count ?? 0),
    time_taken: Number(row.time_taken ?? 0),
    total_time_taken: Number(row.time_taken ?? 0),
    avatar_img: row.avatar_img ?? '',
    avatar_id: row.avatar_id == null ? null : Number(row.avatar_id),
    user_rank: Number(row.serial_no ?? 0),
    serial_no: Number(row.serial_no ?? 0),
    global_rank: Number(row.serial_no ?? 0),
    rating: Number(row.rating ?? 0),
    rating_band: String(row.rating_band ?? ratingBand(Number(row.rating ?? 0))),
    hightest: Number(row.hightest ?? 0),
    played_today: false,
    service_type: 'Tournament',
    category: null,
    points_to_top_10: 0,
  }))
  if (database === sql) {
    try { await (await getRedisClient()).set(cacheKey, JSON.stringify(result), {EX: 60}) }
    catch { /* Cache is optional. */ }
  }
  return result
}

export const getWeeklyWinners = async (c: Context) => {
  const eventId = intQuery(c.req.query('event_id'), 0)
  const portal = intQuery(c.req.query('portal'), 15)
  const limit = limitParam(c.req.query('limit'), 50)
  const weekStartDate = c.req.query('week_start_date') ?? getPreviousDhakaWeek().weekStartDate
  const serviceTypeByEvent: Record<number, string> = { 75: 'Sports', 149: 'BCS' }
  const rows = await loadFrozenWeeklyWinners(eventId, portal, weekStartDate, limit)
  return c.json(rows.map((row) => ({
    ...row,
    serial_no: row.user_rank,
    global_rank: row.user_rank,
    service_type: serviceTypeByEvent[row.event_id] ?? row.service_type ?? 'Sports',
  })))
}

const tournamentTopRequests = new Map<string, ReturnType<typeof loadTournamentTopWinners>>()

export const getTournamentTopWinners = async (c: Context) => {
  const eventId = intQuery(c.req.query('event_id'), 150)
  const portal = intQuery(c.req.query('portal'), 15)
  const limit = limitParam(c.req.query('limit'), 50)
  const key = `${eventId}:${portal}:${limit}`
  let request = tournamentTopRequests.get(key)
  if (!request) {
    request = loadTournamentTopWinners(eventId, portal, limit)
    tournamentTopRequests.set(key, request)
  }
  try { return c.json(await request) }
  finally { if (tournamentTopRequests.get(key) === request) tournamentTopRequests.delete(key) }
}

export const processDailyWinners = async (c: Context) => {
  const access = await requireAdmin(c)
  if (!access.user) return c.json({ error: 'Admin access required' }, access.status)

  let body: Record<string, unknown> = {}
  try {
    body = await c.req.json()
  } catch {
    // Empty body means process the previous Bangladesh day for all events.
  }

  const eventIds = Array.isArray(body.event_ids)
    ? body.event_ids.map(Number).filter((value) => Number.isInteger(value) && value > 0)
    : undefined
  const result = await runDailyWinnerJob({
    date: typeof body.date === 'string' ? body.date : undefined,
    eventIds,
    portalId: Number(body.portal_id ?? 0),
    limit: Number(body.limit ?? 50),
    autoApprove: body.auto_approve === true,
  })
  return c.json({ ok: true, ...result })
}

export const processWeeklyWinners = async (c: Context) => {
  const access = await requireAdmin(c)
  if (!access.user) return c.json({ error: 'Admin access required' }, access.status)

  let body: Record<string, unknown> = {}
  try {
    body = await c.req.json()
  } catch {
    // Empty body means process the previous completed Thursday-Wednesday week.
  }

  const eventIds = Array.isArray(body.event_ids)
    ? body.event_ids.map(Number).filter((value) => Number.isInteger(value) && value > 0)
    : undefined
  const range = getPreviousDhakaWeek(typeof body.reference_date === 'string' ? body.reference_date : undefined)
  const result = await runWeeklyWinnerJob({
    weekStartDate: typeof body.week_start_date === 'string' ? body.week_start_date : range.weekStartDate,
    weekEndDate: typeof body.week_end_date === 'string' ? body.week_end_date : range.weekEndDate,
    eventIds,
    portalId: Number(body.portal_id ?? 0),
    limit: Number(body.limit ?? 50),
    autoApprove: body.auto_approve === true,
  })
  return c.json({ ok: true, ...result })
}

export const getWinAmount = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ error: 'Unauthorized' }, 401)
  const portalId = intQuery(c.req.query('portal'), 15)
  const rows = await sql`
    select coalesce(sum(amount), 0)::numeric(12, 2) as total_win_amount,
           count(*)::int as disbursed_prizes
    from quizapp_winnerpayoutledger
    where user_id = ${user.id} and portal_id = ${portalId} and currency = 'BDT'
  `
  return c.json({
    total_win_amount: Number(rows[0]?.total_win_amount ?? 0),
    disbursed_prizes: Number(rows[0]?.disbursed_prizes ?? 0),
    currency: 'BDT',
  })
}
