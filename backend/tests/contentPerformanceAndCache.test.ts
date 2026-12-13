import { describe, expect, test, beforeAll } from 'bun:test'
import { app } from '../src/index'
import sql from '../src/db'
import { getRedisClient } from '../src/lib/quizSessionStore'
import { invalidateContentCache } from '../src/controllers/contentControllers'

describe('Content Feed & Story Optimization and Caching', () => {
  beforeAll(async () => {
    await invalidateContentCache()
  })

  test('GET /api/v1/content returns paginated feed and caches in Redis', async () => {
    // 1st request (may query DB and populate cache)
    const t0 = performance.now()
    const res1 = await app.request('/api/v1/content?limit=5')
    const d1 = performance.now() - t0
    expect(res1.status).toBe(200)
    const data1 = await res1.json()
    expect(Array.isArray(data1.items)).toBe(true)
    expect(typeof data1.hasMore).toBe('boolean')

    if (data1.items.length > 0) {
      const item = data1.items[0]
      expect(typeof item.slug).toBe('string')
      expect(typeof item.title).toBe('string')
      // Ensure quiz answers/explanations are NOT leaked in public feed
      if (item.quizzes && item.quizzes.length > 0) {
        expect(item.quizzes[0].correctAnswer).toBeUndefined()
        expect(item.quizzes[0].explanation).toBeUndefined()
      }
    }

    // 2nd request (served directly from Redis cache)
    const t1 = performance.now()
    const res2 = await app.request('/api/v1/content?limit=5')
    const d2 = performance.now() - t1
    expect(res2.status).toBe(200)
    const data2 = await res2.json()
    expect(data2).toEqual(data1)
    // Cached response should be fast
    expect(d2).toBeLessThanOrEqual(d1 + 50)
  })

  test('GET /api/v1/content/:slug returns single published story and caches response', async () => {
    // Find a published slug from DB
    const rows = await sql`select slug, title from quizard_content_items where status = 'published' limit 1`
    if (!rows.length) return

    const slug = rows[0].slug
    await invalidateContentCache(slug)

    // First fetch
    const res1 = await app.request(`/api/v1/content/${encodeURIComponent(slug)}`)
    expect(res1.status).toBe(200)
    const data1 = await res1.json()
    expect(data1.slug).toBe(slug)
    expect(data1.title).toBe(rows[0].title)
    if (data1.quizzes && data1.quizzes.length > 0) {
      expect(data1.quizzes[0].correctAnswer).toBeUndefined()
      expect(data1.quizzes[0].explanation).toBeUndefined()
    }

    // Second fetch should be served from cache
    const res2 = await app.request(`/api/v1/content/${encodeURIComponent(slug)}`)
    expect(res2.status).toBe(200)
    const data2 = await res2.json()
    expect(data2).toEqual(data1)
  })

  test('GET /api/v1/content/sitemap returns lightweight listing with all published items', async () => {
    const res = await app.request('/api/v1/content/sitemap')
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(Array.isArray(data.items)).toBe(true)
    expect(typeof data.total).toBe('number')

    if (data.items.length > 0) {
      const entry = data.items[0]
      expect(typeof entry.slug).toBe('string')
      expect(typeof entry.lastModified).toBe('string')
      // Ensure heavy body and quizzes are omitted from sitemap payload
      expect(entry.nothi).toBeUndefined()
      expect(entry.quizzes).toBeUndefined()
    }
  })

  test('invalidateContentCache clears feed and story cache keys', async () => {
    const client = await getRedisClient()
    await client.set('quizard:content:feed:10:initial', JSON.stringify({ test: true }), { EX: 60 })
    await client.set('quizard:content:story:test-slug', JSON.stringify({ test: true }), { EX: 60 })
    await client.set('quizard:content:sitemap', JSON.stringify({ test: true }), { EX: 60 })

    await invalidateContentCache('test-slug')

    expect(await client.get('quizard:content:feed:10:initial')).toBeNull()
    expect(await client.get('quizard:content:story:test-slug')).toBeNull()
    expect(await client.get('quizard:content:sitemap')).toBeNull()
  })
})
