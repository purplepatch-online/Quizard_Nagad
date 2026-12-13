import type { Context } from 'hono'
import { createHash } from 'node:crypto'
import sql from '../db'

/** Record an article page load immediately, once per browser/article/Dhaka day. */
export const recordContentRead = async (c: Context) => {
  c.header('Cache-Control', 'no-store')
  const body = await c.req.json().catch(() => null)
  if (!body || typeof body.visitorId !== 'string' || !/^[a-zA-Z0-9_-]{16,100}$/.test(body.visitorId)) {
    return c.json({ error: 'A valid persistent visitorId is required.' }, 400)
  }
  const reader = createHash('sha256').update(body.visitorId).digest('hex')
  try {
    const result = await sql.begin(async tx => {
      const [item] = await tx`select id, (now() at time zone 'Asia/Dhaka')::date::text as report_date
        from quizard_content_items where slug=${c.req.param('slug')!} and status='published' limit 1`
      if (!item) return null
      const rows = await tx`insert into quizard_content_reads(content_item_id,report_date,reader_hash,created_at)
        values(${item.id},${item.report_date}::date,${reader},(now() at time zone 'Asia/Dhaka'))
        on conflict do nothing returning content_item_id`
      if (rows.length) await tx`update quizard_content_items set read_count=read_count+1 where id=${item.id}`
      return { counted: rows.length>0, reportDate:item.report_date }
    })
    if (!result) return c.json({error:'Published content not found.'},404)
    return c.json({ok:true,...result})
  } catch (error) {
    console.error('[content:read] recording failed',error)
    return c.json({error:'Unable to record read. Please retry.'},503)
  }
}
