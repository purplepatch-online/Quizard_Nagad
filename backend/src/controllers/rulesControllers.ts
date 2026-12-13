import type { Context } from 'hono'
import sql from '../db'

const optionalPositiveInt = (value: string | undefined) => {
  if (value === undefined || value === '') return null
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : NaN
}

export const getRules = async (c: Context) => {
  const portal = optionalPositiveInt(c.req.query('portal')) ?? 15
  const eventId = optionalPositiveInt(c.req.query('event_id'))
  const eventFilter = c.req.query('is_event')
  const isEvent = eventFilter === undefined || eventFilter === ''
    ? true
    : !['false', '0', 'no'].includes(eventFilter.trim().toLowerCase())

  if (!Number.isInteger(portal) || (eventId !== null && !Number.isInteger(eventId))) {
    return c.json({ error: 'portal and event_id must be positive integers.' }, 400)
  }

  const rules = await sql`
    select * from cms_rules
    where lower(status) = 'active'
      and is_event = ${isEvent}
      and (company_id = ${portal} or company_id is null)
      and (${eventId}::integer is null or id = ${eventId})
    order by id desc
  `
  // postgres-js returns BIGINT columns as strings; the frontend compares
  // rule.id strictly against parseInt(eventId), so serialize it as a number.
  return c.json(rules.map((rule) => ({ ...rule, id: Number(rule.id) })))
}

export const getCategoryRules = async (c: Context) => {
  const portal = optionalPositiveInt(c.req.query('portal')) ?? 15
  if (!Number.isInteger(portal)) return c.json({ error: 'portal must be a positive integer.' }, 400)
  const rules = await sql`
    select * from cms_rules
    where lower(status) = 'active' and is_event = false
      and (company_id = ${portal} or company_id is null)
    order by id desc
  `
  return c.json(rules.map((rule) => ({ ...rule, id: Number(rule.id) })))
}
