import sql from '../src/db'
import { closeRedisClient } from '../src/lib/quizSessionStore'
import { publishDueContent } from '../src/jobs/contentPublisher'
try {
  console.log('[content-publish:cron]', await publishDueContent())
} catch (error: any) {
  console.error('[content-publish:cron] failed', { code: error?.code, message: error?.message })
  process.exitCode = 1
} finally {
  await sql.end({ timeout: 5 })
  // Cache invalidation may have opened Redis; do not leave the cron process alive.
  await closeRedisClient()
}
