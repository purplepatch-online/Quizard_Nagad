import { createHmac, randomInt, timingSafeEqual } from 'node:crypto'
import sql from '../db'
import { otpConfig } from './nagad/config'
import { sendSms, toBdInternational } from './reveSms'

/**
 * SMS login codes (Reve). Rules:
 * - 6 digits, valid for 5 minutes, at most 5 wrong tries per code.
 * - At most 6 codes per number per hour.
 * - Resend: the first wait is 30 s and it doubles on every resend of the same login (30 s, 1 min, 2 min, 4 min ...).
 * - Only an HMAC of the code is stored (OTP_HASH_SECRET). The code is never logged or stored.
 */

/** A login "session" of codes: a new login within this window counts as a resend. */
const SESSION_MINUTES = 30

export type OtpRequestResult =
  | { ok: true; sent: boolean; resendAfterSeconds: number; expiresInSeconds: number }
  | { ok: false; error: 'invalid_number' | 'wait' | 'hourly_limit' | 'sms_failed' | 'not_configured'; retryAfterSeconds?: number; message: string }

export type OtpVerifyResult =
  | { ok: true; context: Record<string, unknown> | null }
  | { ok: false; error: 'no_code' | 'expired' | 'too_many_attempts' | 'wrong_code'; attemptsLeft?: number; message: string }

const hashCode = (msisdn: string, code: string) => {
  const secret = otpConfig().hashSecret
  if (secret.length < 16) throw new Error('OTP_HASH_SECRET must be set to a random string of at least 16 characters.')
  return createHmac('sha256', secret).update(`${msisdn}:${code}`).digest('hex')
}

export const generateCode = (length = 6) => String(randomInt(0, 10 ** length)).padStart(length, '0')

/** Seconds to wait before the next resend, after `resendCount` resends so far. */
export const resendWaitSeconds = (resendCount: number, base = otpConfig().resendSeconds) =>
  Math.min(base * 2 ** Math.max(0, resendCount), 24 * 3600)

export const requestOtp = async (
  rawMsisdn: unknown,
  purpose = 'login',
  now = new Date(),
  context: Record<string, unknown> | null = null,
): Promise<OtpRequestResult> => {
  const config = otpConfig()
  const msisdn = toBdInternational(rawMsisdn)
  if (!msisdn) return { ok: false, error: 'invalid_number', message: 'Enter a valid Bangladesh mobile number.' }
  if (config.hashSecret.length < 16) return { ok: false, error: 'not_configured', message: 'SMS login is not configured.' }

  const recent = await sql`
    select id, resend_count, created_at, expires_at, consumed_at, context
    from auth_otp_codes
    where msisdn = ${msisdn} and purpose = ${purpose}
      and created_at > ${new Date(now.getTime() - 3600_000)}
    order by created_at desc
  `
  const latest = recent[0]
  const inSession = latest && !latest.consumed_at && new Date(latest.created_at).getTime() > now.getTime() - SESSION_MINUTES * 60_000
  const resendCount = inSession ? Number(latest.resend_count) + 1 : 0

  if (inSession) {
    const waitUntil = new Date(latest.created_at).getTime() + resendWaitSeconds(Number(latest.resend_count), config.resendSeconds) * 1000
    if (waitUntil > now.getTime()) {
      const retryAfterSeconds = Math.ceil((waitUntil - now.getTime()) / 1000)
      return { ok: false, error: 'wait', retryAfterSeconds, message: `Please wait ${retryAfterSeconds} seconds before asking for a new code.` }
    }
  }
  if (recent.length >= config.maxPerHour) {
    const oldest = new Date(recent[recent.length - 1].created_at).getTime()
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + 3600_000 - now.getTime()) / 1000))
    return { ok: false, error: 'hourly_limit', retryAfterSeconds, message: 'Too many codes for this number. Please try again later.' }
  }

  const code = generateCode(config.length)
  const expiresAt = new Date(now.getTime() + config.validMinutes * 60_000)
  await sql.begin(async (tx) => {
    // Only the newest code works.
    await tx`update auth_otp_codes set consumed_at = ${now}
      where msisdn = ${msisdn} and purpose = ${purpose} and consumed_at is null`
    // A resend keeps the login context of the code it replaces.
    const kept = context ?? (inSession ? latest.context ?? null : null)
    await tx`insert into auth_otp_codes (msisdn, purpose, code_hash, resend_count, context, expires_at, created_at)
      values (${msisdn}, ${purpose}, ${hashCode(msisdn, code)}, ${resendCount}, ${kept ? tx.json(kept as any) : null}, ${expiresAt}, ${now})`
  })

  const text = config.messageTemplate.replace('{code}', code).replace('{minutes}', String(config.validMinutes))
  const sms = await sendSms(msisdn, text, 'Otp')
  if (!sms.success) return { ok: false, error: 'sms_failed', message: 'Could not send the SMS. Please try again.' }
  return { ok: true, sent: true, resendAfterSeconds: resendWaitSeconds(resendCount, config.resendSeconds), expiresInSeconds: config.validMinutes * 60 }
}

export const verifyOtpCode = async (rawMsisdn: unknown, code: string, purpose = 'login', now = new Date()): Promise<OtpVerifyResult> => {
  const config = otpConfig()
  const msisdn = toBdInternational(rawMsisdn)
  const clean = String(code ?? '').trim()
  if (!msisdn || !/^\d{6}$/.test(clean)) return { ok: false, error: 'wrong_code', message: 'Enter the 6-digit code.' }

  return sql.begin(async (tx) => {
    const row = (await tx`
      select id, code_hash, attempts, expires_at, context from auth_otp_codes
      where msisdn = ${msisdn} and purpose = ${purpose} and consumed_at is null
      order by created_at desc limit 1 for update
    `)[0]
    if (!row) return { ok: false, error: 'no_code', message: 'No active code. Please ask for a new one.' } as const
    if (new Date(row.expires_at).getTime() <= now.getTime()) {
      return { ok: false, error: 'expired', message: 'This code has expired. Please ask for a new one.' } as const
    }
    if (Number(row.attempts) >= config.maxAttempts) {
      return { ok: false, error: 'too_many_attempts', message: 'Too many wrong tries. Please ask for a new code.' } as const
    }
    const expected = Buffer.from(String(row.code_hash), 'hex')
    const actual = Buffer.from(hashCode(msisdn, clean), 'hex')
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      const attempts = Number(row.attempts) + 1
      await tx`update auth_otp_codes set attempts = ${attempts} where id = ${row.id}`
      const attemptsLeft = Math.max(0, config.maxAttempts - attempts)
      return attemptsLeft > 0
        ? { ok: false, error: 'wrong_code', attemptsLeft, message: 'Wrong code.' } as const
        : { ok: false, error: 'too_many_attempts', attemptsLeft: 0, message: 'Too many wrong tries. Please ask for a new code.' } as const
    }
    await tx`update auth_otp_codes set consumed_at = ${now} where id = ${row.id}`
    return { ok: true, context: (row.context ?? null) as Record<string, unknown> | null } as const
  })
}

/** In-memory per-IP limiter for the login/OTP endpoints (10 requests per minute per IP by default). */
const hits = new Map<string, number[]>()
export const allowOtpRequest = (ip: string, now = Date.now(), limit = otpConfig().requestsPerMinutePerIp) => {
  const key = ip || 'unknown'
  const recent = (hits.get(key) ?? []).filter((time) => time > now - 60_000)
  if (recent.length >= limit) {
    hits.set(key, recent)
    return false
  }
  recent.push(now)
  hits.set(key, recent)
  if (hits.size > 50_000) {
    for (const [entry, times] of hits) if (!times.some((time) => time > now - 60_000)) hits.delete(entry)
  }
  return true
}
