import { createHash, randomUUID } from 'node:crypto'
import type { Context } from 'hono'
import sql from '../db'

type ActivityLogBody = {
  msisdn?: string | number | null
  page_name?: string | null
  source_url?: string | null
  useragent?: string | null
  cid?: string | null
  company?: number | string | null
}

const normalizeMsisdn = (value: unknown) => {
  if (value === null || value === undefined) return null

  let number = String(value).replace(/\D/g, '')
  if (!number) return null
  if (number.startsWith('880')) number = `0${number.slice(3)}`
  if (!number.startsWith('0') && number.length === 10) number = `0${number}`
  return number
}

const hashMsisdn = (value: unknown) => {
  const normalized = normalizeMsisdn(value)
  if (!normalized) return null
  return createHash('sha256').update(normalized).digest('hex')
}

const getCompany = (value: unknown) => {
  if (value === null || value === undefined || value === '') return null
  const company = Number(value)
  return Number.isInteger(company) ? company : null
}

export const createUserActivityLog = async (c: Context) => {
  try {
    const request: ActivityLogBody = await c.req.json<ActivityLogBody>().catch(() => ({} as ActivityLogBody))
    const fullEventName = request.page_name?.trim() || 'Activity'
    // InternalAnalyticsEvent.EventName is varchar(120). Preserve the full client
    // label in the JSON payload while keeping the indexed name column bounded.
    const eventName = fullEventName.slice(0, 120)
    const company = getCompany(request.company)
    const createdAt = new Date(Date.now() + 6 * 60 * 60 * 1000)
    const eventId = `internal_${randomUUID().replaceAll('-', '')}`
    const responseId = Math.floor(10_000_000 + Math.random() * 90_000_000)
    const payload = JSON.stringify({
      source_url: request.source_url ?? null,
      user_agent: request.useragent ?? null,
      campaign_id: request.cid ?? null,
      source: 'frontend_activity_log',
      ...(fullEventName.length > 120 ? { event_name_full: fullEventName.slice(0, 8000) } : {}),
    })

    const inserted = await sql`
      insert into internal_analytics_events
        ("EventId", "EventName", "EventTime", "HashedMsisdn", "PortalId", "PayloadJson", "CreatedAt")
      values
        (${eventId}, ${eventName}, (now() at time zone 'Asia/Dhaka'), ${hashMsisdn(request.msisdn)},
         ${company}, ${payload}, (now() at time zone 'Asia/Dhaka'))
      returning "Id"
    `

    const forwardedIp = c.req.header('x-forwarded-for')?.split(',')[0]?.trim()
    const ip = forwardedIp || c.req.header('x-real-ip') || '127.0.0.1'

    return c.json({
      id: responseId,
      msisdn: request.msisdn ?? null,
      date: createdAt.toISOString().slice(0, 10),
      source_url: request.source_url ?? '',
      page_name: request.page_name ?? '',
      cid: request.cid ?? null,
      useragent: request.useragent ?? '',
      count: null,
      ip,
      company: company ?? 15,
      created_at: createdAt.toISOString().replace('Z', ''),
    }, 201)
  } catch (error) {
    console.error('Activity log failed:', error)
    return c.json({ error: 'Unable to save activity log' }, 500)
  }
}
