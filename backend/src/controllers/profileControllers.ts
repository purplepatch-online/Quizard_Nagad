import { getReferralSummary } from './referralControllers'
import { dailyLeaderboardScoringCtes } from '../lib/dailyLeaderboardScoring'
import type { Context } from 'hono'
import sql from '../db'
import { getAuthenticatedUser } from './authControllers'
import { getEventEntitlements, hasQuizAccess, isWhitelistedMsisdn } from '../lib/subscriptionAccess'
import { getRedisClient } from '../lib/quizSessionStore'
const ratingHistoryCacheTtlSeconds = Math.max(5, Math.min(300, Number(process.env.RATING_HISTORY_CACHE_TTL_SECONDS ?? 30) || 30))

const ratingHistoryCacheKey = (scope: string, userId: number, portalId: number, eventId: number, year: number, month: number | null) =>
  "quizard:rating-history:" + scope + ":" + userId + ":" + portalId + ":" + eventId + ":" + year + ":" + (month ?? "all")

const readRatingHistoryCache = async <T>(key: string): Promise<T | null> => {
  try {
    const client = await getRedisClient()
    const value = await client.get(key)
    return value ? JSON.parse(value) as T : null
  } catch {
    return null
  }
}

const writeRatingHistoryCache = async (key: string, value: unknown) => {
  try {
    const client = await getRedisClient()
    await client.set(key, JSON.stringify(value), { EX: ratingHistoryCacheTtlSeconds })
  } catch {
    // Rating history remains available when Redis is unavailable.
  }

}

const ratingBandTitle = (rating: number) => rating <= 19 ? 'Brainy' : rating <= 29 ? 'Thinker' : rating <= 39 ? 'Specialist' : rating <= 49 ? 'Expert' : rating <= 59 ? 'Master' : 'Grandmaster'


export const getProfile = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ error: 'Unauthorized' }, 401)
  const portal = Number(c.req.query('portal') ?? 15)
  const rows = await sql`select p.*, u.username, u.username as msisdn, u.email, u.first_name, u.last_name, u.date_joined, (u.date_joined >= (now() at time zone 'Asia/Dhaka') - interval '1 month') as is_new_user_promo, u.rating as user_rating, u.rating_band as user_rating_band from quizapp_participantdetail p join auth_user u on u.id = p.user_id where p.user_id = ${user.id} and p.company_id = ${portal} order by p.id desc limit 1`
  // Match the legacy .NET endpoint consumed by getUser(): an array of
  // participant records, not a `{ profile }` wrapper.
  if (!rows[0]) return c.json([])
  const eventSubscriptions = await getEventEntitlements(Number(user.id), user.username, portal)
  const [isSubscribe, isSubscribeSports, isSubscribeBcs, isSubscribeTournament] = [34, 75, 149, 150].map(id => eventSubscriptions[id] === true)
  const isWhitelisted = isWhitelistedMsisdn(user.username)
  return c.json([{ ...rows[0], eventSubscriptions, isWhitelisted, isSubscribe, isSubscribeSports, isSubscribeBcs, isSubscribeTournament }])
}

export const getAllEventRatings = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ error: 'Unauthorized' }, 401)
  const portal = Number(c.req.query('portalId') || 15)
  const year = Number(c.req.query('year') || new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Dhaka', year: 'numeric' }).format(new Date()))
  const monthValue = c.req.query('month')
  const month = monthValue && monthValue !== 'all' ? Number(monthValue) : null
  if (!Number.isSafeInteger(portal) || portal < 1 || !Number.isSafeInteger(year) || year < 2000 || year > 2100 || (month != null && (!Number.isInteger(month) || month < 1 || month > 12))) return c.json({ error: 'Invalid date or portal.' }, 400)
  const from = `${year}-${String(month ?? 1).padStart(2,'0')}-01`
  const endYear = month == null || month === 12 ? year + 1 : year
  const endMonth = month == null || month === 12 ? 1 : month + 1
  const to = `${endYear}-${String(endMonth).padStart(2,'0')}-01`
  const [history, latest, mostRecent] = await Promise.all([
    sql`select event_id, id, round_score, rating_before, rating_delta, rating_after, rating_band,
      to_char(created_at, 'YYYY-MM-DD"T"HH24:MI:SS.US') as local_time
      from quizard_participant_rating_history where user_id=${user.id} and portal_id=${portal}
        and created_at>=${from}::timestamp and created_at<${to}::timestamp
      order by created_at desc, id desc`,
    sql`select distinct on (event_id) event_id, rating_after, max(rating_after) over(partition by event_id) as highest
      from quizard_participant_rating_history where user_id=${user.id} and portal_id=${portal} order by event_id, created_at desc, id desc`,
    sql`select rating_after, rating_band, event_id
      from quizard_participant_rating_history where user_id=${user.id} and portal_id=${portal}
      order by created_at desc, id desc limit 1`,
  ])
  const ratings: Record<string, any> = {}
  for (const row of latest) ratings[row.event_id] = { eventId: Number(row.event_id), currentRating: Number(row.rating_after), highestRating: Number(row.highest), recentHistory: [] }
  for (const row of history) {
    const value = ratings[row.event_id] ||= { eventId: Number(row.event_id), currentRating: 0, highestRating: 0, recentHistory: [] }
    value.recentHistory.push({ id: Number(row.id), eventId: Number(row.event_id), roundScore: Number(row.round_score), ratingBefore: Number(row.rating_before), ratingDelta: Number(row.rating_delta), ratingAfter: Number(row.rating_after), createdAt: row.local_time })
  }
  const latestRating = mostRecent[0] ? Number(mostRecent[0].rating_after) : Number(user.rating ?? 0)
  const peakRating = Math.max(Number(user.hightest ?? 0), latestRating, ...Object.values(ratings).map((r: any) => Number(r.highestRating || 0)))
  return c.json({ ratings, latestRating, peakRating, latestBand: ratingBandTitle(latestRating) })
}

export const getRatingHistory = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ error: 'Unauthorized' }, 401)

  const portalId = Number(c.req.query('portalId') ?? c.req.query('portal') ?? 15)
  const eventId = Number(c.req.query('eventId') ?? c.req.query('event_id') ?? 34)
  const yearValue = c.req.query('year')
  const monthValue = c.req.query('month')
  const year = yearValue ? Number(yearValue) : Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Dhaka', year: 'numeric' }).format(new Date()))
  const month = monthValue && monthValue !== 'all' ? Number(monthValue) : null

  if (![portalId, eventId, year].every(Number.isInteger) || portalId <= 0 || eventId <= 0 || year < 2000 || year > 2100) {
    return c.json({ error: 'Portal, event, and year must be valid.' }, 400)
  }
  if (month !== null && (!Number.isInteger(month) || month < 1 || month > 12)) {
    return c.json({ error: 'Month must be between 1 and 12.' }, 400)
  }
  const cacheKey = ratingHistoryCacheKey('monthly', user.id, portalId, eventId, year, month)
  const cached = await readRatingHistoryCache<Record<string, unknown>>(cacheKey)
  if (cached) return c.json(cached)

  const history = month === null
    ? await sql`
        select id, portal_id, event_id, round_score, rating_before, rating_delta,
               rating_after, rating_band, created_at, extract(month from created_at)::int as month_number
        from quizard_participant_rating_history
        where user_id = ${user.id}
          and portal_id = ${portalId}
          and event_id = ${eventId}
          and extract(year from created_at) = ${year}
        order by created_at desc, id desc
      `
    : await sql`
        select id, portal_id, event_id, round_score, rating_before, rating_delta,
               rating_after, rating_band, created_at, extract(month from created_at)::int as month_number
        from quizard_participant_rating_history
        where user_id = ${user.id}
          and portal_id = ${portalId}
          and event_id = ${eventId}
          and extract(year from created_at) = ${year}
          and extract(month from created_at) = ${month}
        order by created_at desc, id desc
      `

  const latest = (await sql`
    select rating_after, rating_band
    from quizard_participant_rating_history
    where user_id = ${user.id} and portal_id = ${portalId} and event_id = ${eventId}
    order by created_at desc, id desc limit 1
  `)[0]
  const participant = (await sql`
    select rating, rating_band
    from quizapp_participantdetail
    where user_id = ${user.id} and company_id = ${portalId}
    order by id desc limit 1
  `)[0]

  const currentRating = Number(latest?.rating_after ?? participant?.rating ?? 0)
  const mappedHistory = history.map((row) => ({
    id: Number(row.id),
    portalId: Number(row.portal_id),
    eventId: Number(row.event_id),
    roundScore: Number(row.round_score ?? 0),
    ratingBefore: Number(row.rating_before ?? 0),
    ratingDelta: Number(row.rating_delta ?? 0),
    ratingAfter: Number(row.rating_after ?? 0),
    bandTitle: ratingBandTitle(Number(row.rating_after ?? 0)),
    createdAt: row.created_at,
  }))
  const highest = (await sql`
    select coalesce(max(rating_after), 0)::int as highest_rating
    from quizard_participant_rating_history
    where user_id = ${user.id} and portal_id = ${portalId} and event_id = ${eventId}
  `)[0]

  const response = {
    userId: user.id,
    portalId,
    eventId,
    year,
    month,
    currentRating,
    currentBandTitle: ratingBandTitle(currentRating),
    highestRating: Math.max(Number(highest?.highest_rating ?? 0), currentRating),
    recentHistory: mappedHistory,
    history: mappedHistory,
  }
  await writeRatingHistoryCache(cacheKey, response)
  return c.json(response)
}

export const getYearlyRatingHistory = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ error: 'Unauthorized' }, 401)
  const portalId = Number(c.req.query('portalId') ?? c.req.query('portal') ?? 15)
  const eventId = Number(c.req.query('eventId') ?? c.req.query('event_id') ?? 34)
  const yearValue = Number(c.req.query('year') ?? Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Dhaka', year: 'numeric' }).format(new Date())))
  if (![portalId, eventId, yearValue].every(Number.isInteger) || portalId <= 0 || eventId <= 0 || yearValue < 2000 || yearValue > 2100) {
    return c.json({ error: 'Portal, event, and year must be valid.' }, 400)
  }
  const cacheKey = ratingHistoryCacheKey('yearly', user.id, portalId, eventId, yearValue, null)
  const cached = await readRatingHistoryCache<Record<string, unknown>>(cacheKey)
  if (cached) return c.json(cached)

  const rows = await sql`
    select id, portal_id, event_id, round_score, rating_before, rating_delta,
           rating_after, rating_band, created_at, extract(month from created_at)::int as month_number
    from quizard_participant_rating_history
    where user_id = ${user.id} and portal_id = ${portalId} and event_id = ${eventId}
      and extract(year from created_at) = ${yearValue}
    order by created_at asc, id asc
  `
  const mapped = rows.map((row) => ({
    id: Number(row.id), portalId: Number(row.portal_id), eventId: Number(row.event_id),
    roundScore: Number(row.round_score ?? 0), ratingBefore: Number(row.rating_before ?? 0),
    ratingDelta: Number(row.rating_delta ?? 0), ratingAfter: Number(row.rating_after ?? 0),
    bandTitle: ratingBandTitle(Number(row.rating_after ?? 0)), createdAt: row.created_at, monthNumber: Number(row.month_number ?? 0),
  }))
  const latest = (await sql`
    select rating_after, rating_band from quizard_participant_rating_history
    where user_id = ${user.id} and portal_id = ${portalId} and event_id = ${eventId}
    order by created_at desc, id desc limit 1
  `)[0]
  const currentRating = Number(latest?.rating_after ?? 0)
  const monthlyProgression = Array.from({ length: 12 }, (_, index) => {
    const month = index + 1
    const records = mapped.filter((row) => row.monthNumber === month)
    const previous = mapped.filter((row) => row.monthNumber <= month).at(-1)
    const point = records.at(-1) ?? previous
    return {
      month,
      monthName: new Date(2000, index, 1).toLocaleString('en-US', { month: 'short' }),
      ratingAfter: point?.ratingAfter ?? null,
      roundScore: records.at(-1)?.roundScore ?? null,
      hasData: records.length > 0,
      gamesPlayed: records.length,
    }
  })
  const highest = Math.max(currentRating, ...mapped.map((row) => row.ratingAfter), 0)
  const response = {
    userId: user.id, portalId, eventId, year: yearValue,
    currentRating, currentBandTitle: ratingBandTitle(currentRating),
    highestRating: highest, monthlyProgression, recentHistory: mapped, history: mapped,
  }
  await writeRatingHistoryCache(cacheKey, response)
  return c.json(response)
}

export const processRating = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ error: 'Unauthorized' }, 401)
  const body = await c.req.json<{ portalId?: number; eventId?: number }>().catch(() => ({} as { portalId?: number; eventId?: number }))
  const portalId = Number(body.portalId ?? 15)
  const eventId = Number(body.eventId ?? 34)
  if (!Number.isInteger(portalId) || portalId <= 0 || !Number.isInteger(eventId) || eventId <= 0) return c.json({ error: 'Portal and event must be valid.' }, 400)
  const result = await sql.begin(async (tx) => {
    const previous = (await tx`select * from quizard_participant_rating_history where user_id = ${user.id} and portal_id = ${portalId} and event_id = ${eventId} and created_at::date = ((now() at time zone 'Asia/Dhaka')::date) order by id desc limit 1`)[0]
    if (previous) return previous
    const play = (await tx`select right_count, question_count from quizapp_quizplaysummery where user_id = ${user.id} and portal_id = ${portalId} and event_id = ${eventId} and is_valid = true order by id desc limit 1`)[0]
    if (!play) throw new Error('A verified quiz result is required before rating is processed.')
    const participant = (await tx`select rating from quizapp_participantdetail where user_id = ${user.id} and company_id = ${portalId} order by id desc limit 1 for update`)[0]
    const before = Number(participant?.rating ?? user.rating ?? 0)
    const roundScore = Math.max(0, Math.min(60, Number(play.right_count ?? 0)))
    const delta = Math.round(0.6 * (roundScore - Math.max(0, Math.min(60, before))))
    const after = Math.max(0, Math.min(60, before + delta))
    const band = after <= 19 ? 'Brainy' : after <= 29 ? 'Thinker' : after <= 39 ? 'Specialist' : after <= 49 ? 'Expert' : after <= 59 ? 'Master' : 'Grandmaster'
    const bandValue = after <= 19 ? 1 : after <= 29 ? 2 : after <= 39 ? 3 : after <= 49 ? 4 : after <= 59 ? 5 : 6
    const row = (await tx`insert into quizard_participant_rating_history (user_id, portal_id, event_id, round_score, rating_before, rating_delta, rating_after, rating_band, created_at) values (${user.id}, ${portalId}, ${eventId}, ${roundScore}, ${before}, ${delta}, ${after}, ${bandValue}, (now() at time zone 'Asia/Dhaka')) returning *`)[0]
    await tx`update auth_user set rating = ${after}, rating_band = ${band} where id = ${user.id}`
    await tx`update quizapp_participantdetail set rating = ${after}, rating_band = ${band}, hightest = greatest(coalesce(hightest, 0), ${after}), updated_at = (now() at time zone 'Asia/Dhaka') where user_id = ${user.id} and company_id = ${portalId}`
    return row
  }).catch((error: any) => ({ error: error?.message ?? 'Unable to process rating.' }))
  if ('error' in result) return c.json(result, 400)
  return c.json(result, 201)
}

export const updateProfile = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ error: 'Unauthorized' }, 401)
  const portal = Number(c.req.query('portal') ?? process.env.DEFAULT_PORTAL_ID ?? 15)
  let body: Record<string, unknown> = {}
  try {
    body = await c.req.json<Record<string, unknown>>()
  } catch {
    const parsed = await c.req.parseBody().catch(() => ({}))
    body = Object.fromEntries(Object.entries(parsed))
  }
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 200) : null
  const avatarImg = typeof body.avatar_img === 'string' ? body.avatar_img.trim().slice(0, 100) : null
  if (avatarImg && !/^avatars\/[A-Za-z0-9_-]+\.(?:jpe?g|png|webp)$/i.test(avatarImg)) {
    return c.json({ error: 'Profile images must use a valid MinIO avatar key.' }, 400)
  }
  const avatarId = body.avatar_id == null || body.avatar_id === '' ? null : Number(body.avatar_id)
  const rows = await sql`
    update quizapp_participantdetail
    set name = coalesce(${name}, name), avatar_img = case when ${avatarImg}::text is null then avatar_img else nullif(${avatarImg}::text, '') end,
        avatar_id = coalesce(${Number.isInteger(avatarId) ? avatarId : null}, avatar_id),
        name_is_custom = case when ${name}::text is null then name_is_custom else true end,
        updated_at = (now() at time zone 'Asia/Dhaka')
    where user_id = ${user.id} and company_id = ${portal}
    returning *
  `
  return c.json({ profile: rows[0] ?? null })
}

export const getUserLeaderboard = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ error: "Unauthorized" }, 401)
  const portal = Number(c.req.query("portal") ?? 15)
  const eventId = c.req.query("event_id") ? Number(c.req.query("event_id")) : null
  if (!Number.isInteger(portal) || portal <= 0 || (eventId !== null && (!Number.isInteger(eventId) || eventId <= 0))) {
    return c.json({ error: "Portal and event must be valid." }, 400)
  }

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date())
  const attempts = sql`
    select q.id,q.user_id,q.msisdn,q.event_id,q.portal_id,q.right_count,q.time_taken
    from quizapp_quizplaysummery q
    where portal_id=${portal} and date=${today}::date and is_valid=true
      and nullif(msisdn,'') is not null
      and not (coalesce(question_count,0)=0 and coalesce(right_count,0)=0 and coalesce(time_taken,0)=0)
      and (${eventId}::int is null or event_id=${eventId})
  `
  const rows = await sql`
    with ${dailyLeaderboardScoringCtes(attempts)}
    select user_id,event_id,right_count as score,time_taken,user_rank,rounds_played
    from ranked where user_id=${user.id} order by event_id
  `

  const leaderboard = rows.map((row) => ({
    user_id: Number(row.user_id),
    event_id: Number(row.event_id),
    score: Number(row.score ?? 0),
    time_taken: Number(row.time_taken ?? 0),
    rounds_played: Number(row.rounds_played ?? 0),
    User_Rank: Number(row.user_rank ?? 0),
    user_rank: Number(row.user_rank ?? 0),
    played_today: true,
  }))
  const totalScore = leaderboard.reduce((sum, row) => sum + row.score, 0)
  const bestRank = leaderboard.length ? Math.min(...leaderboard.map((row) => row.User_Rank)) : 0
  return c.json({
    leaderboard,
    new_year_score: { score: totalScore, User_Rank: bestRank },
    User_Rank: bestRank,
    msisdn: user.username,
    score: totalScore,
    time_taken: 0,
    win: 0,
    date: today,
  })
}

export const getProfileSummary = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ error: 'Unauthorized' }, 401)
  const portal = Number(c.req.query('portal') ?? 15)
  const row = (await sql`select coalesce(sum(right_count), 0)::int as total_points, count(*)::int as total_plays, coalesce(avg(right_count), 0)::numeric as average_score from quizapp_quizplaysummery where user_id = ${user.id} and portal_id = ${portal} and is_valid = true and not (coalesce(question_count,0)=0 and coalesce(right_count,0)=0 and coalesce(time_taken,0)=0)`)[0]
  return c.json({
    total_points: Number(row?.total_points ?? 0), total_plays: Number(row?.total_plays ?? 0),
    current_rank: Number(row?.total_plays ?? 0) > 0 ? 1 : 0,
    AverageQuizScore: Number(row?.average_score ?? 0),
  })
}

export const getPlayingHistory = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ error: 'Unauthorized' }, 401)
  const portal = Number(c.req.query('portal') ?? 15)
  const eventId = Number(c.req.query('event_id') ?? 150)
  const page = Math.max(1, Number(c.req.query('page') ?? 1) || 1)
  const pageSize = Math.min(50, Math.max(1, Number(c.req.query('page_size') ?? 10) || 10))
  const offset = (page - 1) * pageSize
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const eventHistory = await sql`select event_id, max(round_number)::int as round_number__max from quizapp_quizplaysummery where user_id = ${user.id} and portal_id = ${portal} and date = ${today} and is_valid = true and question_count > 0 group by event_id order by event_id`
  const totalRows = await sql`select count(*)::int as total from quizapp_quizplaysummery where user_id = ${user.id} and portal_id = ${portal} and not (coalesce(question_count, 0) = 0 and coalesce(right_count, 0) = 0 and coalesce(time_taken, 0) = 0)`
  const historyRows = await sql`select q.id, q.event_id, q.round_number, q.right_count, q.question_count, q.time_taken, q.date, q.is_valid, q.created_at, r.events as event_name from quizapp_quizplaysummery q left join cms_rules r on r.id = q.event_id where q.user_id = ${user.id} and q.portal_id = ${portal} and not (coalesce(q.question_count, 0) = 0 and coalesce(q.right_count, 0) = 0 and coalesce(q.time_taken, 0) = 0) order by q.date desc, q.id desc limit ${pageSize} offset ${offset}`
  const total = Number(totalRows[0]?.total ?? 0)
  let reviewIds = new Set<number>()
  if (historyRows.length) {
    try {
      const reviewRows = await sql`select distinct summary_id from quizapp_quizanswerreview where user_id = ${user.id} and portal_id = ${portal} and summary_id in ${sql(historyRows.map((row) => Number(row.id)))}`
      reviewIds = new Set(reviewRows.map((row) => Number(row.summary_id)))
    } catch {
      // The migration may not have run yet; history remains available.
    }
  }
  const history = historyRows.map((row) => ({ id: Number(row.id), event_id: Number(row.event_id), event_name: row.event_name, round_number: Number(row.round_number ?? 0), score: Number(row.right_count ?? 0), right_count: Number(row.right_count ?? 0), question_count: Number(row.question_count ?? 0), time_taken: Number(row.time_taken ?? 0), date: row.date, created_at: row.created_at, is_valid: Boolean(row.is_valid), review_available: reviewIds.has(Number(row.id)) }))
  const extra = (await sql`select greatest(rounds_count - rounds_used, 0)::int as available from quizapp_user_extra_round where user_id = ${user.id} and portal_id = ${portal} and event_id = ${eventId} and date = ${today} limit 1`)[0]
  const maxRound = Math.max(0, ...eventHistory.map((row) => Number(row.round_number__max ?? 0)))
  return c.json({ event_history: eventHistory, round_play: { portal, round: maxRound }, memorymatch_history: [], extra_rounds_available: Number(extra?.available ?? 0), history, pagination: { page, page_size: pageSize, total, total_pages: Math.ceil(total / pageSize), has_next: offset + history.length < total } })

}

export const getQuizAnswerReview = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ error: 'Unauthorized' }, 401)
  const summaryId = Number(c.req.param('summaryId'))
  const portal = Number(c.req.query('portal') ?? 15)
  if (!Number.isInteger(summaryId) || summaryId <= 0 || !Number.isInteger(portal) || portal <= 0) {
    return c.json({ error: 'A valid quiz attempt is required.' }, 400)
  }

  const summary = (await sql`
    select q.id, q.event_id, q.round_number, q.right_count, q.question_count,
           q.time_taken, q.date, q.created_at, q.is_valid, r.events as event_name
    from quizapp_quizplaysummery q
    left join cms_rules r on r.id = q.event_id
    where q.id = ${summaryId} and q.user_id = ${user.id} and q.portal_id = ${portal}
    limit 1
  `)[0]
  if (!summary) return c.json({ error: 'Quiz attempt was not found.' }, 404)

  const answers = await sql`
    select a.question_id, a.question_order, a.question_text, a.options,
           q.option1 as current_option1, q.option2 as current_option2,
           q.option3 as current_option3, q.option4 as current_option4,
           selected_answer, correct_answer, is_correct, points_earned, answered_at
    from quizapp_quizanswerreview a
    left join cms_questions q on q.id = a.question_id
    where a.summary_id = ${summaryId} and a.user_id = ${user.id} and a.portal_id = ${portal}
    order by a.question_order asc, a.id asc
  `
  return c.json({
    reviewAvailable: answers.length > 0,
    summary: {
      id: Number(summary.id),
      eventId: Number(summary.event_id),
      eventName: summary.event_name,
      roundNumber: Number(summary.round_number ?? 0),
      score: Number(summary.right_count ?? 0),
      questionCount: Number(summary.question_count ?? 0),
      timeTaken: Number(summary.time_taken ?? 0),
      date: summary.date,
      createdAt: summary.created_at,
      isValid: Boolean(summary.is_valid),
    },
    questions: answers.map((answer) => {
      const storedOptions = answer.options ?? {}
      return {
        questionId: Number(answer.question_id),
        questionOrder: Number(answer.question_order),
        questionText: answer.question_text,
        options: {
          option1: storedOptions.option1 || answer.current_option1 || '',
          option2: storedOptions.option2 || answer.current_option2 || '',
          option3: storedOptions.option3 || answer.current_option3 || '',
          option4: storedOptions.option4 || answer.current_option4 || '',
        },
        selectedAnswer: answer.selected_answer,
        correctAnswer: answer.correct_answer,
        isCorrect: Boolean(answer.is_correct),
        pointsEarned: Number(answer.points_earned ?? 0),
        answeredAt: answer.answered_at,
      }
    }),
  })
}

export const getPaymentHistory = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ error: 'Unauthorized' }, 401)
  const portal = Number(c.req.query('portal') ?? 15)
  const rows = await sql`
    with user_subs as (
      select s.* from subscription_subscriptions s
      where s.user_id = ${user.id} and s.company_id = ${portal}
    ),
    succ_payments as (
      select
        (w.id + 1000000000) as id,
        s."serviceType" as service_type,
        coalesce(((w."PayloadJson"::jsonb)->>'amount')::numeric, s.amount, 0) as amount,
        'SUCCEEDED' as status,
        'SUCCEEDED_PAYMENT' as payment_status,
        coalesce((w."PayloadJson"::jsonb)->>'payer', s.payer) as payer,
        s.active,
        s.expired,
        coalesce(w."TransactionId", w."PaymentId"::text, case when pg_input_is_valid(w."PayloadJson"::text, 'jsonb') then (w."PayloadJson"::jsonb)->>'trxId' end, s."paymentId"::text) as payment_id,
        s."SubscriptionID" as subscription_id,
        s."subscriptionReference" as subscription_reference,
        s."cancelledBy" as cancelled_by,
        to_char(s."cancelledTime", 'YYYY-MM-DD"T"HH24:MI:SS') as cancelled_time,
        to_char(w."ReceivedAt", 'YYYY-MM-DD"T"HH24:MI:SS') as created_at,
        to_char(w."ReceivedAt", 'YYYY-MM-DD"T"HH24:MI:SS') as updated_at,
        to_char(coalesce(w."DueDate", w."ReceivedAt"), 'YYYY-MM-DD"T"HH24:MI:SS') as payment_date,
        to_char(w."ReceivedAt", 'YYYY-MM-DD"T"HH24:MI:SS') as status_date,
        coalesce(w."DueDate", w."ReceivedAt") as sort_date
      from user_subs s
      join subscription_webhook_events w on (w."SubscriptionId" = s."SubscriptionID" and s."SubscriptionID" > 0)
                                         or (w."SubscriptionRequestId" = s."subscriptionRequestId" and s."subscriptionRequestId" is not null)
      where upper(w."PaymentStatus") = 'SUCCEEDED_PAYMENT'
    ),
    sub_rows as (
      select
        s.id,
        s."serviceType" as service_type,
        s.amount,
        s.status,
        s."paymentStatus" as payment_status,
        s.payer,
        s.active,
        s.expired,
        s."paymentId"::text as payment_id,
        s."SubscriptionID" as subscription_id,
        s."subscriptionReference" as subscription_reference,
        s."cancelledBy" as cancelled_by,
        to_char(s."cancelledTime", 'YYYY-MM-DD"T"HH24:MI:SS') as cancelled_time,
        to_char(s.created_at, 'YYYY-MM-DD"T"HH24:MI:SS') as created_at,
        to_char(s.updated_at, 'YYYY-MM-DD"T"HH24:MI:SS') as updated_at,
        to_char(coalesce(s.last_payment::timestamp, s.created_at), 'YYYY-MM-DD"T"HH24:MI:SS') as payment_date,
        to_char(coalesce(s."cancelledTime", s.updated_at, s.created_at), 'YYYY-MM-DD"T"HH24:MI:SS') as status_date,
        coalesce(s."cancelledTime", s.updated_at, s.created_at) as sort_date
      from user_subs s
      where not exists (select 1 from succ_payments sp where sp.subscription_id = s."SubscriptionID")
        and (
          upper(coalesce(s."paymentStatus", '')) in ('SUCCEEDED_PAYMENT', 'SUCCEEDED', 'SUCCESS', 'SUCCESSFUL', 'PAID', 'COMPLETED')
          or upper(coalesce(s.status, '')) in ('SUCCEEDED', 'CANCELLED', 'CANCELED', 'EXPIRED', 'FAILED', 'REJECTED', 'UNREGISTERED')
        )
    )
    select id, service_type, amount, status, payment_status, payer, active, expired, payment_id,
           subscription_id, subscription_reference, cancelled_by, cancelled_time, created_at, updated_at,
           payment_date, status_date
    from (
      select * from succ_payments
      union all
      select * from sub_rows
    ) combined
    order by sort_date desc nulls last, id desc
    limit 100
  `
  return c.json(rows)
}

export const getWeeklyRefRecord = async (c: Context) => {
  const response = await getReferralSummary(c)
  if (!response.ok) return response
  const summary = await response.json() as any
  return c.json({total_referral_amount:summary.totalCommissionEarnedTk,data:summary.referrals.map((r:any)=>({
    ...r,msisdn:r.msisdn,referral_amount:r.referralAmount,payment_status:r.paymentStatus,created_at:r.createdAt,
  }))})
}
