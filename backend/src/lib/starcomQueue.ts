import { buildStarcomConversion, starcomCampaign, starcomClick, starcomInstant } from './starcom'

// Each helper is database-injected, so protocol and queue tests cannot contact live data.
export async function saveStarcomAttribution(db: any, userId: number, body: any) {
  let qcid = body.starcom_qcid
  let click = body.starcom_click_id
  let clicked: unknown = body.starcom_clicked_at
  if (body.campaign_visit_id) {
    const visit = (await db`select campaign_id, source,
      to_char(created_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS') || '+06:00' as created_at from campaign_visits
      where id = ${body.campaign_visit_id}::uuid and (user_id is null or user_id = ${userId})`)[0]
    if (visit?.source?.starcom_click_id) {
      qcid = visit.campaign_id; click = visit.source.starcom_click_id; clicked = visit.created_at
    }
  }
  if (!starcomCampaign(qcid) || !starcomClick(click)) return null
  if (body.qcid && Number(body.qcid) !== Number(qcid)) return null
  const campaign = (await db`select id from campaign_campaign where id = ${Number(qcid)} and service = 15
    and published_revision_id is not null and lifecycle not in ('draft','paused','archived')`)[0]
  if (!campaign) return null
  const instant = starcomInstant(clicked)
  if (!Number.isFinite(instant) || instant > Date.now() + 60000 || Date.now() - instant > 7 * 86400000) return null
  return db.begin(async (tx: any) => {
    const first = (await tx`insert into starcom_clicks(qcid, click_id, clicked_at)
      values (${Number(qcid)}, ${click}, ${new Date(instant).toISOString()}::timestamptz at time zone 'Asia/Dhaka')
      on conflict (qcid, click_id) do update set clicked_at = least(starcom_clicks.clicked_at, excluded.clicked_at)
      returning to_char(clicked_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS') || '+06:00' as clicked_at`)[0]
    const row = (await tx`insert into starcom_attributions(user_id, qcid, click_id, clicked_at)
      values (${userId}, ${Number(qcid)}, ${click}, ${first.clicked_at}::timestamptz at time zone 'Asia/Dhaka')
      on conflict (user_id) do update set qcid=excluded.qcid, click_id=excluded.click_id,
        clicked_at=excluded.clicked_at, updated_at=(now() at time zone 'Asia/Dhaka')
      where excluded.clicked_at >= starcom_attributions.clicked_at
      returning qcid, click_id, to_char(clicked_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS') || '+06:00' as clicked_at`)[0]
    return row || null
  })
}

export async function starcomCheckoutMetadata(db: any, userId: number, body: any, attribution: any) {
  await saveStarcomAttribution(db, userId, body)
  const row = (await db`select qcid, click_id,
    to_char(clicked_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS') || '+06:00' as clicked_at from starcom_attributions
    where user_id=${userId} and clicked_at >= (now() at time zone 'Asia/Dhaka') - interval '7 days'`)[0]
  if (!row || !starcomCampaign(row.qcid)) return null
  if (body.qcid && Number(body.qcid) !== Number(row.qcid)) return null
  if (attribution?.campaign_id && Number(attribution.campaign_id) !== Number(row.qcid)) return null
  return row
}

export async function queueStarcomConversion(db: any, subscription: any, incoming?: any) {
  if (!subscription?.request_data?.starcom || !starcomCampaign(subscription.request_data.starcom.qcid)) return
  await db.begin(async (tx: any) => {
    // All checkout services share this user lock, plus a permanent UNIQUE(user_id).
    await tx`select pg_advisory_xact_lock(hashtext(${'starcom:' + subscription.user_id}))`
    const first = (await tx`select id, "PayloadJson",
      to_char("ReceivedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS') || '+06:00' as "ReceivedAt" from subscription_webhook_events
      where "SubscriptionRequestId" = ${subscription.subscriptionRequestId}
        and upper(coalesce("PaymentStatus",'')) = 'SUCCEEDED_PAYMENT' and "ProcessedAt" is not null
      order by id limit 1`)[0]
    if (!first) return
    const payment = typeof first.PayloadJson === 'string' ? JSON.parse(first.PayloadJson) : first.PayloadJson
    const trx = (p: any) => p?.trxId ?? p?.trxID ?? p?.transactionId
    if (incoming && trx(incoming) !== trx(payment)) return
    const conversion = buildStarcomConversion(subscription, { ...payment, received_at: first.ReceivedAt })
    if (!conversion) return
    const { payload, paidAt } = conversion
    if (Date.now() - paidAt >= 86400000) return
    // Include imported payer-only accounts and old provider history across ALL games.
    // An existing paid subscription disqualifies acquisition even after cancellation.
    const prior = (await tx`select s.id from subscription_subscriptions s
      where s.company_id=15 and (s.user_id=${subscription.user_id}
        or (s.user_id is null and regexp_replace(regexp_replace(coalesce(s.payer,''),'[^0-9]','','g'),'^(880|0)','') =
          regexp_replace(regexp_replace(coalesce(${subscription.payer},''),'[^0-9]','','g'),'^(880|0)','')))
      and (
        (s.id <> ${subscription.id} and s.id < ${subscription.id}
          and upper(coalesce(s."paymentStatus",'')) in ('SUCCEEDED_PAYMENT','SUCCEEDED','SUCCESS','PAID'))
        or exists(select 1 from subscription_webhook_events w
          where w."SubscriptionRequestId"=s."subscriptionRequestId" and w.id < ${first.id}
            and upper(coalesce(w."PaymentStatus",''))='SUCCEEDED_PAYMENT'
            and coalesce(w."TransactionId",'') <> ${payload.order_id})
        or exists(select 1 from webhook_webhook w where
          (w."subscriptionRequestId"=s."subscriptionRequestId" or w."subscriptionId"=s."SubscriptionID")
          and upper(coalesce(w."paymentStatus",''))='SUCCEEDED_PAYMENT'
          and coalesce(w."trxId",'') <> ${payload.order_id} and w.amount > 0
          and w."timeStamp" <= ${new Date(paidAt).toISOString()}::timestamptz at time zone 'Asia/Dhaka')
      )
      union all
      select p.subscription_id from analytics_payment_facts p
      where p.portal_id=15 and p.user_id=${subscription.user_id} and p.verified=true
        and p.status='succeeded' and p.amount_minor>0 and p.kind in ('subscription','renewal','first_payment')
        and coalesce(p.provider_transaction_id,'') <> ${payload.order_id}
        and p.paid_at <= ${new Date(paidAt).toISOString()}::timestamptz at time zone 'Asia/Dhaka'
      limit 1`)[0]
    if (prior) return
    const isTest = (process.env.STARCOM_TEST_USER_IDS || '').split(',').map(v => v.trim()).includes(String(subscription.user_id))
    await tx`insert into starcom_conversion_jobs(user_id, subscription_id, qcid, order_id, request_body, expires_at, is_test)
      values (${subscription.user_id}, ${subscription.id}, ${subscription.request_data.starcom.qcid}, ${payload.order_id},
        ${JSON.stringify(payload)}, (${new Date(paidAt).toISOString()}::timestamptz at time zone 'Asia/Dhaka') + interval '24 hours', ${isTest})
      on conflict do nothing`
  })
}
