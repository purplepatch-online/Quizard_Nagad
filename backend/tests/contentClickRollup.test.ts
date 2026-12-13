import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import sql from '../src/db'
import { app } from '../src/index'
import { getRedisClient } from '../src/lib/quizSessionStore'
import {
  getDhakaDateString,
  hashVisitorFingerprint,
  recordContentClickInRedis,
  flushContentClicksToPostgres,
} from '../src/lib/contentClickStore'
import { invalidateContentCache } from '../src/controllers/contentControllers'
import { initDatabaseSchema } from '../scripts/initTestDb'

describe('Hybrid Content Click Tracking & Rollups', () => {
  let testContentId: number
  let testContentSlug: string
  let adminToken: string
  const todayDhaka = getDhakaDateString()

  beforeAll(async () => {
    await initDatabaseSchema()
    testContentSlug = `test-story-click-${Date.now()}`
    // Insert a test story content item in quizard_content_items
    const inserted = (await sql`
      insert into quizard_content_items
        (slug, title, nothi_markdown, image_title, image_source_url, status, published_at, click_count, created_at, updated_at)
      values
        (${testContentSlug}, 'টেস্ট ক্লিক প্রতিবেদন', '# টেস্ট প্রবন্ধ', 'img', 'https://example.com/img.jpg', 'published', (now() at time zone 'Asia/Dhaka'), 0, (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka'))
      returning id
    `)[0]
    testContentId = Number(inserted.id)
    await invalidateContentCache()
    // A fresh PostgreSQL schema may reuse an ID while a developer's test Redis
    // still contains an old HLL. Isolate only this newly created fixture.
    const redis = await getRedisClient()
    await redis.del(`quizard:content:uniques:${todayDhaka}:${testContentId}`)
    await redis.hDel(`quizard:content:daily:pending:${todayDhaka}`, String(testContentId))

    // Ensure an admin user & token exists for testing admin endpoints
    const adminUser = (await sql`
      select u.id, t.key
      from auth_user u
      join authtoken_token t on t.user_id = u.id
      where u.is_staff = true or u.is_superuser = true
      limit 1
    `)[0]

    if (adminUser?.key) {
      adminToken = adminUser.key
    } else {
      // Create a test admin user and token
      const u = (await sql`
        insert into auth_user (username, password, first_name, last_name, email, is_staff, is_active, is_superuser, date_joined)
        values (${'testadmin_' + Date.now()}, 'pbkdf2_sha256$mock', ${'ClickAdmin_' + Date.now()}, 'Test', 'admin@example.com', true, true, true, (now() at time zone 'Asia/Dhaka'))
        returning id
      `)[0]
      const t = (await sql`
        insert into authtoken_token (key, user_id, created)
        values (${'click_admin_token_' + Date.now()}, ${u.id}, (now() at time zone 'Asia/Dhaka'))
        returning key
      `)[0]
      adminToken = t.key
    }
  })

  afterAll(async () => {
    if (testContentId) {
      const redis = await getRedisClient()
      await redis.del(`quizard:content:uniques:${todayDhaka}:${testContentId}`)
      await redis.hDel(`quizard:content:daily:pending:${todayDhaka}`, String(testContentId))
      await sql`delete from quizard_content_metrics_daily where content_item_id = ${testContentId}`
      await sql`delete from quizard_content_items where id = ${testContentId}`
    }
  })

  test('validates inputs and generates Bangladesh Standard Time date strings', () => {
    const dhakaDate = getDhakaDateString()
    expect(dhakaDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)

    expect(() => recordContentClickInRedis({ contentId: 0 })).toThrow('Invalid content id')
    expect(() => recordContentClickInRedis({ contentId: -5 })).toThrow('Invalid content id')
  })

  test('buffers clicks and computes unique visitors via HyperLogLog in Redis', async () => {
    const redis = await getRedisClient()
    const visitorA = hashVisitorFingerprint('ip-1:ua-chrome')
    const visitorB = hashVisitorFingerprint('ip-2:ua-safari')

    // Record 3 clicks from visitor A, 2 clicks from visitor B
    await recordContentClickInRedis({ contentId: testContentId, visitorId: visitorA })
    await recordContentClickInRedis({ contentId: testContentId, visitorId: visitorA })
    await recordContentClickInRedis({ contentId: testContentId, visitorId: visitorA })
    await recordContentClickInRedis({ contentId: testContentId, visitorId: visitorB })
    await recordContentClickInRedis({ contentId: testContentId, visitorId: visitorB })

    const pendingClicks = await redis.hGet(`quizard:content:daily:pending:${todayDhaka}`, String(testContentId))
    expect(Number(pendingClicks)).toBeGreaterThanOrEqual(5)

    const uniques = await redis.pfCount(`quizard:content:uniques:${todayDhaka}:${testContentId}`)
    expect(uniques).toBe(2)
  })

  test('flushes Redis buffer to PostgreSQL and updates daily rollups and total counts atomically', async () => {
    const redis = await getRedisClient()
    
    // Clean out prior state for this test item
    await redis.del(`quizard:content:uniques:${todayDhaka}:${testContentId}`)
    await redis.hDel(`quizard:content:daily:pending:${todayDhaka}`, String(testContentId))
    await sql`delete from quizard_content_metrics_daily where content_item_id = ${testContentId}`
    await sql`update quizard_content_items set click_count = 0 where id = ${testContentId}`

    // Buffer 10 clicks from 3 unique users
    const user1 = 'visitor-u1'
    const user2 = 'visitor-u2'
    const user3 = 'visitor-u3'

    for (let i = 0; i < 4; i++) await recordContentClickInRedis({ contentId: testContentId, visitorId: user1 })
    for (let i = 0; i < 4; i++) await recordContentClickInRedis({ contentId: testContentId, visitorId: user2 })
    for (let i = 0; i < 2; i++) await recordContentClickInRedis({ contentId: testContentId, visitorId: user3 })

    // Execute the flush
    const flushResult = await flushContentClicksToPostgres(sql)
    expect(flushResult.flushedItems).toBeGreaterThanOrEqual(1)
    expect(flushResult.totalClicks).toBeGreaterThanOrEqual(10)

    // Verify row in quizard_content_metrics_daily
    const dailyRow = (await sql`
      select click_count, unique_visitors, report_date
      from quizard_content_metrics_daily
      where content_item_id = ${testContentId} and report_date = ${todayDhaka}::date
    `)[0]

    expect(dailyRow).toBeDefined()
    expect(dailyRow.click_count).toBeGreaterThanOrEqual(10)
    expect(dailyRow.unique_visitors).toBe(3)

    // Verify denormalized lifetime click_count on quizard_content_items
    const itemRow = (await sql`
      select click_count from quizard_content_items where id = ${testContentId}
    `)[0]
    expect(Number(itemRow.click_count)).toBeGreaterThanOrEqual(10)

    // Verify Redis pending delta hash is drained
    const remainingPending = await redis.hGet(`quizard:content:daily:pending:${todayDhaka}`, String(testContentId))
    expect(remainingPending).toBeNull()
  })

  test('subsequent flushes are additive and preserve unique counts', async () => {
    // Add 5 more clicks from an existing visitor (user1) and 1 new visitor (user4)
    await recordContentClickInRedis({ contentId: testContentId, visitorId: 'visitor-u1' })
    await recordContentClickInRedis({ contentId: testContentId, visitorId: 'visitor-u4' })
    await recordContentClickInRedis({ contentId: testContentId, visitorId: 'visitor-u4' })

    const previousItem = (await sql`select click_count from quizard_content_items where id = ${testContentId}`)[0]
    const previousClicks = Number(previousItem.click_count)

    // Flush batch 2
    await flushContentClicksToPostgres(sql)

    const updatedItem = (await sql`select click_count from quizard_content_items where id = ${testContentId}`)[0]
    expect(Number(updatedItem.click_count)).toBe(previousClicks + 3)

    const dailyRow = (await sql`
      select unique_visitors
      from quizard_content_metrics_daily
      where content_item_id = ${testContentId} and report_date = ${todayDhaka}::date
    `)[0]
    // 3 original users + 1 new user = 4 unique visitors
    expect(dailyRow.unique_visitors).toBe(4)
  })

  test('API: records clicks by content ID and slug through HTTP endpoints', async () => {
    // Record by ID
    const resId = await app.request(`/api/v1/content/${testContentId}/click`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visitorId: 'client-fingerprint-1' }),
    })
    expect(resId.status).toBe(200)
    const jsonId = await resId.json()
    expect(jsonId.ok).toBe(true)
    expect(jsonId.contentId).toBe(testContentId)

    // Record by slug
    const resSlug = await app.request(`/api/v1/content/${testContentSlug}/click`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visitorId: 'client-fingerprint-2' }),
    })
    expect(resSlug.status).toBe(200)
    const jsonSlug = await resSlug.json()
    expect(jsonSlug.ok).toBe(true)
    expect(jsonSlug.contentId).toBe(testContentId)
  })

  test('API: returns clickCount in content feed and detailed reports in admin analytics', async () => {
    // Flush to ensure up to date
    await flushContentClicksToPostgres(sql)
    await invalidateContentCache()

    // Check public /content endpoint returns clickCount
    const feedRes = await app.request('/api/v1/content?limit=20', { method: 'GET' })
    expect(feedRes.status).toBe(200)
    const feedJson = await feedRes.json()
    expect(Array.isArray(feedJson.items)).toBe(true)
    const testItemInFeed = feedJson.items.find((item: any) => item.id === testContentId)
    expect(testItemInFeed).toBeDefined()
    expect(typeof testItemInFeed.clickCount).toBe('number')
    expect(testItemInFeed.clickCount).toBeGreaterThan(0)

    // Check Admin Analytics endpoint without token is 401
    const unauthRes = await app.request('/api/admin/analytics/content', { method: 'GET' })
    expect(unauthRes.status).toBe(401)

    // Check Admin Analytics with token
    const authRes = await app.request('/api/admin/analytics/content', {
      method: 'GET',
      headers: { Authorization: `Token ${adminToken}` },
    })
    expect(authRes.status).toBe(200)
    const analytics = await authRes.json()

    expect(analytics.summary).toBeDefined()
    expect(typeof analytics.summary.totalClicks).toBe('number')
    expect(typeof analytics.summary.todayClicks).toBe('number')
    expect(typeof analytics.summary.todayUniques).toBe('number')
    expect(Array.isArray(analytics.topItems)).toBe(true)
    expect(Array.isArray(analytics.dailyTrends)).toBe(true)

    // Ensure our test item is present in top items or has valid schema
    const found = analytics.topItems.find((i: any) => i.id === testContentId)
    if (found) {
      expect(found.slug).toBe(testContentSlug)
      expect(found.totalClicks).toBeGreaterThan(0)
      expect(found.todayClicks).toBeGreaterThan(0)
    }
  })
})
