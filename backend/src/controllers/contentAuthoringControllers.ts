import type { Context } from 'hono'
import type { ContentfulStatusCode } from 'hono/utils/http-status'
import { requireAdmin } from '../lib/requestAuth'
import sql from '../db'
import {
  AuthoringError,
  listSourceAssets,
  removeSourceAsset,
  uploadSourceFile,
} from '../lib/contentAuthoring'
import { TOPIC_DEFINITIONS, generateMergedTopicMarkdown } from '../lib/topicNewsService'

const admin = async (c: Context) => {
  const access = await requireAdmin(c)
  if (access.status !== 200) {
    return { response: c.json({ error: access.status === 401 ? 'Unauthorized' : 'Forbidden' }, access.status), user: null }
  }
  return { response: null, user: access.user }
}

const fail = (c: Context, error: unknown, fallback: string) => {
  if (error instanceof AuthoringError) return c.json({ error: error.message, code: error.code }, error.status as ContentfulStatusCode)
  console.error('[content-authoring] request failed', { message: (error as any)?.message || fallback })
  return c.json({ error: fallback }, 500)
}

export const getSourceAssets = async (c: Context) => {
  const auth = await admin(c); if (auth.response) return auth.response
  try { return c.json({ items: await listSourceAssets() }) }
  catch (error) { return fail(c, error, 'Could not load source files.') }
}

export const uploadSourceAsset = async (c: Context) => {
  const auth = await admin(c); if (auth.response) return auth.response
  try {
    const contentLength = Number(c.req.header('content-length') || 0)
    if (contentLength > 202 * 1024 * 1024) return c.json({ error: 'Upload request exceeds the 200 MB limit.' }, 413)
    const form = await c.req.formData()
    const file = form.get('file')
    if (!(file instanceof File)) return c.json({ error: 'Select one source file to upload.' }, 400)
    const item = await uploadSourceFile(file, Number(auth.user!.id))
    return c.json(item, 201)
  } catch (error) { return fail(c, error, 'Could not upload the source file.') }
}

export const deleteSourceAsset = async (c: Context) => {
  const auth = await admin(c); if (auth.response) return auth.response
  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id) || id < 1) return c.json({ error: 'Invalid source file id.' }, 400)
  try {
    if (!(await removeSourceAsset(id))) return c.json({ error: 'Source file not found.' }, 404)
    return c.json({ success: true })
  } catch (error) { return fail(c, error, 'Could not remove the source file.') }
}

export const prepareSourceAsset = async (c: Context) => {
  const auth = await admin(c); if (auth.response) return auth.response
  return c.json({ success: true, message: 'PDF processing is deprecated in favor of live topic feeds.' }, 200)
}

export const getGenerationResources = async (c: Context) => {
  const auth = await admin(c); if (auth.response) return auth.response
  const categories = await sql`select slug, title, title_en as "titleEn", description, theme_key as "themeKey", sort_order as "sortOrder" from quizard_content_categories order by sort_order`
  return c.json({
    topics: TOPIC_DEFINITIONS,
    categories,
    configuration: {
      noApiKeyNeeded: true,
      mode: 'live_rss_merged_markdown',
    },
    items: { assets: [], sessions: [] },
  })
}

export const getGenerationHistoryItem = async (c: Context) => {
  const auth = await admin(c); if (auth.response) return auth.response
  return c.json({ error: 'Session history is not required for live topic markdown generation.' }, 404)
}

export const downloadNextContentTopic = async (c: Context) => {
  const auth = await admin(c); if (auth.response) return auth.response
  let body: { category_slug?: string } = {}
  try { body = await c.req.json() }
  catch { return c.json({ error: 'Choose a topic category.' }, 400) }
  const categorySlug = body.category_slug?.trim()
  if (!categorySlug || !/^[a-z0-9_-]+$/.test(categorySlug)) return c.json({ error: 'Choose a valid topic category.' }, 400)
  try {
    const topic = (await sql`
      with next_topic as (
        select id
        from quizard_content_topics
        where category_slug = ${categorySlug} and status = 'unwritten'
        order by random()
        limit 1
        for update skip locked
      )
      update quizard_content_topics t
      set status = 'written', written_at = (now() at time zone 'Asia/Dhaka'),
          updated_at = (now() at time zone 'Asia/Dhaka')
      from next_topic
      where t.id = next_topic.id
      returning t.topic_number as "topicNumber", t.title, t.category_slug as "categorySlug",
                t.series_name as "seriesName", t.written_at as "writtenAt"
    `)[0]
    if (!topic) return c.json({ error: 'এই ক্যাটাগরিতে আর কোনো অব্যবহৃত বিষয় নেই।' }, 404)

    const safeTitle = String(topic.title).normalize('NFC')
    const markdown = `# ${safeTitle}\n\n- ক্যাটাগরি: ${categorySlug}\n- পর্ব: ${topic.seriesName || '—'}\n- বিষয় নম্বর: ${topic.topicNumber}\n\nএই বিষয়টি লেখার জন্য বরাদ্দ করা হয়েছে। পূর্ববর্তী লেখার সঙ্গে প্রাসঙ্গিক সম্পর্ক থাকলে ধারাবাহিকতা বজায় রাখুন; তথ্য যাচাই করে স্বতন্ত্র, পুনরাবৃত্তিহীন লেখা তৈরি করুন।\n`
    const slug = safeTitle.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 70) || `topic-${topic.topicNumber}`
    return c.json({ success: true, ...topic, markdown, fileName: `${String(topic.topicNumber).padStart(4, '0')}-${slug}.md` })
  } catch (error) { return fail(c, error, 'Could not assign the next unwritten topic.') }
}

function resolveTopicId(input: string): string {
  if (!input) return 'nature_travel'
  const lower = input.toLowerCase()
  if (lower.includes('tech') || lower.includes('বিজ্ঞান') || lower.includes('প্রযুক্তি')) return 'science_tech'
  if (lower.includes('mystery') || lower.includes('রহস্য') || lower.includes('অনুসন্ধান') || lower.includes('প্রত্নতত্ত্ব')) return 'mystery_exploration'
  if (lower.includes('economy') || lower.includes('business') || lower.includes('অর্থনীতি') || lower.includes('ব্যবসা') || lower.includes('বাণিজ্য')) return 'economy_business'
  if (lower.includes('earth') || lower.includes('geography') || lower.includes('পৃথিবী') || lower.includes('ভূগোল') || lower.includes('আগ্নেয়গিরি')) return 'earth_geography'
  if (lower.includes('nature') || lower.includes('travel') || lower.includes('tour') || lower.includes('প্রকৃতি') || lower.includes('পরিবেশ') || lower.includes('ভ্রমণ') || lower.includes('দর্শনীয়')) return 'nature_travel'
  if (lower.includes('health') || lower.includes('medicine') || lower.includes('চিকিৎসা') || lower.includes('স্বাস্থ্য')) return 'health_medicine'
  if (lower.includes('bangladesh') || lower.includes('বাংলাদেশ')) return 'bangladesh_current'
  if (lower.includes('world') || lower.includes('international') || lower.includes('আন্তর্জাতিক')) return 'international_world'
  if (lower.includes('history') || lower.includes('heritage') || lower.includes('ঐতিহ্য') || lower.includes('ইতিহাস')) return 'history_heritage'
  if (lower.includes('canaan') || lower.includes('gaza') || lower.includes('palestin') || lower.includes('ফিলিস্তিন') || lower.includes('গাজা') || lower.includes('কানআন')) return 'canaan_to_gaza'
  return 'nature_travel'
}

export const createGeneratedStory = async (c: Context) => {
  const auth = await admin(c); if (auth.response) return auth.response
  let body: any
  try { body = await c.req.json<any>() }
  catch { body = {} }

  const topicInput = String(body?.topicId || body?.topic || body?.instructions || '').trim()
  const topicId = TOPIC_DEFINITIONS.some((t) => t.id === topicInput) ? topicInput : resolveTopicId(topicInput)
  const query = typeof body?.query === 'string' && body.query.trim().length > 1
    ? body.query.trim()
    : (typeof body?.instructions === 'string' && body.instructions.trim().length > 3 && !TOPIC_DEFINITIONS.some((t) => t.id === body.instructions.trim()) ? body.instructions.trim() : undefined)

  try {
    const result = await generateMergedTopicMarkdown(topicId, query)
    return c.json({
      success: true,
      topicId: result.topic,
      topicTitle: result.topicTitle,
      topicTitleEn: result.topicTitleEn,
      totalArticles: result.totalArticles,
      fileName: result.fileName,
      markdown: result.markdown,
      items: result.items,
    })
  } catch (error) {
    return fail(c, error, 'Could not fetch and merge topic feeds.')
  }
}
