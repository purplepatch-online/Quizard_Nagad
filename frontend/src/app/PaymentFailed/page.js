import { redirect } from 'next/navigation'

/** The old failure link keeps working. */
export default function OldPaymentFailed() {
  redirect('/payment-failed')
}
