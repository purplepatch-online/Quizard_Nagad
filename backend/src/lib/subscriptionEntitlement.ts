type SubscriptionState = {
  status?: unknown
  active?: unknown
  expired?: unknown
  paymentStatus?: unknown
  total_paid?: unknown
  last_paid_at?: unknown
}

const flag = (value: unknown) => value === true || value === 1 || String(value ?? '').trim().toLowerCase() === 'true' || value === '1'

/** Matches Django backend behavior:
 * - When a user subscribes with bKash, a mandate is created with status = 'SUCCEEDED'.
 * - Even if the initial debit fails due to insufficient wallet balance (paymentStatus = 'FAILED_PAYMENT', total_paid = 0),
 *   Django grants subscription entitlement (isSubscribe = True) allowing the player to participate in the quiz.
 * - However, winner selection and prize disbursement strictly require paymentStatus = 'SUCCEEDED_PAYMENT'
 *   (enforced by winnerEligibility.ts / winnerPaymentCoverageQuery).
 * - Terminal provider statuses (CANCELLED, EXPIRED, etc.) or incomplete checkouts (PENDING, INITIALIZED) are denied
 *   unless they have a valid payment coverage.
 */
export function isSubscriptionEntitled(subscription: SubscriptionState | null | undefined): boolean {
  if (!subscription || flag(subscription.expired)) return false
  const status = String(subscription.status ?? '').trim().toUpperCase()
  const paymentStatus = String(subscription.paymentStatus ?? '').trim().toUpperCase()

  if (['CANCELLED', 'CANCELED', 'EXPIRED', 'UNREGISTERED', 'REJECTED', 'FAILED', 'PENDING', 'INITIALIZED', ''].includes(status)) {
    if (paymentStatus === 'SUCCEEDED_PAYMENT' || paymentStatus === 'SUCCEEDED') return true
    return false
  }

  if (status === 'SUCCEEDED' || status === 'SUCCESS') return true
  return (status === 'REGISTERED' || status === 'ACTIVE') && flag(subscription.active)
}
