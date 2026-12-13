import { Hono } from 'hono'
import {
  getDailyWinners,
  getWeeklyWinnersReport,
  getTournamentWinnersReport,
  getWinnerSummaryReport,
} from '../controllers/winnerControllers'
import { requireWinnerApiKey } from '../middlewares/apiKeyAuth'

const route = new Hono()

// Require valid API key (or admin auth) for all winner endpoints
route.use('*', requireWinnerApiKey)

// Standard Modern Endpoints
route.get('/winners/daily', getDailyWinners)
route.get('/winners/weekly', getWeeklyWinnersReport)
route.get('/winners/tournament', getTournamentWinnersReport)
route.get('/winners/summary', getWinnerSummaryReport)

// Legacy compatibility endpoints for external reporting dashboards
route.get('/money/dailyWinnerNData', getDailyWinners)
route.get('/money/weeklyWinnerNData', getWeeklyWinnersReport)
route.get('/money/dailyWinners', getDailyWinners)
route.get('/money/weeklyWinners', getWeeklyWinnersReport)
route.get('/money/topWinnerData', getTournamentWinnersReport)

export default route
