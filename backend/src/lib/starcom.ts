import { createHmac } from 'node:crypto'

export const STARCOM_ENDPOINT = 'https://rtb.adzoic.com/t/conv/s2s'
export const STARCOM_PID = 'f5a524eb-f721-4f19-a602-45bf5a7f8963'
export const STARCOM_WINDOW_MS = 7 * 86400000
export const STARCOM_DELIVERY_MS = 86400000

export function starcomCampaignIds(env: NodeJS.ProcessEnv = process.env) {
  return [...new Set((env.STARCOM_QCIDS || '').split(',').map(v => Number(v.trim()))
    .filter(id => Number.isSafeInteger(id) && id > 0))]
}

export function starcomCampaign(qcid: unknown, env: NodeJS.ProcessEnv = process.env) {
  return /^\d+$/.test(String(qcid)) && starcomCampaignIds(env).includes(Number(qcid))
}

// URL-safe opaque text is never trimmed, decoded a second time, or truncated.
export function starcomClick(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 512
    && /^[A-Za-z0-9._~!$&'()*+,;=:@%/?-]+$/.test(value)
}

export function starcomInstant(value: unknown): number {
  if (value instanceof Date) return value.getTime()
  if (typeof value !== 'string' || !value) return NaN
  const raw = value.replace(' ', 'T')
  return Date.parse(/(?:Z|[+-]\d\d:?\d\d)$/i.test(raw) ? raw : `${raw}+06:00`)
}

export function buildStarcomConversion(subscription: any, payment: any, now = Date.now()) {
  const a = subscription.request_data?.starcom
  if (!a || !starcomCampaign(a.qcid) || !starcomClick(a.click_id)) return null
  if (Number(subscription.company_id) !== 15 || !subscription.user_id) return null
  if (subscription.campaign_id && Number(subscription.campaign_id) !== Number(a.qcid)) return null
  if (String(payment.paymentStatus).toUpperCase() !== 'SUCCEEDED_PAYMENT') return null
  // The gateway's firstPayment flag can be false on an actual first charge.
  // Persisted all-game payment history determines first-paid eligibility.
  if (/renew/i.test(String(payment.paymentType || payment.transactionType || '')) || payment.isRenewal === true) return null
  // A numeric paymentId is not a bKash trxID. Never substitute it.
  const order = payment.trxId ?? payment.trxID ?? payment.transactionId
  if (typeof order !== 'string' || !order.trim()) return null
  const amount = Number(payment.paidAmount ?? payment.amount)
  if (!Number.isFinite(amount) || amount <= 0 || String(subscription.currency || 'BDT').toUpperCase() !== 'BDT') return null
  const clicked = starcomInstant(a.clicked_at)
  const paid = starcomInstant(payment.paymentExecuteTime || payment.paymentTime || payment.trxDate || payment.timeStamp || payment.received_at)
  if (!Number.isFinite(clicked) || !Number.isFinite(paid) || paid < clicked || paid - clicked > STARCOM_WINDOW_MS || paid > now + 60000) return null
  return { payload: { pid: STARCOM_PID, click_id: a.click_id, event: 'subscribe', val: amount,
    cur: 'BDT', order_id: order, user_id: String(subscription.user_id) }, paidAt: paid }
}

export class StarcomDeliveryError extends Error {
  constructor(public retryable: boolean, public status: number | null, message: string) { super(message) }
}

export async function sendStarcom(body: string, secret: string, transport: typeof fetch = fetch) {
  const signature = createHmac('sha256', secret).update(body, 'utf8').digest('hex')
  let response: Response
  try {
    response = await transport(STARCOM_ENDPOINT, { method: 'POST', redirect: 'error',
      headers: { 'Content-Type': 'application/json', 'X-Signature': `sha256=${signature}` },
      body, signal: AbortSignal.timeout(10000) })
  } catch { throw new StarcomDeliveryError(true, null, 'Network failure or timeout') }
  if (response.status !== 200) {
    throw new StarcomDeliveryError(response.status >= 500, response.status, `HTTP ${response.status}`)
  }
  // A received 200 is terminal even if its receipt is malformed: never resend it.
  const result = await response.json().catch(() => null)
  return { status: 200, conversionId: result?.status === 'ok' && typeof result?.conversion_id === 'string'
    && result.conversion_id.length > 0 ? result.conversion_id : null }
}

export function starcomRetrySeconds(attempt: number) {
  return [60, 300, 1800, 7200][Math.min(Math.max(attempt - 1, 0), 3)]
}
