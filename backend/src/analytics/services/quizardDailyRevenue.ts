import { paymentSource } from '../paymentSource'
import { priorAgreementPayment, subscriptionGrowthMetrics } from './subscriberMetrics'
import type { DailyRevenueReport } from './dailyRevenue'

/** Raw payment evidence and completed rounds, grouped independently before joining. */
export async function getQuizardDailyRevenue(from: string, to: string, eventId: number | null | undefined, db: any): Promise<DailyRevenueReport> {
  const eventFilter = eventId ? db`and f.event_id=${eventId}` : db``
  const [payments, activity, registrations, stocks, growth] = await Promise.all([
    db`
      with facts as materialized (
        select f.*,lower(trim(coalesce(nullif(f.service_type,''),'Unattributed'))) as service_key,
          coalesce(s."createdAt",s.created_at)::date as subscription_date,
          s."subscriptionRequestId" as agreement_request,s."SubscriptionID" as agreement_id,
          exists(select 1 from quizapp_referdetails r where r.portal_id=15 and r.referral_user_id=f.user_id
            and r.referee_id<>r.referral_user_id and r.created_at<=f.paid_at)
          or exists(select 1 from quizapp_redeemdetails r where r.portal_id=15 and r.referral_user_id=f.user_id
            and r.referee_id<>r.referral_user_id and r.created_at<=f.paid_at) as referred
        from ${paymentSource(from,to,db)} f
        left join subscription_subscriptions s on s.id=f.subscription_id
        where f.portal_id=15 and f.currency='BDT' ${eventFilter}
      ), candidates as materialized (
        select distinct on(subscription_id) * from facts where subscription_id is not null
          and verified and status='succeeded' and kind in ('subscription','renewal') and amount_minor>0
        order by subscription_id,paid_at,id
      ), new_agreements as materialized (
        select f.id,f.provider_key from candidates f where not ${priorAgreementPayment(db)}
      ), classified as (
        select f.*,exists(select 1 from new_agreements n where n.id=f.id and n.provider_key=f.provider_key) as is_new_agreement from facts f
      )
      select paid_at::date::text as date,service_key,
        min(service_type) as service_type,
        count(*) filter(where verified and status='succeeded' and is_new_agreement)::int as new_paid_subscriptions,
        count(*) filter(where verified and status='succeeded' and kind in ('subscription','renewal') and not is_new_agreement)::int as renewal_charging,
        count(*) filter(where verified and status='succeeded' and kind in ('subscription','renewal'))::int as total_charging,
        count(*) filter(where status='failed' and kind='subscription')::int as failed_payment,
        count(*) filter(where status='failed' and kind='renewal')::int as renew_failed_payment,
        count(*) filter(where verified and status='succeeded' and is_new_agreement and campaign_id is not null
          and subscription_date=paid_at::date)::int as current_campaign_new_paid_subscriptions,
        count(*) filter(where verified and status='succeeded' and is_new_agreement and campaign_id is not null
          and subscription_date<paid_at::date)::int as previous_campaign_new_paid_subscriptions,
        count(*) filter(where verified and status='succeeded' and is_new_agreement and campaign_id is null)::int as organic_new_paid_subscriptions,
        count(*) filter(where verified and status='succeeded' and is_new_agreement and referred)::int as referral_new_paid_subscriptions,
        coalesce(sum(amount_minor) filter(where verified and status='succeeded' and kind in ('subscription','renewal')),0)::numeric/100 as revenue,
        count(*) filter(where status='succeeded' and not verified)::int as unverified_payments,
        count(*) filter(where verified and status='succeeded' and kind not in ('subscription','renewal'))::int as unclassified_payments
      from classified where kind<>'refund' group by 1,2 order by 1 desc,2
    `,
    db`
      with rounds as (
        select q.*,coalesce(nullif(trim(coalesce(to_jsonb(q)->>'serviceType',to_jsonb(q)->>'servicetype')),''),nullif(trim(r.subscription_service_type),''),'Event-'||q.event_id) as billing_service,
          coalesce(nullif(trim(r.events),''),'Event-'||q.event_id) as event_name,
          coalesce('u:'||q.user_id::text,'m:'||nullif(regexp_replace(regexp_replace(regexp_replace(q.msisdn,'[^0-9]','','g'),'^880',''),'^0',''),'')) as player_key
        from quizapp_quizplaysummery q left join cms_rules r on r.id=q.event_id and r.company_id=15
        where q.portal_id=15 and q.date>=${from}::date and q.date<=${to}::date
          and q.is_valid=true and q.question_count>0
          ${eventId ? db`and q.event_id=${eventId}` : db``}
      )
      select date::text,lower(trim(billing_service)) as service_key,min(billing_service) as service_type,
        string_agg(distinct event_name,' / ' order by event_name) as service_name,
        count(distinct player_key)::int as active_players,count(*)::int as completed_rounds,
        sum(right_count)::bigint as correct_answers,sum(question_count)::bigint as total_questions,
        round(100.0*sum(right_count)/nullif(sum(question_count),0),2) as accuracy_pct,
        round(avg(right_count),2) as average_score,round(avg(time_taken),2) as average_round_seconds
      from rounds group by grouping sets ((date,lower(trim(billing_service))),(lower(trim(billing_service)))) order by 1 desc,2
    `,
    db`select count(*) filter(where date_joined>=${from}::date and date_joined<${to}::date+1)::int as registered_user,
      count(*)::int as registered_base from auth_user where not is_staff and not is_superuser and date_joined<${to}::date+1`,
    // Stock counts describe subscription records as of the boundary; never infer cash from their amount.
    db`select count(*) filter(where coalesce("createdAt",created_at)<${from}::date
          and ("cancelledTime" is null or "cancelledTime">=${from}::date))::int as opening_base,
      count(*) filter(where "cancelledTime" is null or "cancelledTime">=${to}::date+1)::int as closing_base,
      count(*) filter(where "cancelledTime">=${from}::date and "cancelledTime"<${to}::date+1)::int as subscribe_churn
      from subscription_subscriptions where company_id=15 and coalesce("createdAt",created_at)<${to}::date+1
        ${eventId ? db`and lower(trim("serviceType")) in (select lower(trim(coalesce(nullif(subscription_service_type,''),'Event-'||id))) from cms_rules where id=${eventId} and company_id=15)` : db``}`,
    subscriptionGrowthMetrics(from,to,eventId,db),
  ])
  const rows = new Map<string,any>()
  const empty = (date: string, key: string, name: string): any => ({date,service_type:key,service_name:name,
    active_players:0,completed_rounds:0,correct_answers:0,total_questions:0,accuracy_pct:null,average_score:null,average_round_seconds:null,
    new_paid_subscriptions:0,current_campaign_new_paid_subscriptions:0,previous_campaign_new_paid_subscriptions:0,
    organic_new_paid_subscriptions:0,referral_new_paid_subscriptions:0,renewal_charging:0,total_charging:0,revenue:0,
    unsubscribe_rate_pct:0,referral_growth:0,portal:'Quizard',portal_id:15})
  for (const p of payments) {
    const row = empty(p.date,p.service_type || p.service_key,p.service_type || p.service_key)
    for (const field of ['new_paid_subscriptions','current_campaign_new_paid_subscriptions','previous_campaign_new_paid_subscriptions',
      'organic_new_paid_subscriptions','referral_new_paid_subscriptions','renewal_charging','total_charging','revenue','failed_payment','renew_failed_payment','unverified_payments','unclassified_payments']) row[field]=Number(p[field] || 0)
    rows.set(`${p.date}:${p.service_key}`,row)
  }
  const periodActivity = activity.filter((a: any) => a.date == null)
  for (const a of activity.filter((a: any) => a.date != null)) {
    const key=`${a.date}:${a.service_key}`
    const row=rows.get(key) || empty(a.date,a.service_type,a.service_name)
    row.service_name=a.service_name
    for (const field of ['active_players','completed_rounds','correct_answers','total_questions','accuracy_pct','average_score','average_round_seconds']) row[field]=a[field]==null ? null : Number(a[field])
    rows.set(key,row)
  }
  for (const g of growth) {
    const key=`${g.date}:${g.service_key}`
    const row=rows.get(key) || empty(g.date,g.service_key,g.service_key)
    row.cancellations=Number(g.cancellations)
    row.exposed_agreements=Number(g.exposed_agreements)
    row.unsubscribe_rate_pct=row.exposed_agreements ? Number((100*row.cancellations/row.exposed_agreements).toFixed(2)):0
    row.referral_growth=Number(g.referral_growth)
    row.period_exposed_agreements=Number(g.period_exposed_agreements)
    row.period_cancellations=Number(g.period_cancellations)
    rows.set(key,row)
  }
  const accumulated = new Map<string, any>()
  const additiveFields = ['completed_rounds','correct_answers','total_questions','new_paid_subscriptions',
    'current_campaign_new_paid_subscriptions','previous_campaign_new_paid_subscriptions','organic_new_paid_subscriptions',
    'referral_new_paid_subscriptions','renewal_charging','total_charging','failed_payment','renew_failed_payment',
    'unverified_payments','unclassified_payments','referral_growth','cancellations']
  for (const row of rows.values()) {
    const key = String(row.service_type).trim().toLowerCase()
    const total = accumulated.get(key) || {...empty(`${from} to ${to}`,row.service_type,row.service_name),active_player_days:0,revenue_minor:0}
    for (const field of additiveFields) total[field] = Number(total[field] || 0) + Number(row[field] || 0)
    total.active_player_days += Number(row.active_players || 0)
    total.revenue_minor += Math.round(Number(row.revenue || 0) * 100)
    total.revenue = total.revenue_minor / 100
    total.period_exposed_agreements = row.period_exposed_agreements ?? total.period_exposed_agreements ?? 0
    total.period_cancellations = row.period_cancellations ?? total.period_cancellations ?? 0
    total.unsubscribe_rate_pct=total.period_exposed_agreements ? Number((100*total.period_cancellations/total.period_exposed_agreements).toFixed(2)):0
    accumulated.set(key,total)
  }
  for (const a of periodActivity) {
    const total=accumulated.get(a.service_key)
    if (!total) continue
    total.service_name=a.service_name
    for (const field of ['active_players','accuracy_pct','average_score','average_round_seconds']) total[field]=a[field]==null ? null : Number(a[field])
  }
  const accumulatedServices=[...accumulated.values()].sort((a,b)=>a.service_type.localeCompare(b.service_type))
  const sum=(field:string)=>payments.reduce((n:any,p:any)=>n+Number(p[field] || 0),0)
  const registered=Number(registrations[0]?.registered_user || 0)
  const subscribed=sum('new_paid_subscriptions')
  const base=Number(stocks[0]?.closing_base || 0)
  return {
    date:from,formatted_date:from===to ? from : `${from} to ${to}`,from,to,portal:15,portal_name:'Quizard',
    accumulated_services:accumulatedServices,
    data_source:'verified_payment_evidence_and_quiz_results',
    notes:[
      'Accumulated view covers only the selected date range. Active players are distinct across the range per billing service; performance averages are weighted across rounds/questions. Active player-days sum daily service counts and are not unique portal users.',
      'Players and performance use valid completed rounds, including activity on days without payments. Players are unique per day and billing service.',
      'Revenue includes deduplicated verified successful subscription and renewal payments, using actual provider amounts. Payments with unknown classification are flagged and excluded. A zero payment count does not mean no players.',
      'New Paid Subscriptions counts agreements with their first observed positive successful charge, independent of the provider firstPayment flag. Current campaign means a campaign-attributed subscription paid on its creation date; previous campaign means paid on a later date. Referral counts overlap these categories.',
      'Subscription bases count created subscription records not cancelled at the date boundary; they are not verified paid entitlements. Unsubscribe rate is dated cancellations divided by registered/successful agreements exposed during that day/period; uncompleted checkouts and cancelled historical agreements without a usable cancellation date are excluded. Referral growth counts newly recorded referred buyers, attributed to their services known by report end; referrals without a service are Unattributed. Registered-account churn remains unavailable.',
    ],
    quality:{unverified_payments:sum('unverified_payments'),unclassified_payments:sum('unclassified_payments')},
    kpis:{registered_user:registered,registered_base:Number(registrations[0]?.registered_base || 0),registered_churn:null,
      subscribed_user:subscribed,renewal_charging:sum('renewal_charging'),total_charging:sum('total_charging'),
      total_succeed_payment:sum('total_charging'),failed_payment:sum('failed_payment'),renew_failed_payment:sum('renew_failed_payment'),
      revenue_bdt:sum('revenue'),subscribe_base:base,opening_base:Number(stocks[0]?.opening_base || 0),closing_base:base,
      subscribe_churn:growth.reduce((n:any,g:any)=>n+Number(g.cancellations||0),0),registered_subscription_pct:registered ? Number((100*subscribed/registered).toFixed(2)):0,
      subscribed_user_pct:base ? Number((100*subscribed/base).toFixed(2)):0,registered_churn_pct:null},
    services:[...rows.values()].sort((a,b)=>b.date.localeCompare(a.date)||a.service_type.localeCompare(b.service_type)),
  }
}
