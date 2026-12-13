import { isQuizRoundComplete } from '../lib/quizRoundCompletion'
import { calculateQuizRating } from '../lib/quizRating'
import type { Context } from 'hono'
import sql from '../db'
import { getAuthenticatedUser } from './authControllers'
import { hasQuizAccess, isWhitelistedMsisdn } from '../lib/subscriptionAccess'
import { getAverageResponseTimeSeconds, getQuizSession, removeQuizSession } from '../lib/quizSessionStore'
import { persistQuizAnswerReview } from '../lib/quizAnswerReview'

const quizLog = (event: string, payload: Record<string, unknown>, level: 'info' | 'warn' = 'info') => {
  const timestamp = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(new Date())
  const record = JSON.stringify({ timestamp, timezone: 'Asia/Dhaka', event, ...payload })
  level === 'warn' ? console.warn(record) : console.info(record)
}

type Submission = {
  data?: string | null
  right_count?: number | string | null
  event?: number | string | null
  portal?: number | string | null
  time_taken?: number | string | null
  round_number?: number | string | null
  question_count?: number | string | null
}

type Finalized = {
  right_count: number; time_taken: number; question_count: number
  average_response_time: number
  answered_count: number
  xp_awarded: number; xp_breakdown: Record<string, number>; total_xp: number
  streak_milestone_awarded?: boolean
  current_streak: number; longest_streak: number; duplicate: boolean; valid: boolean
  rating_before: number | null; rating_delta: number | null; rating_after: number | null; rating_band: string | null
}

const numberValue = (value: unknown, fallback: number) => {
  const number = Number(value)
  return Number.isFinite(number) ? Math.trunc(number) : fallback
}

const dateKey = (value: unknown) => value instanceof Date
  ? value.toISOString().slice(0, 10)
  : String(value ?? '').slice(0, 10)

const dhakaDate = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date())

const bandTitle = (rating: number) => rating <= 19 ? 'Brainy'
  : rating <= 29 ? 'Thinker'
    : rating <= 39 ? 'Specialist'
      : rating <= 49 ? 'Expert'
        : rating <= 59 ? 'Master' : 'Grandmaster'
const bandId = (rating: number) => rating <= 19 ? 1
  : rating <= 29 ? 2
    : rating <= 39 ? 3
      : rating <= 49 ? 4
        : rating <= 59 ? 5 : 6

const result = (
  submission: { right_count: number; time_taken: number; round_number: number; event: number; portal: number; question_count: number },
  xp: Finalized,
) => ({
  status: xp.valid,
  message: xp.valid ? 'Quiz result submitted successfully' : 'Suspicious result',
  point: xp.right_count,
  right_count: xp.right_count,
  correct_count: xp.right_count,
  wrong_count: xp.answered_count - xp.right_count > 0 ? xp.answered_count - xp.right_count : 0,
  question_count: xp.question_count,
  time_taken: xp.time_taken,
  average_response_time: xp.average_response_time,
  round_number: submission.round_number,
  event_id: submission.event,
  portal_id: submission.portal,
  is_valid: xp.valid,
  validation_status: xp.valid ? 'VALID' : 'SUSPICIOUS',
  reason_msg: xp.valid ? 'valid' : 'Suspicious result',
  rating_before: xp.rating_before, rating_delta: xp.rating_delta,
  rating_after: xp.rating_after, rating_band: xp.rating_band,
  xp_awarded: xp.xp_awarded, xp_breakdown: xp.xp_breakdown, total_xp: xp.total_xp,
  current_streak: xp.current_streak, longest_streak: xp.longest_streak,
  streak_milestone_awarded: xp.streak_milestone_awarded ?? false,
  duplicate_submission: xp.duplicate,
})

export const createParticipant = (c: Context) => c.json({ message: 'Participant session created successfully', status: true })
export const recordQuizPlay = (c: Context) => c.json({ message: 'Quiz play recorded successfully', status: true })

export const submitQuizPlayResult = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ message: 'Authenticated user was not found.', status: false }, 401)

  try {
    const body = await c.req.json<Submission>()
    const submission = {
      right_count: numberValue(body.right_count, 0),
      event: numberValue(body.event, Number(process.env.DEFAULT_EVENT_ID ?? 34)),
      portal: numberValue(body.portal, Number(process.env.DEFAULT_PORTAL_ID ?? 15)),
      time_taken: numberValue(body.time_taken, 0),
      round_number: numberValue(body.round_number, 1),
      question_count: numberValue(body.question_count, 0),
    }
    if (submission.event <= 0 || submission.portal <= 0 || submission.round_number <= 0) {
      return c.json({ message: 'Event, portal, and round must be valid.', status: false }, 400)
    }
    if (!(await hasQuizAccess(user.id, user.username, submission.event))) {
      return c.json({ message: 'An active subscription is required for this quiz.', status: false }, 403)
    }

    const session = await getQuizSession(user.id, submission.event, submission.round_number)
    let answeredCount = submission.question_count
    quizLog('quiz:submit:received', {
      userId: user.id,
      eventId: submission.event,
      portalId: submission.portal,
      roundNumber: submission.round_number,
      redisSessionFound: Boolean(session),
      redisClicks: session?.clicks.length ?? 0,
      scoreSource: session ? 'redis' : 'request-body',
    })
    if (session) {
      answeredCount = session.clicks.length
      // Accepted Redis clicks, not the browser payload, are the score authority.
      submission.right_count = session.currentScore
      let expectedQuestions = session.expectedQuestionCount
      if (expectedQuestions <= 0) {
        // Backward-compatible recovery for sessions created before question totals
        // were added to Redis; the event's CMS rule supplies the authoritative total.
        const rule = (await sql`select question_set from cms_rules where id = ${submission.event} limit 1`)[0]
        expectedQuestions = Number(rule?.question_set ?? 60)
      }
      submission.question_count = Math.max(
        expectedQuestions > 0 ? expectedQuestions : 60,
        session.clicks.length,
      )
      submission.time_taken = Math.max(1, Math.min(
        Math.floor((Date.now() - session.startedAt.getTime()) / 1000),
        session.allocatedTime,
      ))
      const serverDeadlineReached = Date.now() - session.startedAt.getTime() >= session.allocatedTime * 1000
      if (!isQuizRoundComplete(expectedQuestions, session.clicks, serverDeadlineReached)) {
        return c.json({ message: 'This round was interrupted or incomplete. It has not counted; start the round again.', status: false, code: 'ROUND_INCOMPLETE' }, 409)
      }
    } else {
      // Recover only an already committed result after a lost completion response.
      const committed = (await sql`
        select right_count,time_taken,question_count from quizapp_quizplaysummery
        where user_id=${user.id} and event_id=${submission.event} and portal_id=${submission.portal}
          and round_number=${submission.round_number} and date=${dhakaDate()}::date
          and is_valid=true and question_count>0 order by id desc limit 1
      `)[0]
      if (!committed) return c.json({ message: 'Quiz session expired. The round has not counted; start again.', status: false, code: 'ROUND_INCOMPLETE' }, 409)
      submission.right_count=Number(committed.right_count)
      submission.time_taken=Number(committed.time_taken)
      submission.question_count=Number(committed.question_count)
    }
    if (submission.question_count <= 0) {
      quizLog('quiz:submit:rejected', {
        userId: user.id, eventId: submission.event, roundNumber: submission.round_number,
        reason: 'no_answers_recorded',
      })
      return c.json({ message: 'No answers were recorded for this quiz.', status: false }, 400)
    }
    const valid = submission.time_taken >= 0
      && submission.right_count >= 0
      && submission.right_count <= submission.question_count
      && !(submission.time_taken === 0 && submission.right_count > 0)
      && !(submission.time_taken > 0 && submission.right_count / submission.time_taken > 5)
    if (!valid) return c.json({ message: 'Invalid round. No result or rewards were saved.', status: false }, 409)
    const today = dhakaDate()
    const eventXpRule = (await sql`select round_xp from cms_rules where id = ${submission.event} limit 1`)[0]
    const configuredRoundXp = Math.max(0, Number(eventXpRule?.round_xp ?? 10))
    // The round completion award is exactly the value configured for this event.
    const quizCompletionXp = configuredRoundXp

    const finalized = await sql.begin(async (tx) => {
      // Lock by natural result key to make concurrent retries and XP issuance idempotent.
      const lockKey = `${user.id}:${submission.event}:${submission.portal}:${today}`
      await tx`select pg_advisory_xact_lock(hashtext(${lockKey}))`
      const existing = (await tx`
        select * from quizapp_quizplaysummery
        where user_id = ${user.id} and event_id = ${submission.event}
          and portal_id = ${submission.portal} and round_number = ${submission.round_number}
          and date::date = ${today}::date
        order by id desc limit 1 for update
      `)[0]

      if (existing?.is_valid === true && Number(existing.question_count) > 0) {
        const streak = (await tx`
          select total_xp, current_streak, longest_streak from quizapp_user_streak
          where msisdn = ${user.username} and portal_id = ${submission.portal} limit 1
        `)[0]
        const rating = (await tx`
          select rating_before, rating_delta, rating_after, rating_band
          from quizard_participant_rating_history
          where user_id = ${user.id} and portal_id = ${submission.portal}
            and event_id = ${submission.event}
            and created_at between ${existing.updated_at}::timestamp - interval '10 milliseconds'
                               and ${existing.updated_at}::timestamp + interval '10 milliseconds'
          order by id desc limit 1
        `)[0]
        // Result and ledger writes share the transaction timestamp. Recover the original
        // award on a retry so a lost HTTP response does not make the result say “+0 XP”.
        const earnedRows = await tx`
          select source_event, xp_amount from quizapp_xp_ledger
          where user_id = ${user.id} and portal_id = ${submission.portal}
            and created_at between ${existing.updated_at}::timestamp - interval '10 milliseconds'
                               and ${existing.updated_at}::timestamp + interval '10 milliseconds'
            and source_event in ('daily_check_in', 'quiz_completion', 'streak_15_day_milestone')
        `
        const breakdown: Record<string, number> = {}
        for (const row of earnedRows) breakdown[String(row.source_event)] = Number(row.xp_amount)
        return {
          right_count: Number(existing.right_count ?? 0), time_taken: Number(existing.time_taken ?? 0),
          question_count: Number(existing.question_count ?? 0),
          average_response_time: 0,
          answered_count: 0,
          xp_awarded: Object.values(breakdown).reduce<number>((sum, amount) => sum + amount, 0),
          xp_breakdown: breakdown,
          total_xp: Number(streak?.total_xp ?? 0), current_streak: Number(streak?.current_streak ?? 0),
          longest_streak: Number(streak?.longest_streak ?? 0), duplicate: true, valid: Boolean(existing.is_valid),
          rating_before: rating ? Number(rating.rating_before) : null,
          rating_delta: rating ? Number(rating.rating_delta) : null,
          rating_after: rating ? Number(rating.rating_after) : null,
          rating_band: rating ? bandTitle(Number(rating.rating_after)) : null,
        }
      }

      const completed = (await tx`
        select coalesce(max(round_number),0)::int as last_round from quizapp_quizplaysummery
        where user_id=${user.id} and event_id=${submission.event} and portal_id=${submission.portal}
          and date=${today}::date and is_valid=true and question_count>0
      `)[0]
      if (submission.round_number !== Number(completed.last_round)+1) throw new Error('Round is no longer the next available round.')

      if (valid && !isWhitelistedMsisdn(user.username)) {
        const rule = (await tx`select round from cms_rules where id = ${submission.event} limit 1`)[0]
        const normalRounds = Math.max(1, Number(rule?.round ?? 1))
        if (submission.round_number > normalRounds) {
          const consumed = await tx`
            update quizapp_user_extra_round
            set rounds_used = rounds_used + 1
            where user_id = ${user.id} and portal_id = ${submission.portal} and event_id = ${submission.event}
              and date = ${today}::date and rounds_used < rounds_count
            returning rounds_count, rounds_used
          `
          if (!consumed[0]) throw new Error("Extra round entitlement is no longer available.")
        }
      }

      if (existing) {
        await tx`
          update quizapp_quizplaysummery
          set right_count = ${submission.right_count}, time_taken = ${submission.time_taken},
              question_count = ${submission.question_count}, is_valid = ${valid}, updated_at = (now() at time zone 'Asia/Dhaka')
          where id = ${existing.id}
        `
      } else {
        await tx`
          insert into quizapp_quizplaysummery
            (user_id, msisdn, event_id, portal_id, round_number, right_count,
             time_taken, question_count, date, is_valid, created_at, updated_at)
          values
            (${user.id}, ${user.username}, ${submission.event}, ${submission.portal}, ${submission.round_number},
             ${submission.right_count}, ${submission.time_taken}, ${submission.question_count}, ${today}::date, ${valid}, (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka'))
        `
      }

      if (!valid) {
        const streak = (await tx`
          select total_xp, current_streak, longest_streak from quizapp_user_streak
          where msisdn = ${user.username} and portal_id = ${submission.portal} limit 1
        `)[0]
        return {
          right_count: submission.right_count, time_taken: submission.time_taken,
          question_count: submission.question_count, xp_awarded: 0, xp_breakdown: {},
          average_response_time: session ? getAverageResponseTimeSeconds(session) : 0,
          answered_count: answeredCount,
          total_xp: Number(streak?.total_xp ?? 0), current_streak: Number(streak?.current_streak ?? 0),
          longest_streak: Number(streak?.longest_streak ?? 0), duplicate: false, valid: false,
          rating_before: null, rating_delta: null, rating_after: null, rating_band: null,
        }
      }

      // Ratings are tracked per event, as in the .NET quiz submission flow.
      // Serialize updates for this user/event to avoid concurrent rounds using
      // the same stale starting rating.
      const ratingLockKey = `rating:${user.id}:${submission.portal}:${submission.event}`
      await tx`select pg_advisory_xact_lock(hashtext(${ratingLockKey}))`
      const latestRating = (await tx`
        select rating_after from quizard_participant_rating_history
        where user_id = ${user.id} and portal_id = ${submission.portal} and event_id = ${submission.event}
        order by created_at desc, id desc limit 1
      `)[0]
      const calculatedRating = calculateQuizRating(Number(latestRating?.rating_after ?? 20), submission.right_count)
      const { ratingBefore, roundScore, ratingDelta, ratingAfter } = calculatedRating
      const ratingBand = bandTitle(ratingAfter)
      const ratingBandValue = calculatedRating.ratingBand
      await tx`
        insert into quizard_participant_rating_history
          (user_id, portal_id, event_id, round_score, rating_before, rating_delta,
           rating_after, rating_band, created_at)
        values
          (${user.id}, ${submission.portal}, ${submission.event}, ${roundScore}, ${ratingBefore},
           ${ratingDelta}, ${ratingAfter}, ${ratingBandValue}, (now() at time zone 'Asia/Dhaka'))
      `
      await tx`select pg_advisory_xact_lock(hashtext(${`rating-global:${user.id}:${submission.portal}`}))`
      const peakRow = (await tx`
        select coalesce(max(rating_after), 0)::int as peak
        from quizard_participant_rating_history
        where user_id = ${user.id} and portal_id = ${submission.portal}
      `)[0]
      const currentRating = Number(ratingAfter)
      const currentBand = bandTitle(currentRating)
      const peakRating = Math.max(Number(peakRow?.peak ?? currentRating), currentRating)
      await tx`update auth_user set rating = ${currentRating}, rating_band = ${currentBand} where id = ${user.id}`
      await tx`update quizapp_participantdetail
        set rating = ${currentRating}, rating_band = ${currentBand}, point = ${currentRating},
          hightest = greatest(coalesce(hightest, 0), ${peakRating}), updated_at = (now() at time zone 'Asia/Dhaka')
        where user_id = ${user.id} and company_id = ${submission.portal}`

      await tx`
        insert into quizapp_user_streak
          (user_id, msisdn, portal_id, current_streak, longest_streak, total_xp, created_at, updated_at)
        values (${user.id}, ${user.username}, ${submission.portal}, 0, 0, 0, (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka'))
        on conflict (msisdn, portal_id) do nothing
      `
      const streak = (await tx`
        select * from quizapp_user_streak where msisdn = ${user.username}
          and portal_id = ${submission.portal} for update
      `)[0]
      let balance = Number(streak.total_xp ?? 0)
      const lastPlayed = streak.last_played_date == null ? null : dateKey(streak.last_played_date)
      const yesterday = new Date(`${today}T00:00:00Z`)
      yesterday.setUTCDate(yesterday.getUTCDate() - 1)
      const yesterdayKey = yesterday.toISOString().slice(0, 10)
      const nextStreak = lastPlayed === today ? Number(streak.current_streak ?? 0)
        : lastPlayed === yesterdayKey ? Number(streak.current_streak ?? 0) + 1 : 1
      const longest = Math.max(Number(streak.longest_streak ?? 0), nextStreak)
      const breakdown: Record<string, number> = {}

      // Check the Dhaka calendar date explicitly. last_played_date is streak state,
      // and legacy logins may have updated it without claiming the new daily reward.
      const dailyClaim = (await tx`
        select 1 from quizapp_xp_ledger
        where user_id = ${user.id} and portal_id = ${submission.portal}
          and source_event = 'daily_check_in'
          and created_at >= ${today}::date::timestamp
          and created_at < (${today}::date + 1)::timestamp
        limit 1
      `)[0]
      if (!dailyClaim) {
        balance += 5
        breakdown.daily_check_in = 5
        await tx`
          insert into quizapp_xp_ledger
            (user_id, msisdn, portal_id, xp_amount, source_event, balance_after, created_at)
          values (${user.id}, ${user.username}, ${submission.portal}, 5, 'daily_check_in', ${balance}, (now() at time zone 'Asia/Dhaka'))
        `
      }
      balance += quizCompletionXp
      breakdown.quiz_completion = quizCompletionXp
      await tx`
        insert into quizapp_xp_ledger
          (user_id, msisdn, portal_id, xp_amount, source_event, balance_after, created_at)
        values (${user.id}, ${user.username}, ${submission.portal}, ${quizCompletionXp}, 'quiz_completion', ${balance}, (now() at time zone 'Asia/Dhaka'))
      `
      // Award the 15-day streak milestone once per account and portal. The streak
      // row is locked above, and the date transition check prevents later rounds
      // on the same day from claiming an old milestone.
      let streakMilestoneAwarded = false
      if (lastPlayed !== today && nextStreak >= 15) {
        const milestoneClaim = (await tx`
          select 1 from quizapp_xp_ledger
          where user_id = ${user.id} and portal_id = ${submission.portal}
            and source_event = 'streak_15_day_milestone'
          limit 1
        `)[0]
        if (!milestoneClaim) {
          balance += 500
          breakdown.streak_15_day_milestone = 500
          streakMilestoneAwarded = true
          await tx`
            insert into quizapp_xp_ledger
              (user_id, msisdn, portal_id, xp_amount, source_event, balance_after, created_at)
            values (${user.id}, ${user.username}, ${submission.portal}, 500, 'streak_15_day_milestone', ${balance}, (now() at time zone 'Asia/Dhaka'))
          `
        }
      }
      await tx`
        update quizapp_user_streak
        set total_xp = ${balance}, current_streak = ${nextStreak}, longest_streak = ${longest},
            last_played_date = ${today}::date, updated_at = (now() at time zone 'Asia/Dhaka')
        where id = ${streak.id}
      `
      return {
        right_count: submission.right_count, time_taken: submission.time_taken,
        question_count: submission.question_count,
        average_response_time: session ? getAverageResponseTimeSeconds(session) : 0,
        answered_count: answeredCount,
        xp_awarded: Object.values(breakdown).reduce((sum, amount) => sum + amount, 0),
        xp_breakdown: breakdown, total_xp: balance, current_streak: nextStreak,
        longest_streak: longest, duplicate: false, valid: true,
        streak_milestone_awarded: streakMilestoneAwarded,
        rating_before: ratingBefore, rating_delta: ratingDelta,
        rating_after: ratingAfter, rating_band: ratingBand,
      }
    }) as Finalized

    if (session?.clicks.length) {
      try {
        const summary = (await sql`
          select id
          from quizapp_quizplaysummery
          where user_id = ${user.id}
            and event_id = ${submission.event}
            and portal_id = ${submission.portal}
            and round_number = ${submission.round_number}
            and date = ${today}::date
          order by id desc
          limit 1
        `)[0]
        if (summary?.id) {
          await persistQuizAnswerReview({
            clicks: session.clicks,
            summaryId: Number(summary.id),
            userId: user.id,
            portalId: submission.portal,
            eventId: submission.event,
            roundNumber: submission.round_number,
          })
        }
      } catch (error) {
        // Review persistence must not make an otherwise valid quiz result fail.
        console.error('[quiz:review:persist:failed]', {
          userId: user.id,
          eventId: submission.event,
          roundNumber: submission.round_number,
          message: error instanceof Error ? error.message : 'Unknown error',
        })
      }
    }
    await removeQuizSession(user.id, submission.event, submission.round_number).catch(() => {})
    quizLog('quiz:submit:completed', {
      userId: user.id,
      eventId: submission.event,
      portalId: submission.portal,
      roundNumber: submission.round_number,
      valid: finalized.valid,
      correctCount: finalized.right_count,
      questionCount: finalized.question_count,
      wrongCount: Math.max(0, finalized.question_count - finalized.right_count),
      xpAwarded: finalized.xp_awarded,
      totalXp: finalized.total_xp,
      ratingBefore: finalized.rating_before,
      ratingDelta: finalized.rating_delta,
      ratingAfter: finalized.rating_after,
      duplicate: finalized.duplicate,
    })
    return c.json(result({ ...submission, right_count: finalized.right_count,
      time_taken: finalized.time_taken, question_count: finalized.question_count }, finalized))
  } catch (error) {
    const failure = error as { message?: string; code?: string }
    console.error('[quiz:submit:failed]', {
      message: failure?.message ?? 'Unknown error',
      code: failure?.code,
    })
    return c.json({ message: 'Unable to submit quiz result.', status: false }, 400)
  }
}
