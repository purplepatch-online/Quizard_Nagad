import { describe, expect, test } from 'bun:test'
import { chooseQuestionCandidates, difficultyMix, difficultyQuotas, normalizeQuestionDifficulty, questionDifficultyLevels, selectionMode, selectionRating } from '../src/lib/questionSelectionPolicy'

describe('adaptive question policy', () => {
  test('accepts the CMS six-level format and normalizes legacy scalar/array labels', () => {
    for (const value of [1, '1', '[1]', [1]]) expect(normalizeQuestionDifficulty(value)).toBe(1)
    expect(normalizeQuestionDifficulty(' [ 5, 6 ] ')).toBe(6)
    expect(normalizeQuestionDifficulty([2, 4])).toBe(3)
    for (const value of [null, '', [], '[99]', [2.5], 'bad', '[1,"6"]']) {
      expect(questionDifficultyLevels(value)).toBeNull()
      expect(normalizeQuestionDifficulty(value)).toBe(2)
    }
  })
  test('trusts event-specific ratings gradually and clamps malformed extremes', () => {
    expect(selectionRating([])).toBe(30)
    expect(selectionRating([{ rating_after: 60 }])).toBe(40)
    expect(selectionRating([{ rating_after: 0 }, { rating_after: 30 }])).toBe(10)
    expect(selectionRating([{ rating_after: 60 }, { rating_after: 20 }, { rating_after: 20 }])).toBe(60)
    expect(selectionRating([{ rating_after: 'bad' }])).toBe(30)
  })
  test('higher ratings produce increasingly harder mixes at every band boundary', () => {
    const mean = (rating: number) => difficultyMix(rating).reduce((sum, weight, i) => sum + weight * (i + 1), 0)
    for (const [low, high] of [[19, 20], [29, 30], [39, 40], [49, 50], [59, 60]]) expect(mean(high)).toBeGreaterThan(mean(low))
    expect(difficultyMix(5)[0]).toBe(0.6)
    expect(difficultyMix(60)[5]).toBe(0.5)
    expect(difficultyMix(60, true)).toEqual([0.7, 0.3, 0, 0, 0, 0])
  })
  test('quota rounding always preserves the configured round size', () => {
    for (const count of [1, 5, 12, 60, 100]) {
      for (const rating of [0, 20, 30, 40, 50, 60]) {
        const quotas = difficultyQuotas(count, difficultyMix(rating))
        expect(quotas.reduce((sum, quota) => sum + quota, 0)).toBe(count)
        expect(quotas.every(quota => Number.isSafeInteger(quota) && quota >= 0)).toBe(true)
      }
    }
  })
  test('fills missing difficulty buckets with unseen questions before recycling', () => {
    const candidates = [
      { id: 1, difficulty: 1, recently_seen: true },
      { id: 2, difficulty: 2, recently_seen: false },
      { id: 3, difficulty: 3, recently_seen: false },
      { id: 3, difficulty: 3, recently_seen: false },
    ]
    const selected = chooseQuestionCandidates(candidates, [2, 0, 0, 0, 0, 0], () => 0.5)
    expect(selected.map(row => row.id).sort()).toEqual([2, 3])
    const shortage = chooseQuestionCandidates(candidates, [4, 0, 0, 0, 0, 0], () => 0.5)
    expect(shortage.length).toBe(3)
    expect(new Set(shortage.map(row => row.id)).size).toBe(3)
  })
  test('balanced and rollback modes do not depend on player rating', () => {
    expect(difficultyMix(0, false, 'balanced')).toEqual(difficultyMix(60, false, 'balanced'))
    expect(selectionMode('{"questionSelectionMode":"balanced"}')).toBe('balanced')
    expect(selectionMode('{}', 'random')).toBe('random')
    expect(selectionMode('malformed')).toBe('adaptive')
  })
})
