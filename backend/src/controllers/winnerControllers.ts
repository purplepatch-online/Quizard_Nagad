import type { Context } from 'hono'
import sql from '../db'
import { winnerWhitelistFilter, winnerSubscription, loadWinnerPaymentCoverage, winnerWeeklyEligibility, winnerWeeklyMetrics } from '../lib/winnerEligibility'
import { getPreviousDhakaWeek } from '../jobs/weeklyWinnerJob'
import { loadTournamentTopWinners } from './leaderboardControllers'

const dhakaDate = (offsetDays = 0) => {
  const d = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000)
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d)
}

const isDate = (val: unknown): val is string => typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())

const intQuery = (val: string | undefined, fallback: number) => {
  const n = Number(val)
  return Number.isInteger(n) ? n : fallback
}

const ratingBand = (rating: number) => rating <= 19 ? 'Brainy'
  : rating <= 29 ? 'Thinker'
    : rating <= 39 ? 'Specialist'
      : rating <= 49 ? 'Expert'
        : rating <= 59 ? 'Master' : 'Grandmaster'

/**
 * Daily Winners Endpoint
 * Supports single date, date ranges, event/portal filters, status filters,
 * pagination, and live recalculation if needed.
 */
export const getDailyWinners = async (c: Context) => {
  const coverage = await loadWinnerPaymentCoverage()
  const dateParam = c.req.query('date')?.trim()
  const sdateParam = (c.req.query('sdate') || c.req.query('startDate') || c.req.query('s_date'))?.trim()
  const edateParam = (c.req.query('edate') || c.req.query('endDate') || c.req.query('e_date'))?.trim()
  const eventId = intQuery(c.req.query('eventId') ?? c.req.query('event_id'), 0)
  const portalId = intQuery(c.req.query('portalId') ?? c.req.query('portal_id') ?? c.req.query('portal'), 0)
  const statusParam = c.req.query('status')
  const status = statusParam !== undefined && statusParam !== '' && statusParam !== 'all' ? Number(statusParam) : null
  const minScore = intQuery(c.req.query('score') ?? c.req.query('minScore'), 0)
  const limit = Math.min(Math.max(intQuery(c.req.query('limit') ?? c.req.query('userLimit') ?? c.req.query('pageSize'), 50), 1), 200)
  const page = Math.max(intQuery(c.req.query('page'), 1), 1)
  const offset = (page - 1) * limit
  const isLive = c.req.query('live') === 'true'

  const startDate = isDate(sdateParam) ? sdateParam : isDate(dateParam) ? dateParam : dhakaDate(-1)
  const endDate = isDate(edateParam) ? edateParam : isDate(dateParam) ? dateParam : startDate

  const eventFilter = eventId > 0 ? sql`and h.event_id = ${eventId}` : sql``
  const portalFilter = portalId > 0 ? sql`and h.portal_id = ${portalId}` : sql``
  const statusFilter = status !== null ? sql`and h.status = ${status}` : sql`and (h.status in (1, 2, 3) or h.legacy_published = true)`
  const scoreFilter = minScore > 0 ? sql`and h.right_count >= ${minScore}` : sql``

  // Check if frozen history exists for the requested date scope
  let hasFrozen = false
  if (!isLive) {
    const frozenCount = await sql`
      select count(*)::int as c
      from quizapp_dailywinnerhistorytemp h
      where h.date between ${startDate}::date and ${endDate}::date
        ${eventFilter}
        ${portalFilter}
      limit 1
    `
    hasFrozen = Number(frozenCount[0]?.c ?? 0) > 0
  }

  if (hasFrozen) {
    const rows = await sql`
      select h.id, h.msisdn, h.payer, h.event_id, h.service_type, h.category,
             h.right_count, h.time_taken, h.serial_no, h.user_id, h.subscription_id,
             to_char(h.date, 'YYYY-MM-DD') as date, h.status, h.portal_id,
             h.created_at, h.updated_at,
             coalesce(nullif(trim(p.name), ''), u.username, h.msisdn) as name,
             coalesce(p.avatar_img, '') as avatar_img,
             p.avatar_id,
             coalesce(p.rating, u.rating, 0)::int as rating,
             coalesce(nullif(p.rating_band, ''), nullif(u.rating_band, ''), 'Brainy') as rating_band,
             (select coalesce(l.amount, 0)::numeric(12,2) from quizapp_winnerpayoutledger l where l.winner_type = 'daily' and l.winner_id = h.id limit 1) as payout_amount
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
      where h.date between ${startDate}::date and ${endDate}::date
        and h.right_count >= coalesce(r.passing_score, 0)
        ${scoreFilter}
        ${statusFilter}
        ${eventFilter}
        ${portalFilter}
        ${winnerWhitelistFilter('h')}
        and exists (${winnerSubscription('h', coverage)})
      order by h.date desc, h.event_id asc, h.portal_id asc, h.serial_no asc
      limit ${limit} offset ${offset}
    `

    const countRes = await sql`
      select count(*)::int as count
      from quizapp_dailywinnerhistorytemp h
      join cms_rules r on r.id = h.event_id
      where h.date between ${startDate}::date and ${endDate}::date
        and h.right_count >= coalesce(r.passing_score, 0)
        ${scoreFilter}
        ${statusFilter}
        ${eventFilter}
        ${portalFilter}
        ${winnerWhitelistFilter('h')}
        and exists (${winnerSubscription('h', coverage)})
    `

    const items = rows.map((r: any) => ({
      id: Number(r.id),
      msisdn: String(r.msisdn ?? ''),
      payer: String(r.payer ?? r.msisdn ?? ''),
      name: String(r.name ?? ''),
      score: Number(r.right_count ?? 0),
      right_count: Number(r.right_count ?? 0),
      time_taken: Number(r.time_taken ?? 0),
      serial_no: Number(r.serial_no ?? 0),
      user_rank: Number(r.serial_no ?? 0),
      date: String(r.date ?? startDate),
      event_id: Number(r.event_id ?? 0),
      portal_id: Number(r.portal_id ?? 15),
      service_type: String(r.service_type ?? 'Daily'),
      serviceType: String(r.service_type ?? 'Daily'),
      category: r.category ?? null,
      status: Number(r.status ?? 2),
      paymentStatus: 'SUCCEEDED_PAYMENT',
      user_id: Number(r.user_id ?? 0),
      subscription_id: Number(r.subscription_id ?? 0),
      avatar_img: r.avatar_img ?? '',
      avatar_id: r.avatar_id == null ? null : Number(r.avatar_id),
      rating: Number(r.rating ?? 0),
      rating_band: String(r.rating_band ?? ratingBand(Number(r.rating ?? 0))),
      payout_amount: Number(r.payout_amount ?? 0),
      source: 'frozen',
    }))

    return c.json({
      items,
      totalCount: Number(countRes[0]?.count ?? 0),
      page,
      pageSize: limit,
      startDate,
      endDate,
    })
  }

  // Fallback to Live Evaluation from quizapp_quizplaysummery
  const liveEventFilter = eventId > 0 ? sql`and q.event_id = ${eventId}` : sql``
  const livePortalFilter = portalId > 0 ? sql`and q.portal_id = ${portalId}` : sql``
  const liveScoreFilter = minScore > 0 ? sql`and q.right_count >= ${minScore}` : sql``

  const liveRows = await sql`
    with eligible as (
      select q.id, q.msisdn, q.user_id, q.event_id, q.portal_id,
             q.category, q.right_count, q.time_taken, q.created_at,
             coalesce(q.payer, subscription.payer, 'N/A') as payer,
             coalesce(nullif(r.subscription_service_type, ''), case q.event_id when 34 then 'Daily' when 75 then 'Sports' when 149 then 'BCS' when 150 then 'Tournament' else 'Daily' end) as service_type,
             subscription.id as subscription_id,
             to_char(q.date, 'YYYY-MM-DD') as play_date,
             row_number() over (
               partition by q.portal_id, q.date,
                 regexp_replace(regexp_replace(q.msisdn, '^880', ''), '^0', '')
               order by q.right_count desc,
                        q.time_taken asc nulls last,
                        q.created_at asc nulls last,
                        q.id asc
             ) as attempt_rank
      from quizapp_quizplaysummery q
      join cms_rules r on r.id = q.event_id
      left join lateral (
        ${winnerSubscription('q', coverage)}
      ) subscription on true
      where q.date between ${startDate}::date and ${endDate}::date
        and q.is_valid = true
        and q.right_count >= coalesce(r.passing_score, 0)
        and nullif(q.msisdn, '') is not null
        ${liveScoreFilter}
        ${liveEventFilter}
        ${livePortalFilter}
        ${winnerWhitelistFilter('q')}
        and subscription.id is not null
    ), ranked as (
      select *, row_number() over (
        partition by play_date, event_id, portal_id
        order by right_count desc,
                 time_taken asc nulls last,
                 created_at asc nulls last,
                 id asc
      ) as serial_no
      from eligible
      where attempt_rank = 1
    )
    select r.*,
           coalesce(nullif(trim(p.name), ''), u.username, r.msisdn) as name,
           coalesce(p.avatar_img, '') as avatar_img,
           p.avatar_id,
           coalesce(p.rating, u.rating, 0)::int as rating,
           coalesce(nullif(p.rating_band, ''), nullif(u.rating_band, ''), 'Brainy') as rating_band
    from ranked r
    left join auth_user u on u.id = r.user_id
    left join lateral (
      select pd.name, pd.avatar_img, pd.avatar_id, pd.rating, pd.rating_band, pd.hightest,
             pd.name_is_custom, pd.updated_at, pd.id
      from quizapp_participantdetail pd
      where pd.user_id = r.user_id
      order by pd.name_is_custom desc nulls last, pd.updated_at desc nulls last, pd.id desc
      limit 1
    ) p on true
    order by r.play_date desc, r.event_id asc, r.portal_id asc, r.serial_no asc
    limit ${limit} offset ${offset}
  `

  const items = liveRows.map((r: any) => ({
    id: Number(r.id),
    msisdn: String(r.msisdn ?? ''),
    payer: String(r.payer ?? r.msisdn ?? ''),
    name: String(r.name ?? ''),
    score: Number(r.right_count ?? 0),
    right_count: Number(r.right_count ?? 0),
    time_taken: Number(r.time_taken ?? 0),
    serial_no: Number(r.serial_no ?? 0),
    user_rank: Number(r.serial_no ?? 0),
    date: String(r.play_date ?? startDate),
    event_id: Number(r.event_id ?? 0),
    portal_id: Number(r.portal_id ?? 15),
    service_type: String(r.service_type ?? 'Daily'),
    serviceType: String(r.service_type ?? 'Daily'),
    category: r.category ?? null,
    status: 1, // Pending live candidate
    paymentStatus: 'SUCCEEDED_PAYMENT',
    user_id: Number(r.user_id ?? 0),
    subscription_id: Number(r.subscription_id ?? 0),
    avatar_img: r.avatar_img ?? '',
    avatar_id: r.avatar_id == null ? null : Number(r.avatar_id),
    rating: Number(r.rating ?? 0),
    rating_band: String(r.rating_band ?? ratingBand(Number(r.rating ?? 0))),
    payout_amount: 0,
    source: 'live',
  }))

  return c.json({
    items,
    totalCount: items.length,
    page,
    pageSize: limit,
    startDate,
    endDate,
  })
}

/**
 * Weekly Winners Endpoint
 * Supports week start and end range filters, event/portal filters, status filters,
 * and pagination.
 */
export const getWeeklyWinnersReport = async (c: Context) => {
  const coverage = await loadWinnerPaymentCoverage()
  const defaultWeek = getPreviousDhakaWeek()
  const weekStartParam = (c.req.query('weekStartDate') || c.req.query('week_start_date') || c.req.query('sdate') || c.req.query('s_date'))?.trim()
  const weekEndParam = (c.req.query('weekEndDate') || c.req.query('week_end_date') || c.req.query('edate') || c.req.query('e_date'))?.trim()
  const eventId = intQuery(c.req.query('eventId') ?? c.req.query('event_id'), 0)
  const portalId = intQuery(c.req.query('portalId') ?? c.req.query('portal_id') ?? c.req.query('portal'), 0)
  const statusParam = c.req.query('status')
  const status = statusParam !== undefined && statusParam !== '' && statusParam !== 'all' ? Number(statusParam) : null
  const limit = Math.min(Math.max(intQuery(c.req.query('limit') ?? c.req.query('userLimit') ?? c.req.query('pageSize'), 50), 1), 100)
  const page = Math.max(intQuery(c.req.query('page'), 1), 1)
  const offset = (page - 1) * limit

  const weekStartDate = isDate(weekStartParam) ? weekStartParam : defaultWeek.weekStartDate
  const weekEndDate = isDate(weekEndParam) ? weekEndParam : defaultWeek.weekEndDate

  const eventFilter = eventId > 0 ? sql`and h.event_id = ${eventId}` : sql``
  const portalFilter = portalId > 0 ? sql`and h.portal_id = ${portalId}` : sql``
  const statusFilter = status !== null ? sql`and h.status = ${status}` : sql`and (h.status in (1, 2, 3) or h.legacy_published = true)`

  const rows = await sql`
    select h.id, h.msisdn, h.payer, h.event_id, h.portal_id, weekly.right_count, weekly.time_taken, weekly.effective_score, weekly.effective_average_score, weekly.score_stddev, weekly.effective_time, weekly.days_played,
           h.serial_no,h.selection_category,h.selection_rank,h.category, h.service_type, to_char(h.week_start_date, 'YYYY-MM-DD') as week_start_date,
           to_char(h.week_end_date, 'YYYY-MM-DD') as week_end_date, h.status, h.user_id,
           h.created_at,
           coalesce(nullif(trim(p.name), ''), u.username, h.msisdn) as name,
           coalesce(p.avatar_img, '') as avatar_img,
           p.avatar_id,
           coalesce(p.rating, u.rating, 0)::int as rating,
           coalesce(nullif(p.rating_band, ''), nullif(u.rating_band, ''), 'Brainy') as rating_band,
           (select coalesce(l.amount, 0)::numeric(12,2) from quizapp_winnerpayoutledger l where l.winner_type = 'weekly' and l.winner_id = h.id limit 1) as payout_amount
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
    where h.week_start_date >= ${weekStartDate}::date
      and h.week_end_date <= ${weekEndDate}::date
      ${statusFilter}
      ${eventFilter}
      ${portalFilter}
      ${winnerWhitelistFilter('h')}
      and exists (${winnerSubscription('h', coverage)})
    order by h.week_start_date desc,h.event_id,h.portal_id,weekly.effective_score desc,weekly.effective_time asc,weekly.days_played desc,h.user_id asc
    limit ${limit} offset ${offset}
  `

  const countRes = await sql`
    select count(*)::int as count
    from quizapp_weeklywinnerhistorytemp h
    join cms_rules r on r.id = h.event_id
    join lateral (${winnerWeeklyMetrics(coverage)}) weekly on true
    where h.week_start_date >= ${weekStartDate}::date
      and h.week_end_date <= ${weekEndDate}::date
      ${statusFilter}
      ${eventFilter}
      ${portalFilter}
      ${winnerWhitelistFilter('h')}
      and exists (${winnerSubscription('h', coverage)})
  `

  const items = rows.map((r: any,index: number) => ({
    id: Number(r.id),
    msisdn: String(r.msisdn ?? ''),
    payer: String(r.payer ?? r.msisdn ?? ''),
    name: String(r.name ?? ''),
    score: Number(r.right_count ?? 0),
    total_score: Number(r.right_count ?? 0),
    right_count: Number(r.right_count ?? 0),
    time_taken: Number(r.time_taken ?? 0),
    total_time_taken: Number(r.time_taken ?? 0),
    serial_no: Number(r.serial_no ?? 0),
    prize_category:String(r.selection_category??'legacy_ranked'),
    prize_rank:Number(r.selection_rank??r.serial_no??0),
    user_rank: offset+index+1,
    effective_score: Number(r.effective_score),
    effective_average_score: Number(r.effective_average_score),
    score_stddev: Number(r.score_stddev),
    effective_time: Number(r.effective_time),
    week_start_date: String(r.week_start_date ?? weekStartDate),
    week_end_date: String(r.week_end_date ?? weekEndDate),
    event_id: Number(r.event_id ?? 0),
    portal_id: Number(r.portal_id ?? 15),
    service_type: String(r.service_type ?? 'Sports'),
    serviceType: String(r.service_type ?? 'Sports'),
    category: r.category ?? null,
    status: Number(r.status ?? 1),
    paymentStatus: 'SUCCEEDED_PAYMENT',
    user_id: Number(r.user_id ?? 0),
    subscription_id: Number(r.user_id ?? 0),
    avatar_img: r.avatar_img ?? '',
    avatar_id: r.avatar_id == null ? null : Number(r.avatar_id),
    rating: Number(r.rating ?? 0),
    rating_band: String(r.rating_band ?? ratingBand(Number(r.rating ?? 0))),
    payout_amount: Number(r.payout_amount ?? 0),
  }))

  return c.json({
    items,
    totalCount: Number(countRes[0]?.count ?? 0),
    page,
    pageSize: limit,
    weekStartDate,
    weekEndDate,
  })
}

/**
 * Tournament Winners Endpoint
 */
export const getTournamentWinnersReport = async (c: Context) => {
  const coverage = await loadWinnerPaymentCoverage()
  const eventId = intQuery(c.req.query('eventId') ?? c.req.query('event_id') ?? c.req.query('quizid'), 150)
  const portalId = intQuery(c.req.query('portalId') ?? c.req.query('portal_id') ?? c.req.query('portal'), 15)
  const limit = Math.min(Math.max(intQuery(c.req.query('limit') ?? c.req.query('numberOfWinner') ?? c.req.query('userLimit'), 50), 1), 100)
  const refresh = c.req.query('refresh') === 'true'

  const rows = await loadTournamentTopWinners(eventId, portalId, limit, refresh)
  return c.json({
    items: rows,
    totalCount: rows.length,
    eventId,
    portalId,
  })
}

/**
 * High-level Summary / Insight on Winners
 */
export const getWinnerSummaryReport = async (c: Context) => {
  const coverage = await loadWinnerPaymentCoverage()
  const sdate = (c.req.query('sdate') || c.req.query('startDate'))?.trim() || dhakaDate(-7)
  const edate = (c.req.query('edate') || c.req.query('endDate'))?.trim() || dhakaDate(0)
  const portalId = intQuery(c.req.query('portalId') ?? c.req.query('portal'), 0)
  const portalFilter = portalId > 0 ? sql`and h.portal_id = ${portalId}` : sql``
  const ledgerPortalFilter = portalId > 0 ? sql`and portal_id = ${portalId}` : sql``

  const counts = await sql`
    select count(*)::int as total_winners,
           count(distinct msisdn)::int as unique_winners,
           count(*) filter (where h.status = 2)::int as approved_winners,
           count(*) filter (where h.status = 3)::int as disbursed_winners,
           count(*) filter (where h.status = 1)::int as pending_winners
    from quizapp_dailywinnerhistorytemp h
    join cms_rules r on r.id=h.event_id
    where date between ${sdate}::date and ${edate}::date
      ${winnerWhitelistFilter('h')}
      and exists (${winnerSubscription('h', coverage)})
      and h.right_count >= coalesce(r.passing_score,0)
      ${portalFilter}
  `

  const ledger = await sql`
    select coalesce(sum(amount), 0)::numeric(12,2) as total_disbursed_amount,
           count(*)::int as disbursement_count
    from quizapp_winnerpayoutledger
    where disbursed_at::date between ${sdate}::date and ${edate}::date
      ${ledgerPortalFilter}
  `

  const eventBreakdown = await sql`
    select h.event_id, coalesce(r.event_type, h.service_type) as service_type,
           count(*)::int as winner_count,
           avg(h.right_count)::numeric(6,2) as avg_score,
           max(h.right_count)::int as top_score
    from quizapp_dailywinnerhistorytemp h
    join cms_rules r on r.id = h.event_id
    where h.date between ${sdate}::date and ${edate}::date
      ${winnerWhitelistFilter('h')}
      and exists (${winnerSubscription('h', coverage)})
      and h.right_count >= coalesce(r.passing_score,0)
      ${portalFilter}
    group by h.event_id, r.event_type, h.service_type
    order by winner_count desc
  `

  return c.json({
    startDate: sdate,
    endDate: edate,
    summary: {
      ...counts[0],
      total_disbursed_amount: Number(ledger[0]?.total_disbursed_amount ?? 0),
      disbursement_count: Number(ledger[0]?.disbursement_count ?? 0),
    },
    eventBreakdown,
  })
}
