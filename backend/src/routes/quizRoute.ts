import { Hono } from 'hono'
import { createParticipant, recordQuizPlay, submitQuizPlayResult } from '../controllers/quizControllers'

const route = new Hono()
route.post('/participant', createParticipant)
route.post('/participant/quizplay_record', recordQuizPlay)
route.post('/participant/quizplay_result_submit', submitQuizPlayResult)
route.post('/participant/quiz_summary_sync', submitQuizPlayResult)

export default route
