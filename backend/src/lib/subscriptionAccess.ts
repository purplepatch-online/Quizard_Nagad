import sql from '../db'
import { getEventCatalog, playableEvent } from './eventCatalog'
import { isSubscriptionEntitled } from './subscriptionEntitlement'
import type { Sql, TransactionSql } from 'postgres'

export const normalizeMsisdn = (value: unknown) => {
  let number = String(value ?? '').replace(/\D/g, '')
  if (number.startsWith('880')) number = number.slice(3)
  if (number.startsWith('0')) number = number.slice(1)
  return number
}

export const isWhitelistedMsisdn = (msisdn: unknown) => {
  const current = normalizeMsisdn(msisdn)
  if (!current) return false
  // Test/admin bypasses must be explicit. Never silently grant subscription
  // access to production numbers when the environment variable is missing.
  const list = (process.env.WHITELISTED_SUBSCRIBERS ?? '')
    .split(',')
    .map(normalizeMsisdn)
    .filter(Boolean)
  return list.includes(current)
}

export const hasQuizAccess = async (userId: number, msisdn: string, eventId: number) => {
  const serviceType: Record<number, string> = {
    34: 'Daily', 15: 'Daily', 75: 'Sports', 149: 'BCS', 150: 'Tournament',
    151: 'MemoryMatch', 134: 'SpellingBee', 67: 'Wordly', 79: 'Wordly',
  }
  const rule = (await getEventCatalog()).find(rule => rule.id === eventId)
  if (rule && !playableEvent(rule)) return false
  const service = rule?.subscription_service_type || serviceType[eventId]
  if (rule && Number(rule.subscription_price || 0) <= 0) return true
  if (!service || isWhitelistedMsisdn(msisdn)) return true

  return (await getSubscribedServices(userId, 15, msisdn)).has(service.trim().toLowerCase())
}

export const getSubscribedServices = async (userId: number, portal: number | null = 15, msisdn?: string, query: Sql | TransactionSql = sql): Promise<Set<string>> => {
  if (!msisdn) msisdn = (await query`select username from auth_user where id = ${userId} limit 1`)[0]?.username
  const clean = normalizeMsisdn(msisdn)
  const variants = clean ? [...new Set([msisdn, clean, `0${clean}`, `880${clean}`].filter(Boolean))] as string[] : []
  const payerMatch = variants.length ? sql`or (user_id is null and payer in ${sql(variants)})` : sql``
  const rows = await query`
    select distinct on (s.company_id, lower(trim(s."serviceType")))
      lower(trim(s."serviceType")) as service, s.active, s.expired, s.status, s."paymentStatus",
      succ.total_paid, succ.last_paid_at
    from subscription_subscriptions s
    left join lateral (
      select 
        max(paid_at) as last_paid_at,
        count(*) as total_paid
      from (
        select coalesce(w."DueDate", w."ReceivedAt") as paid_at
        from subscription_webhook_events w
        where ((w."SubscriptionId" = s."SubscriptionID" and s."SubscriptionID" > 0)
           or (w."SubscriptionRequestId" = s."subscriptionRequestId" and s."subscriptionRequestId" is not null))
          and upper(w."PaymentStatus") = 'SUCCEEDED_PAYMENT'
        union all
        select coalesce(w."timeStamp", w."dueDate"::timestamp) as paid_at
        from webhook_webhook w
        where ((w."subscriptionId" = s."SubscriptionID" and s."SubscriptionID" > 0)
           or (w."subscriptionRequestId" = s."subscriptionRequestId" and s."subscriptionRequestId" is not null))
          and upper(w."paymentStatus") in ('SUCCEEDED_PAYMENT', 'SUCCEEDED', 'SUCCESS', 'COMPLETED', 'PAID')
      ) all_succ
    ) succ on true
    where (${portal}::integer is null or s.company_id = ${portal})
      and (s.user_id = ${userId} ${payerMatch})
      and upper(trim(coalesce(s.status, ''))) not in ('', 'PENDING', 'INITIALIZED')
    order by s.company_id, lower(trim(s."serviceType")), s.id desc
  `
  return new Set(rows.filter(isSubscriptionEntitled).map(row => String(row.service)))
}

export const hasAnySubscription = async (userId: number, portal: number | null = 15, msisdn?: string, query: Sql | TransactionSql = sql) =>
  (await getSubscribedServices(userId, portal, msisdn, query)).size > 0

export const getEventEntitlements = async (userId: number, msisdn: string, portal = 15) => {
  const services = await getSubscribedServices(userId, portal, msisdn)
  return Object.fromEntries(
    (await getEventCatalog(portal)).map((rule) => [
      rule.id,
      playableEvent(rule) && (
        isWhitelistedMsisdn(msisdn) ||
        Number(rule.subscription_price || 0) <= 0 ||
        services.has(rule.subscription_service_type.trim().toLowerCase())
      ),
    ])
  )
}

