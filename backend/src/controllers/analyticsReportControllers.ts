import { reportEmailSettings, saveReportRecipients, renderAnalyticsEmail, sendAnalyticsEmail } from '../analytics/reportEmails'
import type { Context } from 'hono'
import sql from '../db'
import { getSubscribedServices, normalizeMsisdn } from '../lib/subscriptionAccess'
import { flushContentClicksToPostgres } from '../lib/contentClickStore'
import { REPORTS } from '../analytics/catalog'
import { getEventCatalog } from '../lib/eventCatalog'
import { buildReport, filterSupport } from '../analytics/reportService'
import { parseReportFilters } from '../analytics/filters'
import {winnerRowsQuery, referralRowsQuery} from '../analytics/services/rewards'
import {createWinnerWorkbook} from '../analytics/winnerExport'
import {createReferralWorkbook} from '../analytics/referralExport'
import { campaignRowsQuery } from '../analytics/services/activity'
import { createCampaignWorkbook } from '../analytics/campaignExport'
import {
  createDailyRevenueWorkbook,
  createRevenueVerifyDetailsWorkbook,
} from '../analytics/revenueExport'
import {
  getDailyRevenueReport,
  renderDailyRevenueEmailHtml,
  sendDailyRevenueReportEmail,
  getDhakaYesterday,
} from '../analytics/services/dailyRevenue'

const tokenFromRequest = (c: Context) => {
  const header = c.req.header('Authorization') ?? ''
  return header
    .replace(/^Token\s+/i, '')
    .replace(/^Bearer\s+/i, '')
    .trim()
}

const isAuthenticated = async (c: Context) => {
  const token = tokenFromRequest(c)
  if (!token) return false

  const result = await sql`
    select u.id
    from authtoken_token t
    join auth_user u on u.id = t.user_id
    where t.key = ${token} and u.is_active = true
      and (u.is_staff = true or u.is_superuser = true)
    limit 1
  `

  return Boolean(result[0])
}

const parseDate = (value: string | undefined, fallback: Date) => {
  if (!value) return fallback
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

const nullableText = (value: string | undefined) => {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}

const nullableNumber = (value: string | undefined) => {
  if (!value?.trim()) return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

export const getAnalyticsEvents = async (c: Context) => {
  if (!(await isAuthenticated(c))) {
    return c.json({ error: 'Unauthorized' }, 401)
  }

  const query = c.req.query()
  const now = new Date()
  const defaultFrom = new Date(now)
  defaultFrom.setUTCHours(0, 0, 0, 0)
  defaultFrom.setUTCDate(defaultFrom.getUTCDate() - 7)
  const defaultTo = new Date(now)
  defaultTo.setUTCDate(defaultTo.getUTCDate() + 1)

  const from = parseDate(query.from, defaultFrom)
  const to = parseDate(query.to, defaultTo)
  if (!from || !to) {
    return c.json({ error: 'from and to must be valid dates.' }, 400)
  }
  if (to <= from) {
    return c.json({ error: 'to must be later than from.' }, 400)
  }

  const eventName = nullableText(query.eventName)
  const operatorName = nullableText(query.operatorName)
  const campaignId = nullableNumber(query.campaignId)
  const vendorId = nullableNumber(query.vendorId)
  const portalId = nullableNumber(query.portalId)
  const search = nullableText(query.search)
  const searchPattern = search ? `%${search}%` : null
  const page = Math.min(Math.max(Number(query.page) || 1, 1), 100000)
  const pageSize = Math.min(Math.max(Number(query.pageSize) || 100, 1), 500)
  const offset = (page - 1) * pageSize

  try {
    const filters = sql`
      "EventTime" >= ${from}
      and "EventTime" < ${to}
      and (${eventName}::text is null or "EventName" = ${eventName})
      and (${operatorName}::text is null or "Operator" = ${operatorName})
      and (${campaignId}::bigint is null or "CampaignId" = ${campaignId})
      and (${vendorId}::bigint is null or "VendorId" = ${vendorId})
      and (${portalId}::integer is null or "PortalId" = ${portalId})
      and (
        ${searchPattern}::text is null
        or "EventId" ilike ${searchPattern}
        or "Source" ilike ${searchPattern}
      )
    `

    const totalResult = await sql`
      select count(*)::int as total
      from internal_analytics_events
      where ${filters}
    `

    const rows = await sql`
      select
        "Id", "EventId", "EventName", "EventTime", "UserId",
        "Operator", "CampaignId", "VendorId", "PortalId", "Value",
        "Currency", "PaymentStatus", "ServiceType", "Source"
      from internal_analytics_events
      where ${filters}
      order by "EventTime" desc
      limit ${pageSize}
      offset ${offset}
    `

    const items = rows.map((row) => ({
      id: row.Id,
      eventId: row.EventId,
      eventName: row.EventName,
      eventTime: row.EventTime,
      userId: row.UserId,
      operator: row.Operator,
      campaignId: row.CampaignId,
      vendorId: row.VendorId,
      portalId: row.PortalId,
      value: row.Value,
      currency: row.Currency,
      paymentStatus: row.PaymentStatus,
      serviceType: row.ServiceType,
      source: row.Source,
    }))

    return c.json({
      items,
      total: Number(totalResult[0]?.total ?? 0),
      page,
      pageSize,
    })
  } catch (error) {
    console.error('Analytics report failed:', error)
    return c.json({ error: 'Unable to load analytics report' }, 500)
  }
}

export const getContentAnalytics = async (c: Context) => {
  if (!(await isAuthenticated(c))) {
    return c.json({ error: 'Unauthorized' }, 401)
  }

  const query = c.req.query()
  const limit = Math.min(Math.max(Number(query.limit) || 100, 1), 1000)
  const categorySlug = nullableText(query.category)

  try {
    // Flush pending memory buffer to guarantee up-to-the-second precision
    try {
      await flushContentClicksToPostgres(sql)
    } catch (flushErr) {
      console.warn('[content-analytics] real-time buffer flush skipped', flushErr)
    }

    const [summaryResult, topItems, dailyTrends] = await Promise.all([
      sql`
        with today_metrics as (
          select 
            coalesce(sum(click_count), 0)::bigint as today_clicks,
            coalesce(sum(unique_visitors), 0)::bigint as today_uniques
          from quizard_content_metrics_daily
          where report_date = (now() at time zone 'Asia/Dhaka')::date
        ),
        totals as (
          select 
            coalesce(sum(click_count), 0)::bigint as total_clicks,
            count(case when status = 'published' then 1 end)::int as active_content_count,
            count(*)::int as total_content_count
          from quizard_content_items
        )
        select 
          totals.total_clicks,
          totals.active_content_count,
          totals.total_content_count,
          today_metrics.today_clicks,
          today_metrics.today_uniques
        from totals cross join today_metrics
      `,
      sql`
        select 
          i.id,
          i.slug,
          i.title,
          i.category_slug,
          c.title as category_title,
          i.click_count as total_clicks,
          to_char(i.published_at, 'YYYY-MM-DD"T"HH24:MI:SS') as published_at_local,
          coalesce(d.click_count, 0)::int as today_clicks,
          coalesce(d.unique_visitors, 0)::int as today_uniques
        from quizard_content_items i
        left join quizard_content_categories c on c.slug = i.category_slug
        left join quizard_content_metrics_daily d 
          on d.content_item_id = i.id and d.report_date = (now() at time zone 'Asia/Dhaka')::date
        where (${categorySlug}::text is null or i.category_slug = ${categorySlug})
        order by i.click_count desc, i.published_at desc nulls last
        limit ${limit}
      `,
      sql`
        select 
          to_char(report_date, 'YYYY-MM-DD') as date,
          sum(click_count)::bigint as click_count,
          sum(unique_visitors)::bigint as unique_visitors
        from quizard_content_metrics_daily
        where report_date >= ((now() at time zone 'Asia/Dhaka')::date - interval '14 days')
        group by report_date
        order by report_date asc
      `,
    ])

    return c.json({
      summary: {
        totalClicks: Number(summaryResult[0]?.total_clicks ?? 0),
        todayClicks: Number(summaryResult[0]?.today_clicks ?? 0),
        todayUniques: Number(summaryResult[0]?.today_uniques ?? 0),
        activeContentCount: Number(summaryResult[0]?.active_content_count ?? 0),
        totalContentCount: Number(summaryResult[0]?.total_content_count ?? 0),
      },
      topItems: topItems.map((row) => ({
        id: Number(row.id),
        slug: row.slug,
        title: row.title,
        categorySlug: row.category_slug,
        categoryTitle: row.category_title || 'বিষয় নির্ধারিত নয়',
        totalClicks: Number(row.total_clicks || 0),
        todayClicks: Number(row.today_clicks || 0),
        todayUniques: Number(row.today_uniques || 0),
        publishedAt: row.published_at_local,
      })),
      dailyTrends: dailyTrends.map((row) => ({
        date: String(row.date),
        clickCount: Number(row.click_count || 0),
        uniqueVisitors: Number(row.unique_visitors || 0),
      })),
    })
  } catch (error) {
    console.error('Content analytics failed:', error)
    return c.json({ error: 'Unable to load content analytics' }, 500)
  }
}

const ratingBandTitle = (rating: number) =>
  rating <= 19 ? 'Brainy' :
  rating <= 29 ? 'Thinker' :
  rating <= 39 ? 'Specialist' :
  rating <= 49 ? 'Expert' :
  rating <= 59 ? 'Master' : 'Grandmaster'

export const getUserAnalytics = async (c: Context) => {
  if (!(await isAuthenticated(c))) {
    return c.json({ error: 'Unauthorized' }, 401)
  }

  try {
    const page = Number(c.req.query('page') || 1)
    const limit = Number(c.req.query('limit') || 10)
    const band = c.req.query('band') || 'all'
    const subscription = c.req.query('subscription') || 'all'
    const sortBy = c.req.query('sort_by') || 'rating'
    const sortOrder = c.req.query('sort_order') || 'desc'
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100
      || !['all', 'Brainy', 'Thinker', 'Specialist', 'Expert', 'Master', 'Grandmaster'].includes(band)
      || !['all', 'subscribed', 'unsubscribed'].includes(subscription)
      || !['rating', 'streak', 'xp', 'joined'].includes(sortBy) || !['asc', 'desc'].includes(sortOrder)) {
      return c.json({ error: 'Invalid analytics filters' }, 400)
    }
    const search = c.req.query('search')?.trim() || ''
    const pattern = `%${search}%`
    const searchId = /^\d+$/.test(search) && Number(search) <= 2147483647 ? Number(search) : null
    // Resolve the latest meaningful provider state per service, including imported payer-only records.
    const base = sql`with accounts as materialized (
      select u.*, regexp_replace(regexp_replace(username, '[^0-9]', '', 'g'), '^(880|0)', '') as phone
      from auth_user u where is_active=true and is_staff=false and is_superuser=false
    ), meaningful_subscriptions as materialized (
      select id, user_id, lower(trim("serviceType")) as service, upper(trim(status)) as status, active, expired,
        regexp_replace(regexp_replace(payer, '[^0-9]', '', 'g'), '^(880|0)', '') as phone
      from subscription_subscriptions where company_id=15
        and upper(trim(coalesce(status,''))) not in ('','PENDING','INITIALIZED')
    ), mapped_subscriptions as (
      select id, user_id, service, status, active, expired from meaningful_subscriptions where user_id is not null
      union all
      select s.id, u.id as user_id, s.service, s.status, s.active, s.expired
      from meaningful_subscriptions s join accounts u on u.phone=s.phone and u.phone<>'' where s.user_id is null
    ), latest_subscriptions as (
      select distinct on (user_id, service) * from mapped_subscriptions order by user_id, service, id desc
    ), entitlements as (
      select user_id, array_agg(service order by service) as services from latest_subscriptions
      where coalesce(expired,false)=false and (status in ('SUCCEEDED','SUCCESS') or (status in ('REGISTERED','ACTIVE') and active=true))
      group by user_id
    ), participants as (
      select distinct on (user_id) user_id, name, avatar_img, avatar_id, hightest
      from quizapp_participantdetail where company_id=15 order by user_id, id desc
    ), players as materialized (
      select u.id, u.username, u.first_name, u.email, u.is_active, u.rating, u.rating_band,
        to_char(u.date_joined, 'YYYY-MM-DD"T"HH24:MI:SS') as date_joined,
        p.name as participant_name, p.avatar_img, p.avatar_id, p.hightest as peak_rating,
        coalesce(s.current_streak, 0) as current_streak, coalesce(s.longest_streak, 0) as longest_streak,
        coalesce(s.total_xp, 0) as total_xp, to_char(s.last_played_date, 'YYYY-MM-DD') as last_played_date,
        coalesce(ent.services, array[]::text[]) as active_services
      from accounts u left join participants p on p.user_id=u.id
      left join quizapp_user_streak s on s.user_id=u.id and s.portal_id=15
      left join entitlements ent on ent.user_id=u.id
    )`
    const filters = sql`where (${search}='' or username ilike ${pattern} or first_name ilike ${pattern} or participant_name ilike ${pattern} or id=${searchId}::int)
      and (${band}='all' or rating_band=${band})
      and (${subscription}='all' or (${subscription}='subscribed' and cardinality(active_services)>0)
        or (${subscription}='unsubscribed' and cardinality(active_services)=0))`
    const order = sql({rating:'rating',streak:'current_streak',xp:'total_xp',joined:'date_joined'}[sortBy]!)
    const direction = sortOrder === 'asc' ? sql`asc nulls first` : sql`desc nulls last`
    // One snapshot computes entitlements once for the summary and the filtered page.
    const result = (await sql`${base}, filtered as materialized (select * from players ${filters})
      select
        (select jsonb_build_object('total_users', count(*)::int,
          'avg_rating', coalesce(avg(rating),0)::numeric(10,1),
          'active_streaks', count(*) filter (where current_streak>0)::int,
          'subscribed_users', count(*) filter (where cardinality(active_services)>0)::int) from players) as summary,
        (select count(*)::int from filtered) as total,
        (select coalesce(jsonb_agg(page_rows), '[]'::jsonb) from (
          select * from filtered order by ${order} ${direction}, id asc limit ${limit} offset ${(page-1)*limit}
        ) page_rows) as users
    `)[0]
    const summaryRow = result.summary
    const total = Number(result.total)
    const userRows: any[] = result.users
    const ids = userRows.map(r => Number(r.id))
    const plays = ids.length ? await sql`select user_id, count(*)::int as total_plays, coalesce(max(right_count),0)::int as best_score
      from quizapp_quizplaysummery where portal_id=15 and user_id in ${sql(ids)} group by user_id` : []
    const users = userRows.map(r => {
      const play = plays.find(p => Number(p.user_id)===Number(r.id))
      return {id:Number(r.id),username:r.username,nickname:r.participant_name||r.first_name||`Player ${r.id}`,
        avatarImg:r.avatar_img,avatarId:r.avatar_id,firstName:r.first_name,email:r.email,
        rating:Number(r.rating||0),ratingBand:r.rating_band||ratingBandTitle(Number(r.rating||0)),
        peakRating:Number(r.peak_rating||r.rating||0),currentStreak:Number(r.current_streak),longestStreak:Number(r.longest_streak),
        totalXp:Number(r.total_xp),lastPlayedDate:r.last_played_date,dateJoined:r.date_joined,isActive:r.is_active,
        isSubscribed:r.active_services.length>0,activeServices:r.active_services,totalPlays:Number(play?.total_plays||0),bestScore:Number(play?.best_score||0)}
    })

    return c.json({
      summary: {
        totalUsers: Number(summaryRow?.total_users || 0),
        avgRating: Number(summaryRow?.avg_rating || 0),
        activeStreaks: Number(summaryRow?.active_streaks || 0),
        subscribedUsers: Number(summaryRow?.subscribed_users || 0),
      },
      users,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    })
  } catch (error) {
    console.error('User analytics failed:', error)
    return c.json({ error: 'Unable to load user analytics' }, 500)
  }
}

export const getUserAnalyticsDetail = async (c: Context) => {
  if (!(await isAuthenticated(c))) {
    return c.json({ error: 'Unauthorized' }, 401)
  }

  const userId = Number(c.req.param('id'))
  if (!Number.isSafeInteger(userId) || userId < 1) {
    return c.json({ error: 'Invalid user ID' }, 400)
  }

  const tab = c.req.query('tab') || 'all'
  const page = Number(c.req.query('page') || 1)
  const limit = Number(c.req.query('limit') || 50)
  if (!['all', 'summary', 'rating', 'subscriptions', 'plays', 'xp'].includes(tab) ||
      !Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
    return c.json({ error: 'Invalid detail tab or pagination' }, 400)
  }
  const wants = (name: string) => tab === 'all' || tab === name
  const offset = (page - 1) * limit
  const started = performance.now()
  try {
    const userRow = await sql`
        select u.id, u.username, u.first_name, u.email, u.is_active,
               to_char(u.date_joined, 'YYYY-MM-DD"T"HH24:MI:SS') as date_joined,
               u.rating, u.rating_band,
               p.name as participant_name, p.hightest as peak_rating,
               p.code as referral_code, referral.referred_code as applied_referral_code, referral.referee_id as referrer_id, p.is_verified, p.avatar_img, p.avatar_id
        from auth_user u
        left join lateral (select * from quizapp_participantdetail
          where user_id=u.id and company_id=15 order by id desc limit 1) p on true
        left join lateral (select referred_code, referee_id from quizapp_referdetails
          where referral_user_id=u.id and portal_id=15 order by id desc limit 1) referral on true
        where u.id = ${userId} limit 1
      `
    const u = userRow[0]
    if (!u) return c.json({ error: 'User not found' }, 404)
    const phone = normalizeMsisdn(u.username)
    const variants = [...new Set([u.username, phone, `0${phone}`, `880${phone}`])]
    const [streakRow, subsRows, ratingRows, playsStatsRow, recentPlaysRows, xpRows] = await Promise.all([
      sql`
        select current_streak, longest_streak, total_xp,
               to_char(last_played_date, 'YYYY-MM-DD') as last_played_date
        from quizapp_user_streak
        where user_id = ${userId} and portal_id = 15 limit 1
      `,
      wants('subscriptions') ? sql`
        select s.id, s."serviceType", s.amount, s.active, s.expired, s."paymentStatus",
               coalesce(succ.total_paid, 0) as total_paid,
               to_char(succ.last_paid_at, 'YYYY-MM-DD"T"HH24:MI:SS') as last_paid_at,
               to_char(succ.first_paid_at, 'YYYY-MM-DD"T"HH24:MI:SS') as first_paid_at,
               case 
                 when upper(coalesce(s.status, '')) in ('CANCELLED', 'CANCELED', 'UNREGISTERED') then 'CANCELLED'
                 when coalesce(succ.total_paid, 0) = 0 and upper(coalesce(s."paymentStatus", '')) = 'FAILED_PAYMENT' then 'FAILED_PAYMENT'
                 when upper(coalesce(s.status, '')) = 'INITIALIZED' and coalesce(succ.total_paid, 0) = 0 then 'INITIALIZED'
                 when upper(coalesce(s."paymentStatus", '')) = 'FAILED_PAYMENT' and succ.last_paid_at is not null 
                      and (succ.last_paid_at::date + interval '8 days') < (now() at time zone 'Asia/Dhaka')::date then 'EXPIRED'
                 when succ.last_paid_at is not null and (succ.last_paid_at::date + interval '8 days') >= (now() at time zone 'Asia/Dhaka')::date then 'SUCCEEDED'
                 when coalesce(succ.total_paid, 0) > 0 then 'SUCCEEDED'
                 else coalesce(nullif(trim(s.status), ''), 'PENDING')
               end as status,
               case 
                 when succ.first_paid_at is not null then to_char(succ.first_paid_at::date, 'YYYY-MM-DD')
                 when s."startDate" is not null then to_char(s."startDate", 'YYYY-MM-DD')
                 when coalesce(succ.total_paid, 0) > 0 then to_char(s.created_at::date, 'YYYY-MM-DD')
                 else null
               end as start_date,
               case 
                 when succ.last_paid_at is not null then to_char(succ.last_paid_at::date + interval '7 days', 'YYYY-MM-DD')
                 when upper(coalesce(s.status, '')) = 'INITIALIZED' then to_char(coalesce(s."expiryDate", s.created_at::date + interval '5 years'), 'YYYY-MM-DD')
                 else null
               end as expiry_date,
               to_char(coalesce(s."createdAt", s.created_at), 'YYYY-MM-DD"T"HH24:MI:SS') as created_at
        from subscription_subscriptions s
        left join lateral (
          select 
            max(paid_at) as last_paid_at,
            min(paid_at) as first_paid_at,
            count(*) as total_paid
          from (
            select coalesce(w."DueDate", w."ReceivedAt") as paid_at
            from subscription_webhook_events w
            where ((w."SubscriptionId" = s."SubscriptionID" and s."SubscriptionID" > 0)
               or (w."SubscriptionRequestId" = s."subscriptionRequestId" and s."subscriptionRequestId" is not null))
              and upper(w."PaymentStatus") = 'SUCCEEDED_PAYMENT'
            union all
            select coalesce(w."timeStamp", w."dueDate"::timestamp) as paid_at
            from webhook_webhook w
            where ((w."subscriptionId" = s."SubscriptionID" and s."SubscriptionID" > 0)
               or (w."subscriptionRequestId" = s."subscriptionRequestId" and s."subscriptionRequestId" is not null))
              and upper(w."paymentStatus") in ('SUCCEEDED_PAYMENT', 'SUCCEEDED', 'SUCCESS', 'COMPLETED', 'PAID')
          ) all_succ
        ) succ on true
        where s.company_id = 15 and (s.user_id = ${userId} or (s.user_id is null and s.payer in ${sql(variants)}))
        order by s.id desc limit ${limit + 1} offset ${offset}
      ` : Promise.resolve([]),
      wants('rating') ? sql`
        select id, event_id, round_score, rating_before, rating_delta, rating_after, rating_band,
               to_char(created_at, 'YYYY-MM-DD"T"HH24:MI:SS') as created_at
        from quizard_participant_rating_history
        where user_id = ${userId} and portal_id = 15
        order by created_at desc, id desc limit ${limit + 1} offset ${offset}
      ` : Promise.resolve([]),
      sql`
        select count(*)::int as total_plays,
               coalesce(max(right_count), 0)::int as best_score,
               coalesce(avg(right_count), 0)::numeric(10,1)::float as avg_score,
               coalesce(avg(time_taken), 0)::numeric(10,1)::float as avg_time
        from quizapp_quizplaysummery
        where user_id = ${userId} and portal_id = 15
      `,
      wants('plays') ? sql`
        select id, event_id, category, right_count, question_count, time_taken, is_valid,
               to_char(created_at, 'YYYY-MM-DD"T"HH24:MI:SS') as created_at
        from quizapp_quizplaysummery
        where user_id = ${userId} and portal_id = 15
        order by created_at desc, id desc limit ${limit + 1} offset ${offset}
      ` : Promise.resolve([]),
      wants('xp') ? sql`
        select id, xp_amount, source_event, balance_after,
               to_char(created_at, 'YYYY-MM-DD"T"HH24:MI:SS') as created_at
        from quizapp_xp_ledger
        where user_id = ${userId} and portal_id = 15
        order by id desc limit ${limit + 1} offset ${offset}
      ` : Promise.resolve([]),
    ])

    const streak = streakRow[0]
    const playStats = playsStatsRow[0]

    const [services, eventCatalog] = await Promise.all([
      getSubscribedServices(userId, 15, u.username), getEventCatalog(15),
    ])
    const activeServices = [...services]
    const eventMap = new Map(eventCatalog.map((e:any)=>[Number(e.id),e]))
    const eventInfo = (id:any) => {
      const event:any=eventMap.get(Number(id))
      return {qcid:Number(id),eventName:event?.events||`Archived quiz #${id}`,platformName:'Quizard',portalId:15}
    }
    const questionCounts = new Map<string,number>()
    const ratingIds = ratingRows.slice(0, limit).map((r:any)=>Number(r.id))
    if(ratingIds.length){
      const counts=await sql`
        with legacy_plays as materialized (
          select id,event_id,date,created_at,updated_at,question_count from quizapp_quizplaysummery
          where user_id=${userId} and portal_id=15 and exists (
            select 1 from quizard_participant_rating_history h
            where h.user_id=${userId} and h.portal_id=15 and h.id in ${sql(ratingIds)}
              and (to_jsonb(h)->>'source_summary_id') is null
          )
        )
        select distinct on(h.id) h.id,coalesce(linked.question_count,legacy.question_count) as question_count
        from quizard_participant_rating_history h
        left join quizapp_quizplaysummery linked on linked.id=(to_jsonb(h)->>'source_summary_id')::bigint
          and linked.user_id=h.user_id and linked.portal_id=15
        left join legacy_plays legacy on (to_jsonb(h)->>'source_summary_id') is null
          and legacy.event_id=h.event_id and legacy.date=h.created_at::date
          and (legacy.created_at=h.created_at or legacy.updated_at=h.created_at)
        where h.user_id=${userId} and h.portal_id=15 and h.id in ${sql(ratingIds)}
        order by h.id,legacy.id desc`
      for(const r of counts)if(r.question_count!=null)questionCounts.set(String(r.id),Number(r.question_count))
    }

    const tabRows = {rating: ratingRows, subscriptions: subsRows, plays: recentPlaysRows, xp: xpRows}
    c.header('Server-Timing', `detail;dur=${Math.round(performance.now() - started)}`)
    c.header('Cache-Control', 'private, no-store')
    return c.json({
      pagination: {page, limit, hasMore: tab === 'all'
        ? Object.values(tabRows).some(rows => rows.length > limit)
        : ((tabRows as any)[tab]?.length || 0) > limit},
      user: {
        avatarImg: u.avatar_img,
        avatarId: u.avatar_id,
        id: Number(u.id),
        username: u.username,
        name: u.participant_name || u.first_name || `Player ${u.id}`,
        nickname: u.first_name || u.participant_name || `Player ${u.id}`,
        email: u.email,
        rating: Number(u.rating || 0),
        ratingBand: u.rating_band || ratingBandTitle(Number(u.rating || 0)),
        peakRating: Number(u.peak_rating || u.rating || 0),
        dateJoined: u.date_joined,
        isActive: Boolean(u.is_active),
        isVerified: Boolean(u.is_verified),
        referralCode: u.referral_code,
        appliedReferralCode: u.applied_referral_code || null,
        referrerUserId: u.referrer_id ? Number(u.referrer_id) : null,
      },
      streak: {
        currentStreak: Number(streak?.current_streak || 0),
        longestStreak: Number(streak?.longest_streak || 0),
        totalXp: Number(streak?.total_xp || 0),
        lastPlayedDate: streak?.last_played_date,
      },
      isSubscribed: activeServices.length > 0,
      activeServices,
      subscriptions: subsRows.slice(0, limit).map((s) => ({
        id: Number(s.id),
        serviceType: s.serviceType,
        eventNames: eventCatalog.filter((e:any)=>String(e.subscription_service_type).toLowerCase()===String(s.serviceType).toLowerCase()).map((e:any)=>({id:e.id,name:e.events})),
        platformName:'Quizard',
        portalId:15,
        status: s.status,
        active: Boolean(s.active),
        expired: Boolean(s.expired),
        amount: Number(s.amount || 0),
        startDate: s.start_date,
        expiryDate: s.expiry_date,
        lastPaymentDate: s.last_paid_at ? s.last_paid_at.slice(0, 10) : null,
        totalPaidCount: Number(s.total_paid || 0),
        latestPaymentStatus: s.paymentStatus || null,
        createdAt: s.created_at,
      })),
      ratingHistory: ratingRows.slice(0, limit).map((r) => ({
        id: Number(r.id),
        eventId: Number(r.event_id),
        ...eventInfo(r.event_id),
        questionCount: questionCounts.get(String(r.id)) ?? null,
        roundScore: Number(r.round_score),
        ratingBefore: Number(r.rating_before),
        ratingDelta: Number(r.rating_delta),
        ratingAfter: Number(r.rating_after),
        ratingBand: Number(r.rating_band),
        bandTitle: ratingBandTitle(Number(r.rating_after)),
        createdAt: r.created_at,
      })),
      playingStats: {
        totalPlays: Number(playStats?.total_plays || 0),
        bestScore: Number(playStats?.best_score || 0),
        avgScore: Number(playStats?.avg_score || 0),
        avgTime: Number(playStats?.avg_time || 0),
      },
      recentPlays: recentPlaysRows.slice(0, limit).map((p) => ({
        id: Number(p.id),
        eventId: Number(p.event_id),
        ...eventInfo(p.event_id),
        category: p.category || (p.event_id === 34 ? 'Daily' : p.event_id === 75 ? 'Sports' : p.event_id === 149 ? 'BCS' : p.event_id === 150 ? 'Tournament' : `Event ${p.event_id}`),
        rightCount: Number(p.right_count),
        questionCount: Number(p.question_count || 60),
        timeTaken: Number(p.time_taken),
        isValid: Boolean(p.is_valid),
        createdAt: p.created_at,
      })),
      xpLedger: xpRows.slice(0, limit).map((x) => ({
        id: Number(x.id),
        xpAmount: Number(x.xp_amount),
        sourceEvent: x.source_event,
        balanceAfter: Number(x.balance_after),
        createdAt: x.created_at,
      })),
    })
  } catch (error) {
    console.error('User detail analytics failed:', error)
    return c.json({ error: 'Unable to load user details' }, 500)
  }
}

export const getUnifiedReport = async (c: Context) => {
  const token = tokenFromRequest(c)
  if (!token) return c.json({ error: 'Unauthorized' }, 401)
  const user = (await sql`
    select u.id from authtoken_token t
    join auth_user u on u.id = t.user_id
    where t.key = ${token} and u.is_active = true and (u.is_staff = true or u.is_superuser = true)
    limit 1
  `)[0]
  if (!user) return c.json({ error: 'Unauthorized' }, 401)

  const section = c.req.param('section') || 'overview'
  const topic = c.req.param('topic')
  const reportPath = topic ? `${section}/${topic}` : section

  try {
    const filters = parseReportFilters(c.req.query(),new Date(),reportPath.startsWith('subscriptions')?1:7)
    const report = await buildReport(reportPath, filters, Number(user.id))
    return c.json(report)
  } catch (err: any) {
    if(err.code==='57014') return c.json({error:'The analytics report exceeded its query time limit. Choose a shorter date range or retry.',code:'REPORT_TIMEOUT'},504)
    console.error('[analytics:report]',{reportPath,code:err.code||'validation'});return c.json({error:err.code?'Analytics data source could not be queried. Please retry or check the server logs.':err.message||'Failed to generate report'},err.code?500:err.message==='Report not found.'?404:400)
  }
}

export const getUserAnalyticsSubReport = async (c: Context) => {
  const token = tokenFromRequest(c)
  if (!token) return c.json({ error: 'Unauthorized' }, 401)
  const user = (await sql`
    select u.id from authtoken_token t
    join auth_user u on u.id = t.user_id
    where t.key = ${token} and u.is_active = true and (u.is_staff = true or u.is_superuser = true)
    limit 1
  `)[0]
  if (!user) return c.json({ error: 'Unauthorized' }, 401)

  const userId = c.req.param('id')
  const subReport = c.req.param('report')
  const reportPath = `users/${userId}/${subReport}`

  try {
    const filters = parseReportFilters(c.req.query(),new Date(),reportPath.startsWith('subscriptions')?1:7)
    const report = await buildReport(reportPath, filters, Number(user.id))
    return c.json(report)
  } catch (err: any) {
    return c.json({ error: err.message || 'Failed to generate user report' }, 400)
  }
}

export const getAnalyticsMetadata = async (c: Context) => {
  if (!(await isAuthenticated(c))) return c.json({ error: 'Unauthorized' }, 401)
  const catalog = await getEventCatalog()
  return c.json({
    portalId: 15,
    reports: REPORTS.map(([path, title, description]) => ({
      path,
      title,
      description,
      supportedFilters: filterSupport(path),
    })),
    events: (catalog || []).map((e: any) => ({
      id: e.id,
      name: e.events || e.name || `Event ${e.id}`,
      serviceType: e.subscription_service_type,
      isEvent: Boolean(e.is_event),
    })),
    timeZone: 'Asia/Dhaka',
    currencies: ['BDT'],
    providers: ['bkash', 'legacy'],
    statuses: ['succeeded', 'failed', 'pending', 'cancelled'],
    vendors: (await sql`select id, name from campaign_adnetwork order by name asc`).map((v: any) => ({
      id: Number(v.id),
      name: v.name,
    })),
    bands: ['Brainy', 'Thinker', 'Specialist', 'Expert', 'Master', 'Grandmaster'],
  })
}

export const getDailyRevenueAnalytics = async (c: Context) => {
  if (!(await isAuthenticated(c))) return c.json({ error: 'Unauthorized' }, 401)
  const query = c.req.query()
  const portal = Number(query.portal) || 15
  const from = query.from || query.date || getDhakaYesterday()
  const to = query.to || query.date || from
  const eventId = query.event_id ? Number(query.event_id) : null
  try {
    const report = await getDailyRevenueReport(from, eventId, sql, portal, to)
    return c.json(report)
  } catch (err: any) {
    console.error('[daily-revenue:get]', err)
    return c.json({ error: err?.message || 'Failed to generate daily revenue report' }, 500)
  }
}

export const getRevenueVerifyDetails = async (c: Context) => {
  if (!(await isAuthenticated(c))) return c.json({ error: 'Unauthorized' }, 401)
  const query = c.req.query()
  const portal = Number(query.portal) || 15
  const from = query.from || query.date || getDhakaYesterday()
  const to = query.to || query.date || from
  const page = Math.max(1, Number(query.page) || 1)
  const limit = Math.min(500, Math.max(1, Number(query.limit) || 50))
  const offset = (page - 1) * limit
  const search = (query.search || query.q || '').trim()
  const portalName = portal === 18 ? 'Wordly' : (portal === 20 ? 'App in App' : 'Quizard')

  try {
    const rawRows = await sql`
      SELECT *
      FROM public.getm_revenue_verify_details_by_date(${from}::date, ${to}::date, ${portal}::int)
      ORDER BY first_payment_date DESC, subscription_date DESC
    `

    let filtered = rawRows
    if (search) {
      const s = search.toLowerCase()
      filtered = rawRows.filter((r: any) =>
        (r.msisdn && String(r.msisdn).toLowerCase().includes(s)) ||
        (r.campaign_name && String(r.campaign_name).toLowerCase().includes(s)) ||
        (r.payer && String(r.payer).toLowerCase().includes(s)) ||
        (r.serviceType && String(r.serviceType).toLowerCase().includes(s)) ||
        (r.trxId && String(r.trxId).toLowerCase().includes(s)) ||
        (r.referral && String(r.referral).toLowerCase().includes(s))
      )
    }

    const total = filtered.length
    const items = filtered.slice(offset, offset + limit).map((r: any) => ({
      msisdn: r.msisdn ? String(r.msisdn) : '',
      campaign_name: r.campaign_name || '',
      company_id: r.company_id != null ? Number(r.company_id) : null,
      campaign_id: r.campaign_id != null ? Number(r.campaign_id) : null,
      payer: r.payer ? String(r.payer) : '',
      serviceType: r.serviceType || '',
      subscription_date: r.subscription_date ? (r.subscription_date.toISOString ? r.subscription_date.toISOString() : String(r.subscription_date)) : null,
      trxId: r.trxId ? String(r.trxId) : '',
      first_payment_date: r.first_payment_date ? (r.first_payment_date.toISOString ? r.first_payment_date.toISOString() : String(r.first_payment_date)) : null,
      referral: r.referral ? String(r.referral) : '',
      refer_date: r.refer_date ? (r.refer_date.toISOString ? r.refer_date.toISOString() : String(r.refer_date)) : null,
    }))

    return c.json({
      items,
      total,
      page,
      limit,
      from,
      to,
      portal,
      portalName,
    })
  } catch (err: any) {
    console.error('[revenue-verify:get]', err)
    return c.json({ error: err?.message || 'Failed to fetch revenue verification details' }, 500)
  }
}

export const exportDailyRevenueAnalytics = async (c: Context) => {
  if (!(await isAuthenticated(c))) return c.json({ error: 'Unauthorized' }, 401)
  const query = c.req.query()
  const portal = Number(query.portal) || 15
  const from = query.from || query.date || getDhakaYesterday()
  const to = query.to || query.date || from
  const portalName = portal === 18 ? 'Wordly' : (portal === 20 ? 'App in App' : 'Quizard')

  try {
    const report = await getDailyRevenueReport(from, query.event_id ? Number(query.event_id) : null, sql, portal, to)
    const file = await createDailyRevenueWorkbook(query.view === 'accumulated' ? (report.accumulated_services || report.services) : report.services, {
      from,
      to,
      portal,
      portalName,
    })
    c.header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    c.header('Content-Disposition', `attachment; filename="daily-revenue-${portalName}-${from}-to-${to}.xlsx"`)
    c.header('Cache-Control', 'private, no-store')
    c.header('X-Content-Type-Options', 'nosniff')
    return c.body(file)
  } catch (err: any) {
    console.error('[daily-revenue:export]', err)
    return c.json({ error: err?.message || 'Failed to export daily revenue report' }, 500)
  }
}

export const exportRevenueVerifyDetailsAnalytics = async (c: Context) => {
  if (!(await isAuthenticated(c))) return c.json({ error: 'Unauthorized' }, 401)
  const query = c.req.query()
  const portal = Number(query.portal) || 15
  const from = query.from || query.date || getDhakaYesterday()
  const to = query.to || query.date || from
  const search = (query.search || query.q || '').trim()
  const portalName = portal === 18 ? 'Wordly' : (portal === 20 ? 'App in App' : 'Quizard')

  try {
    const rawRows = await sql`
      SELECT *
      FROM public.getm_revenue_verify_details_by_date(${from}::date, ${to}::date, ${portal}::int)
      ORDER BY first_payment_date DESC, subscription_date DESC
    `
    let filtered = rawRows
    if (search) {
      const s = search.toLowerCase()
      filtered = rawRows.filter((r: any) =>
        (r.msisdn && String(r.msisdn).toLowerCase().includes(s)) ||
        (r.campaign_name && String(r.campaign_name).toLowerCase().includes(s)) ||
        (r.payer && String(r.payer).toLowerCase().includes(s)) ||
        (r.serviceType && String(r.serviceType).toLowerCase().includes(s)) ||
        (r.trxId && String(r.trxId).toLowerCase().includes(s)) ||
        (r.referral && String(r.referral).toLowerCase().includes(s))
      )
    }

    const file = await createRevenueVerifyDetailsWorkbook(filtered, {
      from,
      to,
      portal,
      portalName,
    })
    c.header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    c.header('Content-Disposition', `attachment; filename="revenue-verify-details-${portalName}-${from}-to-${to}.xlsx"`)
    c.header('Cache-Control', 'private, no-store')
    c.header('X-Content-Type-Options', 'nosniff')
    return c.body(file)
  } catch (err: any) {
    console.error('[revenue-verify:export]', err)
    return c.json({ error: err?.message || 'Failed to export revenue verify details' }, 500)
  }
}

export const sendDailyRevenueEmailHandler = async (c: Context) => {
  if (!(await isAuthenticated(c))) return c.json({ error: 'Unauthorized' }, 401)
  try {
    const body = await c.req.json().catch(() => ({}))
    const portal = Number(body.portal || c.req.query('portal')) || 15
    const from = body.from || body.date || c.req.query('from') || c.req.query('date') || getDhakaYesterday()
    const to = body.to || body.date || c.req.query('to') || c.req.query('date') || from
    const result = await sendAnalyticsEmail('revenue',from,to,{recipients:body.recipients,filters:{event_id:body.event_id||body.eventId}})
    return c.json({...result,message:'Revenue report email sent. Recipient changes saved.'})
  } catch (err: any) {
    console.error('[daily-revenue:send]', err)
    return c.json({ error: err?.message || 'Failed to send daily revenue email' }, 500)
  }
}

export const previewDailyRevenueEmailHandler = async (c: Context) => {
  if (!(await isAuthenticated(c))) return c.json({ error: 'Unauthorized' }, 401)
  const query = c.req.query()
  const portal = Number(query.portal) || 15
  const from = query.from || query.date || getDhakaYesterday()
  const to = query.to || query.date || from
  try {
    const report = await getDailyRevenueReport(from, null, sql, portal, to)
    const html = renderDailyRevenueEmailHtml(report)
    return c.html(html)
  } catch (err: any) {
    console.error('[daily-revenue:preview]', err)
    return c.json({ error: err?.message || 'Failed to preview email' }, 500)
  }
}




export const exportWinnerAnalytics = async(c:Context)=>{
 if(!(await isAuthenticated(c)))return c.json({error:'Unauthorized'},401)
 const period=c.req.query('period')||'daily'
 if(period!=='daily'&&period!=='weekly')return c.json({error:'Choose daily or weekly winners.'},400)
 try{
  const filters=parseReportFilters(c.req.query())
  const rows=await sql.begin('read only',async tx=>{
   await tx`set local statement_timeout='20s'`
   return tx`select * from ${sql`(${winnerRowsQuery(period,filters)})`} winners order by date desc,event_id,rank,id desc limit 50001`
  })
  if(rows.length>50000)return c.json({error:'Export is limited to 50,000 winners. Choose a shorter date range or one quiz.'},413)
  const file=await createWinnerWorkbook(period,rows,filters)
  c.header('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  c.header('Content-Disposition',`attachment; filename="quizard-${period}-winners-${filters.from}-to-${filters.to}.xlsx"`)
  c.header('Cache-Control','private, no-store')
  c.header('X-Content-Type-Options','nosniff')
  return c.body(file)
 }catch(error:any){
  if(error.code==='57014')return c.json({error:'Winner export took too long. Choose a shorter date range.',code:'REPORT_TIMEOUT'},504)
  console.error('[analytics:winner-export]',{code:error.code||'validation'})
  return c.json({error:error.code?'Unable to generate winner export. Please retry.':error.message||'Invalid export filters.'},error.code?500:400)
 }
}

export const exportReferralAnalytics = async(c:Context)=>{
 if(!(await isAuthenticated(c)))return c.json({error:'Unauthorized'},401)
 const topic=c.req.query('topic')||'overview'
 try{
  const filters=parseReportFilters(c.req.query())
  const rows=await sql.begin('read only',async tx=>{
   await tx`set local statement_timeout='20s'`
   return tx`select * from ${sql`(${referralRowsQuery(topic,filters)})`} refs order by created_at_raw desc limit 50001`
  })
  if(rows.length>50000)return c.json({error:'Export is limited to 50,000 records. Choose a shorter date range.',code:'REPORT_OVERFLOW'},413)
  const file=await createReferralWorkbook(topic,rows,filters)
  c.header('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  c.header('Content-Disposition',`attachment; filename="quizard-referrals-${topic}-${filters.from}-to-${filters.to}.xlsx"`)
  c.header('Cache-Control','private, no-store')
  c.header('X-Content-Type-Options','nosniff')
  return c.body(file)
 }catch(error:any){
  if(error.code==='57014')return c.json({error:'Referral export took too long. Choose a shorter date range.',code:'REPORT_TIMEOUT'},504)
  console.error('[analytics:referral-export]',{code:error.code||'validation'})
  return c.json({error:error.code?'Unable to generate referral export. Please retry.':error.message||'Invalid export filters.'},error.code?500:400)
 }
}

export const exportCampaignAnalytics = async (c: Context) => {
  if (!(await isAuthenticated(c))) return c.json({ error: 'Unauthorized' }, 401)
  try {
    const filters = parseReportFilters(c.req.query())
    const rows = await sql.begin('read only', async tx => {
      await tx`set local statement_timeout='25s'`
      return tx`select * from ${sql`(${campaignRowsQuery(filters)})`} c order by date desc, landing_page_visitors desc, campaign_id desc limit 50001`
    })
    if (rows.length > 50000) return c.json({ error: 'Export is limited to 50,000 records. Choose a shorter date range.', code: 'REPORT_OVERFLOW' }, 413)
    const file = await createCampaignWorkbook(rows, filters)
    c.header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    c.header('Content-Disposition', `attachment; filename="quizard-campaigns-${filters.from}-to-${filters.to}.xlsx"`)
    c.header('Cache-Control', 'private, no-store')
    c.header('X-Content-Type-Options', 'nosniff')
    return c.body(file)
  } catch (error: any) {
    if (error.code === '57014') return c.json({ error: 'Campaign export took too long. Choose a shorter date range.', code: 'REPORT_TIMEOUT' }, 504)
    console.error('[analytics:campaign-export]', { code: error.code || 'validation', message: error.message })
    return c.json({ error: error.code ? 'Unable to generate campaign export. Please retry.' : error.message || 'Invalid export filters.' }, error.code ? 500 : 400)
  }
}


export const getReportEmailSettingsHandler=async(c:Context)=>{
 if(!(await isAuthenticated(c)))return c.json({error:'Unauthorized'},401)
 return c.json(await reportEmailSettings())
}
export const saveReportEmailSettingsHandler=async(c:Context)=>{
 if(!(await isAuthenticated(c)))return c.json({error:'Unauthorized'},401)
 try{const body=await c.req.json();return c.json({recipients:await saveReportRecipients(body.recipients),success:true})}
 catch(e:any){return c.json({error:e.message},400)}
}
export const campaignReportEmailHandler=async(c:Context)=>{
 if(!(await isAuthenticated(c)))return c.json({error:'Unauthorized'},401)
 try{
  const body=await c.req.json()
  const from=body.from||getDhakaYesterday(),to=body.to||from
  return c.json(await sendAnalyticsEmail('campaign',from,to,{recipients:body.recipients,filters:body.filters||{}}))
 }catch(e:any){return c.json({error:e.message||'Unable to send campaign email.'},400)}
}
export const campaignReportEmailPreviewHandler=async(c:Context)=>{
 if(!(await isAuthenticated(c)))return c.json({error:'Unauthorized'},401)
 try{
  const q=c.req.query(),from=q.from||getDhakaYesterday(),to=q.to||from
  return c.html((await renderAnalyticsEmail('campaign',from,to,q)).html)
 }catch(e:any){return c.json({error:e.message},400)}
}
