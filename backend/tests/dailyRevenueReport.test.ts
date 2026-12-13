import { beforeAll, describe, expect, test } from 'bun:test'
import sql from '../src/db'
import { app } from '../src/index'
import { initDatabaseSchema } from '../scripts/initTestDb'
import {
  getDailyRevenueReport,
  renderDailyRevenueEmailHtml,
} from '../src/analytics/services/dailyRevenue'

describe('Daily Revenue Report & Email Feature', () => {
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
        values (${'admin_rev_' + Date.now()}, 'pbkdf2_sha256$mock', 'RevAdmin', 'Test', ${`admin_rev_${Date.now()}@example.com`}, true, true, true, (now() at time zone 'Asia/Dhaka'))
        returning id
      `)[0]
      const t = (await sql`
        insert into authtoken_token (key, user_id, created)
        values (${'rev_token_' + Date.now()}, ${u.id}, (now() at time zone 'Asia/Dhaka'))
        returning key
      `)[0]
      adminToken = t.key
    }
  })

  test('getDailyRevenueReport generates all 16 KPIs and service array', async () => {
    const report = await getDailyRevenueReport('2026-10-12')
    expect(report.date).toBe('2026-10-12')
    expect(report.formatted_date).toBeDefined()
    expect(report.kpis).toBeDefined()
    expect(typeof report.kpis.registered_user).toBe('number')
    expect(typeof report.kpis.subscribed_user).toBe('number')
    expect(typeof report.kpis.renewal_charging).toBe('number')
    expect(typeof report.kpis.total_charging).toBe('number')
    expect(typeof report.kpis.total_succeed_payment).toBe('number')
    expect(typeof report.kpis.failed_payment).toBe('number')
    expect(typeof report.kpis.renew_failed_payment).toBe('number')
    expect(typeof report.kpis.registered_base).toBe('number')
    expect(typeof report.kpis.subscribe_base).toBe('number')
    expect(typeof report.kpis.opening_base).toBe('number')
    expect(typeof report.kpis.closing_base).toBe('number')
    expect(report.kpis.registered_churn).toBeNull()
    expect(typeof report.kpis.subscribe_churn).toBe('number')
    expect(typeof report.kpis.registered_subscription_pct).toBe('number')
    expect(typeof report.kpis.subscribed_user_pct).toBe('number')
    expect(report.kpis.registered_churn_pct).toBeNull()
    expect(typeof report.kpis.revenue_bdt).toBe('number')
    expect(Array.isArray(report.services)).toBe(true)
  })

  test('renderDailyRevenueEmailHtml renders matching HTML structure', async () => {
    const report = await getDailyRevenueReport('2026-10-12')
    const html = renderDailyRevenueEmailHtml(report)
    expect(html).toContain('Quizard Daily Revenue & User Performance Report')
    expect(html).toContain('Total Charging')
    expect(html).toContain('Revenue')
    expect(html).toContain('Current Campaign New Paid Subscriptions')
  })

  test('GET /api/admin/analytics/daily-revenue returns report JSON with 200', async () => {
    const res = await app.request('/api/admin/analytics/daily-revenue?date=2026-10-12', {
      headers: { Authorization: `Token ${adminToken}` },
    })
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.date).toBe('2026-10-12')
    expect(json.kpis).toBeDefined()
    expect(json.services).toBeDefined()
  })

  test('GET /api/admin/analytics/daily-revenue/preview-email returns HTML preview', async () => {
    const res = await app.request('/api/admin/analytics/daily-revenue/preview-email?date=2026-10-12', {
      headers: { Authorization: `Token ${adminToken}` },
    })
    expect(res.status).toBe(200)
    const text = await res.text()
    expect(res.headers.get('content-type')).toContain('text/html')
    expect(text).toContain('Quizard Daily Revenue')
  })

  test('GET /api/admin/analytics/daily-revenue requires staff authentication', async () => {
    const res = await app.request('/api/admin/analytics/daily-revenue?date=2026-10-12')
    expect(res.status).toBe(401)
  })

  test('GET /api/admin/analytics/revenue/daily supports portal and date range', async () => {
    const res = await app.request('/api/admin/analytics/revenue/daily?portal=18&from=2026-10-18&to=2026-10-18', {
      headers: { Authorization: `Token ${adminToken}` },
    })
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.portal).toBe(18)
    expect(json.portal_name).toBe('Wordly')
    expect(json.services).toBeDefined()
  })

  test('GET /api/admin/analytics/revenue/verify-details returns verified subscribers', async () => {
    const res = await app.request('/api/admin/analytics/revenue/verify-details?portal=18&from=2026-10-10&to=2026-10-18', {
      headers: { Authorization: `Token ${adminToken}` },
    })
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(Array.isArray(json.items)).toBe(true)
    expect(typeof json.total).toBe('number')
    expect(json.portal).toBe(18)
  })

  test('GET /api/admin/analytics/revenue/export returns Excel workbook binary', async () => {
    const res = await app.request('/api/admin/analytics/revenue/export?portal=18&from=2026-10-18&to=2026-10-18', {
      headers: { Authorization: `Token ${adminToken}` },
    })
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('spreadsheetml.sheet')
    const buf = await res.arrayBuffer()
    expect(buf.byteLength).toBeGreaterThan(1000)
  })

  test('GET /api/admin/analytics/revenue/verify-details/export returns Excel workbook binary', async () => {
    const res = await app.request('/api/admin/analytics/revenue/verify-details/export?portal=18&from=2026-10-10&to=2026-10-18', {
      headers: { Authorization: `Token ${adminToken}` },
    })
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('spreadsheetml.sheet')
    const buf = await res.arrayBuffer()
    expect(buf.byteLength).toBeGreaterThan(1000)
  })

  test('GET /api/admin/analytics/revenue/verify-details requires staff authentication', async () => {
    const res = await app.request('/api/admin/analytics/revenue/verify-details?portal=18&from=2026-10-18&to=2026-10-18')
    expect(res.status).toBe(401)
  })
})
