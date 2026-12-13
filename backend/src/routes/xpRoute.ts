import { Hono } from 'hono'
import { getXpCatalog, getXpSummary, redeemExtraRound, redeemStreakRepair } from '../controllers/xpControllers'

const route = new Hono()
route.get('/participantProfile/xp_summary', getXpSummary)
route.get('/xp/catalog', getXpCatalog)
route.get('/xp/redeem/catalog', getXpCatalog)
route.get('/participantProfile/xp_catalog', getXpCatalog)
route.post('/xp/redeem/extra-round', redeemExtraRound)
route.post('/participantProfile/redeem_extra_round', redeemExtraRound)
route.post('/xp/redeem/streak-repair', redeemStreakRepair)
route.post('/participantProfile/redeem_streak_repair', redeemStreakRepair)
route.get('/xp/summary', getXpSummary)
export default route
