import { buildAdJobs } from './adEvents'

// Database is injected so tests never require a production database connection.
export async function queueAdConversions(db: any, subscription: any, payment: any) {
  if (String(payment.paymentStatus).toUpperCase() !== 'SUCCEEDED_PAYMENT' || subscription.request_data?.ad_tracking_version !== '1') return
  await db.begin(async (tx: any) => {
    await tx`select id from subscription_subscriptions where id = ${subscription.id} for update`
    const previous = await tx`select "PayloadJson" from subscription_webhook_events
      where "SubscriptionRequestId" = ${subscription.subscriptionRequestId}
        and upper(coalesce("PaymentStatus", '')) = 'SUCCEEDED_PAYMENT' order by id limit 1`
    const raw = previous[0]?.PayloadJson
    if (!raw) return
    const first = typeof raw === 'string' ? JSON.parse(raw) : raw
    const identity = (p: any) => String(p.paymentId || p.trxId || p.transactionId || '')
    if (!identity(first) || identity(first) !== identity(payment)) return
    // The gateway flag may describe an upfront payment rather than the first
    // successful charge. Persisted payment history determines acquisition.
    const jobs = buildAdJobs(subscription, { ...payment, firstPayment: true })
    for (const job of jobs) {
      const metadata = subscription.request_data || {}
      if ((job.provider === 'tiktok' && metadata.tiktok_events_sent) || (job.provider === 'reddit' && metadata.reddit_purchase_sent)) continue
      await tx`insert into ad_conversion_jobs (subscription_id, provider, event_id, payload)
        values (${subscription.id}, ${job.provider}, ${job.eventId}, ${tx.json(job.payload)})
        on conflict (subscription_id, provider) do nothing`
    }
  })
}
