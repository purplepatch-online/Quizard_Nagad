import type { Context } from 'hono'
import sql from '../db'
import { getAuthenticatedUser } from './authControllers'
import { nagadSubscriptions, newSubscriptionRequestId } from '../lib/nagad/subscriptions'
import { isWhitelistedMsisdn, normalizeMsisdn } from '../lib/subscriptionAccess'
import { subscriptionReferralQuote } from '../lib/referralPricing'
import { checkoutAttribution } from '../lib/campaigns'
import { isSubscriptionEntitled } from '../lib/subscriptionEntitlement'
import { dhakaToday } from '../lib/eventCatalog'
import { checkoutAdMetadata } from '../lib/adEvents'
import { checkoutStarcom, enqueueStarcom } from '../lib/starcomConversions'
import { starcomOfferAmount } from '../lib/starcomOffer'

type SubscriptionBody = {
  portal?: number | string | null
  qcid?: string | null
  campaign_visit_id?: string | null
  service_type?: string | null
  msisdn?: string | null
  event_id?: number | string | null
  subscription_request_id?: string | null
}

const serviceName = (value: unknown) => String(value ?? 'Daily').trim().slice(0, 50) || 'Daily'

const subscriptionEventId: Record<string, number> = { daily: 34, sports: 75, bcs: 149, tournament: 150 }

const getSubscriptionRule = async (serviceType: string, requestedEventId: unknown) => {
  const requested = Number(requestedEventId)
  const eventId = Number.isInteger(requested) && requested > 0
    ? requested
    : subscriptionEventId[serviceType.toLowerCase()]
  if (!eventId) return null
  const rows = await sql`
    select id, events, subscription_price, subscription_currency, subscription_frequency,
      to_char(sdate, 'YYYY-MM-DD') as sdate, to_char(edate, 'YYYY-MM-DD') as edate
    from cms_rules
    where lower(status) = 'active' and is_event = true
      and (company_id = 15 or company_id is null) and id = ${eventId}
      and lower(trim(coalesce(subscription_service_type, ${serviceType}))) = lower(${serviceType})
    order by case when company_id = 15 then 1 else 0 end desc, id desc limit 1
  `
  return rows[0] ?? null
}

const getLatestSubscription = async (userId: number, msisdn: string, serviceType: string) => {
  const clean = normalizeMsisdn(msisdn)
  const variants = [msisdn, clean, `0${clean}`, `880${clean}`]
  // An abandoned checkout must not replace an existing entitlement. Check completed non-PENDING first.
  const completed = await sql`
    select * from subscription_subscriptions
    where "serviceType" = ${serviceType}
      and company_id = 15
      and ("user_id" = ${userId} or ("user_id" is null and "payer" = any(${sql.array(variants, 25)})))
      and status is distinct from 'PENDING'
    order by id desc limit 1
  `
  if (isSubscriptionEntitled(completed[0])) {
    return completed[0]
  }

  const result = await sql`
    select * from subscription_subscriptions
    where "serviceType" = ${serviceType}
      and company_id = 15
      and ("user_id" = ${userId} or ("user_id" is null and "payer" = any(${sql.array(variants, 25)})))
    order by id desc limit 1
  `
  return result[0] ?? null
}

/** Days in one paid period, from the rule's frequency. */
const periodDays = (frequency: unknown) => {
  const value = String(frequency ?? 'WEEKLY').trim().toUpperCase()
  return value === 'DAILY' ? 1 : value === 'MONTHLY' ? 30 : 7
}

/**
 * Nagad has no webhook: every Nagad event is written to the ledger as it happens (callback, charge, renewal,
 * cancel). So verification is a read of the ledger and never trusts a status from the browser.
 */
const verifyTransaction = async (transaction: any) => isSubscriptionEntitled(transaction)

export const createSubscription = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ error: 'Unauthorized' }, 401)

  try {
    const body = await c.req.json<SubscriptionBody>().catch(() => ({} as SubscriptionBody))
    const targetMsisdn = user.username
    const serviceType = serviceName(body.service_type)

    const rule = await getSubscriptionRule(serviceType, body.event_id)
    let amount = Number(rule?.subscription_price)
    if (!rule || !Number.isFinite(amount) || amount <= 0) {
      return c.json({ message: 'No active subscription price is configured for this quiz.' }, 422)
    }

    const today = dhakaToday()
    if (rule.sdate && rule.sdate > today) {
      return c.json({
        message: `Subscription for this tournament will be available on its start date (${rule.sdate}).`,
        status: false,
        upcoming: true,
      }, 400)
    }

    if (isWhitelistedMsisdn(targetMsisdn) || (body.msisdn && isWhitelistedMsisdn(body.msisdn))) {
      console.log('[subscription] whitelisted subscriber; Nagad checkout skipped', {
        userId: user.id,
        targetMsisdn,
        serviceType,
      })
      return c.json({ isSubscribe: true, message: `User is already subscribed to ${serviceType}` })
    }

    const latest = await getLatestSubscription(user.id, targetMsisdn, serviceType)
    // The ledger is kept current by the Nagad service itself, so it is the authority here.
    if (latest && await verifyTransaction(latest)) return c.json({ isSubscribe: true, message: `User is already subscribed to ${serviceType}` })
    const live = await nagadSubscriptions().liveFor(user.id, serviceType)
    if (live && (live.status === 2 || live.status === 3)) return c.json({ isSubscribe: true, message: `User is already subscribed to ${serviceType}` })
    let attribution: any
    try { attribution = await checkoutAttribution(body, user.id, Number(rule.id)) }
    catch (error: any) { return c.json({ error: error.message, message: error.message }, 400) }
    amount = starcomOfferAmount(attribution, Number(rule.id), amount)
    const referralQuote = await subscriptionReferralQuote(user.id, 15, Number(rule.id), serviceType, amount)
    const firstPaymentAmount = referralQuote.isDiscountApplied ? referralQuote.finalPrice : null

    const requestId = newSubscriptionRequestId(targetMsisdn, Number(rule.id))
    const subscriptionReference = 'NAGAD'
    const starcom = await checkoutStarcom(user.id, body, attribution)

    const ledgerRow = (await sql`
      insert into subscription_subscriptions
        (user_id, "serviceType", company_id, status, "paymentStatus", payer, amount,
         active, expired, "subscriptionRequestId", "subscriptionReference", verified, created_at, updated_at, campaign_id, click_id, campaign_attribution, request_data, currency, "createdAt", "startDate", "expiryDate")
      values
        (${user.id}, ${serviceType}, 15, 'PENDING', 'PENDING', ${targetMsisdn}, ${firstPaymentAmount ?? amount},
        false, false, ${requestId}, ${subscriptionReference}, false, (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka'),
        ${attribution?.campaign_id ?? null},${attribution?.click_id ?? null},${attribution ? sql.json(attribution) : null},
        ${sql.json({ ...checkoutAdMetadata(body, c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || '', c.req.header('user-agent') || '', c.req.header('referer')), ...(starcom ? { starcom } : {}), ...(referralQuote.snapshot ? { referral_pricing: referralQuote.snapshot } : {}), event_id: Number(rule.id) })},
        ${rule.subscription_currency || 'BDT'}, (now() at time zone 'Asia/Dhaka'),
        (now() at time zone 'Asia/Dhaka')::date, ((now() at time zone 'Asia/Dhaka')::date + interval '5 years')::date)
      returning id
    `)[0]

    const started = await nagadSubscriptions().start({
      userId: user.id,
      msisdn: targetMsisdn,
      eventId: Number(rule.id),
      serviceType,
      gameName: String(rule.events || serviceType),
      weeklyFee: amount,
      firstPaymentAmount,
      periodDays: periodDays(rule.subscription_frequency),
      subscriptionRequestId: requestId,
      ledgerSubscriptionId: Number(ledgerRow.id),
    })
    if ('error' in started) return c.json({ message: started.error, status: false }, 502)

    return c.json({ redirectURL: started.redirectUrl, nagadURL: started.redirectUrl, subscriptionRequestId: requestId, serviceType, amount, firstPaymentAmount, finalPrice: referralQuote.finalPrice, isDiscountApplied: referralQuote.isDiscountApplied, currency: rule.subscription_currency || 'BDT' })
  } catch (error) {
    console.error('Subscription creation failed:', error)
    return c.json({ message: 'Unable to start the Nagad payment. Please try again.' }, 502)
  }
}

export const verifySubscription = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ error: 'Unauthorized' }, 401)
  const body = await c.req.json<SubscriptionBody>().catch(() => ({} as SubscriptionBody))
  const requestId = body.subscription_request_id?.trim()
  const serviceType = body.service_type?.trim()
  if (!requestId && !serviceType) return c.json({ message: 'A checkout request or service is required.' }, 400)

  if (isWhitelistedMsisdn(user.username)) {
    return c.json({ isSubscribe: true, serviceType: serviceType ?? 'Daily' })
  }

  try {
    const transaction = requestId
      ? (await sql`select * from subscription_subscriptions where "subscriptionRequestId" = ${requestId} and "user_id" = ${user.id} order by id desc limit 1`)[0]
      : await getLatestSubscription(user.id, user.username, serviceName(serviceType))
    const verified = transaction ? await verifyTransaction(transaction) : false
    if (transaction) await enqueueStarcom(transaction)
    let adPurchase = null
    let metaPurchase = null
    let snapPurchase = null
    // A later cancellation changes entitlement, not a previously paid Purchase.
    // The transaction was selected using the authenticated owner's user ID.
    if (transaction) {
      try {
        const job = (await sql`select payload from ad_conversion_jobs
          where subscription_id = ${transaction.id} and provider = 'tiktok' limit 1`)[0]
        const event = job?.payload?.data?.[0]
        if (event) adPurchase = { eventId: event.event_id, ...event.properties }
        const metaJob = (await sql`select payload from ad_conversion_jobs
          where subscription_id = ${transaction.id} and provider = 'meta' limit 1`)[0]
        const metaEvent = metaJob?.payload?.data?.[0]
        if (metaEvent) metaPurchase = { eventId: metaEvent.event_id, ...metaEvent.custom_data }
        const snapJob = (await sql`select payload from ad_conversion_jobs
          where subscription_id = ${transaction.id} and provider = 'snap' limit 1`)[0]
        const snapEvent = snapJob?.payload?.data?.[0]
        if (snapEvent) snapPurchase = { eventId: snapEvent.event_id, eventName: snapEvent.event_name, ...snapEvent.custom_data }
      } catch { /* Optional ad metadata cannot affect subscription verification. */ }
    }
    // The real Nagad state for the result page: SUCCEEDED, PENDING (first charge still settling) or FAILED.
    const nagad = transaction?.subscriptionRequestId ? await nagadSubscriptions().byRequestId(transaction.subscriptionRequestId) : null
    const outcome = verified ? 'SUCCEEDED' : nagad ? nagadSubscriptions().outcome(nagad) : 'FAILED'
    return c.json({
      isSubscribe: verified, outcome, eventId: nagad?.event_id ?? null,
      serviceType: serviceType ?? transaction?.serviceType ?? null, adPurchase, metaPurchase, snapPurchase,
    })
  } catch (error) {
    console.error('Subscription verification failed:', error)
    return c.json({ message: 'Subscription verification is temporarily unavailable.' }, 503)
  }
}

export const cancelSubscription = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ error: 'Unauthorized' }, 401)
  const serviceType = c.req.query('serviceType')?.trim()
  const subscriptionRequestId = (
    c.req.query('subscriptionRequestId') ?? c.req.query('subscription_request_id')
  )?.trim()
  if (!serviceType && !subscriptionRequestId) {
    return c.json({ status: 'ERROR', message: 'serviceType or subscriptionRequestId is required.' }, 400)
  }

  try {
    const transaction = subscriptionRequestId
      ? (await sql`
          select * from subscription_subscriptions
          where "subscriptionRequestId" = ${subscriptionRequestId}
            and "user_id" = ${user.id}
          order by id desc limit 1
        `)[0]
      : await getLatestSubscription(user.id, user.username, serviceType as string)
    if (!transaction) return c.json({ status: 'ERROR', errorCode: 'NAGAD_CANCELLATION_FAILED', message: 'No subscription was found.' }, 404)
    const service = nagadSubscriptions()
    const nagad = transaction.subscriptionRequestId ? await service.byRequestId(transaction.subscriptionRequestId) : null
    if (nagad) {
      // Stops renewals and reminders, writes the CANCELLED ledger row and revokes the token at Nagad.
      await service.cancel(nagad, c.req.query('reason') ?? 'User requested cancellation', 'USER')
    }
    await sql`
      update subscription_subscriptions
      set status = 'CANCELLED', active = false, expired = true, "cancelledBy" = 'USER', "cancelledTime" = coalesce("cancelledTime", (now() at time zone 'Asia/Dhaka')), updated_at = (now() at time zone 'Asia/Dhaka')
      where id = ${transaction.id}
    `
    return c.json({
      success: true,
      status: 'CANCELLED',
      subscriptionRequestId: transaction.subscriptionRequestId,
      cancelled_at: transaction.cancelledTime,
      message: 'Subscription cancelled successfully.',
    })
  } catch (error) {
    console.error('Subscription cancellation failed:', error)
    return c.json({ status: 'ERROR', errorCode: 'NAGAD_CANCELLATION_FAILED' }, 502)
  }
}

export const subscriptionSuccess = async (c: Context) => {
  const query = c.req.query()
  // Old bKash return links: pass the browser on. The status page re-checks the ledger itself.
  const frontend = (process.env.FRONTEND_URL ?? 'http://localhost:8080').replace(/\/$/, '')
  // Only ever send the browser back to our own frontend (no open redirect).
  let target = query.url && (query.url === frontend || query.url.startsWith(`${frontend}/`)) ? query.url : `${frontend}/`
  const params = new URLSearchParams({ status: query.status ?? 'PENDING' })
  if (query.subscription_request_id) params.set('subscription_request_id', query.subscription_request_id)
  if (query.reference) params.set('reference', query.reference)
  if (query.service_type) params.set('service_type', query.service_type)
  target += target.includes('?') ? '&' : '?'
  return c.redirect(`${target}${params.toString()}`)
}
