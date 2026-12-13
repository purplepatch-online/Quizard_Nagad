import { randomUUID } from 'node:crypto'

/** Separate scheduler locks and completion markers between staging and live. */
export const winnerJobKey = (job: string, period: string) => {
  const namespace = (process.env.WINNER_JOB_NAMESPACE ?? 'default').trim().toLowerCase()
  const safeNamespace = namespace.replace(/[^a-z0-9_-]/g, '-') || 'default'
  return `quizard:${safeNamespace}:job:${job}:${period}`
}

export const isWinnerJobDue = (hour: number, minute: number, runHour: number, runMinute: number) =>
  Number.isInteger(runHour) && runHour >= 0 && runHour <= 23
  && Number.isInteger(runMinute) && runMinute >= 0 && runMinute <= 59
  && hour * 60 + minute >= runHour * 60 + runMinute

type SchedulerRedis = {
  get(key: string): Promise<string | null>
  set(key: string, value: string, options: { NX?: boolean; EX: number }): Promise<string | null>
  eval(script: string, options: { keys: string[]; arguments: string[] }): Promise<unknown>
}

export async function runWinnerJobOnce(redis: SchedulerRedis, key: string, completionTtl: number, job: () => Promise<unknown>) {
  const completedKey = key + ':completed'
  if (await redis.get(completedKey)) return false
  const token = randomUUID()
  if (!await redis.set(key, token, { NX: true, EX: 600 })) return false
  try {
    if (await redis.get(completedKey)) return false
    await job()
    await redis.set(completedKey, '1', { EX: completionTtl })
    return true
  } finally {
    // Only release our lease; failures can retry on the next scheduler poll.
    await redis.eval("if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end", {
      keys: [key], arguments: [token],
    })
  }
}
