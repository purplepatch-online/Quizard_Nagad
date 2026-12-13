import { resolvedRule } from '../analytics/rules'
import sql from '../db'
import { selectionMode } from './questionSelectionPolicy'

const legacyServices: Record<number, string> = { 34: 'Daily', 75: 'Sports', 149: 'BCS', 150: 'Tournament', 157: 'Tournament' }
let snapshot: any[] | null = null
let expires = 0
let pending: Promise<any[]> | null = null
let generation = 0

export const invalidateEventCatalog = () => { generation++; snapshot = null; expires = 0; pending = null }

export const getEventCatalog = async (portal = 15): Promise<any[]> => {
  if (portal !== 15) return loadCatalog(portal)
  if (snapshot && Date.now() < expires) return snapshot
  if (!pending) {
    const version = generation
    const request: Promise<any[]> = loadCatalog(portal).then(rows => {
      if (version === generation) { snapshot = rows; expires = Date.now() + 60000 }
      return rows
    }).finally(() => { if (pending === request) pending = null })
    pending = request
  }
  return pending
}

const loadCatalog = async (portal: number) => {
  const rows = await sql`
    select id, events, event_type, status, is_event, company_id, banner_url,
      round, question_set, passing_score, allocated_time, round_xp, category, language,
      "leaderboardDuration", "termsConditions", prize1, prize2, prize3, theme,
      subscription_price, subscription_currency, subscription_frequency, subscription_service_type,
      coalesce(to_jsonb(cms_rules)->'prize_policy','{}'::jsonb) as prize_policy,
      to_jsonb(cms_rules)->>'current_rule_version_id' as rule_version_id,
      to_char(sdate, 'YYYY-MM-DD') as sdate, to_char(edate, 'YYYY-MM-DD') as edate
    from cms_rules where is_event = true and (company_id = ${portal} or company_id is null)
    order by id desc
  `
  return rows.map(rule => ({ ...resolvedRule(rule), id: Number(rule.id), company_id: Number(rule.company_id || portal),
    question_selection_mode: selectionMode(rule.theme, process.env.QUIZ_QUESTION_SELECTION_MODE),
    subscription_service_type: String(rule.subscription_service_type || legacyServices[Number(rule.id)] || `Event-${rule.id}`),
  }))
}

export const dhakaToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
export const playableEvent = (rule: any, today = dhakaToday()) => rule?.status === 'active' && (!rule.sdate || rule.sdate <= today) && (!rule.edate || rule.edate >= today)
