import { describe, expect, test } from 'bun:test'
import sql, { isProductionDatabaseUrl, isTestEnvironment } from '../src/db'

describe('Production Database Safety Guard', () => {
  test('accurately identifies production database endpoints', () => {
    expect(isProductionDatabaseUrl('postgres://user:pass@103.174.50.155:5432/pp_quiz_portal')).toBe(true)
    expect(isProductionDatabaseUrl('postgres://user:pass@cms.quizard.live:5432/pp_quiz_portal')).toBe(true)
    expect(isProductionDatabaseUrl('postgres://user:pass@dotnet.quizard.live:5432/pp_quiz_portal')).toBe(true)
    expect(isProductionDatabaseUrl('Host=103.174.50.155;Database=pp_quiz_portal;Username=postgres;Password=xyz')).toBe(true)

    // Local sandbox endpoints must not be flagged
    expect(isProductionDatabaseUrl('postgres://postgres:abcd1234@localhost:5432/quizard_test_sandbox')).toBe(false)
    expect(isProductionDatabaseUrl('postgres://postgres:abcd1234@127.0.0.1:5432/quizard_test_sandbox')).toBe(false)
    expect(isProductionDatabaseUrl('postgres://postgres:postgrespassword@postgres:5432/pp_quiz_portal')).toBe(false)

    // Staging endpoints are dedicated for testing/staging and must not be flagged
    expect(isProductionDatabaseUrl('postgres://pp_quiz_portal_stage:DFG171026@103.174.50.155:5432/pp_quiz_portal_stage')).toBe(false)
    expect(isProductionDatabaseUrl('Host=103.174.50.155;Port=5432;Database=pp_quiz_portal_stage;Username=pp_quiz_portal_stage;Password=DFG171026;Include Error Detail=true;')).toBe(false)
  })

  test('recognizes test environment context', () => {
    expect(isTestEnvironment()).toBe(true)
  })

  test('active tournament rules in sandbox retain proper subscription prices and names', async () => {
    const rules = await sql`
      SELECT id, events, subscription_price::numeric as price, subscription_service_type
      FROM cms_rules
      WHERE id IN (34, 75, 149, 150, 157)
      ORDER BY id
    `
    const ruleMap = new Map(rules.map((r: any) => [Number(r.id), r]))

    expect(Number(ruleMap.get(34)?.price)).toBe(30)
    expect(Number(ruleMap.get(75)?.price)).toBe(30)
    expect(Number(ruleMap.get(149)?.price)).toBe(30)
    expect(Number(ruleMap.get(150)?.price)).toBe(40)
    expect(Number(ruleMap.get(157)?.price)).toBe(40)
    expect(ruleMap.get(34)?.events).toBe('ইসলামিক কুইজ')
    expect(ruleMap.get(75)?.events).toBe('স্পোর্টস কুইজ')
    expect(ruleMap.get(149)?.events).toBe('মাইন্ড মাস্টার্স কুইজ')
    expect(ruleMap.get(150)?.events).toBe('টুর্নামেন্ট কুইজ')
    expect(ruleMap.get(157)?.events).toBe('কানআন থেকে গাজা')
  })
})
