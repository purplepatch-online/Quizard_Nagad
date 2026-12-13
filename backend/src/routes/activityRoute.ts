import { Hono } from 'hono'
import { getActivityHistory } from '../controllers/activityControllers'

const route = new Hono()
route.get('/participantProfile/activity_history', getActivityHistory)
route.get('/participantProfile/daily_activity', getActivityHistory)
export default route
