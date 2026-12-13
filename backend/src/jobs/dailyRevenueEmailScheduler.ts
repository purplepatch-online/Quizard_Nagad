import { sendDailyRevenueReportEmail, getDhakaYesterday } from '../analytics/services/dailyRevenue'

// Automatic reports run only on the production server. Local restarts must never send mail.
const enabled = process.env.NODE_ENV === 'production' && process.env.ENABLE_DAILY_REVENUE_EMAIL !== 'false'
let lastSentReportDate: string | null = null
let running = false

export async function dailyRevenueEmailSchedulerTick() {
  if (!enabled || running) return

  // Check current Bangladesh time (Asia/Dhaka)
  const now = new Date()
  const dhakaParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now)

  const hour = Number(dhakaParts.find((p) => p.type === 'hour')?.value || '0')
  const minute = Number(dhakaParts.find((p) => p.type === 'minute')?.value || '0')
  const year = dhakaParts.find((p) => p.type === 'year')?.value
  const month = dhakaParts.find((p) => p.type === 'month')?.value
  const day = dhakaParts.find((p) => p.type === 'day')?.value
  const todayDhaka = `${year}-${month}-${day}`

  // Target time: 11:40 AM (11:40) in Dhaka.
  // Check if current Dhaka time is >= 11:40 and we haven't sent today's report yet.
  const isTimeOrLater = hour > 11 || (hour === 11 && minute >= 40)
  const yesterday = getDhakaYesterday()

  if (isTimeOrLater && lastSentReportDate !== todayDhaka) {
    running = true
    try {
      console.log(`[daily-revenue-email] Triggering daily report for ${yesterday} (Dhaka time: ${hour}:${minute})`)
      const res = await sendDailyRevenueReportEmail(yesterday)
      if (res.success) {
        lastSentReportDate = todayDhaka
        console.log(`[daily-revenue-email] Successfully sent daily revenue report for ${yesterday}`)
      } else {
        console.error(`[daily-revenue-email] Delivery skipped or failed: ${res.error}`)
      }
    } catch (err: any) {
      console.error('[daily-revenue-email] unexpected error during send:', err?.message || err)
    } finally {
      running = false
    }
  }
}

export function startDailyRevenueEmailScheduler() {
  if (!enabled) return
  // Check every 60 seconds
  const timer = setInterval(() => void dailyRevenueEmailSchedulerTick(), 60 * 1000)
  timer.unref()
  void dailyRevenueEmailSchedulerTick()
  console.log('[daily-revenue-email] scheduler enabled; scheduled for 11:40 AM daily (Asia/Dhaka)')
}
