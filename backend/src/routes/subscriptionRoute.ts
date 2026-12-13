import { Hono } from 'hono'
import { cancelSubscription, createSubscription, subscriptionSuccess, verifySubscription } from '../controllers/subscriptionControllers'

const route = new Hono()
route.post('/subscription/create', createSubscription)
route.post('/api/subscription/create', createSubscription)
route.get('/subscription/cancel', cancelSubscription)
route.get('/api/subscription/cancel', cancelSubscription)
route.post('/subscription/verify', verifySubscription)
route.post('/api/subscription/verify', verifySubscription)
route.get('/subscription-success', subscriptionSuccess)
route.get('/wordly/subscription-success', subscriptionSuccess)
route.get('/appinapp/subscription-success', subscriptionSuccess)

export default route
