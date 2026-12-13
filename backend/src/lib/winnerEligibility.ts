import { weeklyWinnerScoringCtes } from './weeklyWinnerScoring'
import { createHash } from 'node:crypto'
import sql from '../db'
import { normalizeMsisdn } from './subscriptionAccess'

export const winnerWhitelistFilter = (alias: 'q' | 'h') => {
  const numbers = [...new Set((process.env.WHITELISTED_SUBSCRIBERS ?? '').split(',').map(normalizeMsisdn).filter(Boolean))]
  if (!numbers.length) return sql``
  const phone = alias === 'q' ? sql`q.msisdn` : sql`h.msisdn`
  return sql`and regexp_replace(regexp_replace(regexp_replace(${phone}, '[^0-9]', '', 'g'), '^880', ''), '^0', '') not in ${sql(numbers)}`
}

/** Django-compatible successful payment/renewal due within seven days before play. */
export const winnerSubscription = (alias: 'q' | 'h', coverage?: Record<string,string>) => {
  const coverageQuery = coverage ? sql`select ${sql.json(coverage)}::jsonb` : winnerPaymentCoverageQuery()
  const user = alias === 'q' ? sql`q.user_id` : sql`h.user_id`
  const phone = alias === 'q' ? sql`q.msisdn` : sql`h.msisdn`
  const portal = alias === 'q' ? sql`q.portal_id` : sql`h.portal_id`
  const start = alias === 'q' ? sql`q.date::date` : sql`coalesce(to_jsonb(h)->>'date',to_jsonb(h)->>'week_start_date')::date`
  const end = alias === 'q' ? sql`q.date::date` : sql`coalesce(to_jsonb(h)->>'date',to_jsonb(h)->>'week_end_date')::date`
  const linkedId = alias === 'h' ? sql`coalesce((to_jsonb(h)->>'subscription_id')::bigint, 0)` : sql`0::bigint`
  const normalized = sql`regexp_replace(regexp_replace(regexp_replace(${phone}, '[^0-9]', '', 'g'), '^880', ''), '^0', '')`
  const resolvedUser = sql`coalesce(${user}, (select id from auth_user where username in (${phone}, ${normalized}, '0'||${normalized}, '880'||${normalized}) order by id limit 1))`
  return sql`
    select s.id,s.payer from (
      select s.* from subscription_subscriptions s where s.user_id=${resolvedUser}
      union all
      select s.* from subscription_subscriptions s where ${resolvedUser} is null
        and s.user_id is null and s.payer in (${phone},${normalized},'0'||${normalized},'880'||${normalized})
    ) s
    where s.company_id=${portal}
      and lower(trim(s."serviceType"))=lower(trim(coalesce(nullif(r.subscription_service_type,''),
        case r.id when 34 then 'Daily' when 75 then 'Sports' when 149 then 'BCS' when 150 then 'Tournament' else 'Event-'||r.id::text end)))
      and ((
        ${coverageQuery}
      )->>s.id::text)::datemultirange && daterange(${start},${end}+1,'[)')
    order by (s.id=${linkedId}) desc,s.id desc limit 1
  `
}

export const winnerWhitelistCacheVersion = () => createHash('sha256').update((process.env.WHITELISTED_SUBSCRIBERS ?? '').split(',').map(normalizeMsisdn).filter(Boolean).sort().join(',')).digest('hex').slice(0,12)

const winnerPaymentCoverageQuery = () => sql`
select jsonb_object_agg(subscription_id,coverage::text) as coverage from (
          select subscription_id,range_agg(daterange(due_date,due_date+8,'[)')) as coverage
          from (
            select s.id as subscription_id,w."dueDate"::date as due_date
            from webhook_webhook w join subscription_subscriptions s on s."SubscriptionID"=w."subscriptionId" and w."subscriptionId">0
            where w."paymentStatus"='SUCCEEDED_PAYMENT' and nullif(w.payer,'') is not null and w."dueDate" is not null
            union all
            select s.id,w."dueDate"::date
            from webhook_webhook w join subscription_subscriptions s on s."subscriptionRequestId"=w."subscriptionRequestId" and nullif(w."subscriptionRequestId",'') is not null
            where w."paymentStatus"='SUCCEEDED_PAYMENT' and nullif(w.payer,'') is not null and w."dueDate" is not null
            union all
            select s.id,w."DueDate"::date
            from subscription_webhook_events w join subscription_subscriptions s on s."SubscriptionID"=w."SubscriptionId" and w."SubscriptionId">0
            where w."PaymentStatus"='SUCCEEDED_PAYMENT' and w."DueDate" is not null
            union all
            select s.id,w."DueDate"::date
            from subscription_webhook_events w join subscription_subscriptions s on s."subscriptionRequestId"=w."SubscriptionRequestId" and nullif(w."SubscriptionRequestId",'') is not null
            where w."PaymentStatus"='SUCCEEDED_PAYMENT' and w."DueDate" is not null
          ) payments group by subscription_id
        ) periods
`

let coverageSnapshot: Record<string,string> | null = null
let coverageExpires = 0
let coveragePending: Promise<Record<string,string>> | null = null
export const loadWinnerPaymentCoverage = async (database = sql): Promise<Record<string,string>> => {
  if (database === sql && coverageSnapshot && Date.now()<coverageExpires) return coverageSnapshot
  if (database === sql && coveragePending) return coveragePending
  const request = database` ${winnerPaymentCoverageQuery()} `.then(rows => {
    const coverage = rows[0]?.coverage ?? {}
    if (database === sql) { coverageSnapshot=coverage; coverageExpires=Date.now()+60000 }
    return coverage
  })
  if (database === sql) coveragePending=request
  try { return await request } finally { if (database === sql && coveragePending===request) coveragePending=null }
}

/** Recalculate Best-3 metrics from paid valid attempts before applying the threshold. */
export const winnerWeeklyMetrics = (coverage: Record<string,string>) => {
  const attempts=sql`
    select q.*,r.question_set,r.allocated_time,r.passing_score
    from quizapp_quizplaysummery q
    where q.event_id=h.event_id and q.portal_id=h.portal_id
      and q.date>=h.week_start_date and q.date<h.week_end_date+interval '1 day'
      and q.is_valid=true
      and regexp_replace(regexp_replace(q.msisdn,'^880',''),'^0','')=
          regexp_replace(regexp_replace(h.msisdn,'^880',''),'^0','')
      and exists (${winnerSubscription('q',coverage)})
  `
  return sql`with ${weeklyWinnerScoringCtes(attempts)} select * from ranked`
}

export const winnerWeeklyEligibility = (coverage: Record<string,string>) =>
  sql`and exists (${winnerWeeklyMetrics(coverage)})`
