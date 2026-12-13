/** Earlier positive successful receipts for the same agreement, regardless of provider firstPayment flags. */
export function priorAgreementPayment(db: any) {
  return db`(
    exists(select 1 from webhook_webhook w
      where ((f.agreement_request is not null and w."subscriptionRequestId"=f.agreement_request)
        or (f.agreement_id is not null and w."subscriptionId"=f.agreement_id))
        and upper(w."paymentStatus") in ('SUCCEEDED_PAYMENT','SUCCEEDED','SUCCESS','COMPLETED','PAID')
        and w.amount>0 and w."timeStamp"<f.paid_at
        and (w."paymentId" is not null or nullif(w."trxId",'') is not null)
        and not (coalesce(w."paymentId"::text=f.provider_payment_id,false) or coalesce(w."trxId"=f.provider_transaction_id,false)))
    or exists(select 1 from subscription_webhook_events w
      cross join lateral(select case when pg_input_is_valid(w."PayloadJson"::text,'jsonb') then w."PayloadJson"::text::jsonb else '{}'::jsonb end as raw) p
      cross join lateral(select case when jsonb_typeof(p.raw)='string' and pg_input_is_valid(p.raw#>>'{}','jsonb') then (p.raw#>>'{}')::jsonb else p.raw end as j) payload
      cross join lateral(select coalesce(payload.j->>'paymentExecuteTime',payload.j->>'paymentTime',payload.j->>'timeStamp') as raw_time) t
      where ((f.agreement_request is not null and w."SubscriptionRequestId"=f.agreement_request)
        or (f.agreement_id is not null and w."SubscriptionId"=f.agreement_id))
        and upper(coalesce(nullif(w."PaymentStatus",''),payload.j->>'paymentStatus')) in ('SUCCEEDED_PAYMENT','SUCCEEDED','SUCCESS','COMPLETED','PAID')
        and case when coalesce(payload.j->>'paidAmount',payload.j->>'amount') ~ '^[0-9]+([.][0-9]{1,2})?$'
          then coalesce(payload.j->>'paidAmount',payload.j->>'amount')::numeric>0 else false end
        and payload.j->>'refundTrxID' is null and payload.j->>'refundTransactionId' is null
        and (coalesce(w."PaymentId"::text,payload.j->>'paymentId') is not null or coalesce(w."TransactionId",payload.j->>'trxId',payload.j->>'transactionId') is not null)
        and not (coalesce(coalesce(w."PaymentId"::text,payload.j->>'paymentId')=f.provider_payment_id,false)
          or coalesce(coalesce(w."TransactionId",payload.j->>'trxId',payload.j->>'transactionId')=f.provider_transaction_id,false))
        and case when t.raw_time ~ '(Z|[+-][0-9]{2}:?[0-9]{2})$' and pg_input_is_valid(t.raw_time,'timestamptz') then t.raw_time::timestamptz at time zone 'Asia/Dhaka'
          when pg_input_is_valid(t.raw_time,'timestamp') then t.raw_time::timestamp else w."ReceivedAt" end < f.paid_at)
    or exists(select 1 from analytics_payment_facts p where p.portal_id=15 and p.subscription_id=f.subscription_id
      and p.verified and p.status='succeeded' and p.kind in ('subscription','renewal') and p.amount_minor>0 and p.paid_at<f.paid_at
      and not (coalesce(p.provider_payment_id=f.provider_payment_id,false) or coalesce(p.provider_transaction_id=f.provider_transaction_id,false)
        or p.provider_key=f.provider_key))
  )`
}

/** Referral links and dated agreement cancellations; all dates are Bangladesh-local. */
export async function subscriptionGrowthMetrics(from: string, to: string, eventId: number | null | undefined, db: any) {
  const services = eventId ? db`and lower(trim(s."serviceType")) in (select lower(trim(coalesce(nullif(subscription_service_type,''),'Event-'||id))) from cms_rules where id=${eventId} and company_id=15)` : db``
  return db`
    with agreement_states as materialized (
      select s.id,s.user_id,upper(s.status) in ('CANCELLED','CANCELED') as is_terminal,lower(trim(coalesce(nullif(s."serviceType",''),'Unattributed'))) as service_key,
        coalesce(s."createdAt",s.created_at) as started_at,
        coalesce(s."cancelledTime",c.cancelled_at) as cancelled_at
      from subscription_subscriptions s
      left join lateral(select min(w."ReceivedAt") as cancelled_at from subscription_webhook_events w
        where s."cancelledTime" is null and upper(s.status) in ('CANCELLED','CANCELED')
          and (w."SubscriptionRequestId"=s."subscriptionRequestId" or w."SubscriptionId"=s."SubscriptionID")
          and (upper(w."SubscriptionStatus") in ('CANCELLED','CANCELED') or upper(w."PaymentStatus") in ('CANCELLED','CANCELED'))) c on true
      where s.company_id=15 and coalesce(s."createdAt",s.created_at)<${to}::date+1
        and upper(s.status) in ('ACTIVE','REGISTERED','SUCCEEDED','SUCCESS','CANCELLED','CANCELED') ${services}
    ), agreements as materialized (
      select id,user_id,is_terminal,service_key,started_at,
        case when cancelled_at>=started_at::date then cancelled_at end as cancelled_at
      from agreement_states
      where not (is_terminal and (cancelled_at is null or cancelled_at<started_at::date))
    ), days as (select d::date as day from generate_series(${from}::date,${to}::date,'1 day'::interval) d),
    churn as (
      select d.day::text as date,a.service_key,
        count(*) filter(where a.started_at<d.day+1 and (a.cancelled_at is null or a.cancelled_at>=d.day))::int as exposed_agreements,
        count(*) filter(where a.cancelled_at>=d.day and a.cancelled_at<d.day+1)::int as cancellations
      from days d join agreements a on a.started_at<d.day+1 and (a.cancelled_at is null or a.cancelled_at>=d.day)
      group by 1,2
    ), raw_links as (
      select referral_user_id,referee_id,created_at from quizapp_referdetails where portal_id=15 and referee_id<>referral_user_id
      union all select referral_user_id,referee_id,created_at from quizapp_redeemdetails where portal_id=15 and referee_id<>referral_user_id
    ), links as (
      select referral_user_id,min(created_at) as linked_at from raw_links where referee_id is not null group by 1
    ), growth as (
      select r.linked_at::date::text as date,coalesce(a.service_key,'unattributed') as service_key,
        count(distinct r.referral_user_id)::int as referral_growth
      from links r left join (select distinct user_id,service_key from agreements) a on a.user_id=r.referral_user_id
      where r.linked_at>=${from}::date and r.linked_at<${to}::date+1
        ${eventId ? db`and a.service_key is not null` : db``}
      group by 1,2
    ), period_base as (
      select service_key,count(*)::int as period_exposed_agreements,
        count(*) filter(where cancelled_at>=${from}::date and cancelled_at<${to}::date+1)::int as period_cancellations
      from agreements where cancelled_at is null or cancelled_at>=${from}::date group by 1
    )
    select coalesce(c.date,g.date) as date,coalesce(c.service_key,g.service_key) as service_key,
      coalesce(c.exposed_agreements,0) as exposed_agreements,coalesce(c.cancellations,0) as cancellations,
      coalesce(g.referral_growth,0) as referral_growth,
      coalesce(p.period_exposed_agreements,0) as period_exposed_agreements,coalesce(p.period_cancellations,0) as period_cancellations
    from churn c full join growth g on g.date=c.date and g.service_key=c.service_key
    left join period_base p on p.service_key=coalesce(c.service_key,g.service_key)
  `
}
