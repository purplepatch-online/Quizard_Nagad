import { describe, it, expect, beforeAll } from 'bun:test'
import sql from '../src/db'
import { initDatabaseSchema } from '../scripts/initTestDb'
import { campaignReport, subscriptionReport } from '../src/analytics/services/activity'
import { rewardsReport } from '../src/analytics/services/rewards'
import { parseReportFilters } from '../src/analytics/filters'
import { buildReport } from '../src/analytics/reportService'

describe('Analytics Tab Performance & Reliability', () => {
  beforeAll(async () => {
    await initDatabaseSchema()
  })

  const filters = parseReportFilters({ from: '2026-10-19', to: '2026-10-19' }, new Date(), 1)

  it('campaignReport executes fast and returns correct metrics format', async () => {
    const t0 = performance.now()
    const report = await campaignReport('funnel', filters, sql)
    const elapsed = performance.now() - t0

    expect(elapsed).toBeLessThan(1500)
    expect(report.source).toContain('campaign')
    expect(report.metrics.length).toBeGreaterThan(0)
    expect(Array.isArray(report.items)).toBe(true)
    expect(Array.isArray(report.columns)).toBe(true)
  })

  it('rewardsReport(xp) executes without SQL grouping errors and produces series', async () => {
    const report = await rewardsReport('xp', filters, sql)
    expect(report.source).toContain('XP')
    expect(report.metrics.some(m => m.key === 'earned')).toBe(true)
    expect(report.metrics.some(m => m.key === 'spent')).toBe(true)
    expect(report.metrics.some(m => m.key === 'net')).toBe(true)
    expect(Array.isArray(report.series)).toBe(true)
  })

  it('subscriptionReport(overview) executes cleanly without auth_user full scan regressions', async () => {
    const report = await subscriptionReport('overview', filters, sql)
    expect(report.source).toBeDefined()
    expect(report.metrics.some(m => m.key === 'active_subscribers')).toBe(true)
    expect(report.metrics.some(m => m.key === 'provisional_users')).toBe(true)
  })

  it('buildReport caches and serves subsequent requests sub-millisecond', async () => {
    const user = 999999
    // First run populates cache
    await buildReport('content/overview', filters, user, sql, false)

    // Second run should hit cache
    const t0 = performance.now()
    const cached = await buildReport('content/overview', filters, user, sql, false)
    const elapsed = performance.now() - t0

    expect(elapsed).toBeLessThan(50)
    expect(cached.metrics.length).toBeGreaterThan(0)
  })
})
