import type { Context } from 'hono'
import sql from '../db'
import { getAuthenticatedUser } from './authControllers'
import { hasQuizAccess } from '../lib/subscriptionAccess'
import { cacheAnswer, checkRateLimit, getCachedAnswer, getQuizSession, recordQuizClick, startQuizSession } from '../lib/quizSessionStore'

const quizLog = (event: string, payload: Record<string, unknown>, level: 'info' | 'warn' = 'info') => {
  const timestamp = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(new Date())
  const record = JSON.stringify({ timestamp, timezone: 'Asia/Dhaka', event, ...payload })
  level === 'warn' ? console.warn(record) : console.info(record)
}

type StartBody = { eventId?: number; roundNumber?: number; allocatedTime?: number; questionCount?: number; subTopic?: string | null }
type ClickBody = { eventId?: number; roundNumber?: number; questionId?: number; selectedOption?: string; clientElapsedSeconds?: number }

const intValue = (value: unknown, fallback = 0) => {
  const number = Number(value)
  return Number.isInteger(number) ? number : fallback
}

const requireAccess = async (c: Context, eventId: number) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return { user: null, response: c.json({ error: 'Unauthorized' }, 401) }
  if (!(await hasQuizAccess(user.id, user.username, eventId))) {
    return { user: null, response: c.json({ success: false, message: 'An active subscription is required for this quiz.' }, 403) }
  }
  return { user, response: null }
}

export const startSession = async (c: Context) => {
  const body = await c.req.json<StartBody>()
  const eventId = intValue(body.eventId)
  const roundNumber = intValue(body.roundNumber, 1)
  let allocatedTime = Math.max(intValue(body.allocatedTime, 180), 1)
  if (eventId <= 0 || roundNumber <= 0) return c.json({ success: false, message: 'Invalid event or round.' }, 400)

  const access = await requireAccess(c, eventId)
  if (!access.user) return access.response
  const rule = (await sql`select question_set,allocated_time from cms_rules where id = ${eventId} limit 1`)[0]
  const configuredQuestionCount = Number(rule?.question_set ?? 60)
  const draft = (await sql`
    select count(h.question_id)::int as question_count
    from quizapp_tournament_question_history h
    where h.summary_id = (
      select id from quizapp_quizplaysummery where user_id=${access.user.id} and event_id=${eventId}
        and round_number=${roundNumber} and date=(now() at time zone 'Asia/Dhaka')::date
        and question_count is null order by id desc limit 1
    )
  `)[0]
  const questionCount = Number(draft?.question_count) || (configuredQuestionCount > 0 ? configuredQuestionCount : 60)
  allocatedTime = Math.max(1,Number(rule?.allocated_time ?? 180))
  const session = await startQuizSession(access.user.id, eventId, roundNumber, allocatedTime, questionCount)
  return c.json({ sessionId: session.sessionId, serverStartTime: session.startedAt, allocatedTime,
    remainingTimeSeconds: Math.max(0, allocatedTime - (Date.now() - session.startedAt.getTime()) / 1000),
    questionCount, success: true })
}

export const recordOptionClick = async (c: Context) => {
  const body = await c.req.json<ClickBody>()
  const eventId = intValue(body.eventId)
  const roundNumber = intValue(body.roundNumber, 1)
  const questionId = intValue(body.questionId)
  const selectedOption = String(body.selectedOption ?? '')
  if (eventId <= 0 || roundNumber <= 0 || questionId <= 0 || !selectedOption) {
    return c.json({ success: false, message: 'Invalid quiz click.' }, 400)
  }

  const access = await requireAccess(c, eventId)
  if (!access.user) return access.response
  if (!await checkRateLimit(access.user.id, eventId)) {
    return c.json({ success: false, message: 'Rate limit exceeded (5 clicks/sec).' }, 429)
  }

  let answer = await getCachedAnswer(questionId)
  if (!answer) {
    // The legacy schema stores the correct choice in cms_questions.ans.
    // Alias it for the handler's local `answer` variable.
    const question = (await sql`select ans as answer from cms_questions where id = ${questionId} limit 1`)[0]
    answer = question?.answer
    if (answer) await cacheAnswer(questionId, answer)
  }

  const cleanAnswer = String(answer ?? '').trim().toLowerCase()
  const cleanSelected = selectedOption.replace(/option/gi, '').trim().toLowerCase()
  const isCorrect = Boolean(cleanAnswer && cleanAnswer.endsWith(cleanSelected))
  const result = await recordQuizClick(access.user.id, eventId, roundNumber, {
    questionId,
    selectedOption,
    clientElapsedSeconds: Number(body.clientElapsedSeconds ?? 0),
  }, isCorrect)
  if (!result.success) {
    quizLog('quiz:click:rejected', {
      userId: access.user.id, eventId, roundNumber, questionId,
      reason: result.message,
    }, 'warn')
    return c.json(result, 400)
  }

  quizLog('quiz:click', {
    userId: access.user.id, eventId, roundNumber, questionId,
    isCorrect: result.isCorrect,
    correctSoFar: result.currentScore,
    answeredSoFar: result.totalAnswered,
    serverTimeStamp: result.serverTimeStamp,
    responseTimeSeconds: result.responseTimeSeconds,
  })

  return c.json(result)
}

export const getSessionState = async (c: Context) => {
  const eventId = intValue(c.req.query('eventId'))
  const roundNumber = intValue(c.req.query('roundNumber'), 1)
  const access = await requireAccess(c, eventId)
  if (!access.user) return access.response
  const session = await getQuizSession(access.user.id, eventId, roundNumber)
  if (!session) return c.json({ message: 'Session not found or expired.' }, 404)

  return c.json({
    userId: session.userId,
    eventId: session.eventId,
    roundNumber: session.roundNumber,
    startedAt: session.startedAt,
    allocatedTime: session.allocatedTime,
    currentScore: session.currentScore,
    totalAnswered: session.clicks.length,
    status: 'ACTIVE',
    clicks: session.clicks,
  })
}
