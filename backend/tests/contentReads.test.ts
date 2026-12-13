import { beforeAll, afterAll, expect, test } from 'bun:test'
import { Hono } from 'hono'
import { createHash } from 'node:crypto'
import sql from '../src/db'
import { initDatabaseSchema } from '../scripts/initTestDb'
import { recordContentRead } from '../src/controllers/contentReadControllers'
import { publishDueContent } from '../src/jobs/contentPublisher'
import { contentReport } from '../src/analytics/services/activity'
import { dhakaDay, parseReportFilters } from '../src/analytics/filters'

const app = new Hono()
app.post('/content/:slug/read', recordContentRead)
const prefix = `qualified-read-${Date.now()}`
let id: number
const post = (slug: string, suffix: string, body: any) => app.request(`/content/${slug}/${suffix}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const visitorId = 'test-persistent-reader-1234'
beforeAll(async () => {
  await initDatabaseSchema()
  const [row] = await sql`insert into quizard_content_items (slug, title, status) values (${prefix}, 'Read fixture', 'published') returning id`
  id = Number(row.id)
})
afterAll(async () => {
  await sql`delete from quizard_content_items where slug like ${prefix + '%'}`
})
test('immediate read rejects malformed visitors and unpublished or unknown articles', async () => {
  expect((await post(prefix,'read',{visitorId:'short'})).status).toBe(400)
  expect((await post('unknown','read',{visitorId})).status).toBe(404)
  await sql`insert into quizard_content_items(slug,title,status) values(${prefix+'-hidden'},'Hidden','draft')`
  expect((await post(prefix+'-hidden','read',{visitorId})).status).toBe(404)
})
test('counts immediately once per Dhaka day across concurrent loads and retries', async () => {
  const responses=await Promise.all([post(prefix,'read',{visitorId}),post(prefix,'read',{visitorId})])
  const bodies=await Promise.all(responses.map(r=>r.json()))
  expect(responses.every(r=>r.status===200)).toBe(true)
  expect(bodies.filter(b=>b.counted)).toHaveLength(1)
  expect((await (await post(prefix,'read',{visitorId})).json()).counted).toBe(false)
  const [row]=await sql`select read_count,(select count(*) from quizard_content_reads where content_item_id=${id} and report_date=(now() at time zone 'Asia/Dhaka')::date) as daily,
    (now() at time zone 'Asia/Dhaka')::date::text as day from quizard_content_items where id=${id}`
  expect(bodies[0].reportDate).toBe(row.day)
  expect(Number(row.read_count)).toBe(1);expect(Number(row.daily)).toBe(1)
  expect((await (await post(prefix,'read',{visitorId:visitorId+'-another'})).json()).counted).toBe(true)
})
test('the same reader counts again on a new Bangladesh day',async()=>{
  const [article]=await sql`insert into quizard_content_items(slug,title,status,read_count) values(${prefix+'-newday'},'Another day','published',1) returning id`
  const hash=createHash('sha256').update(visitorId).digest('hex')
  await sql`insert into quizard_content_reads(content_item_id,report_date,reader_hash,created_at)
    values(${article.id},(now() at time zone 'Asia/Dhaka')::date-1,${hash},(now() at time zone 'Asia/Dhaka')-interval '1 day')`
  const response=await post(prefix+'-newday','read',{visitorId})
  expect((await response.json()).counted).toBe(true)
  const [row]=await sql`select read_count from quizard_content_items where id=${article.id}`
  expect(Number(row.read_count)).toBe(2)
})
test('content analytics reports immediate reads and distinct readers from read records',async()=>{
  const [article]=await sql`insert into quizard_content_items(slug,title,status) values(${prefix+'-analytics'},${prefix+' analytics fixture'},'published') returning id`
  const day=await sql`select (now() at time zone 'Asia/Dhaka')::date as day`
  await sql`insert into quizard_content_reads(content_item_id,report_date,reader_hash,created_at)
    values(${article.id},${day[0].day},'analytics-reader-a',(now() at time zone 'Asia/Dhaka')),
          (${article.id},${day[0].day},'analytics-reader-b',(now() at time zone 'Asia/Dhaka'))`
  const filters=parseReportFilters({from:dhakaDay(),to:dhakaDay(),q:prefix},new Date(),1)
  const report=await contentReport('overview',filters,sql)
  expect(report.source).toContain('article reads')
  expect(report.metrics.find(metric=>metric.key==='reads')?.value).toBe(2)
  expect(report.metrics.find(metric=>metric.key==='unique_readers')?.value).toBe(2)
  expect(report.items[0].reads).toBe(2)
  expect(Number(report.series[0].value)).toBe(2)
})
test('publishes only due drafts and safely reruns', async () => {
  await sql`insert into quizard_content_items (slug,title,status,scheduled_at) values
    (${prefix + '-due'}, 'Due', 'draft', (now() at time zone 'Asia/Dhaka') - interval '1 minute'),
    (${prefix + '-future'}, 'Future', 'draft', (now() at time zone 'Asia/Dhaka') + interval '1 day'),
    (${prefix + '-archive'}, 'Archive', 'archived', (now() at time zone 'Asia/Dhaka') - interval '1 minute')`
  await publishDueContent()
  await publishDueContent()
  const rows = await sql`select slug,status,scheduled_at, published_at is not null as has_publication from quizard_content_items where slug like ${prefix + '-%'}`
  expect(rows.find(r => r.slug.endsWith('-due'))?.status).toBe('published')
  expect(rows.find(r => r.slug.endsWith('-due'))?.scheduled_at).toBeNull()
  expect(rows.find(r => r.slug.endsWith('-due'))?.has_publication).toBe(true)
  expect(rows.find(r => r.slug.endsWith('-future'))?.status).toBe('draft')
  expect(rows.find(r => r.slug.endsWith('-archive'))?.status).toBe('archived')
})
