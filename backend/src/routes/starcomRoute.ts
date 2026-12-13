import { Hono } from 'hono'
import { getAuthenticatedUser } from '../controllers/authControllers'
import { captureStarcom } from '../lib/starcomConversions'

export function createStarcomRoute(authenticate = getAuthenticatedUser, capture = captureStarcom) {
  const route = new Hono({ strict: false })
  route.post('/starcom/attribution', async c => {
    const user = await authenticate(c)
    if (!user) return c.json({ error: 'Unauthorized' }, 401)
    const body = await c.req.json().catch(() => ({}))
    const saved = await capture(user.id, body)
    return c.json({ captured: Boolean(saved) })
  })
  return route
}
export default createStarcomRoute()
