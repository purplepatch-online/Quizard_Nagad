/**
 * Nagad Direct Debit, Reve SMS, OTP and renewal settings.
 * Every secret comes from environment variables (the git-ignored .env file or the container environment),
 * never from a committed file. See docs/20-nagad-direct-debit.md for the full list.
 */

const num = (value: string | undefined, fallback: number) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

/** A PEM key or a bare base64 key, with "\n" escapes allowed so it fits on one .env line. */
const key = (value: string | undefined) => (value ?? '').replace(/\\n/g, '\n').trim()

export const nagadConfig = () => ({
  baseUrl: (process.env.NAGAD_BASE_URL || 'http://sandbox.mynagad.com:30001').trim().replace(/\/$/, ''),
  merchantId: (process.env.NAGAD_MERCHANT_ID || '').trim(),
  merchantPrivateKey: key(process.env.NAGAD_MERCHANT_PRIVATE_KEY),
  gatewayPublicKey: key(process.env.NAGAD_GATEWAY_PUBLIC_KEY),
  symmetricKey: (process.env.NAGAD_SYMMETRIC_KEY || '').trim(),
  symmetricIv: (process.env.NAGAD_SYMMETRIC_IV || '').trim(),
  clientIpV4: (process.env.NAGAD_CLIENT_IP_V4 || '127.0.0.1').trim(),
  clientType: (process.env.NAGAD_CLIENT_TYPE || 'PC_WEB').trim(),
  apiVersion: (process.env.NAGAD_API_VERSION || 'v-4.0.1').trim(),
  locale: (process.env.NAGAD_LOCALE || 'EN').trim(),
  /** Absolute URL of this backend's callback, e.g. https://cms.<domain>/nagad/callback. */
  callbackUrl: (process.env.NAGAD_CALLBACK_URL || '').trim(),
  /** Secret for encrypting saved Nagad tokens at rest (any long random string). */
  tokenEncryptionKey: (process.env.NAGAD_TOKEN_ENCRYPTION_KEY || '').trim(),
  timeoutMs: num(process.env.NAGAD_TIMEOUT_MS, 30000),
})

export type NagadConfig = ReturnType<typeof nagadConfig>

export const renewalConfig = () => ({
  /** Hours to wait after each failed renewal before trying again. */
  retryAfterHours: (process.env.RENEWAL_RETRY_AFTER_HOURS || '6,24,48')
    .split(',').map(Number).filter((value) => Number.isFinite(value) && value > 0),
  /** The reminder SMS goes out the day before a renewal (Bangladesh time) from this hour:minute. */
  reminderTimeOfDay: process.env.RENEWAL_REMINDER_TIME_OF_DAY || '10:00',
  reminderTemplate: process.env.RENEWAL_REMINDER_TEMPLATE
    || 'Quizard: your {game} subscription renews tomorrow, {date}. BDT {amount} will be taken from your Nagad account. To unsubscribe, visit {url}',
  paidTemplate: process.env.RENEWAL_PAID_TEMPLATE
    || 'Quizard: BDT {amount} for {game} was paid with Nagad. Next payment: {date}.',
  failedTemplate: process.env.RENEWAL_FAILED_TEMPLATE
    || 'Quizard: we could not take BDT {amount} for {game} from your Nagad account. We will try again on {date}.',
  /** The page where a player unsubscribes. */
  manageUrl: process.env.RENEWAL_MANAGE_URL || 'https://quizard.live/subscription',
  /** Turn the two 15-minute jobs on. Run them in ONE copy of the backend only. */
  enabled: process.env.ENABLE_NAGAD_RENEWALS !== 'false',
  intervalMinutes: num(process.env.NAGAD_RENEWAL_INTERVAL_MINUTES, 15),
})

export const reveSmsConfig = () => {
  const callerId = (process.env.REVE_SMS_CALLER_ID || process.env.SMS_GATEWAY_CALLER_ID || 'QUIZARD').trim()
  return {
    url: (process.env.REVE_SMS_URL || process.env.SMS_GATEWAY_URL || 'https://smpp.revesms.com:7790/sendtext').trim(),
    apiKey: (process.env.REVE_SMS_API_KEY || process.env.SMS_GATEWAY_API_KEY || '').trim(),
    secretKey: (process.env.REVE_SMS_SECRET_KEY || process.env.SMS_GATEWAY_SECRET_KEY || '').trim(),
    callerId: callerId === 'SENDER_ID' ? 'QUIZARD' : callerId,
    /** Local development without keys: SMS are only written to sms_logs and the console. */
    logOnly: process.env.REVE_SMS_LOG_ONLY === 'true',
    timeoutMs: num(process.env.REVE_SMS_TIMEOUT_MS, 8000),
  }
}

export const otpConfig = () => ({
  length: 6,
  validMinutes: num(process.env.OTP_VALID_MINUTES, 5),
  maxAttempts: num(process.env.OTP_MAX_ATTEMPTS, 5),
  /** First resend wait. Each later resend for the same login waits twice as long: 30 s, 1 min, 2 min, 4 min ... */
  resendSeconds: num(process.env.OTP_RESEND_SECONDS, 30),
  maxPerHour: num(process.env.OTP_MAX_PER_HOUR, 6),
  hashSecret: (process.env.OTP_HASH_SECRET || '').trim(),
  /** Login needs the SMS code. Only Development may turn this off. */
  required: !(process.env.NODE_ENV === 'development' && process.env.ENABLE_LOGIN_OTP === 'false'),
  /** Internal test numbers skip the SMS code, in Development only. */
  devSkipMsisdns: process.env.NODE_ENV === 'development'
    ? (process.env.OTP_DEV_SKIP_MSISDNS || '').split(',').map((value) => value.replace(/\D/g, '').replace(/^880/, '').replace(/^0/, '')).filter(Boolean)
    : [],
  requestsPerMinutePerIp: num(process.env.OTP_REQUESTS_PER_MINUTE_PER_IP, 10),
  messageTemplate: process.env.OTP_MESSAGE_TEMPLATE
    || 'Your Quizard code is {code}. It expires in {minutes} minutes. Do not share it with anyone.',
})
