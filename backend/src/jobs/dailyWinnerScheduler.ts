import { getRedisClient } from '../lib/quizSessionStore'
import { getPreviousDhakaDate, runDailyWinnerJob } from './dailyWinnerJob'
import { getPreviousDhakaWeek, runWeeklyWinnerJob } from './weeklyWinnerJob'
import { isWinnerJobDue, runWinnerJobOnce, winnerJobKey } from './winnerSchedulerPolicy'

const schedulerEnabled = process.env.ENABLE_DAILY_WINNER_SCHEDULER !== 'false'
const runHour = Number(process.env.DAILY_WINNER_RUN_HOUR ?? 4)
const runMinute = Number(process.env.DAILY_WINNER_RUN_MINUTE ?? 30)
const weeklySchedulerEnabled = process.env.ENABLE_WEEKLY_WINNER_SCHEDULER !== 'false'
const weeklyRunHour = Number(process.env.WEEKLY_WINNER_RUN_HOUR ?? 5)
const weeklyRunMinute = Number(process.env.WEEKLY_WINNER_RUN_MINUTE ?? 30)
let running = false

const dhakaParts = () => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date())
  return {
    hour: Number(parts.find((part) => part.type === 'hour')?.value ?? -1),
    minute: Number(parts.find((part) => part.type === 'minute')?.value ?? -1),
  }
}

const runIfDue = async () => {
  if (!schedulerEnabled || running) return
  const now = dhakaParts()
  if (!isWinnerJobDue(now.hour, now.minute, runHour, runMinute)) return

  const winnerDate = getPreviousDhakaDate()
  const lockKey = winnerJobKey('daily-winners:v2', winnerDate)
  running = true
  try {
    const redis = await getRedisClient()
    await runWinnerJobOnce(redis, lockKey, 24 * 60 * 60, async () => {
      const result = await runDailyWinnerJob({ date: winnerDate, autoApprove: true })
      console.log('[daily-winners:completed]', result)
    })
  } catch (error) {
    console.error('[daily-winners:failed]', error)
  } finally {
    running = false
  }
}

const runWeeklyIfDue = async () => {
  if (!weeklySchedulerEnabled || running) return
  const now = dhakaParts()
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date())
  const isThursday = new Date(`${today}T00:00:00Z`).getUTCDay() === 4
  if (!isThursday || !isWinnerJobDue(now.hour, now.minute, weeklyRunHour, weeklyRunMinute)) return

  const range = getPreviousDhakaWeek()
  const lockKey = winnerJobKey('weekly-winners:v2', range.weekStartDate)
  running = true
  try {
    const redis = await getRedisClient()
    await runWinnerJobOnce(redis, lockKey, 8 * 24 * 60 * 60, async () => {
      const result = await runWeeklyWinnerJob({ ...range, autoApprove: true })
      console.log('[weekly-winners:completed]', result)
    })
  } catch (error) {
    console.error('[weekly-winners:failed]', error)
  } finally {
    running = false
  }
}

export const startDailyWinnerScheduler = () => {
  if (!schedulerEnabled && !weeklySchedulerEnabled) return
  const interval = Math.max(15, Number(process.env.DAILY_WINNER_POLL_SECONDS ?? 30)) * 1000
  void runIfDue()
  void runWeeklyIfDue()
  setInterval(() => void runIfDue(), interval)
  setInterval(() => void runWeeklyIfDue(), interval)
  if (schedulerEnabled) console.log(`[daily-winners:scheduler] enabled at ${String(runHour).padStart(2, '0')}:${String(runMinute).padStart(2, '0')} Asia/Dhaka`)
  if (weeklySchedulerEnabled) {
    console.log(`[weekly-winners:scheduler] enabled Thursday at ${String(weeklyRunHour).padStart(2, '0')}:${String(weeklyRunMinute).padStart(2, '0')} Asia/Dhaka`)
  }
}
