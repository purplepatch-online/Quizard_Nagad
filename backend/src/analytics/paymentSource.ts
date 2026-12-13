import sql from '../db'

/** Read-only provider evidence. Never derive cash from a CMS price or a snapshot. */
export function paymentSource(from: string, to: string, database: any = sql, successfulOnly = false) {
  return database`(
    with webhook_payloads as materialized (
      select w.*,case when jsonb_typeof(p.j)='string' and pg_input_is_valid(p.j#>>'{}','jsonb')
        then (p.j#>>'{}')::jsonb else p.j end as parsed_payload
      from subscription_webhook_events w
      cross join lateral (select case when pg_input_is_valid(w."PayloadJson"::text,'jsonb')
        then w."PayloadJson"::text::jsonb else '{}'::jsonb end as j) p
      where w."ReceivedAt">=${from}::date-1
        ${successfulOnly ? database`and (nullif(w."PaymentStatus",'') is null or upper(w."PaymentStatus") in ('SUCCEEDED_PAYMENT','SUCCEEDED','SUCCESS','COMPLETED','PAID'))` : database``}
        and (nullif(w."PaymentStatus",'') is null or upper(w."PaymentStatus") in
          ('SUCCEEDED_PAYMENT','FAILED_PAYMENT','SUCCEEDED','SUCCESS','COMPLETED','PAID','FAILED'))
    ), evidence as materialized (
      select -w.id*2 as id, 'webhook_webhook'::text as source, w.id::text as source_record,
        nullif(w."paymentId"::text,'') as payment_id, nullif(trim(w."trxId"),'') as trx,
        w."subscriptionRequestId" as request_id, w."subscriptionId"::text as provider_subscription_id,
        upper(w."paymentStatus") as payment_status, w.amount::numeric*100 as amount_minor,
        w."firstPayment"::text as first_payment, w."timeStamp" as paid_at, w."dueDate"::text as due_date,
        '{}'::jsonb as payload
      from webhook_webhook w
      where w."timeStamp">=${from}::date and w."timeStamp"<${to}::date+1
        ${successfulOnly ? database`and upper(w."paymentStatus") in ('SUCCEEDED_PAYMENT','SUCCEEDED','SUCCESS','COMPLETED','PAID')` : database``}
        and upper(coalesce(w."paymentStatus",'')) in ('SUCCEEDED_PAYMENT','FAILED_PAYMENT','SUCCEEDED','SUCCESS','COMPLETED','PAID','FAILED')
      union all
      select -w.id*2-1, 'subscription_webhook_events', w.id::text,
        coalesce(nullif(w."PaymentId"::text,''),nullif(p.j->>'paymentId','')),
        coalesce(nullif(w."TransactionId",''),nullif(p.j->>'trxId',''),nullif(p.j->>'transactionId','')),
        coalesce(w."SubscriptionRequestId",p.j->>'subscriptionRequestId'),
        coalesce(w."SubscriptionId"::text,p.j->>'subscriptionId'),
        upper(coalesce(nullif(w."PaymentStatus",''),p.j->>'paymentStatus')),
        case when coalesce(p.j->>'paidAmount',p.j->>'amount') ~ '^[0-9]+([.][0-9]{1,2})?$'
          then coalesce(p.j->>'paidAmount',p.j->>'amount')::numeric*100 end,
        p.j->>'firstPayment',
        case when t.raw ~ '(Z|[+-][0-9]{2}:?[0-9]{2})$' and pg_input_is_valid(t.raw,'timestamptz') then t.raw::timestamptz at time zone 'Asia/Dhaka'
             when pg_input_is_valid(t.raw,'timestamp') then t.raw::timestamp else w."ReceivedAt" end,
        coalesce(w."DueDate"::text,p.j->>'dueDate'), p.j
      from webhook_payloads w
      cross join lateral (select w.parsed_payload as j) p
      cross join lateral (select coalesce(p.j->>'paymentExecuteTime',p.j->>'paymentTime',p.j->>'timeStamp') as raw) t
      where w."ReceivedAt">=${from}::date-1
        ${successfulOnly ? database`and upper(coalesce(nullif(w."PaymentStatus",''),p.j->>'paymentStatus','')) in ('SUCCEEDED_PAYMENT','SUCCEEDED','SUCCESS','COMPLETED','PAID')` : database``}
        and upper(coalesce(nullif(w."PaymentStatus",''),p.j->>'paymentStatus','')) in ('SUCCEEDED_PAYMENT','FAILED_PAYMENT','SUCCEEDED','SUCCESS','COMPLETED','PAID','FAILED')
        and p.j->>'refundTrxID' is null and p.j->>'refundTransactionId' is null
    ), eligible as materialized (
      select * from evidence where paid_at>=${from}::date and paid_at<${to}::date+1
        and (payment_id is not null or trx is not null)
    ), mapped as (
      select e.*,s.id as subscription_id,s.user_id,s."serviceType" as service_type,s.campaign_id,
        s.created_at,s."createdAt" as legacy_created_at,s.campaign_attribution
      from eligible e
      join lateral (
        select s.id,s.user_id,s."serviceType",s.campaign_id,s.created_at,s."createdAt",s.campaign_attribution
        from subscription_subscriptions s where s.company_id=15 and (
          (e.request_id is not null and s."subscriptionRequestId"=e.request_id)
          or s."SubscriptionID"=case when e.provider_subscription_id ~ '^[0-9]{1,18}$' then e.provider_subscription_id::bigint end)
        order by (s."subscriptionRequestId"=e.request_id) desc nulls last,s.id desc limit 1
      ) s on true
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
      where portal_id=15 and paid_at>=${from}::date and paid_at<${to}::date+1
        ${successfulOnly ? database`and status='succeeded'` : database``}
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
  )`
}
