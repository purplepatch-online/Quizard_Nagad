import { describe, expect, test } from 'bun:test'
import { validateRule } from '../src/controllers/adminRuleControllers'

const rule = { events: 'New quiz', event_type: 'Tournament', status: 'inactive', round: 3, question_set: 12, passing_score: 6, allocated_time: 120 }
describe('CMS tournament validation', () => {
  test('accepts independent event settings and deduplicates question categories', () => {
    const values = Object.fromEntries(validateRule({ category: [1, '1', 4], sDate: '2028-02-29', eDate: '2028-03-01', subscriptionPrice: '10' }, rule).map(change => [change.column, change.value]))
    expect(values.category).toBe('[1,4]')
    expect(values.sdate).toBe('2028-02-29')
    expect(values.subscription_price).toBe(10)
  })
  test('rejects invalid calendar dates and reversed campaigns', () => {
    expect(() => validateRule({ sDate: '2027-02-29' }, rule)).toThrow()
    expect(() => validateRule({ sDate: '2027-03-02', eDate: '2027-03-01' }, rule)).toThrow()
  })
  test('rejects invalid scoring and payment settings', () => {
    expect(() => validateRule({ passingScore: 13 }, rule)).toThrow()
    expect(() => validateRule({ questionSet: 1001 }, rule)).toThrow()
    expect(() => validateRule({ subscriptionPrice: -1 }, rule)).toThrow()
    expect(() => validateRule({ subscriptionFrequency: 'UNKNOWN' }, rule)).toThrow()
    expect(() => validateRule({ subscriptionServiceType: 'bad/service' }, rule)).toThrow()
  })
  test('rejects malformed presentation and category settings', () => {
    expect(() => validateRule({ theme: '{"order":-1}' }, rule)).toThrow()
    expect(() => validateRule({ category: [-2] }, rule)).toThrow()
    expect(() => validateRule({ theme: '{"questionSelectionMode":"easy"}' }, rule)).toThrow()
    expect(() => validateRule({ theme: '{"questionSelectionMode":"balanced"}' }, rule)).not.toThrow()
  })
})
