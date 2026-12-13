import { Hono } from 'hono'
import { nagadCallback } from '../controllers/nagadControllers'

const route = new Hono()
route.get('/nagad/callback', nagadCallback)

export default route
