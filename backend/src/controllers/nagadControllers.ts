import type { Context } from 'hono'
import { nagadSubscriptions } from '../lib/nagad/subscriptions'

const frontendUrl = () => (process.env.FRONTEND_URL || 'http://localhost:3004').replace(/\/$/, '')

/** Parses the callback query, tolerating an HTML-escaped "&amp;" (seen in copied redirect URLs). */
export const parseCallbackQuery = (rawUrl: string) => {
  const index = rawUrl.indexOf('?')
  const raw = index >= 0 ? rawUrl.slice(index + 1) : ''
  const params = new URLSearchParams(raw.replace(/&amp;/gi, '&'))
  const query: Record<string, string> = {}
  for (const [key, value] of params) query[key.toLowerCase()] = value
  return query
}

/**
 * Nagad redirects the player's browser here after its consent / OTP / PIN pages (guide 5.5).
 * The player then lands on the frontend /status page, which re-checks the real state with the backend.
 */
export const nagadCallback = async (c: Context) => {
  const target = new URL(`${frontendUrl()}/status`)
  try {
    const result = await nagadSubscriptions().handleCallback(parseCallbackQuery(c.req.url))
    if (!result) {
      console.warn('[nagad] callback for an unknown payment or merchant')
      target.searchParams.set('status', 'FAILED')
      return c.redirect(target.toString())
    }
    target.searchParams.set('status', result.outcome)
    target.searchParams.set('eventId', String(result.sub.event_id))
    target.searchParams.set('service_type', result.sub.service_type)
    target.searchParams.set('subscription_request_id', result.sub.subscription_request_id)
    return c.redirect(target.toString())
  } catch (error: any) {
    console.error('[nagad] callback failed', { message: error?.message })
    target.searchParams.set('status', 'FAILED')
    return c.redirect(target.toString())
  }
}
