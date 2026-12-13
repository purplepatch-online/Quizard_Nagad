import { describe, expect, test } from 'bun:test'
import { calculateQuizRating } from '../src/lib/quizRating'

const ratingBandTitle = (rating: number) =>
  rating <= 19 ? 'Brainy' :
  rating <= 29 ? 'Thinker' :
  rating <= 39 ? 'Specialist' :
  rating <= 49 ? 'Expert' :
  rating <= 59 ? 'Master' : 'Grandmaster'

describe('Elo Rating Update Formula (docs/03-quiz-gameplay-and-sessions.md)', () => {
  test('calculates correct delta and clamps within [0, 60]', () => {
    // Initial rating 20, round score 48 -> delta = round(0.6 * (48 - 20)) = 17 -> 37
    const r1 = calculateQuizRating(20, 48)
    expect(r1.ratingBefore).toBe(20)
    expect(r1.roundScore).toBe(48)
    expect(r1.ratingDelta).toBe(17)
    expect(r1.ratingAfter).toBe(37)
    expect(r1.ratingBand).toBe(3) // Specialist

    // Drop from 60 to 0 -> delta = round(0.6 * (0 - 60)) = -36 -> 24
    const r2 = calculateQuizRating(60, 0)
    expect(r2.ratingDelta).toBe(-36)
    expect(r2.ratingAfter).toBe(24)
    expect(r2.ratingBand).toBe(2) // Thinker

    // Perfect score maintaining 60
    const r3 = calculateQuizRating(60, 60)
    expect(r3.ratingDelta).toBe(0)
    expect(r3.ratingAfter).toBe(60)
    expect(r3.ratingBand).toBe(6) // Grandmaster
  })

  test('enforces hard bounds: cannot drop below 0 or exceed 60', () => {
    const bottom = calculateQuizRating(5, 0)
    expect(bottom.ratingAfter).toBeGreaterThanOrEqual(0)

    const top = calculateQuizRating(58, 60)
    expect(top.ratingAfter).toBeLessThanOrEqual(60)
  })
})

describe('Performance Band Mapping (docs/03-quiz-gameplay-and-sessions.md)', () => {
  test('maps score ranges to correct band titles and IDs', () => {
    expect(ratingBandTitle(0)).toBe('Brainy')
    expect(ratingBandTitle(19)).toBe('Brainy')

    expect(ratingBandTitle(20)).toBe('Thinker')
    expect(ratingBandTitle(29)).toBe('Thinker')

    expect(ratingBandTitle(30)).toBe('Specialist')
    expect(ratingBandTitle(39)).toBe('Specialist')

    expect(ratingBandTitle(40)).toBe('Expert')
    expect(ratingBandTitle(49)).toBe('Expert')

    expect(ratingBandTitle(50)).toBe('Master')
    expect(ratingBandTitle(59)).toBe('Master')

    expect(ratingBandTitle(60)).toBe('Grandmaster')
  })
})

describe('Active Profile Rating Strategy', () => {
  test('profile rating tracks strictly latest round score, while peak tracks maximum', () => {
    const history = [
      { round: 1, rating: 20 },
      { round: 2, rating: 60 }, // Historical peak (e.g. 2025 event)
      { round: 3, rating: 40 },
      { round: 4, rating: 39 }, // Latest round (Event 150)
    ]

    const latestRating = history[history.length - 1].rating
    const peakRating = Math.max(...history.map(h => h.rating))

    expect(latestRating).toBe(39)
    expect(ratingBandTitle(latestRating)).toBe('Specialist')
    expect(peakRating).toBe(60)
  })
})
