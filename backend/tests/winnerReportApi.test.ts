import { describe, test, expect, beforeAll } from 'bun:test'
import { app } from '../src/index'
import sql from '../src/db'

describe('Winner Report APIs with API Key Authentication', () => {
  const validApiKey = 'quizard-internal-analytics-2026'

  test('GET /api/winners/daily rejects unauthorized requests without API key', async () => {
    const res = await app.request('/api/winners/daily')
    expect(res.status).toBe(401)
    const body = await res.json()
    expect(body.error).toContain('Unauthorized')
  })

  test('GET /api/winners/daily rejects invalid API keys', async () => {
    const res = await app.request('/api/winners/daily', {
      headers: { 'X-API-Key': 'invalid-secret-key-123' },
    })
    expect(res.status).toBe(401)
  })

  test('GET /api/winners/daily accepts valid X-API-Key header and returns daily winners', async () => {
    const res = await app.request('/api/winners/daily?date=2026-10-12&limit=5', {
      headers: { 'X-API-Key': validApiKey },
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(Array.isArray(body.items)).toBe(true)
    expect(body.totalCount).toBeDefined()
    expect(body.pageSize).toBe(5)
    if (body.items.length > 0) {
      const first = body.items[0]
      expect(first.msisdn).toBeDefined()
      expect(first.score).toBeDefined()
      expect(first.time_taken).toBeDefined()
      expect(first.user_rank).toBeDefined()
      expect(first.paymentStatus).toBe('SUCCEEDED_PAYMENT')
    }
  })

  test('GET /api/winners/daily accepts api_key query parameter', async () => {
    const res = await app.request(`/api/winners/daily?date=2026-10-12&limit=5&api_key=${validApiKey}`)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(Array.isArray(body.items)).toBe(true)
  })

  test('GET /api/money/dailyWinnerNData legacy endpoint responds with valid API key', async () => {
    const res = await app.request('/api/money/dailyWinnerNData?date=2026-10-12&limit=3', {
      headers: { 'X-API-Key': validApiKey },
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(Array.isArray(body.items)).toBe(true)
  })

  test('winner querying excludes whitelisted and test numbers like 1798533533', async () => {
    const res = await app.request('/api/winners/daily?limit=100', {
      headers: { 'X-API-Key': validApiKey },
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    for (const item of body.items) {
      expect(item.msisdn).not.toContain('1798533533')
      expect(item.payer).not.toContain('1798533533')
      expect(item.msisdn).not.toContain('1867125111')
      expect(item.msisdn).not.toContain('1962401320')
    }
  })

  test('GET /api/winners/weekly returns weekly winners with 200', async () => {
    const res = await app.request('/api/winners/weekly?limit=5', {
      headers: { 'X-API-Key': validApiKey },
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(Array.isArray(body.items)).toBe(true)
    expect(body.weekStartDate).toBeDefined()
    expect(body.weekEndDate).toBeDefined()
    if (body.items.length > 0) {
      const first = body.items[0]
      expect(first.msisdn).toBeDefined()
      expect(first.score).toBeDefined()
      expect(first.paymentStatus).toBe('SUCCEEDED_PAYMENT')
    }
  })

  test('GET /api/money/weeklyWinnerNData legacy endpoint returns weekly winners', async () => {
    const res = await app.request('/api/money/weeklyWinnerNData?limit=3', {
      headers: { 'X-API-Key': validApiKey },
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(Array.isArray(body.items)).toBe(true)
  })

  test('GET /api/winners/tournament returns tournament top scorers', async () => {
    const res = await app.request('/api/winners/tournament?event_id=150&limit=5', {
      headers: { 'X-API-Key': validApiKey },
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(Array.isArray(body.items)).toBe(true)
    expect(body.eventId).toBe(150)
  })

  test('GET /api/winners/summary returns winner KPI metrics and event breakdown', async () => {
    const res = await app.request('/api/winners/summary', {
      headers: { 'X-API-Key': validApiKey },
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.summary).toBeDefined()
    expect(typeof body.summary.total_winners).toBe('number')
    expect(typeof body.summary.unique_winners).toBe('number')
    expect(typeof body.summary.total_disbursed_amount).toBe('number')
    expect(Array.isArray(body.eventBreakdown)).toBe(true)
  })
})
