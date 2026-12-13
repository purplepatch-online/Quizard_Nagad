import sql from '../db'
import { renewalConfig } from '../lib/nagad/config'
import { nagadSubscriptions } from '../lib/nagad/subscriptions'

/**
 * Two recurring jobs, every 15 minutes:
 * - nagad-renewal-reminders: the SMS the day before each renewal.
 * - nagad-renewals: settles unknown charges, then charges every due renewal or retry.
 * Each job holds a Postgres advisory lock while it runs, so two runs (or two backend copies on the same
 * database) never overlap. A failed run is not retried: the next run 15 minutes later picks the work up.
 * Run the renewals in ONE environment only per set of Nagad tokens, or renewals could be charged twice.
 */

const LOCKS = { 'nagad-renewal-reminders': 7_241_301, 'nagad-renewals': 7_241_302 } as const
type JobName = keyof typeof LOCKS

export const runExclusive = async <T>(name: JobName, work: () => Promise<T>): Promise<T | 'skipped'> => {
  const connection = await sql.reserve()
  try {
    const [{ locked }] = await connection`select pg_try_advisory_lock(${LOCKS[name]}) as locked`
    if (!locked) return 'skipped'
    try {
      return await work()
    } finally {
      await connection`select pg_advisory_unlock(${LOCKS[name]})`
    }
  } finally {
    connection.release()
  }
}

export const runNagadJobsOnce = async () => {
  const service = nagadSubscriptions()
  try {
    const reminders = await runExclusive('nagad-renewal-reminders', () => service.sendReminders())
    if (reminders !== 'skipped' && reminders > 0) console.log(`[nagad-jobs] reminders sent: ${reminders}`)
  } catch (error: any) {
    console.error('[nagad-jobs] nagad-renewal-reminders failed', { message: error?.message })
  }
  try {
    const charged = await runExclusive('nagad-renewals', () => service.renewDue())
    if (charged !== 'skipped' && charged > 0) console.log(`[nagad-jobs] renewals attempted: ${charged}`)
  } catch (error: any) {
    console.error('[nagad-jobs] nagad-renewals failed', { message: error?.message })
  }
}

let timer: ReturnType<typeof setInterval> | null = null

export const startNagadRenewalScheduler = () => {
  const config = renewalConfig()
  if (!config.enabled || process.env.NODE_ENV === 'test' || timer) return
  const everyMs = Math.max(1, config.intervalMinutes) * 60_000
  console.log(`[nagad-jobs] reminders and renewals every ${config.intervalMinutes} minutes`)
  setTimeout(() => void runNagadJobsOnce(), 30_000)
  timer = setInterval(() => void runNagadJobsOnce(), everyMs)
}
