// Campaign-scoped vendor postbacks (Golden Goose first).
//
// Only QCIDs on the allowlist use this path. The allowlist comes from the
// GG_POSTBACK_CAMPAIGN_IDS variable when it is set, otherwise from the file
// named by GG_POSTBACK_CAMPAIGN_FILE (default config/gg-postback-campaigns
// under the app folder), read on every call. No variable and no file means an
// empty list, so every other campaign keeps its existing behaviour. Emptying
// the file turns the path off at once, without a restart or redeploy.
//
// A conversion counts only for the first successful payment in the stored
// bKash webhook history of the subscription. Renewals, retries and cancellations
// never create a conversion or a callback job here.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const parseIds = (value: string) => [...new Set(value.split(/[\s,]+/).map(v => Number(v.trim()))
  .filter(id => Number.isSafeInteger(id) && id > 0))]

export function ggPostbackCampaignIds(env: Record<string, string | undefined> = process.env) {
  if (env.GG_POSTBACK_CAMPAIGN_IDS !== undefined) return parseIds(String(env.GG_POSTBACK_CAMPAIGN_IDS))
  const file = env.GG_POSTBACK_CAMPAIGN_FILE || join(process.cwd(), 'config', 'gg-postback-campaigns')
  try { return parseIds(readFileSync(file, 'utf8')) } catch { return [] }
}

export function ggPostbackCampaign(campaignId: unknown, env: Record<string, string | undefined> = process.env) {
  return /^\d+$/.test(String(campaignId ?? '')) && ggPostbackCampaignIds(env).includes(Number(campaignId))
}

const paidStatuses = new Set(['SUCCEEDED_PAYMENT', 'SUCCEEDED', 'SUCCESS', 'PAID'])
const paymentIdentity = (p: any) => String(p?.paymentId || p?.trxId || p?.transactionId || '')

export type GgConversionResult = 'not-paid' | 'no-identity' | 'not-first-payment' | 'already-converted'
  | 'duplicate' | 'recorded-no-click' | 'recorded-no-vendor' | 'queued'

// `db` must already be inside a transaction (campaignConversion wraps it).
export async function ggFirstPaymentConversion(transaction: any, payload: any, db: any): Promise<GgConversionResult> {
  const attribution = transaction.campaign_attribution
  if (!paidStatuses.has(String(payload?.paymentStatus || '').toUpperCase())) return 'not-paid'
  const identity = paymentIdentity(payload)
  if (!identity || !transaction.subscriptionRequestId) return 'no-identity'

  await db`select id from subscription_subscriptions where id=${transaction.id} for update`
  const stored = (await db`select "PayloadJson" from subscription_webhook_events
    where "SubscriptionRequestId" = ${transaction.subscriptionRequestId}
      and upper(coalesce("PaymentStatus", '')) = 'SUCCEEDED_PAYMENT' order by id limit 1`)[0]?.PayloadJson
  if (!stored) return 'not-first-payment'
  let first: any
  try { first = typeof stored === 'string' ? JSON.parse(stored) : stored } catch { return 'not-first-payment' }
  if (paymentIdentity(first) !== identity) return 'not-first-payment'

  const earlier = (await db`select id from campaign_conversions where subscription_id=${transaction.id} limit 1`)[0]
  if (earlier) return 'already-converted'

  const amount = Number(payload.amount ?? transaction.amount)
  const converted = (await db`insert into campaign_conversions (provider_key,subscription_id,campaign_id,visit_id,type,amount)
    values (${`payment:${transaction.id}:${identity}`},${transaction.id},${attribution.campaign_id},${attribution.visit_id ?? null},'payment',
      ${Number.isFinite(amount) ? amount : null})
    on conflict (provider_key) do nothing returning id`)[0]
  if (!converted) return 'duplicate'
  await db`update campaign_campaign set conversion_count=coalesce(conversion_count,0)+1 where id=${attribution.campaign_id}`

  const click = typeof attribution.click_id === 'string' ? attribution.click_id.trim() : ''
  if (!click) return 'recorded-no-click'
  const vendor = (await db`select * from campaign_adnetwork where id=${attribution.vendor_id || null}
    and enabled=true and callback_enabled=true`)[0]
  if (!vendor?.passback_url) return 'recorded-no-vendor'
  const url = String(vendor.passback_url).replaceAll('{click_id}', encodeURIComponent(click))
    .replaceAll('{transaction_id}', encodeURIComponent(identity))
  await db`insert into campaign_callback_jobs (conversion_id,vendor_id,url) values (${converted.id},${vendor.id},${url})
    on conflict do nothing`
  return 'queued'
}
