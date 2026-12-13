import sql from '../../db'
import {metric,columns,empty,type ReportData} from '../contracts'
import type {ReportFilters} from '../filters'
import {paymentSource} from '../paymentSource'
import {getDailyRevenueReport} from './dailyRevenue'
export const paymentScope=(f:ReportFilters)=>sql`portal_id=15 and paid_at>=${f.from}::date and paid_at<${f.to}::date+1 and (${f.eventId}::bigint is null or event_id=${f.eventId}) and (${f.campaignId}::bigint is null or campaign_id=${f.campaignId}) and (${f.vendorId}::bigint is null or vendor_id=${f.vendorId}) and (${f.provider}::text is null or provider=${f.provider}) and currency=${f.currency} and (${f.userId??null}::bigint is null or user_id=${f.userId??null}) and (${f.status}::text is null or status=${f.status}) and (${f.q}='' or provider_payment_id ilike ${'%'+f.q+'%'} or provider_transaction_id ilike ${'%'+f.q+'%'})`
export async function revenueReport(topic:string,f:ReportFilters,database:any=sql,includeDaily=true):Promise<ReportData>{
 const scope=paymentScope(f)
 const source=paymentSource(f.from,f.to,database,topic==='overview'&&!f.status)
 const kind=topic==='renewals'?sql`and kind='renewal'`:topic==='refunds'?sql`and kind='refund'`:topic==='reconciliation'?sql`and (quality<>'complete' or (status='succeeded' and (not verified or kind='unknown')))`:sql``
 const order=f.sort==='amount'?database.unsafe(`amount_minor::numeric ${f.order} nulls last,id desc`):database.unsafe(`paid_at ${f.order},id desc`)
 const [[result],daily]=await Promise.all([database`
  with scoped as materialized(select * from ${source} payments where ${scope} ${kind}),
  totals as (select coalesce(sum(amount_minor) filter(where verified and status='succeeded' and kind in ('subscription','renewal')),0)::text as gross,
   coalesce(sum(amount_minor) filter(where verified and status='succeeded' and kind='refund'),0)::text as refunds,
   count(*) filter(where verified and status='succeeded' and kind in ('subscription','renewal'))::int as payments,
   count(distinct user_id) filter(where verified and status='succeeded' and kind in ('subscription','renewal'))::int as users,
   coalesce(sum(amount_minor) filter(where verified and status='succeeded' and kind='subscription'),0)::text as subscriptions,
   coalesce(sum(amount_minor) filter(where verified and status='succeeded' and kind='renewal'),0)::text as renewals,
   coalesce(sum(amount_minor) filter(where verified and status='succeeded' and kind='unknown'),0)::text as unclassified,
   count(*) filter(where quality<>'complete' or (status='succeeded' and (not verified or kind='unknown')))::int as unresolved,
   coalesce(sum(amount_minor) filter(where not verified and provider='legacy' and status='succeeded'),0)::text as observed,
   count(*)::int as total from scoped),
  timeline as (select to_char(date_trunc(${f.groupBy},paid_at),'YYYY-MM-DD') as date,
   coalesce(sum(amount_minor) filter(where verified and status='succeeded' and kind in ('subscription','renewal')),0)::numeric/100 as value,
   coalesce(sum(amount_minor) filter(where verified and status='succeeded' and kind='refund'),0)::numeric/100 as secondary from scoped group by 1 order by 1),
  amounts as (select service_type,amount_minor::text,count(*)::int as payments,sum(amount_minor)::text as revenue_minor
   from scoped where verified and status='succeeded' and kind in ('subscription','renewal') group by service_type,amount_minor order by service_type,amount_minor),
  event_revenue as (select event_id,service_type,count(*)::int as payments,
   coalesce(sum(amount_minor) filter(where kind='subscription'),0)::text as subscription_minor,
   coalesce(sum(amount_minor) filter(where kind='renewal'),0)::text as renewal_minor,
   sum(amount_minor)::text as revenue_minor
   from scoped where verified and status='succeeded' and kind in ('subscription','renewal') group by event_id,service_type),
  event_rows as (select e.*,coalesce(r.events,nullif(e.service_type,''),'Unattributed') as name
   from event_revenue e left join cms_rules r on r.id=e.event_id and r.company_id=15
   order by e.revenue_minor::numeric desc,e.event_id,e.service_type),
  page as (select id::text,provider,provider_payment_id,provider_transaction_id,user_id::text,event_id::text,service_type,kind,status,amount_minor::text,currency,
   to_char(paid_at,'YYYY-MM-DD"T"HH24:MI:SS') as date,verified,source,quality,original_payment_key from scoped order by ${order} limit ${f.pageSize} offset ${(f.page-1)*f.pageSize})
  select totals.*,coalesce((select jsonb_agg(to_jsonb(timeline)) from timeline),'[]'::jsonb) as series,
   coalesce((select jsonb_agg(to_jsonb(page)) from page),'[]'::jsonb) as items,
   coalesce((select jsonb_agg(to_jsonb(amounts)) from amounts),'[]'::jsonb) as amounts,
   coalesce((select jsonb_agg(to_jsonb(event_rows)) from event_rows),'[]'::jsonb) as event_revenue from totals
 `,includeDaily?getDailyRevenueReport(f.to,f.eventId,database):Promise.resolve(null)])
 const summary=result,pg={items:result.items,total:Number(result.total)},series=result.series

 return {...empty('deduplicated provider webhooks and payment facts'),...pg,extra:{daily,paymentAmounts:result.amounts,eventRevenue:result.event_revenue},metrics:[metric('subscription_payments','Subscription payments',summary.subscriptions,'money'),metric('renewal_payments','Renewal payments',summary.renewals,'money'),metric('unclassified_payments','Payments awaiting type classification',summary.unclassified,'money'),metric('gross','Subscription + renewal revenue',summary.gross,'money'),metric('refunds','Verified refunds',summary.refunds,'money'),metric('net','Net collections',(BigInt(summary.gross)-BigInt(summary.refunds)).toString(),'money','Subscription and renewal collections less refunds recorded in the selected period.'),metric('payments','Confirmed subscription / renewal payments',summary.payments),metric('paying_users','Unique paying users',summary.users),metric('unresolved','Records needing reconciliation',summary.unresolved),metric('legacy_observations','Historical observed amounts',summary.observed,'money','Unverified provider identities; excluded from confirmed revenue.'),metric('settlement','Provider net settlement',null,'money','', 'Provider fee and bank settlement facts have not been supplied.')],series,columns:columns('date','provider','provider_payment_id','user_id','event_id','kind','status','amount_minor','verified','quality'),warnings:['Revenue sums successful, verified, deduplicated subscription and renewal payments for Quizard (portal 15) in the selected Dhaka date range.','One-time checkouts, failed payments, and payments whose type is unknown are excluded from subscription revenue; unknowns appear separately. Historical reports are shown separately until provider transaction identity is reconciled.']}
}
export async function forecastReport(f:ReportFilters,database:any=sql):Promise<ReportData>{
 const rows=await database`with rates as (select subscription_service_type as service,min(subscription_price)::numeric as price,max(subscription_price)::numeric as maximum,count(distinct subscription_frequency)::int as frequencies,min(subscription_frequency) as frequency,array_agg(id) as events from cms_rules where company_id=15 and is_event=true and lower(status)='active' group by subscription_service_type),
 latest as (select distinct on(user_id,lower("serviceType")) user_id,lower("serviceType") as service,status,active,expired from subscription_subscriptions where company_id=15 and user_id is not null and upper(coalesce(status,'')) not in ('PENDING','INITIALIZED') order by user_id,lower("serviceType"),id desc),counts as (select service,count(distinct user_id)::int as subscribers from latest where coalesce(expired,false)=false and (upper(status) in ('SUCCEEDED','SUCCESS') or (upper(status) in ('REGISTERED','ACTIVE') and active)) group by service)
 select r.service,r.price::text,r.frequency,coalesce(c.subscribers,0) as subscribers,r.events::text,case when price=maximum and frequencies=1 then round(r.price*coalesce(c.subscribers,0)*case r.frequency when 'DAILY' then 365.0/12 when 'WEEKLY' then 52.0/12 when 'MONTHLY' then 1 when 'YEARLY' then 1.0/12 else null end,2)::text else null end as estimated_monthly from rates r left join counts c on c.service=lower(r.service) where (${f.eventId}::bigint is null or ${f.eventId}=any(r.events))`
 let total=0n,unknown=0;for(const r of rows){if(r.estimated_monthly==null){unknown++;continue}const [a,b='']=String(r.estimated_monthly).split('.');total+=BigInt(a)*100n+BigInt(b.padEnd(2,'0'))}
 return {...empty('current CMS offers and latest subscription entitlements'),metrics:[metric('monthly','Estimated monthly billing at current offers',unknown?null:total.toString(),'money','Annualized estimate using 365 days / 52 weeks; excludes failure, churn and negotiated existing contracts.',unknown?'Conflicting offers exist in shared billing groups.':undefined),metric('groups','Billing groups',rows.length)],items:rows,total:rows.length,columns:columns('service','events','price','frequency','subscribers','estimated_monthly'),warnings:['This is a current-offer forecast, not revenue received. Existing provider subscription contracts are not changed by a CMS price edit.','Date filters describe the requested report context; this forecast is a current-state projection, not a historical subscriber snapshot.']}
}
