import sql from '../db'
import { reveSmsConfig } from './nagad/config'

export type SmsPurpose = 'Otp' | 'RenewalReminder' | 'RenewalResult' | 'PaymentResult'

/** Any Bangladesh mobile number as 8801XXXXXXXXX, or null. */
export const toBdInternational = (value: unknown) => {
  let digits = String(value ?? '').replace(/\D/g, '')
  if (digits.startsWith('880')) digits = digits.slice(3)
  if (digits.startsWith('0')) digits = digits.slice(1)
  return /^1[3-9]\d{8}$/.test(digits) ? `880${digits}` : null
}

const log = async (msisdn: string, purpose: SmsPurpose, status: string, messageId: string | null, error: string | null) => {
  try {
    await sql`insert into sms_logs (msisdn, purpose, status, provider_message_id, error)
      values (${msisdn}, ${purpose}, ${status}, ${messageId}, ${error ? error.slice(0, 300) : null})`
  } catch (failure: any) {
    console.error('[sms] could not write sms_logs', { message: failure?.message })
  }
}

/**
 * Sends one SMS through Reve (GET sendtext). The text is never logged or stored, so OTP codes stay secret:
 * sms_logs keeps only the number, purpose, status and time.
 */
export const sendSms = async (
  phone: unknown,
  text: string,
  purpose: SmsPurpose,
  fetcher: typeof fetch = fetch,
): Promise<{ success: boolean; messageId?: string; error?: string }> => {
  const to = toBdInternational(phone)
  if (!to) return { success: false, error: 'Invalid recipient number' }
  const config = reveSmsConfig()

  if (config.logOnly) {
    console.log(`[sms] LOG ONLY (${purpose}) to ${to}`)
    await log(to, purpose, 'LogOnly', null, null)
    return { success: true, messageId: 'log-only' }
  }
  if (!config.apiKey || !config.secretKey) {
    await log(to, purpose, 'NotConfigured', null, 'Reve SMS keys are not configured')
    return { success: false, error: 'SMS is not configured' }
  }

  try {
    const url = new URL(config.url)
    url.searchParams.set('apikey', config.apiKey)
    url.searchParams.set('secretkey', config.secretKey)
    url.searchParams.set('callerID', config.callerId)
    url.searchParams.set('toUser', to)
    url.searchParams.set('messageContent', text)
    const response = await fetcher(url.toString(), {
      headers: { Accept: 'application/json, text/plain, */*' },
      signal: AbortSignal.timeout(config.timeoutMs),
    })
    const body = await response.text()
    let data: any = null
    try { data = JSON.parse(body) } catch { /* Reve may answer with HTML on errors. */ }
    // Reve: {"Status":"0","Text":"ACCEPTD","Message_ID":"..."} on success.
    if (data && String(data.Status) === '0') {
      const messageId = data.Message_ID ? String(data.Message_ID) : undefined
      await log(to, purpose, 'Accepted', messageId ?? null, null)
      return { success: true, messageId }
    }
    const error = data ? `Reve status ${data.Status} ${data.Text ?? ''}`.trim() : `HTTP ${response.status}`
    await log(to, purpose, 'Rejected', null, error)
    console.error(`[sms] Reve rejected ${purpose} SMS to ${to}: ${error}`)
    return { success: false, error }
  } catch (failure: any) {
    const error = failure?.message || 'Network error'
    await log(to, purpose, 'Error', null, error)
    console.error(`[sms] could not reach Reve for ${purpose} SMS to ${to}: ${error}`)
    return { success: false, error }
  }
}
