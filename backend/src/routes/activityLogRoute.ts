import { Hono } from 'hono'
import { createUserActivityLog } from '../controllers/activityLogControllers'

const route = new Hono()

// Both paths are supported by the .NET backend and existing clients.
route.post('/report/user_activity_log', createUserActivityLog)
route.post('/v1/activity_log', createUserActivityLog)

export default route
