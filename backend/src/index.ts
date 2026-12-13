import { startAnalyticsReportEmailScheduler } from './jobs/analyticsReportEmailScheduler'
import { startTournamentTopScorerScheduler } from './jobs/tournamentTopScorerScheduler'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import authRoute from './routes/authRoute'
import activityLogRoute from './routes/activityLogRoute'
import analyticsReportRoute from './routes/analyticsReportRoute'
import subscriptionRoute from './routes/subscriptionRoute'
import nagadRoute from './routes/nagadRoute'
import questionsRoute from './routes/questionsRoute'
import quizRoute from './routes/quizRoute'
import quizSessionRoute from './routes/quizSessionRoute'
import rulesRoute from './routes/rulesRoute'
import leaderboardRoute from './routes/leaderboardRoute'
import profileRoute from './routes/profileRoute'
import xpRoute from './routes/xpRoute'
import activityRoute from './routes/activityRoute'
import adminRoute from './routes/adminRoute'
import metaAnalyticsRoute from './routes/metaAnalyticsRoute'
import referralRoute from './routes/referralRoute'
import contentRoute from './routes/contentRoute'
import campaignRoute from './routes/campaignRoute'
import winnerReportRoute from './routes/winnerReportRoute'
import { startCampaignWorker } from './jobs/campaignWorker'
import { startAdConversionWorker } from './jobs/adConversionWorker'
import { startStarcomConversionWorker } from './jobs/starcomConversionWorker'
import starcomRoute from './routes/starcomRoute'
import sql from './db'
import { startDailyWinnerScheduler } from './jobs/dailyWinnerScheduler'
import { startNagadRenewalScheduler } from './jobs/nagadRenewalScheduler'
import { resumePendingSourceExtractions } from './lib/contentAuthoring'

// Accept both `/endpoint` and `/endpoint/`; the existing frontend uses both forms.
const app = new Hono({ strict: false })

const configuredFrontend = process.env.FRONTEND_URL?.replace(/\/$/, '')
const allowedOrigins = new Set([
  configuredFrontend,
  'https://quizard.live',
  'https://www.quizard.live',
  'https://bin.quizard.live',
  'https://cms.quizard.live',
  'https://dotnet.quizard.live',
  'http://localhost:8080',
  'http://127.0.0.1:8080',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:3004',
  'http://127.0.0.1:3004',
  'http://localhost:3012', // local Nagad build
  'http://127.0.0.1:3012',
].filter((origin): origin is string => Boolean(origin)))

app.use('*', cors({
  origin: (origin) => !origin || allowedOrigins.has(origin) || origin.endsWith('.quizard.live') || origin === 'https://quizard.live' ? origin : '',
  allowHeaders: ['Content-Type', 'Authorization', 'Cache-Control', 'Accept', 'X-Requested-With', 'X-API-Key', 'X-Analytics-API-Key'],
  allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
}))

app.use('*', async (c, next) => {
  const contentLength = Number(c.req.header('content-length') || 0)
  if (contentLength > 0) {
    const isAdminSourceUpload = c.req.method === 'POST' && c.req.path === '/api/v1/admin/content/source-assets'
    const requestLimit = (isAdminSourceUpload ? 202 : 128) * 1024 * 1024
    if (contentLength > requestLimit) return c.json({ error: isAdminSourceUpload ? 'Upload request exceeds the 200 MB PDF limit.' : 'Request body is too large.' }, 413)
  }
  await next()
})

app.use('*', async (c, next) => {
  const startedAt = performance.now()
  try {
    await next()
  } finally {
    const elapsed = Math.round(performance.now() - startedAt)
    console.log(`[api] ${c.req.method} ${c.req.path} ${c.res.status} ${elapsed}ms`)
  }
})

app.get('/', (c) => {
  return c.json({ service: 'Quizard Backend Node', ok: true })
})

app.get('/health/db', async (c) => {
  const result = await sql`select (now() at time zone 'Asia/Dhaka') as time`
  return c.json({ ok: true, databaseTime: result[0].time })
})

app.route('/api', authRoute)
app.route('/api', activityLogRoute)
app.route('/api', analyticsReportRoute)
app.route('/', subscriptionRoute)
// Nagad's browser callback. bKash's public webhook routes are gone: Nagad has no webhook, and the
// payment ledger is written only by the Nagad subscription service.
app.route('/', nagadRoute)
app.route('/api', questionsRoute)
app.route('/api', quizRoute)
app.route('/api', quizSessionRoute)
app.route('/api', rulesRoute)
app.route('/api', leaderboardRoute)
app.route('/api', profileRoute)
// .NET compatibility: several legacy clients call these routes without /api.
app.route('/', authRoute)
app.route('/', leaderboardRoute)
app.route('/', profileRoute)
app.route('/api', xpRoute)
app.route('/api', activityRoute)
app.route('/api', adminRoute)
app.route('/api', metaAnalyticsRoute)
app.route('/api', referralRoute)
app.route('/api/v1', contentRoute)
app.route('/api', campaignRoute)
app.route('/api', starcomRoute)
app.route('/api', winnerReportRoute)
app.route('/', winnerReportRoute)

startDailyWinnerScheduler()
startTournamentTopScorerScheduler()
startCampaignWorker()
startAnalyticsReportEmailScheduler()
startAdConversionWorker()
startStarcomConversionWorker()
startNagadRenewalScheduler()
if (process.env.ENABLE_SOURCE_EXTRACTION_RESUME !== 'false') void resumePendingSourceExtractions().catch((error) => {
  console.error('[source-extraction] could not resume queued PDFs', { message: error?.message || 'unknown error' })
})

const port = Number(process.env.PORT) || 5001

export { app }
export default {
  port,
  // Admin reports over imported datasets can exceed Bun's 10-second idle default.
  idleTimeout: 60,
  // Permit the admin source upload endpoint to receive multipart requests for
  // a 200 MiB PDF. The endpoint applies its own smaller request and file caps.
  maxRequestBodySize: 210 * 1024 * 1024,
  fetch: app.fetch,
}
