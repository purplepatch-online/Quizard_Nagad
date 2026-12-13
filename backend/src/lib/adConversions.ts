import sql from '../db'
import { queueAdConversions } from './adConversionQueue'
import { enqueueStarcom } from './starcomConversions'

export async function enqueueAdConversions(subscription: any, payment: any) {
  try {
    await queueAdConversions(sql, subscription, payment)
  } catch {
    console.error('[ad-events] could not queue conversions; payment processing continues')
  }
  await enqueueStarcom(subscription, payment)
}
