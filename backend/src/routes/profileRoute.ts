import { Hono } from 'hono'
import { getAllEventRatings, getPaymentHistory, getPlayingHistory, getProfile, getProfileSummary, getQuizAnswerReview, getRatingHistory, getUserLeaderboard, getWeeklyRefRecord, processRating, updateProfile, getYearlyRatingHistory } from '../controllers/profileControllers'

const route = new Hono()
route.get('/ParticipantProfile/rating_history/all', getAllEventRatings)
route.get('/participantProfile', getProfile)
route.get('/clients/participant_profile_only', getProfile)
route.get('/clients/participant_profiles', getProfile)
route.get('/participantProfile/rating_history', getRatingHistory)
route.get('/participantProfile/rating_history/yearly', getYearlyRatingHistory)
route.post('/participantProfile/rating_history', processRating)
route.get('/ParticipantProfile/rating_history', getRatingHistory)
route.get('/ParticipantProfile/rating_history/yearly', getYearlyRatingHistory)
route.post('/participantProfile', updateProfile)
route.post('/participantProfileEdit', updateProfile)
route.get('/participantProfile/user_leaderboard', getUserLeaderboard)
route.get('/participantLeaderboard', getUserLeaderboard)
route.get('/profileSummeryOneApi', getProfileSummary)
route.get('/participantProfile/playing_history', getPlayingHistory)
route.get('/participantProfile/playing_history/:summaryId/review', getQuizAnswerReview)
route.get('/paymentHistotyApi', getPaymentHistory)
route.get('/paymentHistoryApi', getPaymentHistory)
route.get('/weeklyRefRecord', getWeeklyRefRecord)
export default route
