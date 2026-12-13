import { Hono } from 'hono'
import { trackMetaEvent } from '../controllers/metaAnalyticsControllers'

const route = new Hono()
route.post('/analytics/meta', trackMetaEvent)
export default route
