import { Hono } from 'hono'
import { getSessionState, recordOptionClick, startSession } from '../controllers/quizSessionControllers'

const route = new Hono()
route.post('/participant/quiz_session_start', startSession)
route.post('/participant/quizplay_click', recordOptionClick)
route.get('/participant/quiz_session_state', getSessionState)

export default route
