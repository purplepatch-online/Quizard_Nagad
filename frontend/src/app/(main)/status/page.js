import { redirect } from 'next/navigation'

/**
 * Nagad's callback sends the player here (backend /nagad/callback -> /status?status=...).
 * The home page shows the result: it re-checks the payment with the backend before showing
 * success, so the query string alone never unlocks a game.
 */
const KEEP = ['status', 'subscription_request_id', 'service_type', 'eventId']
const STATUSES = new Set(['SUCCEEDED', 'PENDING', 'CANCELLED', 'FAILED'])

export default async function StatusPage({ searchParams }) {
  const query = await searchParams
  const params = new URLSearchParams()
  for (const key of KEEP) {
    const value = query?.[key]
    if (typeof value === 'string' && value) params.set(key, value)
  }
  if (!STATUSES.has(params.get('status'))) params.set('status', 'FAILED')
  redirect(`/?${params.toString()}`)
}
