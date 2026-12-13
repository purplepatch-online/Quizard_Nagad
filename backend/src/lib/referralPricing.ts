import sql from '../db'
import { normalizeMsisdn } from './subscriptionAccess'

export const serviceKey = (value: unknown) => String(value ?? '').trim().toLowerCase()
export const moneyMinor = (value: unknown): number | null => {
  if (value == null || value === '' || !/^\d+(?:\.\d{1,2})?$/.test(String(value))) return null
  const minor = Math.round(Number(value) * 100)
  return Number.isSafeInteger(minor) && minor >= 0 ? minor : null
}

// A valid owner relationship, not merely text in redeemed_code, enables pricing.
export async function referralForBuyer(userId: number, portal: number, db: any = sql) {
  return (await db`
    select r.id, r.referee_id, r.amount, r.status from quizapp_referdetails r
    join auth_user owner on owner.id = r.referee_id
    where r.referral_user_id = ${userId} and r.portal_id = ${portal}
      and r.referee_id <> r.referral_user_id
    order by r.id desc limit 1
  `)[0] ?? null
}

export async function hasPaidService(userId: number, portal: number, service: string, db: any = sql, excludeId: number | null = null) {
  const user = (await db`select username from auth_user where id = ${userId}`)[0]
  const phone = normalizeMsisdn(user?.username)
  const variants = phone ? [String(user.username), phone, `0${phone}`, `880${phone}`] : []
  return Boolean((await db`
    select s.id from subscription_subscriptions s
    where s.company_id = ${portal} and lower(trim(s."serviceType")) = ${serviceKey(service)}
      and (${excludeId}::bigint is null or s.id <> ${excludeId})
      and (s.user_id = ${userId} or (s.user_id is null and s.payer = any(${variants}::text[])))
      and (
        upper(trim(coalesce(s."paymentStatus", ''))) in ('SUCCESS','SUCCEEDED','SUCCEEDED_PAYMENT','PAID','COMPLETED')
        or exists (select 1 from subscription_webhook_events w
          where upper(trim(coalesce(w."PaymentStatus", ''))) in ('SUCCESS','SUCCEEDED','SUCCEEDED_PAYMENT','PAID','COMPLETED')
            and (w."SubscriptionRequestId" = s."subscriptionRequestId"
              or (s."SubscriptionID" is not null and w."SubscriptionId" = s."SubscriptionID")))
        or (s.request_data->'referral_pricing' is null
          and upper(trim(coalesce(s.status, ''))) in ('SUCCESS','SUCCEEDED'))
      )
    limit 1
  `)[0])
}

export async function subscriptionReferralQuote(userId: number, portal: number, eventId: number, service: string, basePrice: unknown, db: any = sql) {
  const baseMinor = moneyMinor(basePrice)
  if (baseMinor == null) throw new Error('Invalid subscription price.')
  if (baseMinor < 2) return { basePrice: baseMinor / 100, finalPrice: baseMinor / 100,
    discountAmount: 0, isDiscountApplied: false, snapshot: null }
  const referral = await referralForBuyer(userId, portal, db)
  const eligible = Boolean(referral) && !(await hasPaidService(userId, portal, service, db))
  const discountMinor = eligible ? Math.floor(baseMinor / 2) : 0
  const firstMinor = baseMinor - discountMinor
  return {
    basePrice: baseMinor / 100, finalPrice: firstMinor / 100,
    discountAmount: discountMinor / 100, isDiscountApplied: eligible,
    snapshot: eligible ? {
      version: 1, event_id: eventId, service: serviceKey(service),
      referral_id: Number(referral.id), referrer_id: Number(referral.referee_id),
      base_minor: baseMinor, first_payment_minor: firstMinor, commission_minor: discountMinor,
    } : null,
  }
}
