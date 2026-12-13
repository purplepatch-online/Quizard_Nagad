import sql from '../db'

/** Normalize recorded payment numbers; never substitute an account MSISDN. */
export const normalizePaymentPhone = (value: any) => sql`case
  when regexp_replace(${value},'[^0-9]','','g') ~ '^8801[3-9][0-9]{8}$'
    then '0'||substr(regexp_replace(${value},'[^0-9]','','g'),4)
  when regexp_replace(${value},'[^0-9]','','g') ~ '^1[3-9][0-9]{8}$'
    then '0'||regexp_replace(${value},'[^0-9]','','g')
  when regexp_replace(${value},'[^0-9]','','g') ~ '^01[3-9][0-9]{8}$'
    then regexp_replace(${value},'[^0-9]','','g') end`

/** Correlated to winner h, CMS rule r and resolved account u. */
export function winnerPayerQuery(period: string) {
  const start = period === 'weekly' ? sql`h.week_start_date` : sql`h.date`
  const end = period === 'weekly' ? sql`h.week_end_date` : sql`h.date`
  const legacy = normalizePaymentPhone(sql`h.payer`)
  const subscriptionPhone = normalizePaymentPhone(sql`s.payer`)
  const providerPhone = normalizePaymentPhone(sql`provider.payer`)
  return sql`
    select coalesce(recorded.payer,${legacy}) as payer,
      case when recorded.payer is not null then recorded.source
        when ${legacy} is not null then 'winner_history' end as payer_source
    from (select 1) seed
    left join lateral (
      select coalesce(${providerPhone},${subscriptionPhone}) as payer,
        case when ${providerPhone} is not null then provider.source else 'paid_subscription' end as source
      from subscription_subscriptions s
      left join lateral (
        select evidence.payer,evidence.source,evidence.paid_at from (
          select w.payer,'bkash_webhook'::text as source,coalesce(w."timeStamp",w."dueDate"::timestamp) as paid_at,
            case when coalesce(w."dueDate",w."timeStamp"::date) between ${start}::date-7 and ${end}::date then 0 else 1 end as priority
          from webhook_webhook w
          where ((nullif(s."subscriptionRequestId",'') is not null and w."subscriptionRequestId"=s."subscriptionRequestId")
            or (s."SubscriptionID">0 and w."subscriptionId"=s."SubscriptionID"))
            and upper(w."paymentStatus") in ('SUCCEEDED_PAYMENT','SUCCEEDED','SUCCESS','COMPLETED','PAID')
            and ${normalizePaymentPhone(sql`w.payer`)} is not null
          union all
          select coalesce(nullif(payload.j->>'payer',''),s.payer),'subscription_webhook',
            coalesce(w."DueDate"::timestamp,w."ReceivedAt"),
            case when coalesce(w."DueDate",w."ReceivedAt"::date) between ${start}::date-7 and ${end}::date then 0 else 1 end
          from subscription_webhook_events w
          cross join lateral(select case when pg_input_is_valid(w."PayloadJson"::text,'jsonb')
            then w."PayloadJson"::text::jsonb else '{}'::jsonb end as j) payload
          where ((nullif(s."subscriptionRequestId",'') is not null and w."SubscriptionRequestId"=s."subscriptionRequestId")
            or (s."SubscriptionID">0 and w."SubscriptionId"=s."SubscriptionID"))
            and upper(w."PaymentStatus") in ('SUCCEEDED_PAYMENT','SUCCEEDED','SUCCESS','COMPLETED','PAID')
            and ${normalizePaymentPhone(sql`coalesce(nullif(payload.j->>'payer',''),s.payer)`)} is not null
        ) evidence order by evidence.priority,evidence.paid_at desc nulls last limit 1
      ) provider on true
      where s.company_id=15 and (
        s.user_id=coalesce(h.user_id,u.id)
        or (s.user_id is null and ${subscriptionPhone}=${normalizePaymentPhone(sql`h.msisdn`)}))
        and coalesce(${providerPhone},${subscriptionPhone}) is not null
        and (provider.source is not null or (
            upper(coalesce(s."paymentStatus",'')) in ('SUCCEEDED_PAYMENT','SUCCEEDED','SUCCESS','COMPLETED','PAID')
            or upper(coalesce(s.status,'')) in ('SUCCEEDED','SUCCESS')
            or exists(select 1 from analytics_payment_facts pf where pf.subscription_id=s.id
              and pf.portal_id=15 and (pf.user_id is null or pf.user_id=coalesce(h.user_id,u.id))
              and pf.status='succeeded' and pf.verified and pf.kind<>'refund' and pf.amount_minor>0
              and pf.paid_at<${end}::date+1)
          ))
      order by case when lower(trim(s."serviceType"))=lower(trim(coalesce(nullif(r.subscription_service_type,''),h.service_type,''))) then 0 else 1 end,
        case when s.id=(to_jsonb(h)->>'subscription_id')::bigint then 0 else 1 end,
        case when provider.source is not null then 0 else 1 end,
        provider.paid_at desc nulls last,coalesce(s."createdAt",s.created_at) desc nulls last,s.id desc
      limit 1
    ) recorded on true
  `
}
