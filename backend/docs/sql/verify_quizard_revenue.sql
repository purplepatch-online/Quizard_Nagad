-- Run with psql -X -v ON_ERROR_STOP=1 -f this-file.sql.
-- This is a READ ONLY verification; no snapshots or payment rows are changed.
\set from_date '2026-10-08'
\set to_date '2026-10-13'
BEGIN READ ONLY;
SET LOCAL statement_timeout = '20s';
WITH canonical AS (select * from (
    with evidence as materialized (
      select -w.id*2 as id, 'webhook_webhook'::text as source, w.id::text as source_record,
        nullif(w."paymentId"::text,'') as payment_id, nullif(trim(w."trxId"),'') as trx,
        w."subscriptionRequestId" as request_id, w."subscriptionId"::text as provider_subscription_id,
        upper(w."paymentStatus") as payment_status, w.amount::numeric*100 as amount_minor,
        w."firstPayment"::text as first_payment, w."timeStamp" as paid_at, w."dueDate"::text as due_date,
        '{}'::jsonb as payload
      from webhook_webhook w
      where w."timeStamp">=:'from_date'::date and w."timeStamp"<:'to_date'::date+1

        and upper(coalesce(w."paymentStatus",'')) in ('SUCCEEDED_PAYMENT','FAILED_PAYMENT','SUCCEEDED','SUCCESS','COMPLETED','PAID','FAILED')
      union all
      select -w.id*2-1, 'subscription_webhook_events', w.id::text,
        coalesce(nullif(to_jsonb(w)->>'PaymentId',''),nullif(p.j->>'paymentId','')),
        coalesce(nullif(to_jsonb(w)->>'TransactionId',''),nullif(p.j->>'trxId',''),nullif(p.j->>'transactionId','')),
        coalesce(w."SubscriptionRequestId",p.j->>'subscriptionRequestId'),
        coalesce(w."SubscriptionId"::text,p.j->>'subscriptionId'),
        upper(coalesce(nullif(w."PaymentStatus",''),p.j->>'paymentStatus')),
        case when coalesce(p.j->>'paidAmount',p.j->>'amount') ~ '^[0-9]+([.][0-9]{1,2})?$'
          then coalesce(p.j->>'paidAmount',p.j->>'amount')::numeric*100 end,
        p.j->>'firstPayment',
        case when t.raw ~ '(Z|[+-][0-9]{2}:?[0-9]{2})$' and pg_input_is_valid(t.raw,'timestamptz') then t.raw::timestamptz at time zone 'Asia/Dhaka'
             when pg_input_is_valid(t.raw,'timestamp') then t.raw::timestamp else w."ReceivedAt" end,
        coalesce(w."DueDate"::text,p.j->>'dueDate'), p.j
      from subscription_webhook_events w
      cross join lateral (select case when pg_input_is_valid(w."PayloadJson"::text,'jsonb') then w."PayloadJson"::text::jsonb else '{}'::jsonb end as j) p
      cross join lateral (select coalesce(p.j->>'paymentExecuteTime',p.j->>'paymentTime',p.j->>'timeStamp') as raw) t
      where w."ReceivedAt">=:'from_date'::date-1

        and upper(coalesce(nullif(w."PaymentStatus",''),p.j->>'paymentStatus','')) in ('SUCCEEDED_PAYMENT','FAILED_PAYMENT','SUCCEEDED','SUCCESS','COMPLETED','PAID','FAILED')
        and p.j->>'refundTrxID' is null and p.j->>'refundTransactionId' is null
    ), eligible as materialized (
      select * from evidence where paid_at>=:'from_date'::date and paid_at<:'to_date'::date+1
        and (payment_id is not null or trx is not null)
    ), subscription_keys as (
      select distinct coalesce(request_id,'') as request_id,coalesce(provider_subscription_id,'') as provider_subscription_id from eligible
    ), matched_subscriptions as materialized (
      select k.request_id,k.provider_subscription_id,s.* from subscription_keys k
      join lateral (
        select s.id,s.user_id,s."serviceType",s.campaign_id,s.created_at,s."createdAt",s.campaign_attribution
        from subscription_subscriptions s where s.company_id=15 and (
          (k.request_id<>'' and s."subscriptionRequestId"=k.request_id)
          or s."SubscriptionID"=case when k.provider_subscription_id ~ '^[0-9]{1,18}$' then k.provider_subscription_id::bigint end)
        order by (s."subscriptionRequestId"=k.request_id) desc nulls last,s.id desc limit 1
      ) s on true
    ), mapped as (
      select e.*,s.id as subscription_id,s.user_id,s."serviceType" as service_type,s.campaign_id,
        s.created_at,s."createdAt" as legacy_created_at,s.campaign_attribution
      from eligible e join matched_subscriptions s
        on s.request_id=coalesce(e.request_id,'') and s.provider_subscription_id=coalesce(e.provider_subscription_id,'')
    ), raw_facts as (
      select id,'bkash'::text as provider,coalesce('bkash:trx:'||trx,'bkash:payment:'||payment_id) as provider_key,
        payment_id as provider_payment_id,trx as provider_transaction_id,user_id,15 as portal_id,
        case when campaign_attribution->>'event_id' ~ '^[0-9]{1,18}$' then (campaign_attribution->>'event_id')::bigint end as event_id,
        subscription_id,service_type,campaign_id,null::bigint as vendor_id,
        case when lower(first_payment) in ('true','1') then 'subscription'
             when lower(first_payment) in ('false','0') then 'renewal'
             when lower(coalesce(payload->>'paymentType',payload->>'transactionType','')) like '%renew%' then 'renewal'
             when lower(coalesce(payload->>'paymentType',payload->>'transactionType','')) ~ '(subscription|first)' then 'subscription'
             when due_date::date=coalesce(legacy_created_at,created_at)::date then 'subscription'
             when due_date::date>coalesce(legacy_created_at,created_at)::date then 'renewal'
             else 'unknown' end as kind,
        case when payment_status in ('SUCCEEDED_PAYMENT','SUCCEEDED','SUCCESS','COMPLETED','PAID') then 'succeeded' else 'failed' end as status,
        amount_minor::numeric(20,0) as amount_minor,'BDT'::text as currency,paid_at,source,source_record,
        (payment_status in ('SUCCEEDED_PAYMENT','SUCCEEDED','SUCCESS','COMPLETED','PAID') and amount_minor is not null) as verified,
        'provider_payload'::text as amount_source,null::text as original_payment_key,
        case when amount_minor is null then 'unknown_amount' else 'complete' end as quality,2 as evidence_priority
      from mapped
    ), all_facts as (
      select * from raw_facts
      union all
      select id,provider,provider_key,provider_payment_id,provider_transaction_id,user_id,portal_id,event_id,
        subscription_id,service_type,campaign_id,vendor_id,kind,status,amount_minor,currency::text,paid_at,source,source_record,
        verified,amount_source,original_payment_key,quality,1
      from analytics_payment_facts
      where portal_id=15 and paid_at>=:'from_date'::date and paid_at<:'to_date'::date+1

    ), identified as (
      select *,case when provider<>'bkash' or kind='refund' then provider_key
        else 'bkash:'||coalesce(provider_payment_id,
          case when provider_transaction_id is not null then min(provider_payment_id) over(partition by provider,provider_transaction_id) end,
          provider_transaction_id,provider_key) end as identity_key
      from all_facts
    ), conflicts as (
      select identity_key,count(distinct amount_minor) filter(where evidence_priority=2 and status='succeeded')>1 as amount_conflict
      from identified group by identity_key
    ), chosen as (
      select distinct on(identity_key) * from identified
      order by identity_key,evidence_priority desc,(status='succeeded') desc,verified desc,paid_at desc,id desc
    )
    select id,provider,provider_key,provider_payment_id,provider_transaction_id,user_id,portal_id,
      coalesce(event_id,(select case when count(*)=1 then min(r.id) end from cms_rules r
        where r.company_id=15 and r.is_event=true and lower(r.status)='active'
          and lower(trim(coalesce(nullif(r.subscription_service_type,''),'Event-'||r.id)))=lower(trim(chosen.service_type))
          and (r.sdate is null or r.sdate<=chosen.paid_at::date)
          and (r.edate is null or r.edate>=chosen.paid_at::date))) as event_id,
      subscription_id,service_type,campaign_id,vendor_id,kind,status,amount_minor,currency,paid_at,source,source_record,
      (verified and not coalesce(c.amount_conflict,false)) as verified,
      amount_source,original_payment_key,
      case when c.amount_conflict then 'amount_conflict' else quality end as quality
    from chosen left join conflicts c on c.identity_key=chosen.identity_key
  ) p)
SELECT CASE WHEN grouping(service_type)=1 THEN 'TOTAL' ELSE service_type END as billing_service,
  count(*) as successful_payments,
  count(*) FILTER(WHERE kind='subscription') as initial_payments,
  count(*) FILTER(WHERE kind='renewal') as renewal_payments,
  count(*) FILTER(WHERE amount_minor=4000) as payments_40_bdt,
  count(*) FILTER(WHERE amount_minor=3000) as payments_30_bdt,
  sum(amount_minor)::numeric/100 as revenue_bdt
FROM canonical
WHERE verified AND status='succeeded' AND kind IN ('subscription','renewal') AND currency='BDT'
GROUP BY GROUPING SETS ((service_type),())
ORDER BY grouping(service_type),service_type;
COMMIT;
