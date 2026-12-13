import { beforeAll, describe, expect, test } from 'bun:test'
import sql from '../src/db'
import { app } from '../src/index'
import { initDatabaseSchema } from '../scripts/initTestDb'

describe('Unified Analytics Engine and Endpoints', () => {
  let adminToken: string

  beforeAll(async () => {
    await initDatabaseSchema()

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
      const u = (await sql`
        insert into auth_user (username, password, first_name, last_name, email, is_staff, is_active, is_superuser, date_joined)
        values (${'admin_unified_' + Date.now()}, 'pbkdf2_sha256$mock', ${'UnifiedAdmin_' + Date.now()}, 'Test', ${`admin_${Date.now()}@example.com`}, true, true, true, (now() at time zone 'Asia/Dhaka'))
        returning id
      `)[0]
      const t = (await sql`
        insert into authtoken_token (key, user_id, created)
        values (${'unified_admin_token_' + Date.now()}, ${u.id}, (now() at time zone 'Asia/Dhaka'))
        returning key
      `)[0]
      adminToken = t.key
    }
  })

  test('GET /api/admin/analytics/metadata returns metadata and registered reports', async () => {
    const res = await app.request('/api/admin/analytics/metadata', {
      headers: { Authorization: `Token ${adminToken}` },
    })
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.portalId).toBe(15)
    expect(data.timeZone).toBe('Asia/Dhaka')
    expect(Array.isArray(data.reports)).toBe(true)
    expect(data.reports.length).toBeGreaterThan(10)
    expect(Array.isArray(data.events)).toBe(true)
  })

  test('GET /api/admin/analytics/overview requires authentication', async () => {
    const unauth = await app.request('/api/admin/analytics/overview')
    expect(unauth.status).toBe(401)
  })

  test('GET /api/admin/analytics/overview returns KPI metrics and series data', async () => {
    const res = await app.request('/api/admin/analytics/overview', {
      headers: { Authorization: `Token ${adminToken}` },
    })
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.title).toBe('Overview')
    expect(Array.isArray(data.metrics)).toBe(true)
    expect(data.metrics.length).toBeGreaterThan(0)
    expect(Array.isArray(data.series)).toBe(true)
    expect(data.scope.portalId).toBe(15)
    expect(data.scope.timezone).toBe('Asia/Dhaka')
  })

  test('GET /api/admin/analytics/revenue/overview returns financial metrics', async () => {
    const res = await app.request('/api/admin/analytics/revenue/overview', {
      headers: { Authorization: `Token ${adminToken}` },
    })
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.title).toBe('Revenue overview')
    const keys = data.metrics.map((m: any) => m.key)
    expect(keys).toContain('gross')
    expect(keys).toContain('net')
    expect(keys).toContain('payments')
  })

  test('GET /api/admin/analytics/gameplay/overview returns accuracy and round metrics', async () => {
    const res = await app.request('/api/admin/analytics/gameplay/overview', {
      headers: { Authorization: `Token ${adminToken}` },
    })
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.title).toBe('Quiz participation')
    const keys = data.metrics.map((m: any) => m.key)
    expect(keys).toContain('rounds')
    expect(keys).toContain('valid')
    expect(keys).toContain('accuracy')
  })

  test('GET /api/admin/analytics/retention/activity returns active player trends', async () => {
    const res = await app.request('/api/admin/analytics/retention/activity', {
      headers: { Authorization: `Token ${adminToken}` },
    })
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.title).toBe('Player activity')
    expect(Array.isArray(data.series)).toBe(true)
  })

  test('GET /api/admin/analytics/report/subscriptions/overview returns subscription cohorts', async () => {
    const res = await app.request('/api/admin/analytics/report/subscriptions/overview', {
      headers: { Authorization: `Token ${adminToken}` },
    })
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.title).toBe('Subscriptions')
  })
})
