import { createHash } from 'node:crypto'
import type { Context } from 'hono'
import sql from '../db'
import { getAuthenticatedUser } from './authControllers'

const allowedEvents = new Set(['ViewContent', 'Lead', 'InitiateCheckout'])

type MetaEventBody = {
  eventName?: string
  eventId?: string
  msisdn?: string | null
  provider?: string | null
  serviceType?: string | null
  value?: number | null
  currency?: string | null
  portal?: number | null
  campaign?: string | null
  eventSourceUrl?: string | null
  fbp?: string | null
  fbc?: string | null
}

const text = (value: unknown, max: number) => {
  const result = String(value ?? '').trim()
  return result ? result.slice(0, max) : null
}

const hashMsisdn = (value: unknown) => {
  const digits = String(value ?? '').replace(/\D/g, '')
  if (!digits) return null
  let normalized = digits
  if (normalized.startsWith('880')) normalized = `0${normalized.slice(3)}`
  if (!normalized.startsWith('0') && normalized.length === 10) normalized = `0${normalized}`
  return createHash('sha256').update(normalized).digest('hex')
}

export const trackMetaEvent = async (c: Context) => {
  let body: MetaEventBody
  try {
    body = await c.req.json<MetaEventBody>()
  } catch {
    return c.json({ message: 'Invalid JSON body.' }, 400)
  }

  const requestedEventName = text(body.eventName, 100)
  const eventName = requestedEventName
    ? [...allowedEvents].find((candidate) => candidate.toLowerCase() === requestedEventName.toLowerCase()) ?? null
    : null
  const eventId = text(body.eventId, 100)
  if (!eventName || !allowedEvents.has(eventName)) return c.json({ message: 'Unsupported Meta event.' }, 400)
  if (!eventId) return c.json({ message: 'Event ID is required.' }, 400)
  if (body.value !== null && body.value !== undefined && (!Number.isFinite(Number(body.value)) || Number(body.value) < 0)) {
    return c.json({ message: 'Value must be a valid non-negative number.' }, 400)
  }

  const user = await getAuthenticatedUser(c)
  const sourceUrl = text(body.eventSourceUrl, 500) ?? text(c.req.header('Origin'), 500)
  const payload = {
    event_source_url: sourceUrl,
    portal: body.portal ?? null,
    campaign: text(body.campaign, 160),
    fbp: text(body.fbp, 160),
    fbc: text(body.fbc, 160),
    client_ip_address: text(c.req.header('x-forwarded-for') ?? c.req.header('x-real-ip'), 80),
    client_user_agent: text(c.req.header('user-agent'), 500),
  }
  const hashedMsisdn = hashMsisdn(body.msisdn ?? user?.username)

  try {
    const accepted = await sql.begin(async (tx) => {
      const existing = await tx`select 1 from analytics_events where "EventId" = ${eventId} limit 1`
      if (existing[0]) return false

      await tx`
        insert into analytics_events
          ("EventId", "EventName", "HashedMsisdn", "Provider", "ServiceType", "Value", "Currency", "EventTime", "PayloadJson", "Status", "Attempts", "CreatedAt", "UpdatedAt")
        values
            (${eventId}, ${eventName}, ${hashedMsisdn}, ${text(body.provider, 50)}, ${text(body.serviceType, 50)}, ${body.value == null ? null : Number(body.value)}, ${text(body.currency, 3)}, (now() at time zone 'Asia/Dhaka'), ${JSON.stringify(payload)}, 'PENDING', 0, (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka'))
      `
      await tx`
        insert into internal_analytics_events
          ("EventId", "EventName", "EventTime", "UserId", "HashedMsisdn", "PortalId", "Value", "Currency", "ServiceType", "Source", "PayloadJson", "CreatedAt")
        values
          (${eventId}, ${eventName}, (now() at time zone 'Asia/Dhaka'), ${user?.id ?? null}, ${hashedMsisdn}, ${body.portal ?? null}, ${body.value == null ? null : Number(body.value)}, ${text(body.currency, 3)}, ${text(body.serviceType, 50)}, 'meta', ${JSON.stringify(payload)}, (now() at time zone 'Asia/Dhaka'))
      `
      return true
    })

    return c.json({ accepted, eventId })
  } catch (error: any) {
    // A concurrent request may win the unique EventId constraint. It is still an idempotent duplicate.
    if (String(error?.code) === '23505') return c.json({ accepted: false, eventId })
    console.error('Meta analytics event failed:', error)
    return c.json({ message: 'Unable to record Meta event.' }, 500)
  }
}
