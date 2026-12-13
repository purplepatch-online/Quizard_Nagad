import { Hono } from 'hono'
import { applyReferralCode, getEventPrice, getReferralSummary, purchaseEvent } from '../controllers/referralControllers'

const route = new Hono()
route.put('/referral/code', applyReferralCode)
route.put('/ReferCode', applyReferralCode)
route.put('/redeemedCode', applyReferralCode)
route.get('/referral/summary', getReferralSummary)
route.get('/referral/events/:eventId/price', getEventPrice)
route.get('/events/:eventId/price', getEventPrice)
route.post('/referral/events/:eventId/purchase', purchaseEvent)
route.post('/events/:eventId/purchase', purchaseEvent)
export default route
