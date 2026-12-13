import type { Context } from 'hono'
import sql from '../db'
import { requireAdmin, limitParam } from '../lib/requestAuth'
import { validateContentJson, type NormalizedContent } from '../lib/contentValidation'
import { flushContentClicksToPostgres } from '../lib/contentClickStore'
import { getRedisClient } from '../lib/quizSessionStore'

const getCachedJson = async <T>(key: string): Promise<T | null> => {
  try {
    const client = await getRedisClient()
    const raw = await client.get(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

const setCachedJson = async (key: string, value: unknown, ttlSeconds: number) => {
  try {
    const client = await getRedisClient()
    await client.set(key, JSON.stringify(value), { EX: ttlSeconds })
  } catch {
    // Ignore cache failure
  }
}

export const invalidateContentCache = async (slug?: string) => {
  try {
    const client = await getRedisClient()
    if (slug) {
      await client.del(`quizard:content:story:${slug}`)
    }
    const feedKeys = await client.keys('quizard:content:feed:*')
    if (feedKeys.length) {
      await client.del(feedKeys)
    }
    await client.del('quizard:content:sitemap')
  } catch (err) {
    console.error('[content:cache] invalidation failed', err)
  }
}

const guard = async (c: Context) => {
  const access = await requireAdmin(c)
  if (access.status !== 200) return c.json({ error: access.status === 401 ? 'Unauthorized' : 'Forbidden' }, access.status)
  return null
}

const parseBody = async (c: Context) => {
  try { return await c.req.json<unknown>() } catch { return null }
}

const encodeCursor = (publishedAt: unknown, id: number) => Buffer.from(JSON.stringify({ publishedAt: String(publishedAt), id })).toString('base64url')
const decodeCursor = (value: string | undefined) => {
  if (!value) return null
  try {
    const parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'))
    if (!parsed.publishedAt || !Number.isInteger(Number(parsed.id))) return null
    return { publishedAt: String(parsed.publishedAt), id: Number(parsed.id) }
  } catch { return null }
}

const summary = (row: any, quizzes: any[], includeAnswers = false) => ({
  id: Number(row.id), slug: row.slug, title: row.title,
  categorySlug: row.category_slug || 'uncategorized',
  categoryTitle: row.category_title || null,
  nothi: row.nothi_markdown,
  frontImage: { title: row.image_title, sourceUrl: row.image_source_url, localPath: row.image_local_path, caption: row.image_caption },
  status: row.status,
  clickCount: Number(row.click_count || 0),
  readCount: Number(row.read_count || 0),
  publishedAt: row.published_at_local ?? row.published_at,
  scheduledAt: row.scheduled_at_local ?? row.scheduled_at,
  quizzes: quizzes.map((quiz) => ({
    id: Number(quiz.id), position: Number(quiz.position), question: quiz.question, options: quiz.options,
    ...(includeAnswers ? { correctAnswer: quiz.correct_answer, explanation: quiz.explanation } : {}),
  })),
})

const loadQuizzes = async (ids: number[], includeAnswers = false) => {
  if (!ids.length) return new Map<number, any[]>()
  const rows = includeAnswers
    ? await sql`select id, content_item_id, position, question, options, correct_answer, explanation from quizard_content_quizzes where content_item_id in ${sql(ids)} order by content_item_id, position`
    : await sql`select id, content_item_id, position, question, options from quizard_content_quizzes where content_item_id in ${sql(ids)} order by content_item_id, position`
  const grouped = new Map<number, any[]>()
  for (const row of rows) {
    const id = Number(row.content_item_id)
    grouped.set(id, [...(grouped.get(id) ?? []), row])
  }
  return grouped
}

// Bind naive Bangladesh timestamps as text so the driver never converts them to UTC.
const saveContent = async (content: NormalizedContent, status: 'draft' | 'published', scheduledAt: string | null = null) => sql.begin(async (tx) => {
  const row = (await tx`
    insert into quizard_content_items (slug, title, nothi_markdown, image_title, image_source_url, image_local_path, image_caption, category_slug, status, scheduled_at, published_at, created_at, updated_at)
    values (${content.slug}, ${content.title}, ${content.nothi}, ${content.image.title}, ${content.image.sourceUrl}, ${content.image.localPath}, ${content.image.caption}, ${content.categorySlug}, ${status}, ${scheduledAt}::text::timestamp, case when ${status} = 'published' then (now() at time zone 'Asia/Dhaka') else null end, (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka'))
    returning *, to_char(published_at, 'YYYY-MM-DD"T"HH24:MI:SS') as published_at_local,
      to_char(scheduled_at, 'YYYY-MM-DD"T"HH24:MI:SS') as scheduled_at_local
  `)[0]
  for (const quiz of content.quizzes) await tx`
    insert into quizard_content_quizzes (content_item_id, position, question, options, correct_answer, explanation, created_at, updated_at)
    values (${row.id}, ${quiz.position}, ${quiz.question}, ${tx.json(quiz.options)}, ${quiz.correctAnswer}, ${quiz.explanation}, (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka'))
  `
  return row
})

export const getContentFeed = async (c: Context) => {
  const limit = limitParam(c.req.query('limit'), 10, 10)
  const cursorParam = c.req.query('cursor')
  const cursor = decodeCursor(cursorParam)
  if (cursorParam && !cursor) return c.json({ error: 'Invalid cursor.' }, 400)

  const cacheKey = `quizard:content:feed:${limit}:${cursorParam || 'initial'}`
  const cached = await getCachedJson<any>(cacheKey)
  if (cached) return c.json(cached)

  // Bind the Dhaka-local cursor as text so the driver cannot serialize it as
  // a UTC Date. Preserve microseconds to paginate rows sharing the same second.
  const rows = cursor
    ? await sql`
        select i.id, i.slug, i.title, i.nothi_markdown, i.image_title, i.image_source_url, i.image_local_path, i.image_caption,
               i.category_slug, i.status, i.click_count, i.read_count,
               to_char(i.published_at, 'YYYY-MM-DD"T"HH24:MI:SS') as published_at_local,
               to_char(i.published_at, 'YYYY-MM-DD"T"HH24:MI:SS.US') as published_at_cursor,
               to_char(i.scheduled_at, 'YYYY-MM-DD"T"HH24:MI:SS') as scheduled_at_local,
               c.title as category_title
        from quizard_content_items i
        left join quizard_content_categories c on c.slug = i.category_slug
        where i.status = 'published' and (i.published_at, i.id) < (${cursor.publishedAt}::text::timestamp, ${cursor.id})
        order by i.published_at desc, i.id desc
        limit ${limit + 1}
      `
    : await sql`
        select i.id, i.slug, i.title, i.nothi_markdown, i.image_title, i.image_source_url, i.image_local_path, i.image_caption,
               i.category_slug, i.status, i.click_count, i.read_count,
               to_char(i.published_at, 'YYYY-MM-DD"T"HH24:MI:SS') as published_at_local,
               to_char(i.published_at, 'YYYY-MM-DD"T"HH24:MI:SS.US') as published_at_cursor,
               to_char(i.scheduled_at, 'YYYY-MM-DD"T"HH24:MI:SS') as scheduled_at_local,
               c.title as category_title
        from quizard_content_items i
        left join quizard_content_categories c on c.slug = i.category_slug
        where i.status = 'published'
        order by i.published_at desc, i.id desc
        limit ${limit + 1}
      `
  const hasMore = rows.length > limit
  const page = hasMore ? rows.slice(0, limit) : rows
  const quizzes = await loadQuizzes(page.map((row: any) => Number(row.id)), false)
  const items = page.map((row: any) => summary(row, quizzes.get(Number(row.id)) ?? [], false))
  const last = page[page.length - 1]
  const responseData = { items, nextCursor: hasMore && last ? encodeCursor(last.published_at_cursor, Number(last.id)) : null, hasMore }
  await setCachedJson(cacheKey, responseData, 120)
  return c.json(responseData)
}

export const getPublishedContentBySlug = async (c: Context) => {
  const slug = c.req.param('slug')?.trim()
  if (!slug) return c.json({ error: 'Content not found.' }, 404)

  const cacheKey = `quizard:content:story:${slug}`
  const cached = await getCachedJson<any>(cacheKey)
  if (cached) return c.json(cached)

  const row = (await sql`
    select i.id, i.slug, i.title, i.nothi_markdown, i.image_title, i.image_source_url, i.image_local_path, i.image_caption,
           i.category_slug, i.status, i.click_count, i.read_count,
           to_char(i.published_at, 'YYYY-MM-DD"T"HH24:MI:SS') as published_at_local,
           to_char(i.scheduled_at, 'YYYY-MM-DD"T"HH24:MI:SS') as scheduled_at_local,
           c.title as category_title
    from quizard_content_items i
    left join quizard_content_categories c on c.slug = i.category_slug
    where i.slug = ${slug} and i.status = 'published'
    limit 1
  `)[0]
  if (!row) return c.json({ error: 'Content not found.' }, 404)
  const quizzes = await loadQuizzes([Number(row.id)], false)
  const responseData = summary(row, quizzes.get(Number(row.id)) ?? [], false)
  await setCachedJson(cacheKey, responseData, 300)
  return c.json(responseData)
}

export const getContentSitemap = async (c: Context) => {
  const cacheKey = 'quizard:content:sitemap'
  const cached = await getCachedJson<any>(cacheKey)
  if (cached) return c.json(cached)

  const rows = await sql`
    select slug,
           to_char(coalesce(updated_at, published_at), 'YYYY-MM-DD"T"HH24:MI:SS') as last_modified
    from quizard_content_items
    where status = 'published'
    order by published_at desc
  `
  const result = {
    items: rows.map((r: any) => ({
      slug: r.slug,
      lastModified: r.last_modified,
    })),
    total: rows.length,
  }
  await setCachedJson(cacheKey, result, 3600)
  return c.json(result)
}

export const revealContentAnswer = async (c: Context) => {
  const contentId = Number(c.req.param('contentId'))
  const quizId = Number(c.req.param('quizId'))
  if (!Number.isInteger(contentId) || !Number.isInteger(quizId)) return c.json({ error: 'Invalid content or quiz id.' }, 400)
  const row = (await sql`select q.id, q.position, q.question, q.options, q.correct_answer, q.explanation from quizard_content_quizzes q join quizard_content_items i on i.id = q.content_item_id where q.id = ${quizId} and q.content_item_id = ${contentId} and i.status = 'published'`)[0]
  return row ? c.json({ id: Number(row.id), position: Number(row.position), question: row.question, options: row.options, correctAnswer: row.correct_answer, explanation: row.explanation }) : c.json({ error: 'Quiz answer not found.' }, 404)
}

export const getAdminContent = async (c: Context) => {
  const denied = await guard(c); if (denied) return denied
  const status = c.req.query('status')?.trim() || null
  const category = c.req.query('category')?.trim() || null
  const search = c.req.query('search')?.trim() || null
  const page = limitParam(c.req.query('page'), 1, 100000)
  const pageSize = limitParam(c.req.query('pageSize'), 20, 100)
  const offset = (page - 1) * pageSize
  const filters = sql`where (${status}::text is null or i.status = ${status}) and (${category}::text is null or i.category_slug = ${category}) and (${search}::text is null or i.title ilike ${search ? `%${search}%` : null})`
  const [rows, countRows] = await Promise.all([
    sql`select i.*, c.title as category_title, to_char(i.published_at, 'YYYY-MM-DD"T"HH24:MI:SS') as published_at_local, to_char(i.scheduled_at, 'YYYY-MM-DD"T"HH24:MI:SS') as scheduled_at_local from quizard_content_items i left join quizard_content_categories c on c.slug = i.category_slug ${filters} order by i.created_at desc, i.id desc limit ${pageSize} offset ${offset}`,
    sql`select count(*)::int as total from quizard_content_items i ${filters}`,
  ])
  const quizzes = await loadQuizzes(rows.map((row: any) => Number(row.id)))
  const total = Number(countRows[0]?.total || 0)
  return c.json({ items: rows.map((row: any) => summary(row, quizzes.get(Number(row.id)) ?? [], true)), page, pageSize, total, totalPages: Math.ceil(total / pageSize) })
}

const parseScheduledAt = (body: any) => {
  const value = body?.scheduled_at ?? body?.scheduledAt ?? null
  if (value === null || value === '') return { ok: true as const, value: null }
  if (typeof value !== 'string') return { ok: false as const }
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/)
  if (!match) return { ok: false as const }
  const [, year, month, day, hour, minute, second = '00'] = match
  const y = Number(year), m = Number(month), d = Number(day), h = Number(hour), min = Number(minute), sec = Number(second)
  const leapYear = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (y < 1 || m < 1 || m > 12 || d < 1 || d > daysInMonth[m - 1] || h > 23 || min > 59 || sec > 59) return { ok: false as const }
  const normalized = value.replace('T', ' ')
  return { ok: true as const, value: normalized }
}

export const createAdminContent = async (c: Context) => {
  const denied = await guard(c); if (denied) return denied
  const body = await parseBody(c)
  const scheduled = parseScheduledAt(body)
  if (!scheduled.ok) return c.json({ error: 'Invalid scheduled publish time. Use a Bangladesh local date and time.' }, 400)
  const parsed = validateContentJson(body)
  if (!parsed.ok) return c.json({ error: 'Invalid content JSON.', errors: parsed.errors }, 400)
  try {
    const row = await saveContent(parsed.content, 'draft', scheduled.value)
    await invalidateContentCache(parsed.content.slug)
    const quizzes = await loadQuizzes([Number(row.id)], true)
    return c.json(summary(row, quizzes.get(Number(row.id)) ?? [], true), 201)
  } catch (error: any) {
    if (error?.code === '23505') return c.json({ error: 'A content item with this title/slug already exists.' }, 409)
    console.error('[content] create failed', error)
    return c.json({ error: 'Could not save content.' }, 500)
  }
}

export const updateAdminContent = async (c: Context) => {
  const denied = await guard(c); if (denied) return denied
  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id) || id < 1) return c.json({ error: 'Invalid content id.' }, 400)
  const body = await parseBody(c)
  const scheduled = parseScheduledAt(body)
  if (!scheduled.ok) return c.json({ error: 'Invalid scheduled publish time. Use a Bangladesh local date and time.' }, 400)
  const parsed = validateContentJson(body)
  if (!parsed.ok) return c.json({ error: 'Invalid content JSON.', errors: parsed.errors }, 400)
  try {
    const row = await sql.begin(async (tx) => {
      const updated = (await tx`
        update quizard_content_items
        set slug = ${parsed.content.slug}, title = ${parsed.content.title}, nothi_markdown = ${parsed.content.nothi}, category_slug = ${parsed.content.categorySlug},
            image_title = ${parsed.content.image.title}, image_source_url = ${parsed.content.image.sourceUrl},
            image_local_path = ${parsed.content.image.localPath}, image_caption = ${parsed.content.image.caption}, scheduled_at = ${scheduled.value}::text::timestamp,
            status = case when ${scheduled.value}::text::timestamp is not null then 'draft' else status end,
            published_at = case when status = 'published' and ${scheduled.value}::text::timestamp is null then (now() at time zone 'Asia/Dhaka') else published_at end,
            updated_at = (now() at time zone 'Asia/Dhaka')
        where id = ${id}
        returning *, to_char(published_at, 'YYYY-MM-DD"T"HH24:MI:SS') as published_at_local,
          to_char(scheduled_at, 'YYYY-MM-DD"T"HH24:MI:SS') as scheduled_at_local
      `)[0]
      if (!updated) return null

      for (const quiz of parsed.content.quizzes) await tx`
        insert into quizard_content_quizzes (content_item_id, position, question, options, correct_answer, explanation, created_at, updated_at)
        values (${id}, ${quiz.position}, ${quiz.question}, ${tx.json(quiz.options)}, ${quiz.correctAnswer}, ${quiz.explanation}, (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka'))
        on conflict (content_item_id, position) do update
        set question = excluded.question, options = excluded.options, correct_answer = excluded.correct_answer,
            explanation = excluded.explanation, updated_at = (now() at time zone 'Asia/Dhaka')
      `
      await tx`delete from quizard_content_quizzes where content_item_id = ${id} and position > ${parsed.content.quizzes.length}`
      return updated
    })
    if (!row) return c.json({ error: 'Content not found.' }, 404)
    await invalidateContentCache(row.slug)
    const quizzes = await loadQuizzes([id], true)
    return c.json(summary(row, quizzes.get(id) ?? [], true))
  } catch (error: any) {
    if (error?.code === '23505') return c.json({ error: 'A content item with this title/slug already exists.' }, 409)
    console.error('[content] update failed', error)
    return c.json({ error: 'Could not update content.' }, 500)
  }
}

const updateStatus = async (c: Context, status: 'published' | 'draft' | 'archived') => {
  const denied = await guard(c); if (denied) return denied
  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id)) return c.json({ error: 'Invalid content id.' }, 400)
  const row = (await sql`update quizard_content_items set status = ${status}, published_at = case when ${status} = 'published' then (now() at time zone 'Asia/Dhaka') else published_at end, scheduled_at = null, updated_at = (now() at time zone 'Asia/Dhaka') where id = ${id} returning *, to_char(published_at, 'YYYY-MM-DD"T"HH24:MI:SS') as published_at_local, to_char(scheduled_at, 'YYYY-MM-DD"T"HH24:MI:SS') as scheduled_at_local`)[0]
  if (!row) return c.json({ error: 'Content not found.' }, 404)
  await invalidateContentCache(row.slug)
  const quizzes = await loadQuizzes([id], true)
  return c.json(summary(row, quizzes.get(id) ?? [], true))
}

export const publishAdminContent = (c: Context) => updateStatus(c, 'published')
export const unpublishAdminContent = (c: Context) => updateStatus(c, 'draft')
export const archiveAdminContent = (c: Context) => updateStatus(c, 'archived')

export const deleteAdminContent = async (c: Context) => {
  const denied = await guard(c); if (denied) return denied
  const id = Number(c.req.param('id'))
  if (!Number.isSafeInteger(id) || id < 1) return c.json({ error: 'Invalid content id.' }, 400)
  try {
    // The quizzes foreign key uses ON DELETE CASCADE, so both are removed atomically.
    const row = (await sql`delete from quizard_content_items where id = ${id} returning id, slug`)[0]
    if (!row) return c.json({ error: 'Content not found.' }, 404)
    await invalidateContentCache(row.slug)
    return c.json({ id: Number(row.id), slug: row.slug, deleted: true })
  } catch (error) {
    console.error('[content] delete failed', error)
    return c.json({ error: 'Could not delete content.' }, 500)
  }
}

// Old clients must stop treating link opens as reads. Historical buffered clicks
// can still be drained once through the authenticated manual flush endpoint.
export const recordContentClick = (c: Context) => c.json({ error: 'Click tracking retired. Use POST /content/:slug/read with visitorId.' }, 410)

export const triggerContentClickFlush = async (c: Context) => {
  const denied = await guard(c)
  if (denied) return denied
  try {
    const result = await flushContentClicksToPostgres(sql)
    return c.json(result)
  } catch (error) {
    console.error('[content:click:flush] admin trigger failed', error)
    return c.json({ error: 'Unable to flush content clicks.' }, 500)
  }
}

