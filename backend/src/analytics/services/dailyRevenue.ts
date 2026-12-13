import sql from '../../db'
import nodemailer from 'nodemailer'
import { paymentSource } from '../paymentSource'
import { validDay } from '../filters'
import { getQuizardDailyRevenue } from './quizardDailyRevenue'

export interface DailyRevenueKPIs {
  registered_user: number
  subscribed_user: number
  renewal_charging: number
  total_charging: number
  total_succeed_payment: number
  failed_payment: number
  renew_failed_payment: number
  registered_base: number
  subscribe_base: number
  opening_base: number
  closing_base: number
  registered_churn: number | null
  subscribe_churn: number
  registered_subscription_pct: number
  subscribed_user_pct: number
  registered_churn_pct: number | null
  revenue_bdt: number
}

export interface ServiceDailyPerformance {
  date: string
  service_type: string
  service_name: string
  active_players: number
  new_paid_subscriptions: number
  current_campaign_new_paid_subscriptions: number
  previous_campaign_new_paid_subscriptions: number
  organic_new_paid_subscriptions: number
  referral_new_paid_subscriptions?: number
  revenue: number
  unsubscribe_rate_pct: number | null
  referral_growth: number | null
  completed_rounds?: number
  correct_answers?: number
  total_questions?: number
  accuracy_pct?: number | null
  average_score?: number | null
  average_round_seconds?: number | null
  cancellations?: number
  exposed_agreements?: number
  period_cancellations?: number
  period_exposed_agreements?: number
  renewal_charging?: number
  total_charging?: number
  portal?: string
  portal_id?: number
}

export interface DailyRevenueReport {
  date: string
  formatted_date: string
  from?: string
  to?: string
  portal?: number
  portal_name?: string
  data_source?: string
  notes?: string[]
  quality?: { unverified_payments: number; unclassified_payments: number }
  kpis: DailyRevenueKPIs
  accumulated_services?: ServiceDailyPerformance[]
  services: ServiceDailyPerformance[]
}

export function getDhakaYesterday(): string {
  const now = new Date()
  const d = new Date(now.getTime() + 6 * 3600 * 1000) // Bangladesh is UTC+6
  d.setUTCDate(d.getUTCDate() - 1)
  return d.toISOString().slice(0, 10)
}

export function formatReportDate(dateStr: string): string {
  try {
    const [y, m, d] = dateStr.split('-').map(Number)
    const date = new Date(Date.UTC(y, m - 1, d))
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Dhaka',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(date)
  } catch {
    return dateStr
  }
}

export async function getDailyRevenueReport(
  targetDate?: string,
  eventId?: number | null,
  database: any = sql,
  portalId: number = 15,
  toDate?: string
): Promise<DailyRevenueReport> {
  const fromDate = targetDate || getDhakaYesterday()
  const untilDate = toDate || fromDate
  const date = fromDate
  if (!validDay(fromDate) || !validDay(untilDate) || fromDate > untilDate) throw new Error('Invalid Bangladesh report date.')
  const formatted_date = formatReportDate(fromDate)
  const portalName = portalId === 18 ? 'Wordly' : (portalId === 20 ? 'App in App' : 'Quizard')

  if (portalId === 15) {
    return database === sql
      ? sql.begin('isolation level repeatable read read only', tx => getQuizardDailyRevenue(fromDate, untilDate, eventId, tx))
      : getQuizardDailyRevenue(fromDate, untilDate, eventId, database)
  }

  // Fast-path: check if stored daily charging services exist (get_renew_rev_email_by_date_portal / date_range)
  let storedServices: any[] = []
  try {
    if (fromDate === untilDate) {
      storedServices = await database`
        SELECT * FROM public.get_renew_rev_email_by_date_portal(${fromDate}::date, ${portalId}::int)
      `
    } else {
      try {
        storedServices = await database`
          SELECT * FROM public.get_renew_rev_email_by_date_range_portal(${fromDate}::date, ${untilDate}::date, ${portalId}::int)
          ORDER BY date DESC, service_type ASC
        `
      } catch {
        storedServices = await database`
          SELECT r.*
          FROM generate_series(${fromDate}::date, ${untilDate}::date, ${'1 day'}::interval) as gs(d)
          CROSS JOIN LATERAL public.get_renew_rev_email_by_date_portal(gs.d::date, ${portalId}::int) r
          ORDER BY r.date DESC, r.service_type ASC
        `
      }
    }
  } catch {}

  if (storedServices && storedServices.length > 0) {
    let chargingKpis: any = null
    try {
      const [ck] = await database`
        SELECT
          COALESCE(SUM("paidSubscription"), 0)::int as subscribed_user,
          COALESCE(SUM("renewPayment"), 0)::int as renewal_charging,
          COALESCE(SUM("totalSuccessPayment"), 0)::int as total_charging,
          COALESCE(SUM("totalSuccessPayment"), 0)::int as total_succeed_payment,
          COALESCE(SUM("failedPayment"), 0)::int as failed_payment,
          COALESCE(SUM("renewFailedPayment"), 0)::int as renew_failed_payment,
          COALESCE(MAX("paidBase"), 0)::int as subscribe_base,
          COALESCE(MAX("openingBase"), 0)::int as opening_base,
          COALESCE(MAX("closingBase"), 0)::int as closing_base,
          COALESCE(SUM(churn), 0)::int as subscribe_churn,
          COALESCE(SUM(
            "successPayment40" * 40 +
            "successPayment35" * 35 +
            "successPayment30" * 30 +
            "successPayment25" * 25 +
            "successPayment20" * 20 +
            "successPayment5" * 5
          ), 0)::numeric as revenue_bdt
        FROM public.report_dailycharging
        WHERE date >= ${fromDate}::date AND date <= ${untilDate}::date AND portal = ${portalId}::int
      `
      chargingKpis = ck
    } catch {}

    let userStats: any = null
    try {
      const [us] = await database`
        select
          count(*) filter (where date_joined::date >= ${fromDate}::date and date_joined::date <= ${untilDate}::date)::int as registered_today,
          count(*) filter (where date_joined::date <= ${untilDate}::date)::int as registered_base,
          count(*) filter (where is_active = false and date_joined::date <= ${untilDate}::date and coalesce(last_login, date_joined)::date >= ${fromDate}::date and coalesce(last_login, date_joined)::date <= ${untilDate}::date)::int as registered_churn
        from auth_user
        where is_staff = false and is_superuser = false
      `
      userStats = us
    } catch {}

    const registered_user = Number(userStats?.registered_today || 0)
    const registered_base = Number(userStats?.registered_base || 0)
    const registered_churn = Number(userStats?.registered_churn || 0)

    const subscribed_user = Number(chargingKpis?.subscribed_user || 0)
    const renewal_charging = Number(chargingKpis?.renewal_charging || 0)
    const total_charging = Number(chargingKpis?.total_charging || (subscribed_user + renewal_charging))
    const total_succeed_payment = Number(chargingKpis?.total_succeed_payment || total_charging)
    const failed_payment = Number(chargingKpis?.failed_payment || 0)
    const renew_failed_payment = Number(chargingKpis?.renew_failed_payment || 0)
    const subscribe_base = Number(chargingKpis?.subscribe_base || 0)
    const opening_base = Number(chargingKpis?.opening_base || 0)
    const closing_base = Number(chargingKpis?.closing_base || 0)
    const subscribe_churn = Number(chargingKpis?.subscribe_churn || 0)
    const revenue_bdt = Number(chargingKpis?.revenue_bdt || 0)

    const registered_subscription_pct =
      registered_user > 0 ? Number(((subscribed_user / registered_user) * 100).toFixed(2)) : 0
    const subscribed_user_pct =
      subscribe_base > 0 ? Number(((subscribed_user / subscribe_base) * 100).toFixed(2)) : 0
    const registered_churn_pct =
      registered_base > 0 ? Number(((registered_churn / registered_base) * 100).toFixed(2)) : 0

    const kpis: DailyRevenueKPIs = {
      registered_user,
      subscribed_user,
      renewal_charging,
      total_charging,
      total_succeed_payment,
      failed_payment,
      renew_failed_payment,
      registered_base,
      subscribe_base,
      opening_base,
      closing_base,
      registered_churn,
      subscribe_churn,
      registered_subscription_pct,
      subscribed_user_pct,
      registered_churn_pct,
      revenue_bdt,
    }

    const servicesResult: ServiceDailyPerformance[] = (storedServices || []).map((r: any) => {
      const rowDate = typeof r.date === 'string'
        ? r.date.slice(0, 10)
        : (r.date?.toISOString ? r.date.toISOString().slice(0, 10) : String(r.date || ''))
      return {
        date: rowDate,
        service_type: r.service_type,
        service_name: r.service_type,
        active_players: Number(r.active_users || 0),
        new_paid_subscriptions: Number(r.paid_subscription || 0),
        current_campaign_new_paid_subscriptions: Number(r.current_campaign_new_paid_subscriptions || 0),
        previous_campaign_new_paid_subscriptions: Number(r.previous_campaign_new_paid_subscriptions || 0),
        organic_new_paid_subscriptions: Number(r.organic_new_paid_subscriptions || 0),
        referral_new_paid_subscriptions: Number(
          (Number(r.organic_referral_new_paid_subscriptions || 0) +
           Number(r.current_campaign_referral_new_paid_subscriptions || 0) +
           Number(r.previous_campaign_referral_new_paid_subscriptions || 0)) || 0
        ),
        revenue: Number(r.revenue || 0),
        unsubscribe_rate_pct: Number(r.churn_growth_percentage || 0),
        referral_growth: Number(r.referral_growth || 0),
        portal: r.portal || portalName,
        portal_id: portalId,
      }
    })

    return {
      date,
      formatted_date,
      from: fromDate,
      to: untilDate,
      portal: portalId,
      portal_name: portalName,
      kpis,
      services: servicesResult,
    }
  }

  const source = paymentSource(fromDate, untilDate, database)
  const [reg] = await database`
    select to_regclass('auth_user') as has_user, to_regclass('campaign_campaign') as has_campaign,
      to_regclass('analytics_payment_facts') as has_facts, to_regclass('subscription_webhook_events') as has_webhooks,
      to_regclass('subscription_subscriptions') as has_subs, to_regclass('cms_rules') as has_rules,
      to_regclass('quizapp_quizplaysummery') as has_summary
  `

  // 1. User Registrations & Base (auth_user)
  let userStats: any = null
  if (reg.has_user) {
    try {
      userStats = (
        await database`
        select
          count(*) filter (where date_joined::date = ${date}::date)::int as registered_today,
          count(*) filter (where date_joined::date <= ${date}::date)::int as registered_base,
          count(*) filter (where is_active = false and date_joined::date <= ${date}::date and coalesce(last_login, date_joined)::date = ${date}::date)::int as registered_churn
        from auth_user
        where is_staff = false and is_superuser = false
      `
      )[0]
    } catch {}
  }

  // 2. Active campaigns for Quizard (portal 15)
  let activeCampaigns: any[] = []
  if (reg.has_campaign) {
    try {
      activeCampaigns = await database`
        select id from campaign_campaign
        where service = 15 and coalesce(nullif(to_jsonb(campaign_campaign)->>'status',''),'active') = 'active'
      `
    } catch {}
  }
  const activeCampIds = activeCampaigns.map((c: any) => c.id)

  // 3. Payment facts on target date
  const eventFilter = eventId ? database`and event_id = ${eventId}` : database``
  const [factStats] = await database`
    with scoped as materialized (
      select * from ${source} f where portal_id=15 and currency='BDT' ${eventFilter}
    ), services as (
      select coalesce(nullif(trim(service_type),''),'Unattributed') as service_type,
        count(*) filter(where verified and status='succeeded' and kind='subscription')::int as new_paid,
        count(*) filter(where verified and status='succeeded' and kind='renewal')::int as renew_paid,
        count(*) filter(where verified and status='succeeded' and kind in ('subscription','renewal'))::int as total_charging,
        count(*) filter(where status='failed' and kind='subscription')::int as failed_payment,
        count(*) filter(where status='failed' and kind='renewal')::int as renew_failed,
        count(*) filter(where verified and status='succeeded' and kind='subscription' and campaign_id=any(${activeCampIds.length ? activeCampIds : [0]}::bigint[]))::int as curr_camp,
        count(*) filter(where verified and status='succeeded' and kind='subscription' and campaign_id is not null and not(campaign_id=any(${activeCampIds.length ? activeCampIds : [0]}::bigint[])))::int as prev_camp,
        count(*) filter(where verified and status='succeeded' and kind='subscription' and campaign_id is null)::int as organic,
        coalesce(sum(amount_minor) filter(where verified and status='succeeded' and kind in ('subscription','renewal')),0)::numeric/100 as revenue
      from scoped group by 1
    )
    select coalesce(sum(new_paid),0)::int as new_paid,coalesce(sum(renew_paid),0)::int as renew_paid,
      coalesce(sum(total_charging),0)::int as total_charging,coalesce(sum(total_charging),0)::int as total_succeed,
      coalesce(sum(failed_payment),0)::int as failed_payment,coalesce(sum(renew_failed),0)::int as renew_failed,
      coalesce(sum(revenue),0) as total_revenue,
      coalesce(jsonb_agg(to_jsonb(services) order by service_type),'[]'::jsonb) as services from services
  `

  // 4. Subscriptions Churn on target date
  let churnStats: any = null
  if (reg.has_webhooks) {
    try {
      churnStats = (
        await database`
        select count(*)::int as churn_count
        from subscription_webhook_events w
        where "ReceivedAt"::date = ${date}::date
          and (w."PayloadJson"::jsonb->>'subscriptionStatus' = 'CANCELLED' or w."PaymentStatus" = 'CANCELLED' or w."SubscriptionStatus" = 'CANCELLED')
          and (w."SubscriptionRequestId" ilike 'PurplePatch%' or w."SubscriptionRequestId" is null)
      `
      )[0]
    } catch {}
  }

  // 5. Active base stocks
  let baseStats: any = null
  if (reg.has_subs) {
    try {
      baseStats = (
        await database`
        select
          count(distinct user_id) filter (where created_at::date < ${date}::date and (expired is null or expired = false) and upper(status) in ('SUCCEEDED', 'SUCCESS', 'ACTIVE', 'REGISTERED'))::int as opening_base,
          count(distinct user_id) filter (where created_at::date <= ${date}::date and (expired is null or expired = false) and upper(status) in ('SUCCEEDED', 'SUCCESS', 'ACTIVE', 'REGISTERED'))::int as current_base
        from subscription_subscriptions
        where company_id = 15
      `
      )[0]
    } catch {}
  }

  const registered_user = Number(userStats?.registered_today || 0)
  const registered_base = Number(userStats?.registered_base || 0)
  const registered_churn = Number(userStats?.registered_churn || 0)

  const subscribed_user = Number(factStats?.new_paid || 0)
  const renewal_charging = Number(factStats?.renew_paid || 0)
  const total_charging = Number(factStats?.total_charging || 0)
  const total_succeed_payment = Number(factStats?.total_succeed || 0)
  const failed_payment = Number(factStats?.failed_payment || 0)
  const renew_failed_payment = Number(factStats?.renew_failed || 0)
  const revenue_bdt = Number(factStats?.total_revenue || 0)

  const subscribe_churn = Number(churnStats?.churn_count || 0)
  const opening_base = Number(baseStats?.opening_base || 0)
  const closing_base = Math.max(0, opening_base + subscribed_user - subscribe_churn)
  const subscribe_base = closing_base > 0 ? closing_base : Number(baseStats?.current_base || 0)

  const registered_subscription_pct =
    registered_user > 0 ? Number(((subscribed_user / registered_user) * 100).toFixed(2)) : 0
  const subscribed_user_pct =
    subscribe_base > 0 ? Number(((subscribed_user / subscribe_base) * 100).toFixed(2)) : 0
  const registered_churn_pct =
    registered_base > 0 ? Number(((registered_churn / registered_base) * 100).toFixed(2)) : 0

  const kpis: DailyRevenueKPIs = {
    registered_user,
    subscribed_user,
    renewal_charging,
    total_charging,
    total_succeed_payment,
    failed_payment,
    renew_failed_payment,
    registered_base,
    subscribe_base,
    opening_base,
    closing_base,
    registered_churn,
    subscribe_churn,
    registered_subscription_pct,
    subscribed_user_pct,
    registered_churn_pct,
    revenue_bdt,
  }

  // 6. Players grouped by billing service, without allocating cash to CMS events.
  let activePlayersByEvent: any[] = []
  if (reg.has_summary) {
    try {
      activePlayersByEvent = await database`
        select
          lower(trim(coalesce(nullif(r.subscription_service_type,''),'Event-'||r.id))) as service_type,
          count(distinct coalesce(nullif(regexp_replace(regexp_replace(q.msisdn,'[^0-9]','','g'),'^880',''),''),q.user_id::text))::int as players
        from quizapp_quizplaysummery q join cms_rules r on r.id=q.event_id and r.company_id=15
        where q.portal_id = 15
          and q.date = ${date}::date
          and q.is_valid = true
          ${eventId ? database`and q.event_id = ${eventId}` : database``}
        group by 1
      `
    } catch {}
  }
  const playersMap = new Map<string, number>()
  for (const row of activePlayersByEvent) {
    if (row.service_type) playersMap.set(String(row.service_type), Number(row.players || 0))
  }

  const paymentsByService: any[] = factStats.services
  // Billing services own cash. CMS events sharing a service never split it.
  const services: ServiceDailyPerformance[] = paymentsByService.map((p: any) => ({
    date: formatted_date,
    service_type: p.service_type,
    service_name: p.service_type,
    active_players: playersMap.get(String(p.service_type).toLowerCase()) || 0,
    new_paid_subscriptions: Number(p.new_paid || 0),
    current_campaign_new_paid_subscriptions: Number(p.curr_camp || 0),
    previous_campaign_new_paid_subscriptions: Number(p.prev_camp || 0),
    organic_new_paid_subscriptions: Number(p.organic || 0),
    referral_new_paid_subscriptions: 0,
    revenue: Number(p.revenue || 0),
    unsubscribe_rate_pct: 0,
    referral_growth: 0,
    portal: portalName,
    portal_id: portalId,
  }))

  let servicesResult: ServiceDailyPerformance[] = services
  const finalKpis = { ...kpis }

  // Check if get_renew_rev_email_by_date_portal returns stored performance data
  try {
    let storedServices: any[] = []
    if (portalId !== 15 || fromDate !== untilDate || paymentsByService.length === 0) {
      if (fromDate === untilDate) {
        storedServices = await database`
          SELECT * FROM public.get_renew_rev_email_by_date_portal(${fromDate}::date, ${portalId}::int)
        `
      } else {
        try {
          storedServices = await database`
            SELECT * FROM public.get_renew_rev_email_by_date_range_portal(${fromDate}::date, ${untilDate}::date, ${portalId}::int)
            ORDER BY date DESC, service_type ASC
          `
        } catch {
          storedServices = await database`
            SELECT r.*
            FROM generate_series(${fromDate}::date, ${untilDate}::date, ${'1 day'}::interval) as gs(d)
            CROSS JOIN LATERAL public.get_renew_rev_email_by_date_portal(gs.d::date, ${portalId}::int) r
            ORDER BY r.date DESC, r.service_type ASC
          `
        }
      }
    }

    if (storedServices && storedServices.length > 0) {
      servicesResult = storedServices.map((r: any) => {
        const rowDate = typeof r.date === 'string'
          ? r.date.slice(0, 10)
          : (r.date?.toISOString ? r.date.toISOString().slice(0, 10) : String(r.date || ''))
        return {
          date: rowDate,
          service_type: r.service_type,
          service_name: r.service_type,
          active_players: Number(r.active_users || 0),
          new_paid_subscriptions: Number(r.paid_subscription || 0),
          current_campaign_new_paid_subscriptions: Number(r.current_campaign_new_paid_subscriptions || 0),
          previous_campaign_new_paid_subscriptions: Number(r.previous_campaign_new_paid_subscriptions || 0),
          organic_new_paid_subscriptions: Number(r.organic_new_paid_subscriptions || 0),
          referral_new_paid_subscriptions: Number(
            (Number(r.organic_referral_new_paid_subscriptions || 0) +
             Number(r.current_campaign_referral_new_paid_subscriptions || 0) +
             Number(r.previous_campaign_referral_new_paid_subscriptions || 0)) || 0
          ),
          revenue: Number(r.revenue || 0),
          unsubscribe_rate_pct: Number(r.churn_growth_percentage || 0),
          referral_growth: Number(r.referral_growth || 0),
          portal: r.portal || portalName,
          portal_id: portalId,
        }
      })

      // Query aggregate KPIs from report_dailycharging if available
      const [chargingKpis] = await database`
        SELECT
          COALESCE(SUM("paidSubscription"), 0)::int as subscribed_user,
          COALESCE(SUM("renewPayment"), 0)::int as renewal_charging,
          COALESCE(SUM("totalSuccessPayment"), 0)::int as total_charging,
          COALESCE(SUM("totalSuccessPayment"), 0)::int as total_succeed_payment,
          COALESCE(SUM("failedPayment"), 0)::int as failed_payment,
          COALESCE(SUM("renewFailedPayment"), 0)::int as renew_failed_payment,
          COALESCE(MAX("paidBase"), 0)::int as subscribe_base,
          COALESCE(MAX("openingBase"), 0)::int as opening_base,
          COALESCE(MAX("closingBase"), 0)::int as closing_base,
          COALESCE(SUM(churn), 0)::int as subscribe_churn,
          COALESCE(SUM(
            "successPayment40" * 40 +
            "successPayment35" * 35 +
            "successPayment30" * 30 +
            "successPayment25" * 25 +
            "successPayment20" * 20 +
            "successPayment5" * 5
          ), 0)::numeric as revenue_bdt
        FROM report_dailycharging
        WHERE date >= ${fromDate}::date AND date <= ${untilDate}::date AND portal = ${portalId}::int
      `
      if (chargingKpis && (chargingKpis.total_charging > 0 || chargingKpis.revenue_bdt > 0 || chargingKpis.subscribe_base > 0)) {
        finalKpis.subscribed_user = Number(chargingKpis.subscribed_user || 0)
        finalKpis.renewal_charging = Number(chargingKpis.renewal_charging || 0)
        finalKpis.total_charging = Number(chargingKpis.total_charging || 0)
        finalKpis.total_succeed_payment = Number(chargingKpis.total_succeed_payment || 0)
        finalKpis.failed_payment = Number(chargingKpis.failed_payment || 0)
        finalKpis.renew_failed_payment = Number(chargingKpis.renew_failed_payment || 0)
        finalKpis.subscribe_base = Number(chargingKpis.subscribe_base || 0)
        finalKpis.opening_base = Number(chargingKpis.opening_base || 0)
        finalKpis.closing_base = Number(chargingKpis.closing_base || 0)
        finalKpis.subscribe_churn = Number(chargingKpis.subscribe_churn || 0)
        finalKpis.revenue_bdt = Number(chargingKpis.revenue_bdt || 0)
        if (finalKpis.subscribe_base > 0) {
          finalKpis.subscribed_user_pct = Number(((finalKpis.subscribed_user / finalKpis.subscribe_base) * 100).toFixed(2))
        }
      }
    }
  } catch {
    // Stored charging table or function may not exist in minimal environments; ignore
  }

  return {
    date,
    formatted_date,
    from: fromDate,
    to: untilDate,
    portal: portalId,
    portal_name: portalName,
    kpis: finalKpis,
    services: servicesResult,
  }
}

export function renderDailyRevenueEmailHtml(report: DailyRevenueReport): string {
  const { formatted_date, services, kpis } = report

  const rowsHtml = services
    .map(
      (item) => `
    <tr>
      <td style="border: 1px solid #dddddd; padding: 10px; text-align: center;">${item.date}</td>
      <td style="border: 1px solid #dddddd; padding: 10px; text-align: center; font-weight: 500;">${item.service_name}</td>
      <td style="border: 1px solid #dddddd; padding: 10px; text-align: center;">${item.active_players}</td>
      <td style="border: 1px solid #dddddd; padding: 10px; text-align: center;">${item.completed_rounds ?? 'Unavailable'}</td>
      <td style="border: 1px solid #dddddd; padding: 10px; text-align: center;">${item.accuracy_pct ?? 'Unavailable'}</td>
      <td style="border: 1px solid #dddddd; padding: 10px; text-align: center;">${item.average_score ?? 'Unavailable'}</td>
      <td style="border: 1px solid #dddddd; padding: 10px; text-align: center;">${item.average_round_seconds ?? 'Unavailable'}</td>
      <td style="border: 1px solid #dddddd; padding: 10px; text-align: center;">${item.renewal_charging ?? 'Unavailable'}</td>
      <td style="border: 1px solid #dddddd; padding: 10px; text-align: center; font-weight: bold;">${item.new_paid_subscriptions}</td>
      <td style="border: 1px solid #dddddd; padding: 10px; text-align: center;">${item.current_campaign_new_paid_subscriptions}</td>
      <td style="border: 1px solid #dddddd; padding: 10px; text-align: center;">${item.previous_campaign_new_paid_subscriptions}</td>
      <td style="border: 1px solid #dddddd; padding: 10px; text-align: center;">${item.organic_new_paid_subscriptions}</td>
      <td style="border: 1px solid #dddddd; padding: 10px; text-align: center;">${item.referral_new_paid_subscriptions ?? 0}</td>
      <td style="border: 1px solid #dddddd; padding: 10px; text-align: center; font-weight: bold; color: #166534;">${item.revenue}</td>
      <td style="border: 1px solid #dddddd; padding: 10px; text-align: center;">${item.cancellations ?? 'Unavailable'}</td>
      <td style="border: 1px solid #dddddd; padding: 10px; text-align: center;">${item.unsubscribe_rate_pct == null ? 'Unavailable' : item.unsubscribe_rate_pct.toFixed(2) + '%'}</td>
      <td style="border: 1px solid #dddddd; padding: 10px; text-align: center;">${item.referral_growth ?? 'Unavailable'}</td>
    </tr>
  `
    )
    .join('')

  return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Quizard Daily Revenue & User Performance Report</title>
    <style>
        body {
            font-family: Arial, sans-serif;
            background-color: #f0f0f0;
            margin: 0;
            padding: 0;
        }
        .email-container {
            width: 100%;
            max-width: 1000px;
            margin: 0 auto;
            background-color: #ffffff;
            border: 1px solid #dddddd;
            border-radius: 5px;
            overflow: hidden;
        }
        .header {
            background: #f7a8b8;
            background: linear-gradient(135deg, #f9b4c0 0%, #ee9ca7 50%, #ffdde1 100%);
            color: #ffffff;
            text-align: center;
            padding: 30px 10px;
        }
        .header h1 {
            margin: 0;
            font-size: 26px;
            font-weight: bold;
            color: #ffffff;
            text-shadow: 0 1px 2px rgba(0,0,0,0.15);
        }
        .header h2 {
            margin: 10px 0 0 0;
            font-size: 22px;
            font-weight: bold;
            color: #ffffff;
            text-shadow: 0 1px 2px rgba(0,0,0,0.15);
        }
        .content {
            padding: 20px;
            overflow-x: auto;
        }
        table {
            width: 100%;
            border-collapse: collapse;
            border-spacing: 0;
            font-size: 13px;
        }
        th, td {
            border: 1px solid #dddddd;
            padding: 10px;
            text-align: center;
        }
        th {
            background-color: #f8f9fa;
            font-weight: bold;
            color: #1e293b;
        }
        tr:nth-child(even) {
            background-color: #f9f9f9;
        }
        tr:hover {
            background-color: #f1f1f1;
        }
        .summary-banner {
            margin-bottom: 20px;
            padding: 14px 18px;
            background-color: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 8px;
            display: flex;
            justify-content: space-between;
            font-size: 13px;
            color: #334155;
        }
        footer {
            text-align: center;
            background-color: #f2f2f2;
            padding: 12px 0;
            font-size: 11px;
            color: #64748b;
        }
        footer p {
            margin: 0;
        }
    </style>
</head>
<body>
<div class="email-container">
    <div class="header">
        <h1>This Email is sent from Quizard</h1>
        <h2>Quizard Daily Revenue & User Performance Report</h2>
    </div>
    <div class="content">
        <div style="margin-bottom: 16px; padding: 12px; background: #fdf2f4; border: 1px solid #fecdd3; border-radius: 6px; font-size: 13px; color: #881337;">
          <strong>Date: ${formatted_date}</strong> | Total Revenue: <strong>BDT ${kpis.revenue_bdt.toLocaleString()}</strong> | Total Charging: <strong>${kpis.total_charging}</strong> | New Paid Subscriptions: <strong>${kpis.subscribed_user}</strong> | Renewal Charges: <strong>${kpis.renewal_charging}</strong>
        </div>
        <div class="table-responsive">
            <table class="table table-striped">
                <thead>
                    <tr>
                        <th>Date</th>
                        <th>Service</th>
                        <th>Active Players</th>
                        <th>Completed Rounds</th>
                        <th>Accuracy (%)</th>
                        <th>Average Score</th>
                        <th>Average Round Time (s)</th>
                        <th>Renewal Payments</th>
                        <th>New Paid Subscriptions</th>
                        <th>Current Campaign New Paid Subscriptions</th>
                        <th>Previous Campaign New Paid Subscriptions</th>
                        <th>Organic New Paid Subscriptions</th>
                        <th>Referral New Paid Subscriptions</th>
                        <th>Revenue</th>
                        <th>Unsubscribe Count</th>
                        <th>Unsubscribe Rate %</th>
                        <th>Referral Growth</th>
                    </tr>
                </thead>
                <tbody>
                    ${rowsHtml}
                </tbody>
            </table>
        </div>
    </div>
    <footer>
        <p>NB: THIS IS AN AUTO GENERATED EMAIL. PLEASE DON'T REPLY TO THIS.</p>
    </footer>
</div>
</body>
</html>`
}

export const DEFAULT_REVENUE_REPORT_RECIPIENTS = [
  'ayon@digitalforgood.net',
  'tangina@digitalforgood.net',
  'zakir@digitalforgood.net',
  'azmain@digitalforgood.net',
  'mafijul@digitalforgood.net',
]

export async function sendDailyRevenueReportEmail(
  targetDate?: string,
  recipientsOverride?: string[],
  database: any = sql,
  portalId: number = 15,
  toDate?: string
): Promise<{ success: boolean; messageId?: string; error?: string; report: DailyRevenueReport }> {
  const fromDate = targetDate || getDhakaYesterday()
  const untilDate = toDate || fromDate
  const date = fromDate
  const report = await getDailyRevenueReport(fromDate, null, database, portalId, untilDate)

  const recipients =
    recipientsOverride && recipientsOverride.length > 0
      ? recipientsOverride
      : (process.env.REVENUE_REPORT_EMAIL_RECIPIENTS?.split(',').map((e) => e.trim()).filter(Boolean) ||
        DEFAULT_REVENUE_REPORT_RECIPIENTS)

  const host = process.env.EMAIL_HOST
  const user = process.env.EMAIL_HOST_USER
  const pass = process.env.EMAIL_HOST_PASSWORD

  if (!host || !user || !pass) {
    console.warn('[revenue-email] SMTP credentials are not configured.')
    return { success: false, error: 'SMTP credentials are not configured.', report }
  }

  const transport = nodemailer.createTransport({
    host,
    port: Number(process.env.EMAIL_PORT || 587),
    secure: process.env.EMAIL_USE_SSL?.toLowerCase() === 'true',
    requireTLS: process.env.EMAIL_USE_TLS?.toLowerCase() === 'true',
    auth: { user, pass },
    connectionTimeout: 10000,
    socketTimeout: 20000,
    greetingTimeout: 10000,
  })

  const html = renderDailyRevenueEmailHtml(report)
  const text = `Quizard Daily Revenue & User Performance Report (${report.formatted_date})\n\nTotal Revenue: BDT ${report.kpis.revenue_bdt}\nTotal Charging: ${report.kpis.total_charging}\n\nServices:\n` +
    report.services.map((s) => `${s.service_name}: Players=${s.active_players}, Revenue=BDT ${s.revenue}, NewPaid=${s.new_paid_subscriptions}`).join('\n')

  try {
    const sent = await transport.sendMail({
      from: user,
      to: recipients,
      subject: 'Quizard Daily Revenue & User Performance Report',
      html,
      text,
      messageId: `<quizard-daily-revenue-${date}-${Date.now()}@quizard.live>`,
    })

    console.log(`[revenue-email] report for ${date} sent to ${recipients.join(', ')} (${sent.messageId})`)

    try {
      const [chk] = await database`select to_regclass('campaign_report_runs') as exists`
      if (chk?.exists) {
        await database`
          insert into campaign_report_runs (recipients, subject, html, text_body, status, provider_id, created_at, updated_at)
          values (
            ${database.array(recipients, 25)},
            'Quizard Daily Revenue & User Performance Report',
            ${html},
            ${text},
            'sent',
            ${sent.messageId},
            (now() at time zone 'Asia/Dhaka'),
            (now() at time zone 'Asia/Dhaka')
          )
        `
      }
    } catch {}

    return { success: true, messageId: sent.messageId, report }
  } catch (err: any) {
    console.error('[revenue-email] send error:', err?.message || err)
    return { success: false, error: err?.message || 'Failed to send email', report }
  } finally {
    transport.close()
  }
}
