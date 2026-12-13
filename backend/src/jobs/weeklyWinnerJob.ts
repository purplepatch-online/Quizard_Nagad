import { winnerWhitelistFilter, winnerSubscription } from '../lib/winnerEligibility'
import sql from '../db'
import type { Sql } from 'postgres'
import { weeklyWinnerScoringCtes } from '../lib/weeklyWinnerScoring'
import {ensurePrizeSettlement,persistPrizeAwards,type PrizeWinnerRow} from './winnerPrizeAwards'

// Fixed cash prize selections apply only to Kanaan theke Gaza (event 157 by default).
const kanaanFromGazaEventId = () => {
  const configured=Number(process.env.KANAAN_FROM_GAZA_EVENT_ID)
  return Number.isInteger(configured)&&configured>0?configured:157
}
const defaultEventIds = () => [75, 149, 150, kanaanFromGazaEventId()]
const DEFAULT_WINNER_LIMIT = 10

export type WeeklyWinnerJobOptions = {
  weekStartDate?: string
  weekEndDate?: string
  eventIds?: number[]
  portalId?: number
  limit?: number
  autoApprove?: boolean
}

type WeeklyWinnerJobResult = {
  weekStartDate: string
  weekEndDate: string
  events: Array<{ eventId: number; portalId: number; fetched: number; inserted: number }>
}

const dhakaDate = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Dhaka',
}).format(new Date())

const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value)

const configuredEvents = () => {
  const configured = String(process.env.WEEKLY_WINNER_EVENT_IDS ?? '').split(',')
    .map((value) => Number(value.trim()))
    .filter((value) => Number.isInteger(value) && value > 0)
  return [...new Set([...(configured.length ? configured : defaultEventIds()), kanaanFromGazaEventId()])]
}

const addDays = (value: string, days: number) => {
  const date = new Date(`${value}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/**
 * The legacy Quizard weekly window is Thursday through Wednesday.
 * Return the last fully completed window in Bangladesh time.
 */
export const getPreviousDhakaWeek = (referenceDate = dhakaDate()) => {
  const date = new Date(`${referenceDate}T00:00:00Z`)
  const day = date.getUTCDay() // Sunday = 0, Thursday = 4
  const currentWeekStartOffset = (day - 4 + 7) % 7
  const currentWeekStart = addDays(referenceDate, -currentWeekStartOffset)
  const weekStart = addDays(currentWeekStart, -7)
  const weekEnd = addDays(weekStart, 6)
  return { weekStartDate: weekStart, weekEndDate: weekEnd }
}

export const getCurrentDhakaWeek = (referenceDate = dhakaDate()) => {
  const date = new Date(`${referenceDate}T00:00:00Z`)
  const day = date.getUTCDay()
  const currentWeekStartOffset = (day - 4 + 7) % 7
  const weekStartDate = addDays(referenceDate, -currentWeekStartOffset)
  return { weekStartDate, weekEndDate: addDays(weekStartDate, 6) }
}

export const runWeeklyWinnerJob = async (options: WeeklyWinnerJobOptions = {}, database: Pick<Sql, 'begin'> = sql): Promise<WeeklyWinnerJobResult> => {
  const defaultRange = getPreviousDhakaWeek()
  const weekStartDate = options.weekStartDate ?? defaultRange.weekStartDate
  const weekEndDate = options.weekEndDate ?? addDays(weekStartDate, 6)
  if (!isDate(weekStartDate) || !isDate(weekEndDate)) {
    throw new Error('weekStartDate and weekEndDate must use YYYY-MM-DD format')
  }

  const eventIds = options.eventIds?.length ? options.eventIds
    : process.env.WEEKLY_WINNER_EVENT_IDS?.trim() ? configuredEvents()
    : await database.begin(async tx => {
        const events = await tx`
          select distinct q.event_id
          from quizapp_quizplaysummery q
          join cms_rules r on r.id = q.event_id
          where q.date between ${weekStartDate}::date and ${weekEndDate}::date
            and q.is_valid = true
        `
        return events.map(row => Number(row.event_id))
      })
  const portalId = Number(options.portalId ?? 0)
  const limit = Math.min(Math.max(Number(options.limit ?? DEFAULT_WINNER_LIMIT), 1), 100)
  const targetEventId=kanaanFromGazaEventId()
  const results: WeeklyWinnerJobResult['events'] = []
  const winnerStatus = options.autoApprove === true ? 2 : 1

  for (const eventId of eventIds) {
    const portalFilter = portalId > 0 ? sql`and q.portal_id = ${portalId}` : sql``
    const portalInsertFilter = portalId > 0 ? sql`and portal_id = ${portalId}` : sql``
    const awardDeletePortalFilter = portalId > 0 ? sql`and h.portal_id = ${portalId}` : sql``
    const rows = await database.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtextextended(${`weekly-winners:${weekStartDate}:${weekEndDate}:${eventId}`}, 0))`
      await tx`delete from quiz_winner_awards a using quizapp_weeklywinnerhistorytemp h
        where a.winner_type='weekly' and a.winner_id=h.id and h.week_start_date=${weekStartDate}::date
          and h.week_end_date=${weekEndDate}::date and h.event_id=${eventId}
          and h.status=1 and h.legacy_published=false ${awardDeletePortalFilter}`
      // Rebuild pending candidates, preserving every completed admin decision.
      await tx`
        delete from quizapp_weeklywinnerhistorytemp
        where week_start_date = ${weekStartDate}::date
          and week_end_date = ${weekEndDate}::date
          and event_id = ${eventId}
          and status = 1
          and legacy_published = false
          ${portalInsertFilter}
      `

      const eligibleAttempts = sql`
          select q.id, q.user_id, q.msisdn, q.event_id, q.portal_id,
                 coalesce(case when upper(trim(coalesce(q.payer, ''))) not in ('', 'N/A', 'NA', 'NULL') then trim(q.payer) end, valid_sub.payer, 'N/A') as payer,
                 q.category, q.right_count, q.time_taken, q.date, q.created_at,
                 q."serviceType",
                 r.question_set, r.allocated_time, r.passing_score
          from quizapp_quizplaysummery q
          join cms_rules r on r.id = q.event_id
          left join lateral (
            ${winnerSubscription('q')}
          ) valid_sub on true
          where q.event_id = ${eventId}
            and q.date >= ${weekStartDate}::date
            and q.date <= ${weekEndDate}::date
            and q.is_valid = true
            and nullif(q.msisdn, '') is not null
            ${winnerWhitelistFilter('q')}
            and valid_sub.id is not null
            and not exists (
              select 1 from quizapp_weeklywinnerhistorytemp decision
              where decision.week_start_date = ${weekStartDate}::date
                and decision.week_end_date = ${weekEndDate}::date
                and decision.event_id = q.event_id and decision.portal_id = q.portal_id
                and decision.status in (-1, 0)
                and regexp_replace(regexp_replace(decision.msisdn, '^880', ''), '^0', '') =
                    regexp_replace(regexp_replace(q.msisdn, '^880', ''), '^0', '')
            )
            ${portalFilter}
      `

      const settlement=eventId===targetEventId
        ?await ensurePrizeSettlement(tx,'weekly',eventId,portalId>0?portalId:15,weekStartDate,weekEndDate)
        :null
      const selectionCtes=eventId===targetEventId?sql`newcomers as (
          select r.event_id,r.portal_id,r.user_id,r.normalized_msisdn,row_number() over(order by r.serial_no) as newcomer_rank
          from ranked r
          where r.serial_no>3 and not exists (
            select 1 from quizapp_weeklywinnerhistorytemp prior
            where prior.event_id=r.event_id and prior.portal_id=r.portal_id
              and prior.week_start_date<${weekStartDate}::date
              and (prior.status in (2,3) or prior.legacy_published=true)
              and (prior.user_id=r.user_id or regexp_replace(regexp_replace(prior.msisdn,'^880',''),'^0','')=r.normalized_msisdn)
          )
        ),
        selected_newcomers as (
          select n.event_id,n.portal_id,n.user_id,n.normalized_msisdn,'weekly_newcomer'::text as selection_category,n.newcomer_rank::int as selection_rank
          from newcomers n where n.newcomer_rank<=3
        ),
        random_pool as (
          select r.event_id,r.portal_id,r.user_id,r.normalized_msisdn,row_number() over(order by md5(${String(settlement?.policy.selectionSeed??'')}||r.normalized_msisdn||r.portal_id::text),r.serial_no) as random_rank
          from ranked r
          where not exists(select 1 from ranked top3 where top3.event_id=r.event_id and top3.portal_id=r.portal_id and top3.serial_no<=3 and top3.normalized_msisdn=r.normalized_msisdn)
            and not exists(select 1 from selected_newcomers n where n.event_id=r.event_id and n.portal_id=r.portal_id and n.normalized_msisdn=r.normalized_msisdn)
        ),
        selected_people as (
          select r.event_id,r.portal_id,r.user_id,r.normalized_msisdn,'weekly_top'::text as selection_category,r.serial_no::int as selection_rank
          from ranked r where r.serial_no<=3
          union all select * from selected_newcomers
          union all
          select p.event_id,p.portal_id,p.user_id,p.normalized_msisdn,'weekly_random'::text,p.random_rank::int from random_pool p where p.random_rank<=4
        )`:sql`selected_people as (
          select r.event_id,r.portal_id,r.user_id,r.normalized_msisdn,'weekly_ranked'::text as selection_category,r.serial_no::int as selection_rank
          from ranked r where r.serial_no<=${limit}
        )`

      const inserted=await tx`
        with ${weeklyWinnerScoringCtes(eligibleAttempts)},
        ${selectionCtes},
        selected as (
          select r.*,s.selection_category,s.selection_rank
          from ranked r join selected_people s using(event_id,portal_id,user_id,normalized_msisdn)
        )
        insert into quizapp_weeklywinnerhistorytemp
          (msisdn, payer, event_id, service_type, category, right_count,selection_category,selection_rank,
           time_taken, serial_no, user_id, status, week_start_date,
           week_end_date, portal_id, created_at)
        select msisdn, payer, event_id, service_type, category, right_count,selection_category,selection_rank,
               time_taken, serial_no, user_id, ${winnerStatus}, ${weekStartDate}::date,
               ${weekEndDate}::date, portal_id,
               (now() at time zone 'Asia/Dhaka')
        from selected
        where not exists (
            select 1
            from quizapp_weeklywinnerhistorytemp approved
            where approved.week_start_date = ${weekStartDate}::date
              and approved.week_end_date = ${weekEndDate}::date
              and approved.event_id = selected.event_id
              and approved.portal_id = selected.portal_id
              and (approved.status in (2, 3) or (approved.status = 1 and approved.legacy_published = true))
              and regexp_replace(regexp_replace(approved.msisdn, '^880', ''), '^0', '') =
                  selected.normalized_msisdn
          )
        order by serial_no
        returning id,event_id,portal_id,serial_no,selection_category,selection_rank
      `
      if(settlement)await persistPrizeAwards(tx,settlement.id,'weekly',Array.from(inserted) as PrizeWinnerRow[])
      return inserted
    })

    const grouped = new Map<number, number>()
    for (const row of rows) {
      const key = Number(row.portal_id ?? 0)
      grouped.set(key, (grouped.get(key) ?? 0) + 1)
    }
    if (!grouped.size) grouped.set(portalId, 0)
    for (const [resultPortalId, count] of grouped) {
      results.push({ eventId, portalId: resultPortalId, fetched: count, inserted: count })
    }
  }

  return { weekStartDate, weekEndDate, events: results }
}
