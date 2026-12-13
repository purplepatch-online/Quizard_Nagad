import { winnerWhitelistFilter, winnerSubscription } from '../lib/winnerEligibility'
import sql from '../db'
import type { Sql } from 'postgres'
import {ensurePrizeSettlement,persistPrizeAwards} from './winnerPrizeAwards'

const DEFAULT_EVENT_IDS = [34, 75, 149, 150]
const DEFAULT_WINNER_LIMIT = 50
const kanaanFromGazaEventId = () => {
  const configured=Number(process.env.KANAAN_FROM_GAZA_EVENT_ID)
  return Number.isInteger(configured)&&configured>0?configured:157
}

export type DailyWinnerJobOptions = {
  date?: string
  eventIds?: number[]
  portalId?: number
  limit?: number
  autoApprove?: boolean
}

type DailyWinnerJobResult = {
  date: string
  events: Array<{ eventId: number; portalId: number; fetched: number; inserted: number }>
}

const dhakaDate = (offsetDays = 0) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Dhaka',
}).format(new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000))

const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value)

const configuredEvents = () => {
  const configured = String(process.env.DAILY_WINNER_EVENT_IDS ?? '').split(',')
    .map((value) => Number(value.trim()))
    .filter((value) => Number.isInteger(value) && value > 0)
  return [...new Set([...(configured.length ? configured : DEFAULT_EVENT_IDS), kanaanFromGazaEventId()])]
}

/**
 * Freeze official daily winners into the Django-compatible history table.
 * The operation is idempotent: rerunning a date/event replaces that frozen
 * slice and rebuilds the same ranking from the source summaries.
 */
export const runDailyWinnerJob = async (options: DailyWinnerJobOptions = {}, database: Pick<Sql, 'begin'> = sql): Promise<DailyWinnerJobResult> => {
  const date = options.date ?? dhakaDate(-1)
  if (!isDate(date)) throw new Error('date must use YYYY-MM-DD format')

  const eventIds = options.eventIds?.length ? options.eventIds
    : process.env.DAILY_WINNER_EVENT_IDS?.trim() ? configuredEvents()
    : await database.begin(async tx => {
        const events = await tx`
          select distinct q.event_id
          from quizapp_quizplaysummery q
          join cms_rules r on r.id = q.event_id
          where q.date = ${date}::date
            and q.is_valid = true
        `
        return events.map(row => Number(row.event_id))
      })
  const portalId = Number(options.portalId ?? 0)
  const limit = DEFAULT_WINNER_LIMIT
  const results: DailyWinnerJobResult['events'] = []
  const winnerStatus = options.autoApprove === true ? 2 : 1

  for (const eventId of eventIds) {
    const portalFilter = portalId > 0 ? sql`and q.portal_id = ${portalId}` : sql``
    const portalInsertFilter = portalId > 0 ? sql`and portal_id = ${portalId}` : sql``
    const awardDeletePortalFilter = portalId > 0 ? sql`and h.portal_id = ${portalId}` : sql``
    const rows = await database.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtextextended(${`daily-winners:${date}:${eventId}`}, 0))`
      await tx`delete from quiz_winner_awards a using quizapp_dailywinnerhistorytemp h
        where a.winner_type='daily' and a.winner_id=h.id and h.date=${date}::date and h.event_id=${eventId}
          and h.status=1 and h.legacy_published=false ${awardDeletePortalFilter}`
      // Rebuild pending candidates, preserving every completed admin decision.
      await tx`
        delete from quizapp_dailywinnerhistorytemp
        where date = ${date}::date
          and event_id = ${eventId}
          and status = 1
          and legacy_published = false
          ${portalInsertFilter}
      `

      const inserted=await tx`
        with eligible as (
          select q.id, q.msisdn, q.user_id, q.event_id, q.portal_id,
                 q.category, q.right_count, q.time_taken, q.created_at,
                 coalesce(case when upper(trim(coalesce(q.payer, ''))) not in ('', 'N/A', 'NA', 'NULL') then trim(q.payer) end, subscription.payer, 'N/A') as payer,
                 coalesce(nullif(q."serviceType", ''), 'Daily') as service_type,
                 subscription.id as subscription_id,
                 row_number() over (
                   partition by q.portal_id,
                     regexp_replace(regexp_replace(q.msisdn, '^880', ''), '^0', '')
                   order by q.right_count desc,
                            q.time_taken asc nulls last,
                            q.created_at asc nulls last,
                            q.id asc
                 ) as attempt_rank
          from quizapp_quizplaysummery q
          join cms_rules r on r.id = q.event_id
          left join lateral (
            ${winnerSubscription('q')}
          ) subscription on true
          where q.event_id = ${eventId}
            and q.date = ${date}::date
            and q.is_valid = true
            and q.right_count >= coalesce(r.passing_score, 0)
            and nullif(q.msisdn, '') is not null
            ${winnerWhitelistFilter('q')}
            and subscription.id is not null
            and not exists (
              select 1 from quizapp_dailywinnerhistorytemp decision
              where decision.date = ${date}::date
                and decision.event_id = q.event_id and decision.portal_id = q.portal_id
                and decision.status in (-1, 0)
                and regexp_replace(regexp_replace(decision.msisdn, '^880', ''), '^0', '') =
                    regexp_replace(regexp_replace(q.msisdn, '^880', ''), '^0', '')
            )
            ${portalFilter}
        ), ranked as (
          select *, row_number() over (
            partition by event_id, portal_id
            order by right_count desc,
                     time_taken asc nulls last,
                     created_at asc nulls last,
                     id asc
          ) as serial_no
          from eligible
          where attempt_rank = 1
        )
        insert into quizapp_dailywinnerhistorytemp
          (msisdn, payer, event_id, service_type, category, right_count, selection_category,selection_rank,
           time_taken, serial_no, user_id, subscription_id, webhook_id, date,
           status, created_at, updated_at, portal_id)
        select msisdn, payer, event_id, service_type, category, right_count, 'daily_top',serial_no,
               time_taken, serial_no, user_id, subscription_id, 0, ${date}::date,
               ${winnerStatus}, (now() at time zone 'Asia/Dhaka'),
               (now() at time zone 'Asia/Dhaka'), portal_id
        from ranked
        where serial_no <= ${limit}
          and not exists (
            select 1
            from quizapp_dailywinnerhistorytemp approved
            where approved.date = ${date}::date
              and approved.event_id = ranked.event_id
              and approved.portal_id = ranked.portal_id
              and (approved.status in (2, 3) or (approved.status = 1 and approved.legacy_published = true))
              and regexp_replace(regexp_replace(approved.msisdn, '^880', ''), '^0', '') =
                  regexp_replace(regexp_replace(ranked.msisdn, '^880', ''), '^0', '')
          )
        order by serial_no
        returning id,event_id,portal_id,serial_no,selection_category,selection_rank
      `
      if(eventId===kanaanFromGazaEventId()){
        const grouped=new Map<number,any[]>()
        for(const row of inserted){const key=Number(row.portal_id);grouped.set(key,[...(grouped.get(key)||[]),row])}
        for(const [awardPortal,awardRows] of grouped){
          const settlement=await ensurePrizeSettlement(tx,'daily',eventId,awardPortal,date,date)
          await persistPrizeAwards(tx,settlement.id,'daily',awardRows)
        }
      }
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

  return { date, events: results }
}

export const getPreviousDhakaDate = () => dhakaDate(-1)
