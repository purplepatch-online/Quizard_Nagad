import sql from '../db'
import { saveStarcomAttribution, starcomCheckoutMetadata, queueStarcomConversion } from './starcomQueue'

export async function captureStarcom(userId: number, body: any) {
  if (!process.env.STARCOM_QCIDS) return null
  try { return await saveStarcomAttribution(sql, userId, body) }
  catch { console.error('[starcom] attribution unavailable; login and payment continue'); return null }
}
export async function checkoutStarcom(userId: number, body: any, attribution: any) {
  if (!process.env.STARCOM_QCIDS) return null
  try { return await starcomCheckoutMetadata(sql, userId, body, attribution) }
  catch { console.error('[starcom] checkout attribution unavailable'); return null }
}
export async function enqueueStarcom(subscription: any, payment?: any) {
  try { await queueStarcomConversion(sql, subscription, payment) }
  catch { console.error('[starcom] queue unavailable; payment processing continues') }
}
