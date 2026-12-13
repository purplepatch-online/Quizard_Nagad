import { createHash } from 'node:crypto'
import sql from '../db'
import { creditSubscriptionReferral } from './subscriptionReferral'
import { campaignConversion } from './campaigns'
import { enqueueAdConversions } from './adConversions'

/**
 * The payment ledger: subscription_subscriptions + subscription_webhook_events.
 * Entitlement, winner eligibility, revenue reports, referrals, campaigns and ad conversions all read these rows.
 * bKash used to fill them through its public webhook. Nagad has no webhook: the Nagad subscription service
 * records each of its events here in the same shape (see lib/nagad/subscriptions.ts), so every reader keeps working.
 */

export type LedgerPayload = {
  subscriptionRequestId?: string | null
  subscriptionId?: number | string | null
  id?: number | string | null
  paymentId?: number | string | null
  subscriptionStatus?: string | null
  status?: string | null
  paymentStatus?: string | null
  trxId?: string | null
  transactionId?: string | null
  dueDate?: string | null
  nextPaymentDate?: string | null
  subscriptionReference?: string | null
  cancelledBy?: string | null
  timeStamp?: string | null
  trxDate?: string | null
  firstPayment?: boolean | string | null
  amount?: number | string | null
  payer?: string | null
}

const activeStatuses = new Set(['SUCCEEDED', 'SUCCESS', 'REGISTERED', 'ACTIVE'])
const inactiveStatuses = new Set(['CANCELLED', 'CANCELED', 'UNREGISTERED', 'EXPIRED', 'FAILED', 'REJECTED'])

const numberValue = (value: unknown) => {
  if (value === null || value === undefined || value === '') return null
  const number = Number(value)
  return Number.isInteger(number) ? number : null
}

const dateValue = (value: unknown) => {
  if (!value) return null
  const raw = String(value).replace(' ', 'T')
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw + 'T00:00:00+06:00'
    : /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw) ? raw : raw + '+06:00'
  const date = new Date(normalized)
  return Number.isNaN(date.getTime()) ? null : new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).format(date).replace(' ', 'T')
}

const subscriptionStatus = (payload: LedgerPayload) => {
  const value = payload.subscriptionStatus ?? payload.status
  if (!value) return null
  const upper = value.toUpperCase()
  return activeStatuses.has(upper) || inactiveStatuses.has(upper) ? upper : null
}

const eventKey = (payload: LedgerPayload, raw: string) => {
  const identity = [
    payload.subscriptionRequestId,
    payload.subscriptionId ?? payload.id,
    payload.paymentId,
    subscriptionStatus(payload),
    payload.paymentStatus,
    payload.trxId ?? payload.transactionId,
    payload.dueDate,
    payload.nextPaymentDate,
  ].filter((value) => value !== null && value !== undefined && value !== '').join('|')
  if (identity) return identity.slice(0, 160)
  return `raw:${createHash('sha256').update(raw).digest('hex')}`
}

const findTransaction = async (payload: LedgerPayload) => {
  const requestId = payload.subscriptionRequestId ?? null
  const subscriptionId = numberValue(payload.subscriptionId ?? payload.id)
  const paymentId = numberValue(payload.paymentId)
  const result = await sql`
    select * from subscription_subscriptions
    where (${requestId}::text is not null and "subscriptionRequestId" = ${requestId})
       or (${subscriptionId}::integer is not null and "SubscriptionID" = ${subscriptionId})
       or (${paymentId}::integer is not null and "paymentId" = ${paymentId})
    order by id desc limit 1
  `
  return result[0] ?? null
}

const applyPayload = async (transaction: any, payload: LedgerPayload, receivedAt: Date, db: any = sql, verified = true) => {
  const status = subscriptionStatus(payload)
  const inactive = status ? inactiveStatuses.has(status) : null
  const active = status ? activeStatuses.has(status) : null
  const currentlyCancelled = ['CANCELLED','CANCELED','UNREGISTERED'].includes(String(transaction.status ?? '').toUpperCase())
  const paid = ['SUCCEEDED_PAYMENT', 'SUCCEEDED', 'SUCCESS', 'PAID', 'COMPLETED'].includes(String(payload.paymentStatus ?? '').toUpperCase())
  const applyActive = (active === true || paid) && inactive !== true && !currentlyCancelled
  const paymentId = numberValue(payload.paymentId)
  const subscriptionId = numberValue(payload.subscriptionId ?? payload.id)
  const dueDate = dateValue(payload.dueDate)
  const nextPaymentDate = dateValue(payload.nextPaymentDate)
  const cancelledAt = status === 'CANCELLED' ? dateValue(payload.timeStamp) ?? dateValue(receivedAt instanceof Date ? receivedAt.toISOString() : receivedAt) : null

  const newStatus = inactive === true ? status : applyActive ? (status ?? 'SUCCEEDED') : null

  await db`
    update subscription_subscriptions
    set status = case
          when ${newStatus}::text is not null
            and (${inactive === true} or upper(coalesce(status,'')) not in ('CANCELLED','CANCELED','UNREGISTERED'))
            then ${newStatus}::text
          else status
        end,
        active = case
          when ${inactive === true} then false
          when ${applyActive} and upper(coalesce(status,'')) not in ('CANCELLED','CANCELED','UNREGISTERED') then true
          else active
        end,
        expired = case
          when ${status === 'EXPIRED'} then true
          when ${inactive === true || applyActive} then false
          else expired
        end,
        payer = case when regexp_replace(${typeof payload.payer === 'string' ? payload.payer : null}::text,'[^0-9]','','g')
          ~ '^(880)?0?1[3-9][0-9]{8}$' then ${typeof payload.payer === 'string' ? payload.payer : null}::text else payer end,
        "paymentStatus" = coalesce(${payload.paymentStatus?.toUpperCase() ?? null}::text, "paymentStatus"),
        "paymentId" = coalesce(${paymentId}::bigint, "paymentId"),
        "SubscriptionID" = coalesce(${subscriptionId}::bigint, "SubscriptionID"),
        "subscriptionReference" = coalesce(${payload.subscriptionReference ?? null}::text, "subscriptionReference"),
        last_payment = case when ${paid} then coalesce(${dueDate}::text::timestamp, last_payment) else last_payment end,
        next_payment = case when ${paid} then coalesce(${nextPaymentDate}::text::timestamp, next_payment) else next_payment end,
        "cancelledBy" = coalesce(${payload.cancelledBy ?? null}::text, "cancelledBy"),
        "cancelledTime" = coalesce(${cancelledAt}::text::timestamp, "cancelledTime"),
        verified = true,
        updated_at = (now() at time zone 'Asia/Dhaka')
    where id = ${transaction.id}
  `
  await campaignConversion(transaction, payload, verified, db)
  return applyActive
}

/** Records one payment event idempotently (same EventKey = same event). */
export const recordLedgerEvent = async (payload: LedgerPayload, raw: string = JSON.stringify(payload)) => {
  const key = eventKey(payload, raw)
  const existing = await sql`
    select "ProcessedAt" from subscription_webhook_events where "EventKey" = ${key} limit 1
  `

  if (existing[0]) {
    const transaction = await findTransaction(payload)
    if (transaction && inactiveStatuses.has(subscriptionStatus(payload) ?? '')) await applyPayload(transaction, payload, new Date())
    if (transaction) await creditSubscriptionReferral(transaction, payload)
    if (transaction) await enqueueAdConversions(transaction, payload)
    return { accepted: true, duplicate: true, matched: Boolean(transaction), eventKey: key }
  }

  const receivedAt = new Date()
  const transaction = await findTransaction(payload)
  const status = subscriptionStatus(payload)
  try {
    await sql.begin(async (tx) => {
      await tx`
        insert into subscription_webhook_events
          ("EventKey", "SubscriptionRequestId", "SubscriptionId", "PaymentId", "SubscriptionStatus",
           "PaymentStatus", "TransactionId", "DueDate", "NextPaymentDate", "ReceivedAt", "ProcessedAt", "PayloadJson")
        values
          (${key}::text, ${payload.subscriptionRequestId ?? null}::text, ${numberValue(payload.subscriptionId ?? payload.id)}::int,
           ${numberValue(payload.paymentId)}::int, ${status ?? null}::text, ${payload.paymentStatus ?? null}::text,
           ${payload.trxId ?? payload.transactionId ?? null}::text, ${dateValue(payload.dueDate)}::text::timestamp,
           ${dateValue(payload.nextPaymentDate)}::text::timestamp,
           (now() at time zone 'Asia/Dhaka'),
           case when ${Boolean(transaction)} then (now() at time zone 'Asia/Dhaka') else null end,
           ${raw}::jsonb)
      `
      if (!transaction) return false
      const active = await applyPayload(transaction, payload, receivedAt, tx)
      await creditSubscriptionReferral(transaction, payload, tx)
      return active
    })
  } catch (error: any) {
    if (error?.code === '23505') {
      const duplicateTransaction = await findTransaction(payload)
      if (duplicateTransaction && inactiveStatuses.has(status ?? '')) {
        await applyPayload(duplicateTransaction, payload, new Date())
      }
      if (duplicateTransaction) await creditSubscriptionReferral(duplicateTransaction, payload)
      return { accepted: true, duplicate: true, matched: Boolean(duplicateTransaction), eventKey: key }
    }
    throw error
  }

  if (transaction) {
    await enqueueAdConversions(transaction, { ...payload, received_at: receivedAt })
  }
  return { accepted: true, duplicate: false, matched: Boolean(transaction), eventKey: key }
}
