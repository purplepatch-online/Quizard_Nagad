import sql from '../db'
import { invalidateContentCache } from '../controllers/contentControllers'

// One shot: invoked by scripts/publish-scheduled-content.sh, never by server startup.
export const publishDueContent = async (database: any = sql) => {
  const rows = await database.begin(async (tx: any) => {
    const [lock] = await tx`select pg_try_advisory_xact_lock(156701, 1) as acquired`
    if (!lock.acquired) return []
    return tx`
      update quizard_content_items
      set status = 'published', published_at = scheduled_at, scheduled_at = null,
          updated_at = (now() at time zone 'Asia/Dhaka')
      where status = 'draft' and scheduled_at is not null
        and scheduled_at <= (now() at time zone 'Asia/Dhaka')
      returning id, slug
    `
  })
  if (rows.length) await invalidateContentCache()
  return { published: rows.length }
}
