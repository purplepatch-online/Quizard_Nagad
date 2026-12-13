import { syncFinancialFacts } from '../analytics/ingestion'

const enabled = process.env.ENABLE_PAYMENT_FACTS_SYNC === 'true'
let running = false

export async function paymentFactsWorkerTick() {
  if (!enabled || running) return
  running = true
  try {
    const processed = await syncFinancialFacts()
    if (processed) console.log(`[payment-facts] synchronized ${processed} transaction record(s)`)
  } catch (error: any) {
    console.error('[payment-facts] sync failed', { message: error?.message || 'unknown error' })
  } finally {
    running = false
  }
}

export function startPaymentFactsWorker() {
  if (!enabled) return
  const timer = setInterval(() => void paymentFactsWorkerTick(), 5 * 60 * 1000)
  timer.unref()
  void paymentFactsWorkerTick()
  console.log('[payment-facts] synchronization enabled; polling every 5 minutes (Asia/Dhaka)')
}
