import { getEventCatalog } from './eventCatalog'
import sql from '../db'
import { hasAnySubscription, normalizeMsisdn } from './subscriptionAccess'
import { hasPaidService, moneyMinor, serviceKey } from './referralPricing'

/** Credit cash commission only from a successful provider payment, never approval alone. */
export const creditSubscriptionReferral = async (transaction: any, payment: any = {}, database: any = sql) => {
  let buyerId = Number(transaction?.user_id)
  if (!buyerId && transaction?.payer) {
    const phone = normalizeMsisdn(transaction.payer)
    const users = await database`select id from auth_user where username = any(${[phone, `0${phone}`, `880${phone}`]}::text[]) limit 2`
    if (users.length === 1) buyerId = Number(users[0].id)
  }
  const portalId = Number(transaction?.company_id ?? 15)
  const serviceType = String(transaction?.serviceType ?? '').trim()
  const paymentStatus = String(payment.paymentStatus ?? '').trim().toUpperCase()
  const paidMinor = moneyMinor(payment.paidAmount ?? payment.amount)
  if (!buyerId || portalId !== 15 || !serviceType || paidMinor == null || paidMinor <= 0
    || !['SUCCEEDED_PAYMENT','SUCCEEDED','SUCCESS','PAID','COMPLETED'].includes(paymentStatus)
    || !(payment.paymentId || payment.trxId || payment.trxID || payment.transactionId)
    || /renew/i.test(String(payment.paymentType || payment.transactionType || '')) || payment.isRenewal === true) return false

  const snapshot = transaction.request_data?.referral_pricing
  const legacyEvent: Record<string, number> = { daily: 34, sports: 75, bcs: 149, tournament: 150 }
  const cmsEventId = Number(snapshot?.event_id || transaction.request_data?.event_id
    || transaction.campaign_attribution?.event_id || legacyEvent[serviceKey(serviceType)]
    || (await getEventCatalog(portalId)).find(rule => serviceKey(rule.subscription_service_type) === serviceKey(serviceType))?.id)
  if (!cmsEventId) return false

  const credit = async (tx: any) => {
    const referral = await tx`
      select r.id, r.amount, r.status, r.referee_id from quizapp_referdetails r
      join auth_user owner on owner.id = r.referee_id
      where r.referral_user_id = ${buyerId} and r.portal_id = ${portalId}
        and r.referee_id <> r.referral_user_id
      order by r.id desc limit 1 for update of r
    `
    if (!referral[0]?.id || !referral[0]?.referee_id) return false
    if (snapshot && (snapshot.version !== 1 || Number(snapshot.referral_id) !== Number(referral[0].id)
      || Number(snapshot.referrer_id) !== Number(referral[0].referee_id)
      || snapshot.service !== serviceKey(serviceType))) return false

    const alreadyCredited = await tx`
      select reward.id from quizapp_referral_event_rewards reward
      left join cms_rules rule on rule.id = reward.event_id
      where reward.buyer_user_id = ${buyerId} and reward.portal_id = ${portalId}
        and reward.commission_status = 'SUBSCRIPTION_CREDITED'
        and (reward.event_id = ${cmsEventId} or reward.event_id = ${legacyEvent[serviceKey(serviceType)] ?? -1}
          or lower(trim(rule.subscription_service_type)) = ${serviceKey(serviceType)}
          or exists (select 1 from subscription_subscriptions paid
            where paid.user_id = ${buyerId} and paid.company_id = ${portalId}
              and paid.request_data->'referral_pricing'->>'service' = ${serviceKey(serviceType)}
              and paid.request_data->'referral_pricing'->>'event_id' = reward.event_id::text))
      limit 1
    `
    if (alreadyCredited[0]) return false

    // A previous successful purchase consumes this service's introductory benefit,
    // including imported payer-only subscriptions and cancelled paid contracts.
    if (await hasPaidService(buyerId, portalId, serviceType, tx, Number(transaction.id))) return false
    const rule = snapshot ? null : (await tx`
      select subscription_price from cms_rules where id = ${cmsEventId}
        and (company_id = ${portalId} or company_id is null)
        and lower(trim(subscription_service_type)) = ${serviceKey(serviceType)} limit 1
    `)[0]
    const baseMinor = snapshot ? Number(snapshot.base_minor) : moneyMinor(rule?.subscription_price)
    if (!Number.isSafeInteger(baseMinor) || baseMinor <= 0) return false
    const commissionMinor = Math.floor(baseMinor / 2)
    const expectedMinor = baseMinor - commissionMinor
    if (snapshot && (snapshot.first_payment_minor !== expectedMinor || snapshot.commission_minor !== commissionMinor)) return false
    if (paidMinor !== expectedMinor) return false
    const basePrice = baseMinor / 100
    const paidAmount = paidMinor / 100
    const commission = commissionMinor / 100
    const referrerSubscribed = await hasAnySubscription(Number(referral[0].referee_id), null, undefined, tx)
    await tx`
      insert into quizapp_referral_event_rewards
        (event_id, buyer_user_id, referrer_user_id, event_base_price, discounted_price_paid,
         referrer_commission_amount, referrer_is_subscribed, commission_status, portal_id, created_at)
      values (${cmsEventId}, ${buyerId}, ${referral[0].referee_id}, ${basePrice},
        ${paidAmount}, ${commission}, ${referrerSubscribed},
        'SUBSCRIPTION_CREDITED', ${portalId}, (now() at time zone 'Asia/Dhaka'))
    `
    let nextAmount = Number(referral[0].amount ?? 0) + commission
    if (String(referral[0].status).toUpperCase() === 'CONFIRMED') {
      // Start a new payable balance after a previous payout. Preserve any legacy
      // commission that predates the per-service ledger before resetting the balance.
      const creditedRows = await tx`
        select coalesce(sum(referrer_commission_amount), 0) as total
        from quizapp_referral_event_rewards
        where buyer_user_id = ${buyerId} and portal_id = ${portalId}
          and commission_status in ('SUBSCRIPTION_CREDITED', 'SUBSCRIPTION_LEGACY_CREDIT')
          and (commission_status <> 'SUBSCRIPTION_CREDITED' or event_id <> ${cmsEventId})
      `
      const legacyCredit = Math.max(Number(referral[0].amount ?? 0) - Number(creditedRows[0]?.total ?? 0), 0)
      const existingBaseline = await tx`
        select id from quizapp_referral_event_rewards
        where event_id = 0 and buyer_user_id = ${buyerId} and portal_id = ${portalId}
          and commission_status = 'SUBSCRIPTION_LEGACY_CREDIT'
        limit 1
      `
      if (legacyCredit > 0 && !existingBaseline[0]) {
        await tx`
          insert into quizapp_referral_event_rewards
            (event_id, buyer_user_id, referrer_user_id, event_base_price, discounted_price_paid,
             referrer_commission_amount, referrer_is_subscribed, commission_status, portal_id, created_at)
          values (0, ${buyerId}, ${referral[0].referee_id}, ${legacyCredit}, 0,
            ${legacyCredit}, ${referrerSubscribed}, 'SUBSCRIPTION_LEGACY_CREDIT', ${portalId},
            (now() at time zone 'Asia/Dhaka'))
        `
      }
      nextAmount = commission
    }
    await tx`
      update quizapp_referdetails
      set amount = ${nextAmount}, status = 'PENDING',
          updated_at = (now() at time zone 'Asia/Dhaka')
      where id = ${referral[0].id}
    `
    return true
  }
  return database === sql ? sql.begin(credit) : credit(database)
}
