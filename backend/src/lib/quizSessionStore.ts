import { createClient } from 'redis'

export type QuizClick = {
  questionId: number
  selectedOption: string
  isRight: number
  clientElapsedSeconds: number
  responseTimeSeconds: number
  serverTimeStamp: Date
}

export type QuizSession = {
  sessionId: string
  userId: number
  eventId: number
  roundNumber: number
  startedAt: Date
  allocatedTime: number
  expectedQuestionCount: number
  currentScore: number
  clicks: QuizClick[]
  lastActivity: number[]
}

const parseRedisUrl = () => {
  if (process.env.REDIS_URL) return process.env.REDIS_URL
  const conn = process.env.REDIS_CONNECTION_STRING
  if (conn) {
    const parts = conn.split(',')
    const hostPort = parts[0].trim()
    const pwdPart = parts.find((p) => p.trim().startsWith('password='))
    const pwd = pwdPart ? pwdPart.trim().split('=')[1] : ''
    return pwd ? `redis://:${encodeURIComponent(pwd)}@${hostPort}` : `redis://${hostPort}`
  }
  return 'redis://127.0.0.1:6379'
}

const redisUrl = parseRedisUrl()
const sessionTtlSeconds = Math.max(0, Number(process.env.REDIS_SESSION_TTL_SECONDS ?? 180) || 180)
const graceSeconds = Math.max(0, Number(process.env.REDIS_NETWORK_GRACE_SECONDS ?? process.env.REDIS_NETWORK_GRACE_BUFFER_SECONDS ?? 2.5) || 0)
const maxClicksPerSecond = Math.max(1, Number(process.env.REDIS_MAX_CLICKS_PER_SECOND ?? 5) || 5)

const redis = createClient({
  url: redisUrl,
  socket: {
    connectTimeout: 5000,
    reconnectStrategy: (retries) => retries >= 5 ? new Error('Redis reconnect limit reached') : Math.min(retries * 200, 1000),
  },
})

redis.on('error', () => console.error('[redis] quiz cache connection error'))
let connecting: Promise<unknown> | null = null

export const getRedisClient = async () => {
  if (redis.isReady) return redis
  if (!connecting) {
    connecting = redis.connect().finally(() => { connecting = null })
  }
  await connecting
  return redis
}

const sessionKey = (userId: number, eventId: number, roundNumber: number) =>
  `quizard:session:${userId}:${eventId}:${roundNumber}`
const clicksKey = (userId: number, eventId: number, roundNumber: number) =>
  `quizard:clicks:${userId}:${eventId}:${roundNumber}`
const rateLimitKey = (userId: number, eventId: number) =>
  `quizard:ratelimit:${userId}:${eventId}`
const answerKey = (questionId: number) => `quizard:question:ans:${questionId}`

const parseClicks = (values: string[]): QuizClick[] => values.flatMap((raw) => {
  try {
    const click = JSON.parse(raw)
    return [{
      questionId: Number(click.questionId ?? click.QuestionId),
      selectedOption: String(click.selectedOption ?? click.SelectedOption ?? ''),
      isRight: Number(click.isRight ?? click.IsRight ?? 0),
      clientElapsedSeconds: Number(click.clientElapsedSeconds ?? click.ClientElapsedSeconds ?? 0),
      responseTimeSeconds: Number(click.responseTimeSeconds ?? click.ResponseTimeSeconds ?? 0),
      serverTimeStamp: new Date(click.serverTimeStamp ?? click.ServerTimeStamp),
    }]
  } catch {
    return []
  }
})

export const getAverageResponseTimeSeconds = (session: Pick<QuizSession, 'startedAt' | 'clicks'>) => {
  if (!session.clicks.length) return 0

  let previousTimestamp = session.startedAt.getTime()
  let total = 0
  let intervals = 0
  for (const click of session.clicks) {
    const timestamp = click.serverTimeStamp.getTime()
    if (!Number.isFinite(timestamp) || timestamp < previousTimestamp) continue
    const recordedInterval = Number(click.responseTimeSeconds)
    const interval = Number.isFinite(recordedInterval) && recordedInterval > 0
      ? recordedInterval
      : (timestamp - previousTimestamp) / 1000
    total += interval
    intervals += 1
    previousTimestamp = timestamp
  }

  return intervals ? Number((total / intervals).toFixed(3)) : 0
}

export const startQuizSession = async (
  userId: number,
  eventId: number,
  roundNumber: number,
  allocatedTime: number,
  expectedQuestionCount: number,
) => {
  const client = await getRedisClient()
  const id = sessionKey(userId, eventId, roundNumber)
  const clickId = clicksKey(userId, eventId, roundNumber)
  const startedAt = new Date()
  const ttl = Math.max(1, allocatedTime + sessionTtlSeconds)

  await client.multi()
    .hSet(id, {
      user_id: String(userId),
      event_id: String(eventId),
      round_number: String(roundNumber),
      started_at: startedAt.toISOString(),
      allocated_time: String(allocatedTime),
      expected_question_count: String(expectedQuestionCount),
      current_score: '0',
      total_answered: '0',
      status: 'InProgress',
    })
    .expire(id, ttl)
    .del(clickId)
    .exec()

  return { sessionId: id, userId, eventId, roundNumber, startedAt, allocatedTime, expectedQuestionCount, currentScore: 0, clicks: [], lastActivity: [] }
}

export const getQuizSession = async (userId: number, eventId: number, roundNumber: number): Promise<QuizSession | null> => {
  const client = await getRedisClient()
  const id = sessionKey(userId, eventId, roundNumber)
  const clickId = clicksKey(userId, eventId, roundNumber)
  const [hash, rawClicks] = await Promise.all([client.hGetAll(id), client.lRange(clickId, 0, -1)])
  const clicks = parseClicks(rawClicks)
  // Clicks alone cannot prove the configured count, start instant or deadline.
  // After expiry only an already committed database result can be recovered.
  if (!hash.user_id) return null

  return {
    sessionId: id,
    userId: Number(hash.user_id),
    eventId: Number(hash.event_id),
    roundNumber: Number(hash.round_number),
    startedAt: new Date(hash.started_at),
    allocatedTime: Number(hash.allocated_time),
    expectedQuestionCount: Number(hash.expected_question_count ?? rawClicks.length),
    currentScore: Number(hash.current_score ?? 0),
    clicks,
    lastActivity: [],
  }
}

export const removeQuizSession = async (userId: number, eventId: number, roundNumber: number) => {
  const client = await getRedisClient()
  return client.del([sessionKey(userId, eventId, roundNumber), clicksKey(userId, eventId, roundNumber)])
}

export const checkRateLimit = async (userId: number, eventId: number) => {
  const client = await getRedisClient()
  const key = rateLimitKey(userId, eventId)
  const count = await client.incr(key)
  if (count === 1) await client.expire(key, 1)
  return count <= maxClicksPerSecond
}

export const recordQuizClick = async (
  userId: number,
  eventId: number,
  roundNumber: number,
  click: Omit<QuizClick, 'serverTimeStamp' | 'isRight' | 'responseTimeSeconds'>,
  isCorrect: boolean,
) => {
  const client = await getRedisClient()
  const id = sessionKey(userId, eventId, roundNumber)
  const clickId = clicksKey(userId, eventId, roundNumber)
  const session = await client.hGetAll(id)
  if (!session.user_id) return { success: false, message: 'Session expired or not initialized.' }

  const elapsed = (Date.now() - new Date(session.started_at).getTime()) / 1000
  if (elapsed > Number(session.allocated_time) + graceSeconds) {
    return { success: false, message: 'Round time limit has expired.' }
  }

  const serverTimeStamp = new Date()
  const previousRaw = await client.lIndex(clickId, -1)
  let previousTimestamp = new Date(session.started_at).getTime()
  if (previousRaw) {
    try {
      const previousClick = JSON.parse(previousRaw)
      const parsedTimestamp = new Date(previousClick.serverTimeStamp ?? previousClick.ServerTimeStamp).getTime()
      if (Number.isFinite(parsedTimestamp)) previousTimestamp = parsedTimestamp
    } catch {
      // Ignore malformed legacy click records and use the session start.
    }
  }
  const responseTimeSeconds = Math.max(0, (serverTimeStamp.getTime() - previousTimestamp) / 1000)
  const trace: QuizClick = {
    ...click,
    isRight: isCorrect ? 1 : 0,
    responseTimeSeconds,
    serverTimeStamp,
  }
  const ttl = Math.max(1, Number(session.allocated_time) + sessionTtlSeconds)
  const results = await client.multi()
    .rPush(clickId, JSON.stringify(trace))
    .hIncrBy(id, 'current_score', isCorrect ? 1 : 0)
    .hIncrBy(id, 'total_answered', 1)
    .expire(id, ttl)
    .expire(clickId, ttl)
    .exec()

  return {
    success: true,
    currentScore: Number(results[1]),
    totalAnswered: Number(results[2]),
    message: 'Click recorded successfully.',
    isCorrect,
    serverTimeStamp: serverTimeStamp.toISOString(),
    responseTimeSeconds: Number(responseTimeSeconds.toFixed(3)),
  }
}

export const cacheQuestionAnswers = async (questions: Array<{ questionId: number; answer: string }>) => {
  const client = await getRedisClient()
  await Promise.all(questions
    .filter(({ answer }) => answer.trim())
    .map(({ questionId, answer }) => client.set(answerKey(questionId), answer.trim(), { EX: 86400 })))
}

export const cacheAnswer = async (questionId: number, answer: string) => {
  if (!answer.trim()) return
  const client = await getRedisClient()
  await client.set(answerKey(questionId), answer.trim(), { EX: 86400 })
}

export const getCachedAnswer = async (questionId: number) => {
  const client = await getRedisClient()
  return client.get(answerKey(questionId))
}

// One-shot maintenance commands must close only a connection they actually opened.
export const closeRedisClient = async () => {
  if (redis.isOpen) redis.destroy()
}
