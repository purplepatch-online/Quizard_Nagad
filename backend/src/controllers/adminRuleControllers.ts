import type { Context } from 'hono'
import sql from '../db'
import { requireAdmin } from '../lib/requestAuth'
import { getEventCatalog, invalidateEventCatalog } from '../lib/eventCatalog'

const fields: Record<string, string[]> = {
  events: ['events'], event_type: ['eventType', 'event_type'], round: ['round'], question_set: ['questionSet', 'question_set'],
  passing_score: ['passingScore', 'passing_score'], allocated_time: ['allocatedTime', 'allocated_time'],
  round_xp: ['roundXp', 'round_xp'],
  banner_url: ['bannerUrl', 'banner_url'], status: ['status'], language: ['language'],
  sdate: ['sDate', 'sdate'], edate: ['eDate', 'edate'], leaderboardDuration: ['leaderboardDuration'],
  termsConditions: ['termsConditions'], prize1: ['prize1'], prize2: ['prize2'], prize3: ['prize3'], category: ['category'], theme: ['theme'],
  subscription_price: ['subscriptionPrice', 'subscription_price'], subscription_currency: ['subscriptionCurrency', 'subscription_currency'],
  subscription_frequency: ['subscriptionFrequency', 'subscription_frequency'], subscription_service_type: ['subscriptionServiceType', 'subscription_service_type'],
}
export function validateRule(body: any, current: any = {}) {
  const result: Record<string, any> = { ...current }
  for (const [column, aliases] of Object.entries(fields)) {
    const key = aliases.find(key => Object.hasOwn(body, key))
    if (key) result[column] = body[key]
  }
  for (const column of ['round', 'question_set', 'passing_score', 'allocated_time', 'round_xp']) {
    // Existing callers and older rules may not send the optional XP setting.
    // Match the database default so unrelated edits remain valid.
    if (column === 'round_xp' && result[column] === undefined) result[column] = 10
    result[column] = Number(result[column])
    if (!Number.isSafeInteger(result[column]) || result[column] < (['passing_score', 'round_xp'].includes(column) ? 0 : 1)) throw new Error(`${column} must be a valid ${['passing_score', 'round_xp'].includes(column) ? 'non-negative' : 'positive'} integer.`)
  }
  if (result.passing_score > result.question_set) throw new Error('Passing score cannot exceed question count.')
  if (result.question_set > 1000) throw new Error('Question count cannot exceed 1000.')
  result.events = String(result.events || '').trim()
  if (!result.events || result.events.length > 200) throw new Error('Quiz name is required (maximum 200 characters).')
  result.status = String(result.status).toLowerCase()
  if (!['active', 'inactive'].includes(result.status)) throw new Error('Status must be active or inactive.')
  result.event_type = String(result.event_type || '').trim()
  if (!['tournament', 'daily', 'event'].includes(result.event_type.toLowerCase()) && (!current.id || current.event_type !== result.event_type)) throw new Error('Choose Tournament, Daily, or Event gameplay.')
  for (const column of ['sdate', 'edate']) {
    const value = result[column] || null
    if (value && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00+06:00`)) || new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(`${value}T00:00:00+06:00`)) !== value)) throw new Error('Enter valid Bangladesh calendar dates.')
    result[column] = value
  }
  if (result.sdate && result.edate && result.sdate > result.edate) throw new Error('End date must be on or after start date.')
  const categories = result.category || []
  if (!Array.isArray(categories) || categories.some((id: any) => !Number.isSafeInteger(Number(id)) || Number(id) < 1)) throw new Error('Categories must contain positive IDs.')
  result.category = JSON.stringify([...new Set(categories.map(Number))])
  result.subscription_price = result.subscription_price === '' || result.subscription_price == null ? null : Number(result.subscription_price)
  if (result.subscription_price != null && (!Number.isFinite(result.subscription_price) || result.subscription_price < 0)) throw new Error('Subscription price must be non-negative.')
  result.subscription_currency = String(result.subscription_currency || 'BDT').toUpperCase()
  if (!/^[A-Z]{3}$/.test(result.subscription_currency)) throw new Error('Currency must be a three-letter code.')
  result.subscription_frequency = String(result.subscription_frequency || 'WEEKLY').toUpperCase()
  if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(result.subscription_frequency)) throw new Error('Invalid subscription frequency.')
  result.subscription_service_type = String(result.subscription_service_type || '').trim() || null
  if (result.subscription_service_type && !/^[a-zA-Z0-9_-]{1,50}$/.test(result.subscription_service_type)) throw new Error('Invalid subscription service name.')
  for (const column of ['prize1', 'prize2', 'prize3', 'banner_url', 'language', 'leaderboardDuration', 'theme']) {
    result[column] = result[column] == null ? '' : String(result[column])
    if (result[column].length > 2000) throw new Error(`${column} is too long.`)
  }
  if (result.banner_url && !(/^(https?:\/\/|\/[^/])/.test(result.banner_url))) throw new Error('Banner must be an http(s) URL or local /path.')
  if (result.theme) {
    try {
      const theme = JSON.parse(result.theme)
      if (typeof theme !== 'object' || !theme || Array.isArray(theme) || (theme.color && !/^#[0-9a-f]{6}$/i.test(theme.color)) || (theme.order != null && (!Number.isSafeInteger(theme.order) || theme.order < 0))) throw new Error()
      if (theme.questionSelectionMode != null && !['adaptive', 'balanced', 'random'].includes(theme.questionSelectionMode)) throw new Error()
    } catch { throw new Error('Presentation requires a valid color, non-negative display order, and adaptive, balanced, or random question selection.') }
  }
  return Object.entries(result).filter(([key]) => Object.hasOwn(fields, key)).map(([column, value]) => ({ column, value }))
}
const parameter = (column: string, index: number) => `$${index + 1}${['sdate', 'edate'].includes(column) ? '::text::date' : column === 'category' ? '::text::jsonb' : ''}`

export const saveRule = (create: boolean) => async (c: Context) => {
  const access = await requireAdmin(c)
  if (access.status !== 200) return c.json({ error: access.status === 401 ? 'Unauthorized' : 'Forbidden' }, access.status)
  const portal = Number(c.req.query('portalId') || 15)
  const id = Number(c.req.param('id'))
  if (!Number.isSafeInteger(portal) || portal < 1 || (!create && (!Number.isSafeInteger(id) || id < 1))) return c.json({ error: 'Invalid portal or rule ID.' }, 400)
  const current = create ? { event_type: 'Tournament', status: 'inactive', round: 2, question_set: 60, passing_score: 30, allocated_time: 180, round_xp: 10, language: 'Bengali' } :
    (await sql`select *, to_char(sdate, 'YYYY-MM-DD') as sdate, to_char(edate, 'YYYY-MM-DD') as edate from cms_rules where id=${id} and (company_id=${portal} or company_id is null) and is_event=true`)[0]
  if (!current) return c.json({ error: 'Rule not found.' }, 404)
  let changes: Array<{ column: string; value: any }>
  try { changes = validateRule(await c.req.json(), current) } catch (error: any) { return c.json({ error: error.message || 'Invalid rule.' }, 400) }
  try {
    const savedId = await sql.begin(async tx => {
      if (!create) {
        const assignments = changes.map(({ column }, i) => `"${column}"=${parameter(column, i)}`).join(', ')
        await tx.unsafe(`update cms_rules set ${assignments}, updated_at=(now() at time zone 'Asia/Dhaka') where id=$${changes.length + 1}`, [...changes.map(change => change.value), id])
        return id
      }
      const columns = changes.map(change => `"${change.column}"`).join(', ')
      const row = (await tx.unsafe(`insert into cms_rules (${columns}, company_id, user_id, is_event, created_at, updated_at)
        values (${changes.map(({ column }, i) => parameter(column, i)).join(', ')}, $${changes.length + 1}, $${changes.length + 2}, true, (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka')) returning id`, [...changes.map(change => change.value), portal, access.user.id]))[0]
      await tx`update cms_rules set subscription_service_type=coalesce(subscription_service_type, ${`Event-${row.id}`}) where id=${row.id}`
      return Number(row.id)
    })
    invalidateEventCatalog()
    const rule = (await getEventCatalog(portal)).find(rule => rule.id === savedId)
    return c.json({ success: true, id: savedId, rule }, create ? 201 : 200)
  } catch (error: any) {
    console.error('[rules] save failed', error)
    return c.json({ error: error.code === '22001' ? 'A field exceeds the database length limit.' : 'Could not save rule.' }, error.code === '22001' ? 400 : 500)
  }
}

export const deleteRule = async (c: Context) => {
  const access = await requireAdmin(c)
  if (access.status !== 200) return c.json({ error: access.status === 401 ? 'Unauthorized' : 'Forbidden' }, access.status)
  const portal = Number(c.req.query('portalId') || 15)
  const id = Number(c.req.param('id'))
  if (!Number.isSafeInteger(portal) || portal < 1 || !Number.isSafeInteger(id) || id < 1) {
    return c.json({ error: 'Invalid portal or rule ID.' }, 400)
  }
  const current = (await sql`select id, events from cms_rules where id=${id} and (company_id=${portal} or company_id is null) and is_event=true`)[0]
  if (!current) return c.json({ error: 'Rule not found.' }, 404)

  try {
    await sql`delete from cms_rules where id=${id}`
    invalidateEventCatalog()
    return c.json({ success: true, message: `Tournament #${id} deleted successfully.`, id })
  } catch (error: any) {
    console.error('[rules] delete failed', error)
    return c.json({ error: 'Could not delete tournament.' }, 500)
  }
}
