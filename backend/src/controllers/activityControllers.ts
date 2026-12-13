import type { Context } from 'hono'
import sql from '../db'
import { getAuthenticatedUser } from './authControllers'

const dateKey = (value: unknown) => value instanceof Date
  ? value.toISOString().slice(0, 10)
  : String(value ?? '').slice(0, 10)

export const getActivityHistory = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ error: 'Unauthorized' }, 401)

  const year = Number(c.req.query('year') ?? Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Dhaka', year: 'numeric' }).format(new Date())))
  const monthValue = c.req.query('month')
  const month = monthValue ? Number(monthValue) : null
  const portal = Number(c.req.query('portal') ?? 15)

  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    return c.json({ error: 'Year must be between 2000 and 2100.' }, 400)
  }
  if (month !== null && (!Number.isInteger(month) || month < 1 || month > 12)) {
    return c.json({ error: 'Month must be between 1 and 12.' }, 400)
  }
  if (!Number.isInteger(portal) || portal <= 0) {
    return c.json({ error: 'Portal must be greater than zero.' }, 400)
  }

  const plays = month === null
    ? await sql`
        select date::date as date,
               count(*)::int as rounds_count,
               coalesce(sum(right_count), 0)::int as score,
               array_remove(array_agg(distinct event_id), null) as event_ids
        from quizapp_quizplaysummery
        where user_id = ${user.id}
          and portal_id = ${portal}
          and is_valid = true
          and not (coalesce(question_count, 0) = 0 and coalesce(right_count, 0) = 0 and coalesce(time_taken, 0) = 0)
          and date >= make_date(${year}, 1, 1)
          and date < make_date(${year + 1}, 1, 1)
        group by date::date
        order by date::date
      `
    : await sql`
        select date::date as date,
               count(*)::int as rounds_count,
               coalesce(sum(right_count), 0)::int as score,
               array_remove(array_agg(distinct event_id), null) as event_ids
        from quizapp_quizplaysummery
        where user_id = ${user.id}
          and portal_id = ${portal}
          and is_valid = true
          and not (coalesce(question_count, 0) = 0 and coalesce(right_count, 0) = 0 and coalesce(time_taken, 0) = 0)
          and date >= make_date(${year}, ${month}, 1)
          and date < (make_date(${year}, ${month}, 1) + interval '1 month')
        group by date::date
        order by date::date
      `

  const ledger = month === null
    ? await sql`
        select created_at::date as date, coalesce(sum(xp_amount), 0)::int as xp_earned
        from quizapp_xp_ledger
        where user_id = ${user.id}
          and portal_id = ${portal}
          and created_at >= make_date(${year}, 1, 1)
          and created_at < make_date(${year + 1}, 1, 1)
        group by created_at::date
      `
    : await sql`
        select created_at::date as date, coalesce(sum(xp_amount), 0)::int as xp_earned
        from quizapp_xp_ledger
        where user_id = ${user.id}
          and portal_id = ${portal}
          and created_at >= make_date(${year}, ${month}, 1)
          and created_at < (make_date(${year}, ${month}, 1) + interval '1 month')
        group by created_at::date
      `

  const repairs = month === null
    ? await sql`
        select repaired_date::date as repaired_date
        from quizapp_user_streak_repair
        where user_id = ${user.id}
          and portal_id = ${portal}
          and repaired_date >= make_date(${year}, 1, 1)
          and repaired_date < make_date(${year + 1}, 1, 1)
      `
    : await sql`
        select repaired_date::date as repaired_date
        from quizapp_user_streak_repair
        where user_id = ${user.id}
          and portal_id = ${portal}
          and repaired_date >= make_date(${year}, ${month}, 1)
          and repaired_date < (make_date(${year}, ${month}, 1) + interval '1 month')
      `
  const streak = (await sql`
    select current_streak, longest_streak, total_xp
    from quizapp_user_streak
    where user_id = ${user.id} and portal_id = ${portal}
    order by id desc limit 1
  `)[0]

  const xpByDate = new Map(ledger.map((row) => [dateKey(row.date), Number(row.xp_earned ?? 0)]))
  const activityByDate = new Map<string, {
    date: string; roundsCount: number; xpEarned: number; eventIds: number[];
    isCurrentStreakDay: boolean; isStreakRepaired: boolean;
  }>()
  for (const row of plays) {
    const date = dateKey(row.date)
    activityByDate.set(date, {
      date,
      roundsCount: Number(row.rounds_count ?? 0),
      xpEarned: xpByDate.get(date) ?? 0,
      eventIds: (row.event_ids ?? []).map(Number).filter((eventId: number) => eventId > 0).sort((a: number, b: number) => a - b),
      isCurrentStreakDay: false,
      isStreakRepaired: false,
    })
  }
  for (const repair of repairs) {
    const date = dateKey(repair.repaired_date)
    const current = activityByDate.get(date)
    if (current) current.isStreakRepaired = true
    else activityByDate.set(date, {
      date, roundsCount: 0, xpEarned: xpByDate.get(date) ?? 0, eventIds: [],
      isCurrentStreakDay: false, isStreakRepaired: true,
    })
  }
  const activeDates = new Set([...activityByDate.values()].map((row) => row.date));
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const currentStreakDates: string[] = [];
  const cursor = new Date(today + "T00:00:00Z");
  while (activeDates.has(cursor.toISOString().slice(0, 10))) {
    currentStreakDates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  // A current streak must be anchored to today. Do not fall back to the persisted value when today has no qualifying activity; that value can be stale after a missed day or after a streak-repair purchase.
  const currentStreak = currentStreakDates.length;
  const currentStreakSet = new Set(currentStreakDates);
  const dailyActivity = [...activityByDate.values()]
    .map((row) => ({ ...row, isCurrentStreakDay: currentStreakSet.has(row.date) }))
    .sort((a, b) => a.date.localeCompare(b.date))

  return c.json({
    year,
    month,
    totalRounds: dailyActivity.reduce((sum, row) => sum + row.roundsCount, 0),
    activeDays: dailyActivity.length,
    xpEarned: dailyActivity.reduce((sum, row) => sum + row.xpEarned, 0),
    totalXp: Number(streak?.total_xp ?? 0),
    currentStreak,
    longestStreak: Number(streak?.longest_streak ?? 0),
    dailyActivity,
  })
}
