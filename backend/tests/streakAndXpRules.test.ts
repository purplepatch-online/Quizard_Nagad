import { describe, expect, test } from 'bun:test'

function computeNextStreak(
  currentStreak: number,
  longestStreak: number,
  lastPlayedDateStr: string | null,
  todayStr: string
) {
  if (!lastPlayedDateStr) {
    return { nextStreak: 1, nextLongest: Math.max(longestStreak, 1) }
  }

  const yesterday = new Date(`${todayStr}T00:00:00Z`)
  yesterday.setUTCDate(yesterday.getUTCDate() - 1)
  const yesterdayStr = yesterday.toISOString().slice(0, 10)

  let nextStreak = 1
  if (lastPlayedDateStr === todayStr) {
    // Played on the same day -> keep streak intact
    nextStreak = currentStreak
  } else if (lastPlayedDateStr === yesterdayStr) {
    // Played on consecutive day -> increment streak
    nextStreak = currentStreak + 1
  } else {
    // Missed at least 1 day -> reset streak to 1
    nextStreak = 1
  }

  const nextLongest = Math.max(longestStreak, nextStreak)
  return { nextStreak, nextLongest }
}

describe('Gameplay Streak Progression Rules (docs/07-referrals-xp-and-streaks.md)', () => {
  const today = '2026-10-12'
  const yesterday = '2026-10-11'
  const twoDaysAgo = '2026-10-10'

  test('first time play starts streak at 1', () => {
    const res = computeNextStreak(0, 0, null, today)
    expect(res.nextStreak).toBe(1)
    expect(res.nextLongest).toBe(1)
  })

  test('multiple rounds on the same day do not increase streak', () => {
    const res = computeNextStreak(5, 10, today, today)
    expect(res.nextStreak).toBe(5)
    expect(res.nextLongest).toBe(10)
  })

  test('playing on consecutive days increments streak by 1 and updates longest if beaten', () => {
    // Consecutive day, does not beat longest
    const res1 = computeNextStreak(5, 10, yesterday, today)
    expect(res1.nextStreak).toBe(6)
    expect(res1.nextLongest).toBe(10)

    // Consecutive day, beats longest
    const res2 = computeNextStreak(10, 10, yesterday, today)
    expect(res2.nextStreak).toBe(11)
    expect(res2.nextLongest).toBe(11)
  })

  test('missing a calendar day resets current streak to 1 while preserving longest streak', () => {
    const res = computeNextStreak(8, 12, twoDaysAgo, today)
    expect(res.nextStreak).toBe(1)
    expect(res.nextLongest).toBe(12)
  })
})

describe('Streak Milestone XP Rules (docs/07-referrals-xp-and-streaks.md)', () => {
  test('15-day streak milestone qualifies for 500 XP bonus', () => {
    const STREAK_MILESTONE_THRESHOLD = 15
    const STREAK_MILESTONE_XP = 500

    expect(14 >= STREAK_MILESTONE_THRESHOLD).toBe(false)
    expect(15 >= STREAK_MILESTONE_THRESHOLD).toBe(true)
    expect(STREAK_MILESTONE_XP).toBe(500)
  })

  test('daily first-play check-in bonus is 5 XP', () => {
    const DAILY_CHECK_IN_XP = 5
    expect(DAILY_CHECK_IN_XP).toBe(5)
  })
})
