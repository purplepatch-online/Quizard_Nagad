import { createHash } from 'node:crypto'
import type { Sql } from 'postgres'
import defaultSql from '../db'
import { getRedisClient } from './quizSessionStore'

export type ContentClickOptions = {
  contentId: number
  visitorId?: string | null
}

export const getDhakaDateString = (date: Date = new Date()): string => {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

export const hashVisitorFingerprint = (input: string): string => {
  return createHash('sha256').update(input.trim()).digest('hex').slice(0, 32)
}

/**
 * Record a content click in Redis using high-throughput atomic operations.
 * - Sub-millisecond write latency.
 * - HyperLogLog tracks distinct daily readers with ~12KB memory footprint.
 */
export const recordContentClickInRedis = async (
  options: ContentClickOptions,
  providedRedis?: any,
) => {
  const contentId = Math.floor(Number(options.contentId))
  if (!Number.isSafeInteger(contentId) || contentId <= 0) {
    throw new Error('Invalid content id')
  }

  const redis = providedRedis || (await getRedisClient())
  const dhakaDate = getDhakaDateString()
  const visitorId = options.visitorId ? String(options.visitorId).trim() : null

  const dailyPendingKey = `quizard:content:daily:pending:${dhakaDate}`
  const dirtyDatesKey = 'quizard:content:dirty_dates'
  const uniquesKey = `quizard:content:uniques:${dhakaDate}:${contentId}`

  const multi = redis.multi()
  multi.hIncrBy(dailyPendingKey, String(contentId), 1)
  multi.sAdd(dirtyDatesKey, dhakaDate)

  if (visitorId) {
    multi.pfAdd(uniquesKey, visitorId)
    // Keep daily unique HyperLogLog for 14 days to prevent stale keys accumulating
    multi.expire(uniquesKey, 14 * 86400)
  }

  await multi.exec()

  return {
    success: true,
    contentId,
    reportDate: dhakaDate,
  }
}

const DRAIN_HASH_LUA = `
local key = KEYS[1]
local data = redis.call('HGETALL', key)
if #data > 0 then
  redis.call('DEL', key)
end
return data
`

/**
 * Flushes buffered click deltas from Redis into PostgreSQL daily rollups.
 * Safe for distributed execution with an atomic lease lock and transactional rollback.
 */
export const flushContentClicksToPostgres = async (
  sql: Sql = defaultSql,
  providedRedis?: any,
) => {
  const redis = providedRedis || (await getRedisClient())
  const lockKey = 'quizard:content:flush_lock'
  const lockAcquired = await redis.set(lockKey, 'locked', { NX: true, EX: 25 })
  if (!lockAcquired) {
    return { flushedItems: 0, totalClicks: 0, skipped: true }
  }

  try {
    const dirtyDatesKey = 'quizard:content:dirty_dates'
    const dates: string[] = await redis.sMembers(dirtyDatesKey)
    if (!dates || dates.length === 0) {
      return { flushedItems: 0, totalClicks: 0, skipped: false }
    }

    let flushedItems = 0
    let totalClicks = 0
    const todayDhaka = getDhakaDateString()

    for (const date of dates) {
      const dailyPendingKey = `quizard:content:daily:pending:${date}`
      
      // Atomically read and delete the pending delta hash via Lua
      const rawEntries = (await redis.eval(DRAIN_HASH_LUA, {
        keys: [dailyPendingKey],
        arguments: [],
      })) as string[]

      if (!rawEntries || rawEntries.length === 0) {
        if (date !== todayDhaka) {
          await redis.sRem(dirtyDatesKey, date)
        }
        continue
      }

      // Convert [k1, v1, k2, v2] to a Map
      const deltas = new Map<number, number>()
      for (let i = 0; i < rawEntries.length; i += 2) {
        const id = Number(rawEntries[i])
        const count = Number(rawEntries[i + 1])
        if (Number.isSafeInteger(id) && Number.isFinite(count) && count > 0) {
          deltas.set(id, count)
        }
      }

      if (deltas.size === 0) continue

      // Retrieve unique counts for each content item
      const itemUniques = new Map<number, number>()
      for (const id of deltas.keys()) {
        const uniquesKey = `quizard:content:uniques:${date}:${id}`
        try {
          const count = await redis.pfCount(uniquesKey)
          itemUniques.set(id, Number(count) || 0)
        } catch {
          itemUniques.set(id, 0)
        }
      }

      try {
        await sql.begin(async (tx) => {
          for (const [contentId, delta] of deltas.entries()) {
            const uniques = itemUniques.get(contentId) ?? 0

            // 1. Pre-aggregated daily rollup row (strictly Dhaka calendar date)
            await tx`
              insert into quizard_content_metrics_daily
                (content_item_id, report_date, click_count, unique_visitors, updated_at, created_at)
              values
                (${contentId}, ${date}::date, ${delta}, ${uniques}, (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka'))
              on conflict (content_item_id, report_date) do update
              set click_count = quizard_content_metrics_daily.click_count + excluded.click_count,
                  unique_visitors = greatest(quizard_content_metrics_daily.unique_visitors, excluded.unique_visitors),
                  updated_at = (now() at time zone 'Asia/Dhaka')
            `

            // 2. Denormalized lifetime counter on quizard_content_items
            await tx`
              update quizard_content_items
              set click_count = click_count + ${delta},
                  updated_at = (now() at time zone 'Asia/Dhaka')
              where id = ${contentId}
            `

            flushedItems += 1
            totalClicks += delta
          }
        })
      } catch (txError) {
        console.error(`[content-click:flush] error committing rollups for ${date}`, txError)
        // Re-buffer deltas back to Redis so clicks are never lost
        const restoreMulti = redis.multi()
        for (const [contentId, delta] of deltas.entries()) {
          restoreMulti.hIncrBy(dailyPendingKey, String(contentId), delta)
        }
        restoreMulti.sAdd(dirtyDatesKey, date)
        await restoreMulti.exec()
        throw txError
      }

      if (date !== todayDhaka) {
        await redis.sRem(dirtyDatesKey, date)
      }
    }

    return { flushedItems, totalClicks, skipped: false }
  } finally {
    await redis.del(lockKey)
  }
}
