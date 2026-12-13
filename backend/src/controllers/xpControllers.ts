import { getEventCatalog, playableEvent } from '../lib/eventCatalog'
import type { Context } from 'hono'
import sql from '../db'
import { getAuthenticatedUser } from './authControllers'
import { isWhitelistedMsisdn, getSubscribedServices, hasAnySubscription } from '../lib/subscriptionAccess'

const dateKey = (value: unknown) => value instanceof Date
  ? value.toISOString().slice(0, 10)
  : String(value ?? '').slice(0, 10)

export const getXpSummary = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ error: 'Unauthorized' }, 401)
  const portal = portalOf(c.req.query('portal'))
  const [ledgerRows, streakRows, plays, repairs, subscription, milestoneClaims] = await Promise.all([
    sql`select id, source_event, xp_amount, balance_after, to_char(created_at, 'YYYY-MM-DD"T"HH24:MI:SS') as created_at from quizapp_xp_ledger where user_id = ${user.id} and portal_id = ${portal} order by created_at desc limit 50`,
    sql`select current_streak, longest_streak, total_xp, last_played_date from quizapp_user_streak where user_id = ${user.id} and portal_id = ${portal} order by id desc limit 1`,
    sql`select date::date as activity_date, count(*)::int as rounds_count, array_remove(array_agg(distinct event_id), null) as event_ids from quizapp_quizplaysummery where user_id = ${user.id} and portal_id = ${portal} and is_valid = true and not (coalesce(question_count, 0) = 0 and coalesce(right_count, 0) = 0 and coalesce(time_taken, 0) = 0) and date >= ((now() at time zone 'Asia/Dhaka')::date) - interval '365 days' and date < ((now() at time zone 'Asia/Dhaka')::date) + interval '1 day' group by date::date`,
    sql`select repaired_date from quizapp_user_streak_repair where user_id = ${user.id} and portal_id = ${portal} and repaired_date >= ((now() at time zone 'Asia/Dhaka')::date) - 365 and repaired_date <= ((now() at time zone 'Asia/Dhaka')::date)`,
    hasAnySubscription(user.id, portal, user.username),
    sql`select 1 from quizapp_xp_ledger where user_id = ${user.id} and portal_id = ${portal} and source_event = 'streak_15_day_milestone' limit 1`,
  ])

  const streak = streakRows[0] ?? {}
  const ledgerByDate = new Map<string, number>()
  for (const row of await sql`select created_at::date as activity_date, coalesce(sum(xp_amount), 0)::int as xp_earned from quizapp_xp_ledger where user_id = ${user.id} and portal_id = ${portal} and created_at >= ((now() at time zone 'Asia/Dhaka')::date) - interval '365 days' group by created_at::date`) {
    ledgerByDate.set(dateKey(row.activity_date), Number(row.xp_earned ?? 0))
  }
  const activeDates = new Set<string>([...plays.map((row) => dateKey(row.activity_date)), ...repairs.map((row) => dateKey(row.repaired_date))])
  const sortedDates = [...activeDates].sort()
  let longestStreak = 0
  let run = 0
  let previous: Date | null = null
  for (const dateValue of sortedDates) {
    const date = new Date(`${dateValue}T00:00:00Z`)
    if (previous && (date.getTime() - previous.getTime()) === 86400000) run += 1
    else run = 1
    longestStreak = Math.max(longestStreak, run)
    previous = date
  }
  const currentDates: string[] = []
  const cursor = new Date(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()) + 'T00:00:00Z')
  cursor.setUTCHours(0, 0, 0, 0)
  while (activeDates.has(cursor.toISOString().slice(0, 10))) {
    currentDates.push(cursor.toISOString().slice(0, 10))
    cursor.setUTCDate(cursor.getUTCDate() - 1)
  }
  const currentStreak = currentDates.length
  const dailyByDate = new Map<string, { date: string; roundsCount: number; xpEarned: number; eventIds: number[]; isCurrentStreakDay: boolean; isStreakRepaired: boolean }>()
  for (const row of plays) {
    const date = dateKey(row.activity_date)
    dailyByDate.set(date, { date, roundsCount: Number(row.rounds_count ?? 0), xpEarned: ledgerByDate.get(date) ?? 0, eventIds: (row.event_ids ?? []).map(Number), isCurrentStreakDay: currentDates.includes(date), isStreakRepaired: repairs.some((repair) => String(repair.repaired_date) === date) })
  }
  for (const repair of repairs) {
    const date = dateKey(repair.repaired_date)
    if (!dailyByDate.has(date)) dailyByDate.set(date, { date, roundsCount: 0, xpEarned: ledgerByDate.get(date) ?? 0, eventIds: [], isCurrentStreakDay: currentDates.includes(date), isStreakRepaired: true })
  }
  const cycleDay = currentStreak === 0 ? 0 : ((currentStreak - 1) % 15) + 1
  const ledger = ledgerRows.map((row) => ({
    id: Number(row.id), sourceEvent: row.source_event ?? 'quiz_play',
    title: row.source_event === 'streak_15_day_milestone'
      ? '১৫ দিনের স্ট্রিক মাইলস্টোন'
      : String(row.source_event ?? 'quiz_play').replaceAll('_', ' '),
    xpAmount: Number(row.xp_amount ?? 0), balanceAfter: Number(row.balance_after ?? 0),
    date: row.created_at, type: Number(row.xp_amount ?? 0) < 0 ? 'spent' : 'earned',
  }))
  return c.json({
    currentStreak, milestoneDays: 15, daysRemaining: currentStreak === 0 ? 15 : 15 - cycleDay,
    progressPercent: cycleDay === 0 ? 0 : Math.round((cycleDay * 100) / 15),
    longestStreak: Math.max(Number(streak.longest_streak ?? 0), longestStreak), totalXp: Number(streak.total_xp ?? 0),
    streak15Rewarded: milestoneClaims.length > 0,
    isRedeemable: isWhitelistedMsisdn(user.username) || subscription, lastPlayedDate: streak.last_played_date ?? null,
    dailyActivity: [...dailyByDate.values()].sort((a, b) => a.date.localeCompare(b.date)), ledger,
  })
}

const portalOf = (value: unknown) => Number.isInteger(Number(value)) && Number(value) > 0 ? Number(value) : 15

const getTournaments = async (portal: number) => (await getEventCatalog(portal)).filter(rule => playableEvent(rule)).map(rule => ({
  eventId: rule.id, name: rule.events, serviceType: rule.subscription_service_type, slug: String(rule.id),
  normalRounds: Number(rule.round || 2), questionCount: Number(rule.question_set || 60), isFree: Number(rule.subscription_price || 0) <= 0,
}))

export const getXpCatalog = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ error: 'Unauthorized' }, 401)
  const portal = portalOf(c.req.query('portal'))
  const eventId = Number(c.req.query('event_id') ?? 150)
  const streak = (await sql`select total_xp, current_streak, longest_streak from quizapp_user_streak where user_id = ${user.id} and portal_id = ${portal} order by id desc limit 1`)[0]
  const extra = (await sql`select greatest(rounds_count - rounds_used, 0)::int as available, rounds_used from quizapp_user_extra_round where user_id = ${user.id} and portal_id = ${portal} and event_id = ${eventId} and date = ((now() at time zone 'Asia/Dhaka')::date) limit 1`)[0]
  const [repairs, recentPlays, todayRows] = await Promise.all([
    sql`select repaired_date, created_at from quizapp_user_streak_repair where user_id = ${user.id} and portal_id = ${portal} and repaired_date >= ((now() at time zone 'Asia/Dhaka')::date) - 15 and repaired_date < ((now() at time zone 'Asia/Dhaka')::date) order by repaired_date desc limit 15`,
    sql`select distinct date::date as activity_date from quizapp_quizplaysummery where user_id = ${user.id} and portal_id = ${portal} and not (coalesce(question_count, 0) = 0 and coalesce(right_count, 0) = 0 and coalesce(time_taken, 0) = 0) and date >= ((now() at time zone 'Asia/Dhaka')::date) - 15 and date < ((now() at time zone 'Asia/Dhaka')::date)`,
    sql`select ((now() at time zone 'Asia/Dhaka')::date) as today`,
  ])
  const knownTournaments = await getTournaments(portal)
  const tournamentEventIds = knownTournaments.length ? knownTournaments.map((tournament) => tournament.eventId) : [-1]
  const [subscriptionRows, tournamentPlayRows, tournamentExtraRows] = await Promise.all([
    getSubscribedServices(user.id, portal, user.username),
    sql`select event_id, coalesce(max(round_number), 0)::int as rounds_played
        from quizapp_quizplaysummery
        where user_id = ${user.id} and portal_id = ${portal}
          and event_id in ${sql(tournamentEventIds)}
          and date = ((now() at time zone 'Asia/Dhaka')::date)
          and is_valid = true and question_count > 0
        group by event_id`,
    sql`select event_id, greatest(rounds_count - rounds_used, 0)::int as available, rounds_used
        from quizapp_user_extra_round
        where user_id = ${user.id} and portal_id = ${portal}
          and event_id in ${sql(tournamentEventIds)}
          and date = ((now() at time zone 'Asia/Dhaka')::date)`
  ])
  const subscribedServiceTypes = subscriptionRows
  const playsByEvent = new Map(tournamentPlayRows.map((row) => [Number(row.event_id), Number(row.rounds_played ?? 0)]))
  const extraByEvent = new Map(tournamentExtraRows.map((row) => [Number(row.event_id), { available: Number(row.available ?? 0), used: Number(row.rounds_used ?? 0) }]))
  const subscribedTournaments = knownTournaments.map((tournament) => {
    const isSubscribed = tournament.isFree || isWhitelistedMsisdn(user.username) || subscribedServiceTypes.has(tournament.serviceType.toLowerCase())
    const extraRounds = extraByEvent.get(tournament.eventId) ?? { available: 0, used: 0 }
    return {
      ...tournament,
      isSubscribed,
      roundsPlayedToday: playsByEvent.get(tournament.eventId) ?? 0,
      extraRoundsAvailableToday: extraRounds.available,
      extraRoundsUsedToday: extraRounds.used,
    }
  })
  const selectedTournament = subscribedTournaments.find((tournament) => tournament.eventId === eventId)
    ?? subscribedTournaments.find((tournament) => tournament.isSubscribed)
    ?? subscribedTournaments[0]

  const totalXp = Number(streak?.total_xp ?? 0)
  const subscribed = Boolean(selectedTournament?.isSubscribed)
  const today = dateKey(todayRows[0]?.today)
  const playedDates = new Set(recentPlays.map((row) => dateKey(row.activity_date)))
  const repairedDates = new Set(repairs.map((row) => dateKey(row.repaired_date)))
  const missedRepairableDates = []
  const repairedDatesList = repairs.map((row) => {
    const date = dateKey(row.repaired_date)
    const day = new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })
    return { date, dayName: day, repairedAt: row.created_at }
  })
  const todayDate = new Date(`${today}T00:00:00Z`)
  for (let offset = 1; offset <= 15; offset += 1) {
    const dateObject = new Date(todayDate)
    dateObject.setUTCDate(dateObject.getUTCDate() - offset)
    const date = dateObject.toISOString().slice(0, 10)
    if (!playedDates.has(date) && !repairedDates.has(date)) {
      missedRepairableDates.push({
        date,
        dayName: dateObject.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }),
        xpCost: 100,
      })
    }
  }
  return c.json({
    totalXp, isSubscribedTournament: subscribed, hasAnyTournamentSubscription: subscribedTournaments.some(tournament => tournament.isSubscribed), targetEventId: eventId,
    subscribedTournaments,
    extraRound: { costXp: 60, canRedeem: subscribed && totalXp >= 60, extraRoundsAvailableToday: Number(extra?.available ?? 0), extraRoundsUsedToday: Number(extra?.rounds_used ?? 0), message: subscribed ? 'Eligible to redeem extra tournament round.' : 'Active tournament subscription is required to redeem extra rounds.' },
    streakRepair: { costXp: 100, canRedeem: totalXp >= 100 && missedRepairableDates.length > 0, missedRepairableDates, repairedDates: repairedDatesList },
  })
}

export const redeemExtraRound = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ error: 'Unauthorized' }, 401)
  const body = await c.req.json<{ portalId?: number; eventId?: number }>().catch(() => ({} as { portalId?: number; eventId?: number }))
  const portal = portalOf(body.portalId)
  const eventId = Number(body.eventId ?? 150)
  const tournament = (await getTournaments(portal)).find(rule => rule.eventId === eventId)
  if (!tournament) return c.json({ error: 'Choose an active, playable event.' }, 400)
  const serviceType = tournament.serviceType
  try {
    const result = await sql.begin(async (tx) => {
      const streak = (await tx`select * from quizapp_user_streak where user_id = ${user.id} and portal_id = ${portal} order by id desc limit 1 for update`)[0]
      if (!streak || Number(streak.total_xp) < 60) throw new Error('Insufficient XP. You need 60 XP to redeem an extra round.')
      const subscribed = tournament.isFree || isWhitelistedMsisdn(user.username) || (await getSubscribedServices(user.id, portal, user.username, tx)).has(serviceType.trim().toLowerCase())
      if (!subscribed) throw new Error('Active tournament subscription is required to redeem extra rounds.')
      const totalXp = Number(streak.total_xp) - 60
      await tx`update quizapp_user_streak set total_xp = ${totalXp}, updated_at = (now() at time zone 'Asia/Dhaka') where id = ${streak.id}`
      await tx`insert into quizapp_xp_ledger (user_id, msisdn, portal_id, xp_amount, source_event, balance_after, created_at) values (${user.id}, ${user.username}, ${portal}, -60, 'redeem_extra_round', ${totalXp}, (now() at time zone 'Asia/Dhaka'))`
      const extra = (await tx`insert into quizapp_user_extra_round (user_id, msisdn, portal_id, event_id, date, rounds_count, rounds_used, xp_cost, created_at) values (${user.id}, ${user.username}, ${portal}, ${eventId}, ((now() at time zone 'Asia/Dhaka')::date), 1, 0, 60, (now() at time zone 'Asia/Dhaka')) on conflict (msisdn, portal_id, event_id, date) do update set rounds_count = quizapp_user_extra_round.rounds_count + 1, xp_cost = quizapp_user_extra_round.xp_cost + 60 returning rounds_count, rounds_used`)[0]
      return { totalXp, available: Number(extra.rounds_count) - Number(extra.rounds_used) }
    })
    return c.json({ success: true, message: 'Extra tournament round successfully redeemed!', xpDeducted: 60, newTotalXp: result.totalXp, extraRoundsAvailableToday: result.available })
  } catch (error: any) {
    return c.json({ error: error?.message ?? 'Unable to redeem extra round.' }, 400)
  }
}

export const redeemStreakRepair = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ error: 'Unauthorized' }, 401)
  const body = await c.req.json<{ portalId?: number; targetDate?: string }>().catch(() => ({} as { portalId?: number; targetDate?: string }))
  const targetDate = body.targetDate
  const target = targetDate ? new Date(`${targetDate}T00:00:00Z`) : null
  if (!targetDate || !/^\d{4}-\d{2}-\d{2}$/.test(targetDate) || !target || Number.isNaN(target.getTime()) || target.toISOString().slice(0, 10) !== targetDate) {
    return c.json({ error: "Invalid date format. Expected 'yyyy-MM-dd'." }, 400)
  }
  const portal = portalOf(body.portalId)
  try {
    const result = await sql.begin(async (tx) => {
      const today = String((await tx`select to_char((now() at time zone 'Asia/Dhaka')::date, 'YYYY-MM-DD') as today`)[0]?.today ?? '')
      const oldestRepairableDate = new Date(`${today}T00:00:00Z`)
      oldestRepairableDate.setUTCDate(oldestRepairableDate.getUTCDate() - 15)
      const oldestDate = oldestRepairableDate.toISOString().slice(0, 10)
      if (targetDate >= today || targetDate < oldestDate) {
        throw new Error('Only a missed day from the previous 15 Bangladesh dates can be repaired.')
      }
      const played = (await tx`
        select 1 from quizapp_quizplaysummery
        where user_id = ${user.id} and portal_id = ${portal} and date::date = ${targetDate}::date
          and not (coalesce(question_count, 0) = 0 and coalesce(right_count, 0) = 0 and coalesce(time_taken, 0) = 0)
        limit 1
      `)[0]
      if (played) throw new Error('This date already has quiz activity and cannot be repaired.')
      const repaired = (await tx`
        select 1 from quizapp_user_streak_repair
        where user_id = ${user.id} and portal_id = ${portal} and repaired_date = ${targetDate}::date
        limit 1
      `)[0]
      if (repaired) throw new Error('This streak day has already been repaired.')
      const streak = (await tx`select * from quizapp_user_streak where user_id = ${user.id} and portal_id = ${portal} order by id desc limit 1 for update`)[0]
      if (!streak || Number(streak.total_xp) < 100) throw new Error('Insufficient XP. You need 100 XP to repair a streak day.')
      const totalXp = Number(streak.total_xp) - 100
      await tx`insert into quizapp_user_streak_repair (user_id, msisdn, portal_id, repaired_date, xp_cost, created_at) values (${user.id}, ${user.username}, ${portal}, ${targetDate}, 100, (now() at time zone 'Asia/Dhaka'))`
      await tx`update quizapp_user_streak set total_xp = ${totalXp}, updated_at = (now() at time zone 'Asia/Dhaka') where id = ${streak.id}`
      await tx`insert into quizapp_xp_ledger (user_id, msisdn, portal_id, xp_amount, source_event, balance_after, created_at) values (${user.id}, ${user.username}, ${portal}, -100, 'redeem_streak_repair', ${totalXp}, (now() at time zone 'Asia/Dhaka'))`
      return totalXp
    })
    return c.json({ success: true, message: 'Streak day successfully repaired!', xpDeducted: 100, newTotalXp: result, repairedDate: targetDate })
  } catch (error: any) {
    if (String(error?.code) === '23505') return c.json({ error: 'This streak day has already been repaired.' }, 400)
    return c.json({ error: error?.message ?? 'Unable to repair streak.' }, 400)
  }
}
