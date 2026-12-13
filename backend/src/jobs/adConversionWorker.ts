import sql from '../db'
import { sendAdJob } from '../lib/adEvents'
import { enqueueAdConversions } from '../lib/adConversions'
let running = false

export async function adConversionWorkerTick() {
  if (running) return
  running = true
  try {
    // Recover queuing failures after the payment itself was already committed.
    const missing = await sql`select s.*, w."PayloadJson", w."ReceivedAt" as ad_received_at
      from subscription_subscriptions s
      join lateral (select "PayloadJson", "ReceivedAt" from subscription_webhook_events
        where "SubscriptionRequestId" = s."subscriptionRequestId" and upper(coalesce("PaymentStatus", '')) = 'SUCCEEDED_PAYMENT'
        order by id limit 1) w on true
      where s.request_data->>'ad_tracking_version' = '1'
        and w."ReceivedAt" >= (now() at time zone 'Asia/Dhaka') - interval '6 days'
        and not exists (select 1 from ad_conversion_jobs j where j.subscription_id = s.id)
      order by s.id limit 50`
    for (const subscription of missing) {
      try {
        const payload = typeof subscription.PayloadJson === 'string' ? JSON.parse(subscription.PayloadJson) : subscription.PayloadJson
        await enqueueAdConversions(subscription, { ...payload, received_at: subscription.ad_received_at })
      } catch { console.error('[ad-events] invalid stored payment payload') }
    }
    await sql`update ad_conversion_jobs set status = 'queued', available_at = (now() at time zone 'Asia/Dhaka')
      where status = 'sending' and updated_at < (now() at time zone 'Asia/Dhaka') - interval '2 minutes'`
    for (let i = 0; i < 20; i++) {
      const row = await sql.begin(async tx => {
        const job = (await tx`select * from ad_conversion_jobs where status = 'queued'
          and available_at <= (now() at time zone 'Asia/Dhaka')
          order by id for update skip locked limit 1`)[0]
        if (job) await tx`update ad_conversion_jobs set status = 'sending', attempts = attempts + 1,
          updated_at = (now() at time zone 'Asia/Dhaka') where id = ${job.id}`
        return job
      })
      if (!row) break
      try {
        const result = await sendAdJob({ provider: row.provider, eventId: row.event_id, payload: row.payload })
        await sql`update ad_conversion_jobs set status = ${result === 'unconfigured' ? 'queued' : result},
          available_at = (now() at time zone 'Asia/Dhaka') + interval '5 minutes',
          last_error = ${result === 'unconfigured' ? 'Provider credentials are not configured' : null},
          updated_at = (now() at time zone 'Asia/Dhaka') where id = ${row.id}`
      } catch {
        // Never log provider URLs, tokens, phone hashes, or raw payloads.
        await sql`update ad_conversion_jobs set status = ${row.attempts >= 19 ? 'failed' : 'queued'},
          available_at = (now() at time zone 'Asia/Dhaka') + interval '5 minutes',
          last_error = 'Delivery failed; check provider configuration and diagnostics',
          updated_at = (now() at time zone 'Asia/Dhaka') where id = ${row.id}`
      }
    }
  } finally { running = false }
}

export function startAdConversionWorker() {
  if (process.env.ENABLE_AD_CONVERSION_WORKER === 'false') return
  const timer = setInterval(() => void adConversionWorkerTick().catch(() => console.error('[ad-events] worker unavailable; check migration')), 30000)
  timer.unref()
}
