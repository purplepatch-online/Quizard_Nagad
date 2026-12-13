import { expect, test } from 'bun:test'
import sql from '../src/db'
import { weeklyWinnerScoringCtes } from '../src/lib/weeklyWinnerScoring'

test('weekly scoring uses paired daily attempts, best three days, qualification and tie breakers', async () => {
  const eligible = sql`
    select v.*, 75 as event_id, 15 as portal_id, null::text as payer,
           60 as question_set, 180 as allocated_time,
           'Sports'::text as "serviceType", '40'::text as category,
           v.date::timestamp as created_at
    from (values
      (1, 1, '1710000001', date '2026-10-01', 58, 40),
      (2, 1, '1710000001', date '2026-10-02', 60, 42),
      (3, 1, '1710000001', date '2026-10-03', 56, 45),
      (4, 1, '1710000001', date '2026-10-04', 52, 60),
      (5, 1, '1710000001', date '2026-10-05', 60, 38),
      (6, 1, '1710000001', date '2026-10-06', 58, 48),
      (7, 1, '1710000001', date '2026-10-07', 50, 65),
      (8, 2, '1710000002', date '2026-10-04', 60, 25),
      (9, 2, '1710000002', date '2026-10-05', 60, 28),
      (10, 2, '1710000002', date '2026-10-06', 60, 30),
      (11, 3, '1710000003', date '2026-10-06', 60, 1),
      (12, 3, '1710000003', date '2026-10-07', 60, 1),
      -- A faster low-scoring attempt must not supply the winning game's time.
      (13, 2, '8801710000002', date '2026-10-04', 10, 1),
      -- Another account/phone format on the same date is still one daily round.
      (14, 20, '01710000002', date '2026-10-04', 60, 26),
      -- Same benchmark as player 2, but four active days wins the tie.
      (15, 4, '1710000004', date '2026-10-04', 60, 25),
      (16, 4, '1710000004', date '2026-10-05', 60, 28),
      (17, 4, '1710000004', date '2026-10-06', 60, 30),
      (18, 4, '1710000004', date '2026-10-07', 1, 180),
      -- Equal score, time and attendance resolves by user ID.
      (19, 5, '1710000005', date '2026-10-04', 60, 25),
      (20, 5, '1710000005', date '2026-10-05', 60, 28),
      (21, 5, '1710000005', date '2026-10-06', 60, 30)
    ) v(id, user_id, msisdn, date, right_count, time_taken)
  `
  const rows = await sql`
    with ${weeklyWinnerScoringCtes(eligible)}
    select * from ranked order by serial_no
  `
  expect(rows.map(row => row.user_id)).toEqual([4, 2, 5, 1])
  const midWeek = rows.find(row => row.user_id === 2)!
  expect(Number(midWeek.days_played)).toBe(3)
  expect(Number(midWeek.right_count)).toBe(180)
  expect(Number(midWeek.time_taken)).toBe(83)
  expect(Number(midWeek.effective_score)).toBe(180)
  expect(Number(midWeek.effective_time)).toBe(85.05)
  const fullWeek = rows.find(row => row.user_id === 1)!
  expect(Number(fullWeek.days_played)).toBe(7)
  expect(Number(fullWeek.right_count)).toBe(178)
  expect(Number(fullWeek.time_taken)).toBe(120)
  expect(Number(fullWeek.effective_score)).toBe(177.06)
  expect(Number(fullWeek.effective_time)).toBe(121.63)
})
