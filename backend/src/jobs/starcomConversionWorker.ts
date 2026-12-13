import sql from '../db'
import { enqueueStarcom } from '../lib/starcomConversions'
import { deliverStarcomJob } from '../lib/starcomDelivery'

let running = false
export async function starcomConversionWorkerTick() {
  if (running || process.env.STARCOM_ENABLED !== 'true' || !process.env.STARCOM_SIGNING_SECRET || !process.env.STARCOM_QCIDS) return
  running = true
  try {
    // Recovery uses persisted bKash confirmation, not a browser success redirect.
    const missing = await sql`select s.* from subscription_subscriptions s
      where s.request_data ? 'starcom' and s.created_at >= (now() at time zone 'Asia/Dhaka') - interval '8 days'
        and not exists(select 1 from starcom_conversion_jobs j where j.user_id=s.user_id)
        and exists(select 1 from subscription_webhook_events w where w."SubscriptionRequestId"=s."subscriptionRequestId"
          and upper(coalesce(w."PaymentStatus",''))='SUCCEEDED_PAYMENT' and w."ProcessedAt" is not null)
      order by s.id limit 100`
    for (const subscription of missing) await enqueueStarcom(subscription)
    await sql`update starcom_conversion_jobs set status='expired', updated_at=(now() at time zone 'Asia/Dhaka')
      where status='queued' and expires_at <= (now() at time zone 'Asia/Dhaka')`
    // A crashed process might have received 200 before its DB write. Never replay
    // such a job automatically; reconcile its order_id with Starcom first.
    await sql`update starcom_conversion_jobs set status='failed',
      last_error='Interrupted delivery: outcome unknown; reconcile order_id with Starcom before any resend',
      updated_at=(now() at time zone 'Asia/Dhaka')
      where status='sending' and updated_at < (now() at time zone 'Asia/Dhaka') - interval '5 minutes'`
    for (let i = 0; i < 20; i++) {
      const job = await sql.begin(async tx => (await tx`update starcom_conversion_jobs
        set status='sending', attempts=attempts+1, updated_at=(now() at time zone 'Asia/Dhaka')
        where id=(select id from starcom_conversion_jobs where status='queued'
          and available_at <= (now() at time zone 'Asia/Dhaka') and expires_at > (now() at time zone 'Asia/Dhaka')
          order by id for update skip locked limit 1) returning *`)[0])
      if (!job) break
      await deliverStarcomJob(sql, job, process.env.STARCOM_SIGNING_SECRET!)
    }
  } finally { running = false }
}

export function startStarcomConversionWorker() {
  const timer = setInterval(() => void starcomConversionWorkerTick().catch(() =>
    console.error('[starcom] worker unavailable; check migration and configuration')), 15000)
  timer.unref()
}
