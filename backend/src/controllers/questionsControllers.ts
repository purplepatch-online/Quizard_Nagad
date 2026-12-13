import type { Context } from 'hono'
import sql from '../db'
import { getAuthenticatedUser } from './authControllers'
import { hasQuizAccess, isWhitelistedMsisdn } from '../lib/subscriptionAccess'
import { cacheQuestionAnswers } from '../lib/quizSessionStore'
import { getEventCatalog, playableEvent } from '../lib/eventCatalog'
import { selectQuizQuestions } from '../lib/questionSelector'
import { selectionMode } from '../lib/questionSelectionPolicy'

const subTopics: Record<string, number[]> = {
  bcs_prep: [1, 4, 7, 8, 9, 24, 28, 32],
  bcs_job: [25, 1, 4, 6, 7, 8, 9, 24, 25, 28, 32, 33],
  bcs_class8: [9, 28, 29, 32, 33, 43, 38, 34],
}

const categories = (value: unknown) => {
  if (!value) return []
  const raw = String(value).trim()
  try {
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) return parsed.map(Number).filter(Number.isInteger)
  } catch { /* use delimited fallback */ }
  return raw.replace(/^\[|\]$/g, '').split(/[,;\s]+/).map((item) => Number(item.replaceAll('"', ''))).filter(Number.isInteger)
}

const numberQuery = (value: string | undefined) => {
  if (!value) return null
  const number = Number(value)
  return Number.isInteger(number) ? number : null
}

export const getQuestions = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ error: 'Unauthorized' }, 401)

  const query = c.req.query()
  const ruleQuery = query.rules?.trim() || query.event_id?.trim() || null
  const portal = numberQuery(query.portal)
  const eventId = numberQuery(ruleQuery ?? undefined)
  const trial = query.trial === 'true' || query.trial === '1'

  try {
    if (!trial && eventId && !(await hasQuizAccess(user.id, user.username, eventId))) {
      return c.json({ message: 'An active subscription is required for this quiz.', status: false }, 403)
    }

    const rule = ruleQuery
      ? (await sql`
          select * from cms_rules
          where id = ${Number(ruleQuery)} and status = 'active'
            and (${portal}::integer is null or company_id = ${portal})
          limit 1
        `)[0]
      : (await sql`
          select * from cms_rules
          where status = 'active' and (${portal}::integer is null or company_id = ${portal})
          order by id limit 1
        `)[0]

    if (!rule) return c.json({ error: 'Invalid rules or company.' }, 400)

    let categoryIds = categories(rule.category)
    const subTopic = query.sub_topic?.trim()
    if (subTopic && [75, 149, 150].includes(rule.id)) {
      categoryIds = subTopics[subTopic.toLowerCase()] ?? [numberQuery(subTopic)].filter((value): value is number => value !== null)
    }
    if (rule.events === 'রামাদান কুইজ' && query.child_portal === '21') {
      categoryIds = [1, 4, 5, 6, 7, 8, 9, 10, 11, 21]
    }

    const portalId = portal ?? rule.company_id ?? 15
    if (rule.is_event) {
      const catalogRule = (await getEventCatalog(Number(portalId))).find(event => event.id === Number(rule.id))
      if (!catalogRule || !playableEvent(catalogRule)) return c.json({ message: 'This quiz is not available for play on this Bangladesh calendar date.' }, 409)
    }
    const questionCount = trial ? 5 : (Number(rule.question_set) > 0 ? Number(rule.question_set) : 60)
    if (!Number.isSafeInteger(questionCount) || questionCount > 1000) return c.json({ error: 'Invalid question count in quiz rules.' }, 400)
    const isTournamentRound = !trial && String(rule.event_type ?? '').toLowerCase() === 'tournament'
    const questions = await selectQuizQuestions({
      userId: Number(user.id), portalId: Number(portalId), eventId: Number(rule.id),
      count: questionCount, categoryIds, trial, tournament: isTournamentRound,
      mode: selectionMode(rule.theme, process.env.QUIZ_QUESTION_SELECTION_MODE),
    })
    if (!questions.length) return c.json({ error: 'No approved questions are available for this quiz.' }, 400)

    // Prewarm answer keys in Redis, matching .NET. A cache outage must not
    // prevent questions from loading; answer clicks can warm individual keys.
    await cacheQuestionAnswers(questions.map((question) => ({
      questionId: Number(question.id),
      answer: String(question.answer ?? ''),
    }))).catch(() => console.error('[redis] answer cache warm failed'))

    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(new Date())
    const maxRoundResult = await sql`
      select coalesce(max(round_number), 0)::int as round
      from quizapp_quizplaysummery
      where msisdn = ${user.username} and event_id = ${rule.id} and date = ${today}
        and is_valid = true and question_count > 0
    `
    const roundNumber = Number(maxRoundResult[0]?.round ?? 0) + 1
    const normalRounds = Math.max(1, Number(rule.round ?? 1))
    const extraRound = (await sql`select greatest(rounds_count - rounds_used, 0)::int as available from quizapp_user_extra_round where user_id = ${user.id} and portal_id = ${portalId} and event_id = ${rule.id} and date = ${today}::date limit 1`)[0]
    const extraRoundsAvailable = Number(extraRound?.available ?? 0)
    if (!trial && !isWhitelistedMsisdn(user.username) && roundNumber > normalRounds + extraRoundsAvailable) {
      return c.json({ success: false, message: "Daily round limit reached. Redeem an extra round with 60 XP to continue.", roundNumber, normalRounds, extraRoundsAvailableToday: extraRoundsAvailable }, 403)
    }
    if (!trial) {
      await sql.begin(async (tx) => {
        const summary = (await tx`
          insert into quizapp_quizplaysummery
            (user_id, msisdn, event_id, portal_id, round_number, right_count,
             time_taken, date, is_valid, created_at, updated_at)
          values
            (${user.id}, ${user.username}, ${rule.id}, ${portalId}, ${roundNumber},
             0, 0, ${today}, false, (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka'))
          returning id
        `)[0]

        // The legacy table name is retained, but daily rounds also need a
        // record of presented (including unanswered) questions for repetition control.
        if (summary) {
          for (const question of questions) {
            await tx`
              insert into quizapp_tournament_question_history
                (summary_id, user_id, portal_id, event_id, question_id, presented_at)
              values
                (${summary.id}, ${user.id}, ${portalId}, ${rule.id}, ${question.id},
                 (now() at time zone 'Asia/Dhaka'))
              on conflict (summary_id, question_id) do nothing
            `
          }
        }
      })
    }

    return c.json(questions.map((question) => ({
      id: question.id,
      question: portalId === 18 ? String(question.question).replaceAll(' ', '') : question.question,
      option1: question.option1,
      option2: question.option2,
      option3: question.option3 ?? '',
      option4: question.option4 ?? '',
      options_nub: question.options_nub ?? 4,
      category: question.category_id ?? (categoryIds[0] || 14),
      weightage: 1,
      ...(trial ? { answer: question.answer } : {}),
    })))
  } catch (error) {
    console.error('Question loading failed:', error)
    return c.json({ error: 'Unable to load questions' }, 500)
  }
}
