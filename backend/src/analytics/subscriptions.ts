import sql from '../db'
import type {ReportFilters} from './filters'

// Registered agreements awaiting their first positive successful payment.
// Used inside the shared subscription CTEs below; pending checkout rows do not qualify.
export const provisionalSubscriberCount=(f:ReportFilters)=>sql`
 with candidates as materialized (
  select l.*,s."SubscriptionID"::text as provider_id,
    nullif(s."subscriptionRequestId",'') as request_id
  from active_subscriptions l join subscription_subscriptions s on s.id=l.id
  where coalesce(s."createdAt",l.created_at)>=${f.from}::date and coalesce(s."createdAt",l.created_at)<${f.to}::date+1
    and l.account_id in(select id from subscription_accounts)
    and (${f.userId??null}::bigint is null or l.account_id=${f.userId??null})
    and (${f.eventId}::bigint is null or l.service=(select lower(trim(subscription_service_type)) from cms_rules where id=${f.eventId} and company_id=15))
 ), paid_refs as materialized (
  select w."subscriptionRequestId" as request_id,w."subscriptionId"::text as provider_id
  from webhook_webhook w where upper(w."paymentStatus") in ('SUCCEEDED_PAYMENT','SUCCEEDED','SUCCESS','COMPLETED','PAID')
    and w.amount>0 and w."timeStamp">=${f.from}::date-1 and w."timeStamp"<${f.to}::date+1
  union all
  select w."SubscriptionRequestId",w."SubscriptionId"::text
  from subscription_webhook_events w
  cross join lateral(select case when pg_input_is_valid(w."PayloadJson"::text,'jsonb') then w."PayloadJson"::text::jsonb else '{}'::jsonb end as j) payload
  cross join lateral(select coalesce(j->>'paymentExecuteTime',j->>'paymentTime',j->>'timeStamp') as raw) t
  where w."ReceivedAt">=${f.from}::date-1 and upper(coalesce(nullif(w."PaymentStatus",''),j->>'paymentStatus')) in ('SUCCEEDED_PAYMENT','SUCCEEDED','SUCCESS','COMPLETED','PAID')
    and case when coalesce(j->>'paidAmount',j->>'amount') ~ '^[0-9]+([.][0-9]{1,2})?$' then coalesce(j->>'paidAmount',j->>'amount')::numeric>0 else false end
    and (case when raw ~ '(Z|[+-][0-9]{2}:?[0-9]{2})$' and pg_input_is_valid(raw,'timestamptz') then raw::timestamptz at time zone 'Asia/Dhaka'
      when pg_input_is_valid(raw,'timestamp') then raw::timestamp else w."ReceivedAt" end)<${f.to}::date+1
    and j->>'refundTrxID' is null and j->>'refundTransactionId' is null
 ), paid_agreements as (
  select c.id from candidates c join paid_refs p on p.request_id=c.request_id
  union select c.id from candidates c join paid_refs p on p.provider_id=c.provider_id
  union select c.id from candidates c join analytics_payment_facts p on p.subscription_id=c.id
    where p.portal_id=15 and p.verified and p.status='succeeded' and p.kind in ('subscription','renewal','first_payment')
      and p.amount_minor>0 and p.paid_at<${f.to}::date+1
 )
 select count(distinct c.account_id)::int from candidates c
 where c.provider_id is not null and not exists(select 1 from paid_agreements p where p.id=c.id)
`
// One shared interpretation of imported payer-only records, ignored pending
// checkouts, and latest provider state per account/service for analytics.
export const subscriptionCtes=()=>sql`
 subscription_accounts as (
  select id from auth_user where is_staff=false and is_superuser=false
 ), unlinked_payers as (
  select distinct regexp_replace(regexp_replace(payer,'[^0-9]','','g'),'^(880|0)','') as phone
  from subscription_subscriptions
  where company_id=15 and user_id is null and payer is not null
 ), unique_phones as (
  select regexp_replace(regexp_replace(u.username,'[^0-9]','','g'),'^(880|0)','') as phone, min(u.id) as user_id
  from auth_user u
  join unlinked_payers up on up.phone = regexp_replace(regexp_replace(u.username,'[^0-9]','','g'),'^(880|0)','')
  where u.is_staff=false and u.is_superuser=false
  group by 1 having count(*)=1
 ), mapped_subscriptions as materialized (
  select s.id,s.user_id,s.company_id,s.status,s.active,s.expired,s.created_at,s.amount,s."paymentStatus",s."serviceType",
   coalesce(s.user_id,p.user_id) as account_id,lower(trim(s."serviceType")) as service,
   upper(trim(coalesce(s.status,''))) as normalized_status
  from subscription_subscriptions s left join unique_phones p on s.user_id is null
   and p.phone=regexp_replace(regexp_replace(s.payer,'[^0-9]','','g'),'^(880|0)','')
  where s.company_id=15
 ), latest_subscriptions as (
  select distinct on(account_id,service) * from mapped_subscriptions
  where account_id is not null and normalized_status not in ('','PENDING','INITIALIZED')
  order by account_id,service,id desc
 ), active_subscriptions as (
  select * from latest_subscriptions where coalesce(expired,false)=false and nullif(service,'') is not null and account_id in(select id from subscription_accounts)
   and (normalized_status in ('SUCCEEDED','SUCCESS') or (normalized_status in ('REGISTERED','ACTIVE') and active=true))
 )`
