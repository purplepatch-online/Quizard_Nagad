import { describe, expect, test } from 'bun:test'
import { normalizeMsisdn, isWhitelistedMsisdn } from '../src/lib/subscriptionAccess'
import { QUIZ_NICKNAMES, getRandomName } from '../src/lib/quizNicknameGenerator'

describe('MSISDN Normalization (docs/02-authentication-and-users.md)', () => {
  test('normalizes Bangladeshi numbers in various international and domestic formats', () => {
    // 13-digit with 880 prefix
    expect(normalizeMsisdn('+8801712345678')).toBe('1712345678')
    expect(normalizeMsisdn('8801712345678')).toBe('1712345678')
    expect(normalizeMsisdn('880-1812-345678')).toBe('1812345678')

    // 11-digit with leading 0
    expect(normalizeMsisdn('01712345678')).toBe('1712345678')
    expect(normalizeMsisdn('01912-345-678')).toBe('1912345678')

    // 10-digit raw
    expect(normalizeMsisdn('1712345678')).toBe('1712345678')
  })

  test('handles malformed, empty or null inputs without throwing', () => {
    expect(normalizeMsisdn('')).toBe('')
    expect(normalizeMsisdn(null)).toBe('')
    expect(normalizeMsisdn(undefined)).toBe('')
    expect(normalizeMsisdn('invalid-string')).toBe('')
  })
})

describe('Curated Gamer Nickname Catalog (docs/02-authentication-and-users.md)', () => {
  test('contains exactly 100 unique curated gamer nicknames', () => {
    expect(QUIZ_NICKNAMES.length).toBe(100)
    const uniqueTitles = new Set(QUIZ_NICKNAMES)
    expect(uniqueTitles.size).toBe(100)
  })

  test('each nickname is non-empty and adheres to Title Case formatting', () => {
    for (const title of QUIZ_NICKNAMES) {
      expect(typeof title).toBe('string')
      expect(title.trim().length).toBeGreaterThan(0)
      // Must start with uppercase letter
      expect(title[0]).toMatch(/[A-Z]/)
    }
  })

  test('getRandomName formats title with unique user number', () => {
    const name = getRandomName(4198)
    expect(name).toMatch(/^[A-Za-z ]+ 4198$/)

    const prefix = name.replace(' 4198', '')
    expect(QUIZ_NICKNAMES).toContain(prefix)
  })
})

describe('Whitelisted Subscribers Bypass (docs/06-subscriptions-and-bkash-payments.md)', () => {
  const originalEnv = process.env.WHITELISTED_SUBSCRIBERS

  test('allows whitelisted numbers across different format inputs', () => {
    process.env.WHITELISTED_SUBSCRIBERS = '01711111111,8801822222222'

    expect(isWhitelistedMsisdn('01711111111')).toBe(true)
    expect(isWhitelistedMsisdn('1711111111')).toBe(true)
    expect(isWhitelistedMsisdn('+8801711111111')).toBe(true)

    expect(isWhitelistedMsisdn('01822222222')).toBe(true)
    expect(isWhitelistedMsisdn('1822222222')).toBe(true)

    // Non-whitelisted
    expect(isWhitelistedMsisdn('01933333333')).toBe(false)

    // Restore env
    process.env.WHITELISTED_SUBSCRIBERS = originalEnv
  })
})
