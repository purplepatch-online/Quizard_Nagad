import { Hono } from 'hono'
import { getCategoryRules, getRules } from '../controllers/rulesControllers'
import { getEventCatalog } from '../lib/eventCatalog'

const route = new Hono()
route.get('/event-catalog', async c => {
  const portal = Number(c.req.query('portal') || 15)
  if (!Number.isSafeInteger(portal) || portal < 1) return c.json({ error: 'Invalid portal.' }, 400)
  return c.json(await getEventCatalog(portal))
})
route.get('/rules', getRules)
route.get('/rules/category', getCategoryRules)
export default route
