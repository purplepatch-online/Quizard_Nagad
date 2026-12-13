import { paymentSource } from '../paymentSource'
import {subscriptionCtes,provisionalSubscriberCount} from '../subscriptions'
import sql from '../../db'
import {metric,columns,pageRows,empty,type ReportData} from '../contracts'
import type {ReportFilters} from '../filters'
export async function subscriptionReport(topic:string,f:ReportFilters,database:any=sql):Promise<ReportData>{
  if (topic === 'changes') {
    const rawFilter = sql`
      e.portal_id = 15 
      and e.effective_at >= ${f.from}::date and e.effective_at < ${f.to}::date + 1
      and (${f.userId ?? null}::bigint is null or e.user_id = ${f.userId ?? null})
      and (${f.eventId}::bigint is null or e.event_id = ${f.eventId})
      and (${f.status}::text is null or lower(e.status) = lower(${f.status}))
      ${f.q ? sql`and (e.user_id::text = ${f.q.trim()} or e.subscription_id::text = ${f.q.trim()} or exists (select 1 from auth_user uq where uq.id = e.user_id and (uq.username ilike ${'%' + f.q.trim() + '%'} or uq.first_name ilike ${'%' + f.q.trim() + '%'})))` : sql``}
    `
    const orderClause = f.sort === 'date' 
      ? sql.unsafe(`effective_at ${f.order}, id desc`)
      : sql`effective_at desc, id desc`

    const res = (await database`
      with filtered as materialized (
        select e.id, e.user_id, e.subscription_id, e.event_id, e.service_type, e.status, e.source, e.effective_at
        from analytics_subscription_state_events e
        where ${rawFilter}
      ), total_cnt as (
        select count(*)::int as count from filtered
      ), page_rows as (
        select * from filtered order by ${orderClause} limit ${f.pageSize} offset ${(f.page - 1) * f.pageSize}
      ), enriched as (
        select 
          e.id::text,
          e.user_id::text,
          e.subscription_id::text,
          e.event_id::text,
          e.service_type,
          e.status,
          e.source,
          to_char(e.effective_at, 'YYYY-MM-DD"T"HH24:MI:SS') as date,
          coalesce(nullif(trim(pd.name), ''), nullif(trim(u.first_name), ''), nullif(trim(u.username), ''), 'Player #' || e.user_id) as player_name,
          coalesce(nullif(trim(s.payer), ''), nullif(trim(u.username), ''), '') as player_msisdn,
          coalesce(nullif(trim(s.payer), ''), nullif(trim(u.username), ''), '') as msisdn,
          pd.avatar_img as player_avatar_img,
          pd.avatar_id as player_avatar_id
        from page_rows e
        left join auth_user u on u.id = e.user_id
        left join subscription_subscriptions s on s.id = e.subscription_id
        left join lateral (
          select pd.name, pd.avatar_img, pd.avatar_id
          from quizapp_participantdetail pd
          where pd.user_id = e.user_id
          order by pd.name_is_custom desc nulls last, pd.updated_at desc nulls last, pd.id desc
          limit 1
        ) pd on true
        order by ${orderClause}
      )
      select (select count from total_cnt) as total, coalesce((select jsonb_agg(to_jsonb(enriched)) from enriched), '[]'::jsonb) as items
    `)[0]

    return {
      ...empty('historical provider state transitions', [
        'Transitions are available from captured provider events; older latest-state subscription rows do not reconstruct every earlier day.',
      ]),
      items: res?.items || [],
      total: Number(res?.total || 0),
      metrics: [metric('changes', 'Recorded state changes', Number(res?.total || 0))],
      columns: columns('date', 'user_id', 'subscription_id', 'event_id', 'service_type', 'status', 'source'),
    }
  }
 if(topic==='cohorts'){
  const rows=await database`with first as(select user_id,min(paid_at)::date as first_paid from analytics_payment_facts where user_id is not null and status='succeeded' and kind<>'refund' and (amount_minor is null or amount_minor>0) group by user_id), cohorts as(select * from first where first_paid between ${f.from}::date and ${f.to}::date)
   select c.first_paid::text as date,count(*)::int as new_subscribers,count(*) filter(where exists(select 1 from analytics_payment_facts p where p.user_id=c.user_id and p.status='succeeded' and p.paid_at::date>c.first_paid and (${f.eventId}::bigint is null or p.event_id=${f.eventId})))::int as repeat_payers from cohorts c group by first_paid order by first_paid`
  return {...empty('first observed successful payment cohorts'),items:rows,total:rows.length,metrics:[metric('new_subscribers','First observed paid subscribers',rows.reduce((n:number,r:any)=>n+r.new_subscribers,0))],series:rows.map((r:any)=>({date:r.date,value:r.new_subscribers,secondary:r.repeat_payers})),columns:columns('date','new_subscribers','repeat_payers'),warnings:['Cohorts use all available payment history. Missing older history can make an existing payer appear newly observed.']}
 }
 const serviceFilter=sql`(${f.eventId}::bigint is null or service=(select lower(subscription_service_type) from cms_rules where id=${f.eventId} and company_id=15)) and (${f.userId??null}::bigint is null or account_id=${f.userId??null})`
 const result=(await database`with ${subscriptionCtes()}, selected as (select * from mapped_subscriptions where ${serviceFilter} and account_id in(select id from subscription_accounts)),
 payment_stats as materialized (
 select user_id,lower(service_type) as service,min(paid_at)::date as day,
 count(distinct provider_key) filter(where paid_at>=${f.from}::date and paid_at<${f.to}::date+1)::int as payments
 from analytics_payment_facts where portal_id=15 and user_id is not null and status='succeeded' and kind<>'refund'
 and (amount_minor is null or amount_minor>0) group by user_id,lower(service_type)),
 first_system_payment as (select user_id,min(day) as day from payment_stats group by user_id),
 window_system_payers as (select user_id,sum(payments)::int as payments from payment_stats group by user_id),
 service_accounts as materialized(select service,account_id,
 count(*) filter(where created_at>=${f.from}::date and created_at<${f.to}::date+1)::int as new_records
 from selected group by service,account_id),
 groups as (select s.service,count(*)::int as total_accounts,
 coalesce(sum(s.new_records),0)::int as new_records,
 count(*) filter(where ps.day between ${f.from}::date and ${f.to}::date)::int as new_service_subscribers,
 count(*) filter(where ps.payments>=2)::int as repeat_payers,
 (select count(distinct account_id)::int from active_subscriptions a where a.service=s.service and (${f.userId??null}::bigint is null or a.account_id=${f.userId??null})) as active_accounts,
 (select string_agg(r.events||' (Event ID '||r.id||')',', ' order by r.id) from cms_rules r where r.company_id=15 and r.is_event=true and lower(r.subscription_service_type)=s.service) as quizzes,
 (select string_agg(distinct r.subscription_price::text||' '||coalesce(r.subscription_currency,'BDT')||' / '||coalesce(r.subscription_frequency,'WEEKLY'),', ') from cms_rules r where r.company_id=15 and r.is_event=true and lower(r.subscription_service_type)=s.service) as current_offers
 from service_accounts s left join payment_stats ps on ps.user_id=s.account_id and ps.service=s.service group by s.service)
 select (select count(distinct account_id)::int from service_accounts) as accounts,
 (${provisionalSubscriberCount(f)}) as provisional,
 (select count(distinct account_id)::int from active_subscriptions where ${serviceFilter}) as active,
 (select count(distinct s.account_id)::int from service_accounts s join first_system_payment fp on fp.user_id=s.account_id where fp.day between ${f.from}::date and ${f.to}::date) as new_paid,
 (select count(distinct s.account_id)::int from service_accounts s join window_system_payers wp on wp.user_id=s.account_id where wp.payments>=2) as repeat,
 (select coalesce(sum(new_records),0)::int from service_accounts) as new_records,
 coalesce((select jsonb_agg(to_jsonb(groups) order by service) from groups),'[]'::jsonb) as groups`)[0]
 const items=result.groups
 return {...empty('current provider entitlements and historical payment facts'),items,total:items.length,
 columns:columns('service','quizzes','current_offers','active_accounts','total_accounts','new_records','new_service_subscribers','repeat_payers'),
 metrics:[metric('active_subscribers','Current subscribed accounts',result.active,'count','Distinct users with a current eligible provider subscription, including provisional users; not multiplied by the number of services.'),metric('total_subscriber_accounts','Accounts with subscription history',result.accounts),metric('new_subscribers','New paid subscribers in range',result.new_paid,'count','Earliest observed successful payment across all Quizard services; renewals are not new subscribers.'),metric('repeat_payers','Repeat payers in range',result.repeat,'count','Users with at least two distinct observed successful payments in the date range.'),metric('new_records','Subscription records created in range',result.new_records),metric('provisional_users','Provisional subscribers in range',result.provisional,'count','Distinct users whose latest active registered agreement was created in range, with no recorded positive successful payment for that agreement by range end.')],
 warnings:['Active and total subscriber account cards are current/lifetime stocks. New subscribers, repeat payers, and new records use the selected Bangladesh date range.','First-payment counts depend on imported payment coverage. Service-level subscriber counts overlap and must not be summed into a system-wide user total.']}

}
export async function contentReport(topic:string,f:ReportFilters,database:any=sql):Promise<ReportData>{
 if(topic==='schedule'){
  const query=sql`select id::text,title,category_slug,status,to_char(coalesce(scheduled_at,published_at,created_at),'YYYY-MM-DD"T"HH24:MI:SS') as date,to_char(scheduled_at,'YYYY-MM-DD"T"HH24:MI:SS') as scheduled_at,to_char(published_at,'YYYY-MM-DD"T"HH24:MI:SS') as published_at from quizard_content_items where coalesce(scheduled_at,published_at,created_at)>=${f.from}::date and coalesce(scheduled_at,published_at,created_at)<${f.to}::date+1 and (${f.status}::text is null or status=${f.status}) and (${f.q}='' or title ilike ${'%'+f.q+'%'})`
  const pg=await pageRows(query,f,database);return {...empty('content publication calendar'),...pg,columns:columns('title','status','date','scheduled_at','published_at'),metrics:[metric('items','Publication records in range',pg.total)]}
 }
 const scope=sql`r.report_date between ${f.from}::date and ${f.to}::date and (${f.q}='' or i.title ilike ${'%'+f.q+'%'})`
 const query=sql`select i.id::text,i.title,i.category_slug,count(*)::bigint as reads,count(distinct r.reader_hash)::bigint as unique_readers,max(r.report_date)::text as date from quizard_content_reads r join quizard_content_items i on i.id=r.content_item_id where ${scope} group by i.id,i.title,i.category_slug`
 const pg=await pageRows(query,f,database,f.sort==='clicks'?sql.unsafe(`reads ${f.order},id desc`):sql`date desc,id desc`)
 const summary=(await database`select count(*)::bigint as reads,count(distinct i.id)::int as items,count(distinct r.reader_hash)::bigint as unique_readers from quizard_content_reads r join quizard_content_items i on i.id=r.content_item_id where ${scope}`)[0]
 const series=await database`select r.report_date::text as date,count(*)::bigint as value,count(distinct r.reader_hash)::bigint as secondary from quizard_content_reads r join quizard_content_items i on i.id=r.content_item_id where ${scope} group by r.report_date order by r.report_date`
 return {...empty('deduplicated persisted article reads'),...pg,metrics:[metric('reads','Recorded article reads',summary.reads),metric('items','Articles with activity',summary.items),metric('unique_readers','Unique readers across the range',summary.unique_readers)],series,columns:columns('title','category_slug','reads','unique_readers','date'),warnings:['Reads count published article page loads, deduplicated once per browser and article per Bangladesh calendar day. Unique readers is deduplicated across the selected date range.']}
}

export function campaignRowsQuery(f: ReportFilters) {
  const cleanQ = f.q ? f.q.trim() : ''
  const subseqPattern = cleanQ
    ? '.*' + cleanQ.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&').split('').join('.*') + '.*'
    : ''

  return sql`
  with daily_visits as (
    select 
      to_char(created_at, 'YYYY-MM-DD') as date,
      campaign_id,
      count(*)::int as visits,
      count(distinct session_id)::int as visitor_sessions,
      count(distinct coalesce(user_id::text, id::text)) filter (where is_registration = true)::int as registrations
    from campaign_visits
    where created_at >= ${f.from}::date and created_at < ${f.to}::date + 1
      and (${f.eventId}::bigint is null or event_id = ${f.eventId})
    group by 1, 2

    union all

    select 
      to_char(ra.date, 'YYYY-MM-DD') as date,
      cc.id as campaign_id,
      count(*)::int as visits,
      count(*)::int as visitor_sessions,
      count(distinct ra.msisdn) filter (where ra.msisdn is not null)::int as registrations
    from report_activitylog ra
    join campaign_campaign cc on cc.id = nullif(regexp_replace(ra.cid, '[^0-9]', '', 'g'), '')::bigint
    where ra.date >= ${f.from}::date and ra.date <= ${f.to}::date
      and ra.date < '2026-10-11'::date
      and ra.page_name = 'landing'
      and (${f.vendorId}::bigint is null or cc.vendor_id = ${f.vendorId})
    group by 1, 2
  ),
  cohort_base as (
    select 
      s.id,
      s.user_id,
      s.campaign_id,
      to_char(s.created_at, 'YYYY-MM-DD') as date,
      s.status,
      s."isPassback",
      s.amount,
      s."subscriptionRequestId",
      s."SubscriptionID",
      s."paymentStatus"
    from subscription_subscriptions s
    where s.company_id=15 and s.campaign_id is not null
      and s.created_at >= ${f.from}::date and s.created_at < ${f.to}::date + 1
      and not exists (
        select 1 from subscription_subscriptions s_prev
        where s_prev.company_id=15 and s_prev.user_id is not null and s.user_id is not null
          and s_prev.user_id = s.user_id 
          and (s_prev.created_at < s.created_at or (s_prev.created_at = s.created_at and s_prev.id < s.id))
      )
      and (
        s.created_at < '2026-10-11'::date
        or s.user_id is null
        or exists (
          select 1 from campaign_visits v
          where v.user_id = s.user_id and v.campaign_id = s.campaign_id and v.is_registration = true
            and to_char(v.created_at, 'YYYY-MM-DD') = to_char(s.created_at, 'YYYY-MM-DD')
            and (${f.eventId}::bigint is null or v.event_id = ${f.eventId})
        )
      )
  ),
  canonical_receipts as materialized (
    select * from ${paymentSource(f.from,f.to,sql,true)} p
    where p.portal_id=15 and p.currency='BDT' and p.verified and p.status='succeeded'
      and p.kind in ('subscription','renewal') and p.amount_minor>0
      and (${f.eventId}::bigint is null or p.event_id=${f.eventId})
  ),
  cohort_checkouts as (
    select b.*,exists(select 1 from canonical_receipts p where p.subscription_id=b.id
      and p.paid_at::date=b.date::date) as is_paid,
      coalesce((select sum(p.amount_minor) from canonical_receipts p where p.subscription_id=b.id
        and p.paid_at::date=b.date::date),0)::bigint as amount_minor
    from cohort_base b
  ),
  daily_checkouts as (
    select date,campaign_id,
      count(*)::int as checkouts,0::int as churn,
      count(*) filter(where "isPassback"=true)::int as postbacks,
      count(*) filter(where is_paid)::int as confirmed_payments,
      coalesce(sum(amount_minor) filter(where is_paid),0)::text as collections_minor
    from (select distinct on(date,campaign_id,coalesce(user_id::text,'agreement:'||id)) * from cohort_checkouts
      order by date,campaign_id,coalesce(user_id::text,'agreement:'||id),is_paid desc,id desc) c
    group by 1,2
  ),
  daily_renewals as (
    select p.paid_at::date::text as date,p.campaign_id,
      count(distinct p.subscription_id)::int as previous_paid_subscriptions,
      sum(p.amount_minor)::text as previous_revenue_minor
    from canonical_receipts p join subscription_subscriptions s on s.id=p.subscription_id and s.company_id=15
    where p.campaign_id is not null and not exists(select 1 from cohort_base b
      where b.id=p.subscription_id and b.date::date=p.paid_at::date)
    group by 1,2
  ),
  cancellation_records as (
    select s.id,s."SubscriptionID",s.campaign_id,coalesce(s."cancelledTime",w.cancelled_at) as cancelled_at,
      coalesce(s."createdAt",s.created_at) as started_at
    from subscription_subscriptions s
    left join lateral(select min(w."ReceivedAt") as cancelled_at from subscription_webhook_events w
      where s."cancelledTime" is null and (w."SubscriptionRequestId"=s."subscriptionRequestId" or w."SubscriptionId"=s."SubscriptionID")
        and (upper(w."SubscriptionStatus") in ('CANCELLED','CANCELED') or upper(w."PaymentStatus") in ('CANCELLED','CANCELED'))) w on true
    where s.company_id=15 and upper(s.status) in ('CANCELLED','CANCELED') and s.campaign_id is not null
      and (${f.eventId}::bigint is null or lower(trim(s."serviceType")) in (select lower(trim(subscription_service_type)) from cms_rules where id=${f.eventId} and company_id=15))
  ),
  daily_cancellations as (
    select cancelled_at::date::text as date,campaign_id,
      count(distinct coalesce("SubscriptionID"::text,'agreement:'||id))::int as cancellations
    from cancellation_records where cancelled_at>=${f.from}::date and cancelled_at<${f.to}::date+1 and cancelled_at::date>=started_at::date
    group by 1,2
  ),
  active_keys as (
    select date, campaign_id from daily_visits
    union
    select date, campaign_id from daily_checkouts
    union
    select date, campaign_id from daily_renewals
    union select date,campaign_id from daily_cancellations
  )
  select 
    k.date,
    k.campaign_id::text as id,
    k.campaign_id::text as campaign_id,
    coalesce(c.name, 'Campaign #' || k.campaign_id,'Organic / unattributed') as name,
    coalesce(c.name, 'Campaign #' || k.campaign_id,'Organic / unattributed') as campaign_name,
    coalesce(v.name, 'Unassigned') as vendor,
    coalesce(v.name, 'Unassigned') as vendor_name,
    c.vendor_id::text as vendor_id,
    c.service,
    coalesce(vt.visits, 0)::int as visits,
    coalesce(vt.visits, 0)::int as landing_page_visitors,
    coalesce(vt.visitor_sessions, 0)::int as visitor_sessions,
    coalesce(vt.visitor_sessions, 0)::int as click_on_reg,
    coalesce(vt.registrations, 0)::int as registrations,
    coalesce(ck.checkouts, 0)::int as checkouts,
    coalesce(ck.checkouts, 0)::int as subscriptions,
    coalesce(ck.confirmed_payments, 0)::int as confirmed_payments,
    coalesce(ck.confirmed_payments, 0)::int as paid_subscriptions,
    coalesce(ck.confirmed_payments, 0)::int as new_paid_subscriptions,
    coalesce(rn.previous_paid_subscriptions, 0)::int as previous_paid_subscriptions,
    (coalesce(ck.confirmed_payments, 0) + coalesce(rn.previous_paid_subscriptions, 0))::int as total_paid_subscriptions,
    coalesce(dc.cancellations, 0)::int as churn,
    case 
      when coalesce(ck.checkouts, 0) > 0 
      then least(100.0, round((coalesce(ck.confirmed_payments, 0)::numeric / ck.checkouts::numeric) * 100, 1))
      else 0 
    end as success_rate,
    coalesce(ck.postbacks, 0)::int as postbacks,
    coalesce(c.lookback_days, 0)::int as lookback_days,
    (coalesce(ck.collections_minor::bigint, 0) / 100)::numeric(12, 2) as revenue_bdt,
    ((coalesce(ck.collections_minor::bigint, 0) + coalesce(rn.previous_revenue_minor::bigint, 0)) / 100)::numeric(12, 2) as total_revenue_bdt,
    (coalesce(ck.collections_minor::bigint, 0) + coalesce(rn.previous_revenue_minor::bigint, 0))::text as collections_minor
  from active_keys k
  left join campaign_campaign c on c.id = k.campaign_id
  left join campaign_adnetwork v on v.id = c.vendor_id
  left join daily_visits vt on vt.date = k.date and vt.campaign_id = k.campaign_id
  left join daily_cancellations dc on dc.date=k.date and dc.campaign_id=k.campaign_id
  left join daily_checkouts ck on ck.date = k.date and ck.campaign_id = k.campaign_id
  left join daily_renewals rn on rn.date = k.date and rn.campaign_id = k.campaign_id
  where (${f.campaignId}::bigint is null or k.campaign_id = ${f.campaignId})
    and (${f.vendorId}::bigint is null or c.vendor_id = ${f.vendorId})
    ${cleanQ ? sql`and (k.campaign_id::text = ${cleanQ} or c.name ~* ${subseqPattern} or v.name ~* ${subseqPattern})` : sql``}
  `
}

export async function campaignReport(topic:string,f:ReportFilters,database:any=sql):Promise<ReportData>{
  const query = campaignRowsQuery(f)
  const sortMap: Record<string, string> = {
    date: 'date',
    name: 'campaign_name',
    visits: 'landing_page_visitors',
    registrations: 'registrations',
    subscriptions: 'subscriptions',
    paid_subscriptions: 'paid_subscriptions',
    previous_paid_subscriptions: 'previous_paid_subscriptions',
    total_paid_subscriptions: 'total_paid_subscriptions',
    success_rate: 'success_rate',
    revenue: 'revenue_bdt',
  }
  const sortCol = sortMap[f.sort] || 'date'
  const orderClause = sql.unsafe(`${sortCol} ${f.order}, landing_page_visitors desc, campaign_id desc`)

  const [stats] = await database`
    with scoped as materialized (${query}), totals as (
    select 
      coalesce(sum(landing_page_visitors), 0)::int as total_visits,
      coalesce(sum(click_on_reg), 0)::int as total_clicks,
      coalesce(sum(registrations), 0)::int as total_registrations,
      coalesce(sum(subscriptions), 0)::int as total_subscriptions,
      coalesce(sum(paid_subscriptions), 0)::int as total_new_paid,
      coalesce(sum(previous_paid_subscriptions), 0)::int as total_previous_paid,
      coalesce(sum(total_paid_subscriptions), 0)::int as total_paid,
      coalesce(sum(churn), 0)::int as total_churn,
      coalesce(sum(collections_minor::bigint), 0)::text as total_minor,
      coalesce(sum(revenue_bdt), 0)::numeric(12, 2) as total_revenue,
      coalesce(sum(total_revenue_bdt), 0)::numeric(12, 2) as total_combined_revenue
    from scoped
    ), page as (select * from scoped order by ${orderClause} limit ${f.pageSize} offset ${(f.page-1)*f.pageSize}),
    timeline as (
      select date,coalesce(sum(landing_page_visitors),0)::int as value,
        coalesce(sum(paid_subscriptions),0)::int as secondary,coalesce(sum(total_paid_subscriptions),0)::int as total_paid
      from scoped group by date
    )
    select totals.*,(select count(*)::int from scoped) as total,
      coalesce((select jsonb_agg(to_jsonb(page) order by ${orderClause}) from page),'[]'::jsonb) as items,
      coalesce((select jsonb_agg(to_jsonb(timeline) order by date) from timeline),'[]'::jsonb) as series
    from totals
  `
  const pg={items:stats.items,total:Number(stats.total)}

  const unmapped = (await database`select count(*)::int as missing from analytics_payment_facts where portal_id=15 and status='succeeded' and campaign_id is null and paid_at>=${f.from}::date and paid_at<${f.to}::date+1 and (${f.eventId}::bigint is null or event_id=${f.eventId})`)[0]

  const totalSubs = Number(stats?.total_subscriptions || 0)
  const totalPaid = Number(stats?.total_new_paid || 0)
  const overallSuccessRate = totalSubs > 0 ? Number(((totalPaid / totalSubs) * 100).toFixed(1)) : 0

  const series=stats.series

  return {
    ...empty('campaign visits, checkouts and canonical payment facts'),
    ...pg,
    metrics: [
      metric('visits', 'Landing Page Visitors', stats?.total_visits || 0),
      metric('visitor_sessions', 'Clicks on Reg', stats?.total_clicks || 0),
      metric('registrations', 'Attributed Registrations', stats?.total_registrations || 0),
      metric('checkout', 'Subscriptions Initiated', stats?.total_subscriptions || 0),
      metric('payments', 'New Paid Subscriptions', stats?.total_new_paid || 0),
      metric('previous_payments', 'Previous Paid Subscriptions', stats?.total_previous_paid || 0),
      metric('total_payments', 'Total Paid Subscriptions', stats?.total_paid || 0),
      metric('churn', 'Churn / Cancellations', stats?.total_churn || 0),
      metric('success_rate', 'Success Rate', overallSuccessRate, 'percent'),
      metric('revenue', 'Verified Collections (BDT)', stats?.total_minor || '0', 'money'),
      metric('unmapped', 'Payments without Campaign Attribution', unmapped?.missing || 0),
    ],
    series,
    columns: columns(
      'date',
      'campaign_id',
      'campaign_name',
      'vendor_name',
      'landing_page_visitors',
      'click_on_reg',
      'registrations',
      'subscriptions',
      'paid_subscriptions',
      'previous_paid_subscriptions',
      'total_paid_subscriptions',
      'churn',
      'success_rate',
      'postbacks',
      'lookback_days',
      'revenue_bdt',
      'total_revenue_bdt'
    ),
    warnings: [
      'Campaign payments use deduplicated verified positive provider receipts matched to exact subscription IDs within the selected Bangladesh dates. New cohort collections belong to same-day eligible checkouts; prior cohort collections belong to earlier agreements.',
      'Unsubscribe counts use the cancellation date, not a cohort record’s present status. Paid counts are agreements/users in cohorts, not charge transactions. Click on Registration is the existing unique visit-session measure; separate registration button clicks are not persisted.',
    ],
  }
}
