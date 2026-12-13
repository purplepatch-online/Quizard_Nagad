import { Hono } from 'hono'
import { getQuestions } from '../controllers/questionsControllers'

const route = new Hono()
route.get('/questions', getQuestions)
route.get('/questions/questions-map', getQuestions)

export default route
