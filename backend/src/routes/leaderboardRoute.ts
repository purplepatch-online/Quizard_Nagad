import { Hono } from 'hono'
import { getLeaderboard, getParticipantLeaderboard, getTournamentActiveLeaderboard, getTournamentYesterdayWinners, getTournamentTopWinners, getWinAmount, getWeeklyLeaderboard, getWeeklyWinners, getWinners, processDailyWinners, processWeeklyWinners } from '../controllers/leaderboardControllers'

const route = new Hono()
route.get('/leaderboard', getLeaderboard)
route.get('/participantLeaderboard', getParticipantLeaderboard)
route.get('/money/getWeeklyLeaderboardData', getWeeklyLeaderboard)
route.get('/money/getMidWeekLeaderboardData', getWeeklyLeaderboard)
route.get('/money/topWinnerData', getTournamentTopWinners)
route.get('/money/weeklyWinner', getWeeklyWinners)
route.get('/money/dailyAllWinnerDataAPIView', getWinners)
route.get('/money/weeklyWinnerByUserNData', getWeeklyWinners)
route.get('/money/getUserDailyQuizExceptTournamentLeaderboardData', getLeaderboard)
route.get('/money/getUserDailyQuizExceptWeeklyLeaderboardData', getLeaderboard)
route.get('/money/getUserDailyQuizExceptFreeLeaderboardData', getLeaderboard)
route.get('/money/tWinnerUserDefinedApiFrontend', getWinners)
route.get('/money/tWinnerApiFrontend', getTournamentActiveLeaderboard)
route.get('/money/tWinnerApiFrontendYesterday', getTournamentYesterdayWinners)
route.post('/admin/daily-winners/process', processDailyWinners)
route.post('/admin/weekly-winners/process', processWeeklyWinners)
route.get('/money/user/win-amount', getWinAmount)
route.get('/money/user/wordly/win-amount', getWinAmount)
export default route
