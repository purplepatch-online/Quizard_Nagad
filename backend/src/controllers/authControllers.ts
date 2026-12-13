import { randomBytes, timingSafeEqual } from 'node:crypto'
import type { Context } from 'hono'
import sql from '../db'
import { hasQuizAccess, isWhitelistedMsisdn } from '../lib/subscriptionAccess'
import { associateVisit } from '../lib/campaigns'
import { getRandomName } from '../lib/quizNicknameGenerator'
import { captureStarcom } from '../lib/starcomConversions'
import { allowOtpRequest, requestOtp, verifyOtpCode } from '../lib/otp'
import { otpConfig } from '../lib/nagad/config'
import {
  validatePasskeyFormat,
  hashPasskey,
  verifyPasskey,
} from '../lib/passkeyService'

type LoginBody = {
  msisdn?: string
  passkey?: string
  portal?: number | string | null
  qcid?: unknown
  campaign_visit_id?: string | null
  starcom_click_id?: string
  starcom_qcid?: string
  starcom_clicked_at?: string
  referCode?: string | null
}

type CustomLoginBody = { username?: string; password?: string; role?: string | null }
type OtpBody = { msisdn?: string; otp?: string; company_id?: number | string; portal?: number | string }

const normalizeMsisdn = (value: unknown) => {
  let number = String(value ?? '').replace(/\D/g, '')
  if (number.startsWith('880')) number = number.slice(3)
  if (number.startsWith('0')) number = number.slice(1)
  return number
}

const msisdnVariants = (value: unknown) => {
  const normalized = normalizeMsisdn(value)
  if (!normalized) return []
  return [...new Set([normalized, `0${normalized}`, `880${normalized}`])]
}

const isValidMsisdn = (value: string) => /^1[3-9]\d{8}$/.test(value)

const getPortalId = (value: unknown) => {
  const portal = Number(value ?? process.env.DEFAULT_PORTAL_ID ?? 15)
  return Number.isInteger(portal) && portal > 0 ? portal : 15
}

const getTokenFromRequest = (c: Context) => {
  const header = c.req.header('Authorization') ?? ''
  return header
    .replace(/^Token\s+/i, '')
    .replace(/^Bearer\s+/i, '')
    .trim()
}

export const getAuthenticatedUser = async (c: Context) => {
  const token = getTokenFromRequest(c)
  if (!token) return null

  const result = await sql`
    select id, username, email, first_name, last_name, is_staff,
           is_superuser, is_active, date_joined, rating, rating_band, hightest, passkey
    from authtoken_token t
    join auth_user u on u.id = t.user_id
    where t.key = ${token} and u.is_active = true
    limit 1
  `

  return result[0] ?? null
}

const createToken = async (userId: number) => {
  // Keep the token stable so a repeat login does not invalidate an existing
  // persistent browser session or another active device session. The token is
  // revoked explicitly by /logout.
  const existing = await sql`
    select key, created
    from authtoken_token
    where user_id = ${userId}
    order by created desc
    limit 1
  `
  if (existing[0]) return existing[0]

  const key = randomBytes(20).toString('hex')
  const result = await sql`
    insert into authtoken_token (key, user_id, created)
    values (${key}, ${userId}, (now() at time zone 'Asia/Dhaka'))
    returning key, created
  `

  return result[0]
}

const createParticipantIfMissing = async (
  userId: number,
  portalId: number,
  referCode?: string | null,
  initialVerified = true,
) => {
  const existing = await sql`
    select id, is_verified, name, name_is_custom, otp
    from quizapp_participantdetail
    where user_id = ${userId} and company_id = ${portalId}
    limit 1
  `

  if (existing[0]) {
    const currentName = String(existing[0].name ?? '').trim()
    const needsDefaultName = !currentName || /^\+?[0-9]+$/.test(currentName) || currentName.startsWith('Player ')
    if (needsDefaultName || referCode) {
      await sql`
        update quizapp_participantdetail
        set ${sql({
          ...(needsDefaultName ? { name: getRandomName(userId), name_is_custom: false } : {}),
          ...(referCode ? { promo: referCode } : {}),
          updated_at: sql`(now() at time zone 'Asia/Dhaka')`,
        })}
        where id = ${existing[0].id}
      `
    }
    return existing[0]
  }

  const code = randomBytes(6).toString('hex')
  const result = await sql`
    insert into quizapp_participantdetail
      (user_id, company_id, name, code, is_verified, promo, name_is_custom, created_at, updated_at)
    values
      (${userId}, ${portalId}, ${getRandomName(userId)}, ${code}, ${initialVerified},
       ${referCode ?? null}, false, (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka'))
    returning id, is_verified, otp
  `

  return result[0]
}

const attachSignupReferral = async (referredUser: any, portalId: number, rawCode: string) => {
  const code = rawCode.trim().slice(0, 12)
  if (!code) return { status: 'invalid_code', xpAwarded: 0 }
  return sql.begin(async (tx) => {
    const owner = (await tx`
      select p.id, p.user_id, u.username from quizapp_participantdetail p
      join auth_user u on u.id = p.user_id
      where p.company_id = ${portalId} and lower(p.code) = lower(${code})
      order by id desc limit 1
    `)[0]
    if (!owner?.user_id || Number(owner.user_id) === Number(referredUser.id)) {
      return { status: 'invalid_code', xpAwarded: 0 }
    }

    const participant = (await tx`
      select id, redeemed_code from quizapp_participantdetail
      where user_id = ${referredUser.id} and company_id = ${portalId}
      order by id desc limit 1 for update
    `)[0]
    if (!participant || participant.redeemed_code) return { status: 'invalid_code', xpAwarded: 0 }
    const prior = await tx`
      select id from quizapp_referdetails
      where referral_user_id = ${referredUser.id} and portal_id = ${portalId}
      limit 1
    `
    if (prior[0]) return { status: 'existing_account', xpAwarded: 0 }

    await tx`
      update quizapp_participantdetail
      set redeemed_code = ${code}, updated_at = (now() at time zone 'Asia/Dhaka')
      where id = ${participant.id}
    `
    await tx`
      insert into quizapp_referdetails
        (referral_user_id, referee_id, referred_code, portal_id, amount, status, created_at, updated_at)
      values
        (${referredUser.id}, ${owner.user_id}, ${code}, ${portalId}, 0, 'PENDING', (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka'))
    `

    for (const target of [
      { id: Number(referredUser.id), msisdn: String(referredUser.username), source: 'referral_refer_bonus' },
      { id: Number(owner.user_id), msisdn: String(owner.username), source: 'referral_invite_bonus' },
    ]) {
      const streak = (await tx`
        select id, total_xp from quizapp_user_streak
        where user_id = ${target.id} and portal_id = ${portalId}
        order by id desc limit 1 for update
      `)[0]
      let balance: number
      if (streak) {
        balance = Number(streak.total_xp ?? 0) + 50
        await tx`update quizapp_user_streak set total_xp = ${balance}, updated_at = (now() at time zone 'Asia/Dhaka') where id = ${streak.id}`
      } else {
        balance = 50
        await tx`
          insert into quizapp_user_streak
            (user_id, msisdn, portal_id, current_streak, longest_streak, total_xp, created_at, updated_at)
          values (${target.id}, ${target.msisdn}, ${portalId}, 0, 0, 50, (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka'))
        `
      }
      await tx`
        insert into quizapp_xp_ledger
          (user_id, msisdn, portal_id, xp_amount, source_event, balance_after, created_at)
        values (${target.id}, ${target.msisdn}, ${portalId}, 50, ${target.source}, ${balance}, (now() at time zone 'Asia/Dhaka'))
      `
    }
    return { status: 'applied', xpAwarded: 50 }
  })
}

const makeAuthResponse = (
  token: string,
  participant: { is_verified?: boolean },
  message = 'Login successful',
  hasPasskey = false,
) => ({
  message,
  token,
  subURL: '',
  is_verified: participant.is_verified ?? true,
  // [FEATURE PAUSED - COST OPTIMIZATION: Uncomment after approval]
  // has_passkey: hasPasskey,
  // prompt_set_passkey: !hasPasskey,
  has_passkey: false,
  prompt_set_passkey: false,
  isSubscribe: false,
  isSubscribeTournament: false,
  isSubscribeBcs: false,
  isSubscribeSports: false,
  isSubscribeWordly: false,
  isSubscribeSpellingBee: false,
  isSubscribeMemoryMatch: false,
  isSubscribeSudokuEasy: false,
  isSubscribeSudokuMedium: false,
  isSubscribeSudokuHard: false,
  isSubscribeSudokuExpert: false,
})

export const loginWithMsisdn = async (body: LoginBody, campaignGuest = false) => {
  const msisdn = normalizeMsisdn(body.msisdn)
  if (!isValidMsisdn(msisdn) && !(campaignGuest && /^20\d{8}$/.test(msisdn))) return null

  const portalId = getPortalId(body.portal)
  const variants = msisdnVariants(body.msisdn)
  const isSynthetic = campaignGuest || /^20\d{8}$/.test(msisdn)

  // The legacy Django table has no unique constraint on username. Use a
  // transaction advisory lock instead of ON CONFLICT (username), which would
  // fail on the existing production schema and could create duplicate users.
  const result = await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext(${msisdn}))`
    // Existing installations contain both 196... and 019... usernames.
    // Resolve all known formats before creating anything, preferring the
    // canonical 10-digit account used by the legacy .NET system.
    const existing = await tx`
      select id, username, is_active, passkey
      from auth_user
      where username = any(${variants})
      order by case when username = ${msisdn} then 0 else 1 end, id asc
      limit 1
    `
    if (existing[0]) {
      return tx`update auth_user set last_login = (now() at time zone 'Asia/Dhaka') where id = ${existing[0].id} returning id, username, is_active, passkey, false as is_new_user`
    }
    const nextIdRow = (await tx`select nextval(pg_get_serial_sequence('auth_user', 'id'))::int as id`)[0]
    const nextId = Number(nextIdRow.id)
    const randomName = getRandomName(nextId)
    const inserted = (await tx`
      insert into auth_user
        (id, username, password, first_name, last_name, email, is_staff,
         is_superuser, is_active, date_joined, last_login)
      values
        (${nextId}, ${msisdn}, '', ${randomName}, '', '', false, false, true, (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka'))
      returning id, username, is_active, passkey, true as is_new_user
    `)[0]
    return [inserted]
  }).then((rows) => rows.flat())

  const user = result[0]
  if (!user || !user.is_active) return null

  // Login needs the SMS code (Reve). Synthetic campaign-guest numbers cannot receive SMS and keep
  // their existing flow. Internal test numbers may skip the code in Development only.
  const otp = otpConfig()
  const requireOtp = otp.required && !isSynthetic && !otp.devSkipMsisdns.includes(msisdn)
  if (requireOtp) {
    await createParticipantIfMissing(user.id, portalId, null, false)
    // Referral, campaign and Starcom attribution wait until the number is proven, so nobody can
    // collect a reward for a number they do not own.
    const sent = await requestOtp(msisdn, 'login', new Date(), {
      portal: portalId,
      isNewUser: Boolean(user.is_new_user),
      referCode: body.referCode ?? null,
      campaign_visit_id: body.campaign_visit_id ?? null,
      starcom_click_id: body.starcom_click_id ?? null,
      starcom_qcid: body.starcom_qcid ?? null,
      starcom_clicked_at: body.starcom_clicked_at ?? null,
      qcid: body.qcid ?? null,
    })
    if (!sent.ok && sent.error !== 'wait') {
      if (sent.error === 'hourly_limit') throw Object.assign(new Error(`OTP_LIMIT: ${sent.message}`), { retryAfter: sent.retryAfterSeconds })
      throw new Error(`SMS_FAILED: ${sent.message}`)
    }
    return {
      requires_otp: true,
      is_verified: false,
      msisdn: user.username,
      verify_url: '/verify-otp',
      // A repeat login inside the resend wait does not send another SMS: the code already sent still works.
      resend_after: sent.ok ? sent.resendAfterSeconds : sent.retryAfterSeconds ?? otp.resendSeconds,
      expires_in: otp.validMinutes * 60,
      message: 'OTP sent successfully! Please verify it.',
    }
  }

  const participant = await createParticipantIfMissing(user.id, portalId, null, true)
  return finishLogin(user, body, portalId, participant, Boolean(user.is_new_user), 'Login successful')
}

/** Signs the player in: referral, campaign and Starcom attribution, token, subscription flags. */
const finishLogin = async (
  user: any,
  body: LoginBody,
  portalId: number,
  participant: { is_verified?: boolean },
  isNewUser: boolean,
  authMessage: string,
) => {
  const hasPasskey = Boolean(user.passkey && String(user.passkey).trim() !== '')
  const referral = body.referCode
    ? isNewUser
      ? await attachSignupReferral({ ...user, is_new_user: true }, portalId, body.referCode)
      : { status: 'existing_account', xpAwarded: 0 }
    : { status: 'not_requested', xpAwarded: 0 }
  const token = await createToken(user.id)
  if (body.campaign_visit_id) await associateVisit(body.campaign_visit_id, user.id, isNewUser)
  await captureStarcom(user.id, body)
  const [isSubscribe, isSubscribeSports, isSubscribeBcs, isSubscribeTournament] = await Promise.all(
    [34, 75, 149, 150].map(eventId => hasQuizAccess(user.id, user.username, eventId)),
  )
  const whitelisted = isWhitelistedMsisdn(user.username)

  return {
    ...makeAuthResponse(token.key, participant, authMessage, hasPasskey),
    isSubscribe, isSubscribeSports, isSubscribeBcs, isSubscribeTournament,
    isSubscribeWordly: whitelisted,
    isSubscribeSpellingBee: whitelisted,
    isSubscribeMemoryMatch: whitelisted,
    isSubscribeSudokuEasy: whitelisted,
    isSubscribeSudokuMedium: whitelisted,
    isSubscribeSudokuHard: whitelisted,
    isSubscribeSudokuExpert: whitelisted,
    isNewUser,
    referralStatus: referral.status,
    referralXpAwarded: referral.xpAwarded,
  }
}

export const adminLogin = async (c: Context) => {
  try {
    const body = await c.req.json<{ username?: string; password?: string }>()
    const username = String(body.username ?? '').trim()
    const password = String(body.password ?? '')
    const configuredUsername = process.env.ADMIN_USERNAME ?? 'admin'
    const configuredPassword = process.env.ADMIN_PASSWORD

    if (!configuredPassword || username !== configuredUsername) {
      return c.json({ error: 'Invalid admin credentials.' }, 401)
    }

    const expected = Buffer.from(configuredPassword)
    const received = Buffer.from(password)
    if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
      return c.json({ error: 'Invalid admin credentials.' }, 401)
    }

    const admin = (await sql`
      select id, username, email, first_name, last_name, is_staff,
             is_superuser, is_active, date_joined, rating, rating_band, hightest
      from auth_user
      where username = ${username} and is_active = true
        and (is_staff = true or is_superuser = true)
      limit 1
    `)[0]
    if (!admin) return c.json({ error: 'Admin account is not enabled.' }, 403)

    const token = randomBytes(20).toString('hex')
    await sql`
      insert into authtoken_token (key, user_id, created)
      values (${token}, ${admin.id}, (now() at time zone 'Asia/Dhaka'))
    `
    return c.json({
      success: true,
      token,
      username: admin.username,
      role: admin.is_superuser ? 'superadmin' : 'admin',
      message: 'Admin authentication successful.',
      user: { id: admin.id, username: admin.username, role: admin.is_superuser ? 'superadmin' : 'admin' },
    })
  } catch (error) {
    console.error('Admin login failed:', error)
    return c.json({ error: 'Unable to login.' }, 500)
  }
}

export const login = async (c: Context) => {
  if (!allowOtpRequest(clientIp(c))) return c.json({ error: 'Too many requests. Please wait a minute.' }, 429)
  try {
    const body = await c.req.json<LoginBody>()
    const response = await loginWithMsisdn(body)
    if (!response) return c.json({ error: 'Invalid MSISDN or payload.' }, 400)
    return c.json(response)
  } catch (error: any) {
    console.error('Login failed:', error)
    if (error?.message?.startsWith('INVALID_PASSKEY_FORMAT')) {
      return c.json({ error: 'Passkey must be 4 to 6 numeric digits (0-9).' }, 400)
    }
    if (error?.message?.startsWith('INVALID_PASSKEY:')) {
      return c.json({ error: 'Invalid passkey.' }, 400)
    }
    if (error?.message?.startsWith('NO_PASSKEY_SET:')) {
      return c.json({ error: 'Passkey not configured for this account. Please log in using OTP.' }, 400)
    }
    if (error?.message?.startsWith('OTP_LIMIT:')) {
      return c.json({ error: 'Too many codes for this number. Please try again later.', retryAfter: error.retryAfter }, 429)
    }
    if (error?.message?.startsWith('SMS_FAILED:')) {
      return c.json({ error: 'Failed to dispatch OTP SMS. Please try again later.' }, 502)
    }
    return c.json({ error: 'Unable to login' }, 500)
  }
}

export const loginPlatform = async (c: Context) => {
  if (!allowOtpRequest(clientIp(c))) return c.json({ error: 'Too many requests. Please wait a minute.' }, 429)
  try {
    const body = await c.req.json<LoginBody>()
    const response = await loginWithMsisdn(body)
    if (!response) return c.json({ error: 'Invalid MSISDN or Portal.' }, 400)
    return c.json(response)
  } catch (error: any) {
    console.error('Login platform failed:', error)
    if (error?.message?.startsWith('INVALID_PASSKEY_FORMAT')) {
      return c.json({ error: 'Passkey must be 4 to 6 numeric digits (0-9).' }, 400)
    }
    if (error?.message?.startsWith('INVALID_PASSKEY:')) {
      return c.json({ error: 'Invalid passkey.' }, 400)
    }
    if (error?.message?.startsWith('NO_PASSKEY_SET:')) {
      return c.json({ error: 'Passkey not configured for this account. Please log in using OTP.' }, 400)
    }
    if (error?.message?.startsWith('OTP_LIMIT:')) {
      return c.json({ error: 'Too many codes for this number. Please try again later.', retryAfter: error.retryAfter }, 429)
    }
    if (error?.message?.startsWith('SMS_FAILED:')) {
      return c.json({ error: 'Failed to dispatch OTP SMS. Please try again later.' }, 502)
    }
    return c.json({ error: 'Unable to login platform' }, 500)
  }
}

export const customLogin = async (c: Context) => {
  try {
    const body = await c.req.json<CustomLoginBody>()
    const username = String(body.username ?? '').trim()
    // This backend is passwordless. Never treat an arbitrary password as valid.
    const response = await loginWithMsisdn({ msisdn: username, portal: process.env.DEFAULT_PORTAL_ID })
    if (!response) return c.json({ message: 'Invalid credentials' }, 401)
    return c.json(response)
  } catch (error) {
    console.error('Custom login failed:', error)
    return c.json({ message: 'Invalid credentials' }, 401)
  }
}

/**
 * The player's IP for the per-IP limit. Login calls arrive from the frontend server, which passes the player's
 * IP with a shared relay key; otherwise use X-Real-IP from nginx (the client cannot set it).
 */
const clientIp = (c: Context) => {
  const relayKey = process.env.OTP_RELAY_SECRET
  const relayed = c.req.header('x-quizard-client-ip')
  if (relayKey && relayed && c.req.header('x-quizard-relay-key') === relayKey) return relayed.trim()
  return c.req.header('x-real-ip')?.trim() || c.req.header('x-forwarded-for')?.split(',').pop()?.trim() || 'unknown'
}

/** Login code check. The code is compared as an HMAC; 5 wrong tries end the code. */
export const verifyOtp = async (c: Context) => {
  if (!allowOtpRequest(clientIp(c))) return c.json({ error: 'Too many requests. Please wait a minute.' }, 429)
  try {
    const body = await c.req.json<OtpBody & { portal?: number | string }>().catch(() => ({} as any))
    const code = String(body.otp ?? '').trim()
    const msisdn = normalizeMsisdn(body.msisdn)
    if (!code) return c.json({ error: 'OTP is required.' }, 400)
    if (!isValidMsisdn(msisdn)) return c.json({ error: 'Invalid MSISDN or OTP.' }, 400)

    const result = await verifyOtpCode(msisdn, code, 'login')
    if (!result.ok) {
      const error = result.error === 'expired' ? 'OTP has expired. Please request a new code.'
        : result.error === 'wrong_code' ? 'Invalid OTP.'
        : result.error === 'too_many_attempts' ? 'Too many wrong tries. Please request a new code.'
        : 'No active OTP request found. Please request a new OTP.'
      return c.json({ error, attemptsLeft: 'attemptsLeft' in result ? result.attemptsLeft : undefined }, 400)
    }

    const user = (await sql`
      select id, username, is_active, passkey from auth_user
      where username = any(${msisdnVariants(msisdn)}) and is_active = true
      order by case when username = ${msisdn} then 0 else 1 end, id asc limit 1
    `)[0]
    if (!user) return c.json({ error: 'User could not be identified.' }, 400)

    const context = (result.context ?? {}) as Record<string, any>
    const portalId = getPortalId(context.portal ?? body.portal ?? body.company_id)
    const participant = await createParticipantIfMissing(user.id, portalId, null, true)
    await sql`
      update quizapp_participantdetail set otp = null, is_verified = true, updated_at = (now() at time zone 'Asia/Dhaka')
      where user_id = ${user.id} and company_id = ${portalId}
    `
    await sql`update auth_user set last_login = (now() at time zone 'Asia/Dhaka') where id = ${user.id}`
    participant.is_verified = true

    const response = await finishLogin(user, {
      msisdn,
      portal: portalId,
      referCode: context.referCode ?? null,
      campaign_visit_id: context.campaign_visit_id ?? null,
      starcom_click_id: context.starcom_click_id ?? undefined,
      starcom_qcid: context.starcom_qcid ?? undefined,
      starcom_clicked_at: context.starcom_clicked_at ?? undefined,
      qcid: context.qcid ?? null,
    }, portalId, participant, Boolean(context.isNewUser), 'OTP verified successfully.')
    return c.json({ ...response, is_verified: true })
  } catch (error) {
    console.error('OTP verification failed:', error)
    return c.json({ error: 'Invalid MSISDN or OTP.' }, 400)
  }
}

/** Resend: the wait starts at 30 seconds and doubles on every resend (30 s, 1 min, 2 min, 4 min ...). */
export const resendOtp = async (c: Context) => {
  if (!allowOtpRequest(clientIp(c))) return c.json({ error: 'Too many requests. Please wait a minute.' }, 429)
  try {
    const body = await c.req.json<OtpBody & { portal?: number | string }>().catch(() => ({} as any))
    const msisdn = normalizeMsisdn(body.msisdn)
    if (!isValidMsisdn(msisdn)) return c.json({ error: 'Enter a valid mobile number.' }, 400)
    const exists = (await sql`select 1 from auth_user where username = any(${msisdnVariants(msisdn)}) and is_active = true limit 1`)[0]
    if (!exists) return c.json({ error: 'Please start the login again.' }, 400)

    const result = await requestOtp(msisdn, 'login')
    if (!result.ok) {
      const status = result.error === 'wait' || result.error === 'hourly_limit' ? 429 : 502
      return c.json({ error: result.message, retryAfter: result.retryAfterSeconds }, status)
    }
    return c.json({ message: 'OTP sent successfully! Please verify it.', is_verified: false, resend_after: result.resendAfterSeconds })
  } catch (error) {
    console.error('OTP resend failed:', error)
    return c.json({ error: 'Unable to resend OTP.' }, 500)
  }
}

export const me = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ error: 'Unauthorized' }, 401)
  // [FEATURE PAUSED - COST OPTIMIZATION: Uncomment after approval]
  // const hasPasskey = Boolean(user.passkey && String(user.passkey).trim() !== '')
  const safeUser = { ...user }
  delete safeUser.passkey
  return c.json({
    user: safeUser,
    // [FEATURE PAUSED - COST OPTIMIZATION: Uncomment after approval]
    // has_passkey: hasPasskey,
    // prompt_set_passkey: !hasPasskey,
    has_passkey: false,
    prompt_set_passkey: false,
  })
}

export const logout = async (c: Context) => {
  const token = getTokenFromRequest(c)
  if (token) {
    await sql`delete from authtoken_token where key = ${token}`
  }

  return c.json({ message: 'Logged out successfully' })
}

/**
 * Direct passkey login endpoint: verifies numeric passkey (0-9) and returns session token.
 */
export const loginWithPasskey = async (c: Context) => {
  try {
    const body = await c.req.json<{ msisdn?: string; passkey?: string; portal?: number | string }>().catch(() => ({} as any))
    const msisdn = normalizeMsisdn(body.msisdn)
    const passkey = String(body.passkey ?? '').trim()
    const portalId = getPortalId(body.portal)

    if (!isValidMsisdn(msisdn)) {
      return c.json({ error: 'Invalid mobile number.' }, 400)
    }
    if (!validatePasskeyFormat(passkey)) {
      return c.json({ error: 'Passkey must be 4 to 6 numeric digits (0-9).' }, 400)
    }

    const user = (await sql`
      select id, username, is_active, passkey
      from auth_user
      where username = any(${msisdnVariants(msisdn)}) and is_active = true
      order by case when username = ${msisdn} then 0 else 1 end, id asc
      limit 1
    `)[0]

    if (!user) {
      return c.json({ error: 'User not found.' }, 404)
    }

    if (!user.passkey || String(user.passkey).trim() === '') {
      return c.json({ error: 'Passkey not configured for this account. Please log in using OTP.' }, 400)
    }

    if (!verifyPasskey(passkey, user.passkey)) {
      return c.json({ error: 'Invalid passkey.' }, 400)
    }

    // Passkey verified! Update last_login in Bangladesh Standard Time
    await sql`
      update auth_user
      set last_login = (now() at time zone 'Asia/Dhaka')
      where id = ${user.id}
    `

    // Mark participant verified
    const participant = await createParticipantIfMissing(user.id, portalId, null, true)
    await sql`
      update quizapp_participantdetail
      set is_verified = true,
          otp = null,
          updated_at = (now() at time zone 'Asia/Dhaka')
      where id = ${participant.id}
    `

    const token = await createToken(user.id)
    const [isSubscribe, isSubscribeSports, isSubscribeBcs, isSubscribeTournament] = await Promise.all(
      [34, 75, 149, 150].map((eventId) => hasQuizAccess(user.id, user.username, eventId)),
    )
    const whitelisted = isWhitelistedMsisdn(user.username)

    return c.json({
      ...makeAuthResponse(token.key, { is_verified: true }, 'Login successful.', true),
      token: token.key,
      is_verified: true,
      has_passkey: true,
      prompt_set_passkey: false,
      isSubscribe,
      isSubscribeSports,
      isSubscribeBcs,
      isSubscribeTournament,
      isSubscribeWordly: whitelisted,
      isSubscribeSpellingBee: whitelisted,
      isSubscribeMemoryMatch: whitelisted,
      isSubscribeSudokuEasy: whitelisted,
      isSubscribeSudokuMedium: whitelisted,
      isSubscribeSudokuHard: whitelisted,
      isSubscribeSudokuExpert: whitelisted,
      user: {
        id: user.id,
        username: user.username,
      },
    })
  } catch (error) {
    console.error('Passkey login error:', error)
    return c.json({ error: 'Passkey login failed.' }, 500)
  }
}

/**
 * Set or update passkey for authenticated user.
 */
export const setPasskey = async (c: Context) => {
  try {
    const body = await c.req.json<{
      passkey?: string
      confirm_passkey?: string
      portal?: number | string
    }>().catch(() => ({} as any))

    const passkey = String(body.passkey ?? '').trim()
    const confirmPasskey = body.confirm_passkey !== undefined ? String(body.confirm_passkey).trim() : null
    const companyId = getPortalId(body.portal)

    if (!validatePasskeyFormat(passkey)) {
      return c.json({ error: 'Passkey must be 4 to 6 numeric digits (0-9).' }, 400)
    }

    if (confirmPasskey !== null && passkey !== confirmPasskey) {
      return c.json({ error: 'Passkey confirmation does not match.' }, 400)
    }

    const user = await getAuthenticatedUser(c)
    if (!user) {
      return c.json({ error: 'Unauthorized. Please log in first.' }, 401)
    }

    const hashed = hashPasskey(passkey)

    await sql`
      update auth_user
      set passkey = ${hashed}
      where id = ${user.id}
    `

    await sql`
      update quizapp_participantdetail
      set passkey = ${hashed},
          updated_at = (now() at time zone 'Asia/Dhaka')
      where user_id = ${user.id} and company_id = ${companyId}
    `

    return c.json({
      success: true,
      has_passkey: true,
      prompt_set_passkey: false,
      message: 'Passkey set successfully.',
    })
  } catch (error) {
    console.error('Set passkey failed:', error)
    return c.json({ error: 'Unable to set passkey.' }, 500)
  }
}

/**
 * Forgot passkey: initiates an SMS OTP dispatch to reset the user's passkey.
 */
export const forgotPasskey = async (c: Context) => {
  try {
    const body = await c.req.json<{ msisdn?: string; portal?: number | string }>().catch(() => ({} as any))
    const msisdn = normalizeMsisdn(body.msisdn)
    const portalId = getPortalId(body.portal)

    if (!isValidMsisdn(msisdn)) {
      return c.json({ error: 'Invalid mobile number.' }, 400)
    }

    const user = (await sql`
      select id, username, is_active
      from auth_user
      where username = any(${msisdnVariants(msisdn)}) and is_active = true
      order by case when username = ${msisdn} then 0 else 1 end, id asc
      limit 1
    `)[0]

    if (!user) {
      return c.json({ error: 'No account found with this phone number.' }, 404)
    }

    await createParticipantIfMissing(user.id, portalId, null, true)
    const sent = await requestOtp(msisdn, 'passkey')
    if (!sent.ok) {
      const status = sent.error === 'wait' || sent.error === 'hourly_limit' ? 429 : 502
      return c.json({ error: sent.message, retryAfter: sent.retryAfterSeconds }, status)
    }

    return c.json({
      success: true,
      requires_otp: true,
      message: 'OTP sent successfully! Please verify it to reset your passkey.',
    })
  } catch (error) {
    console.error('Forgot passkey failed:', error)
    return c.json({ error: 'Unable to process forgot passkey request.' }, 500)
  }
}

/**
 * Reset passkey: verifies SMS OTP and sets a new numeric passkey, returning an authenticated session.
 */
export const resetPasskey = async (c: Context) => {
  try {
    const body = await c.req.json<{
      msisdn?: string
      otp?: string
      new_passkey?: string
      portal?: number | string
    }>().catch(() => ({} as any))

    const msisdn = normalizeMsisdn(body.msisdn)
    const otp = String(body.otp ?? '').trim()
    const newPasskey = String(body.new_passkey ?? '').trim()
    const portalId = getPortalId(body.portal)

    if (!isValidMsisdn(msisdn)) {
      return c.json({ error: 'Invalid mobile number.' }, 400)
    }
    if (!otp) {
      return c.json({ error: 'OTP is required.' }, 400)
    }
    if (!validatePasskeyFormat(newPasskey)) {
      return c.json({ error: 'New passkey must be 4 to 6 numeric digits (0-9).' }, 400)
    }

    const user = (await sql`
      select id, username, is_active
      from auth_user
      where username = any(${msisdnVariants(msisdn)}) and is_active = true
      order by case when username = ${msisdn} then 0 else 1 end, id asc
      limit 1
    `)[0]

    if (!user) {
      return c.json({ error: 'User not found.' }, 404)
    }
    if (!allowOtpRequest(clientIp(c))) return c.json({ error: 'Too many requests. Please wait a minute.' }, 429)

    const participants = await sql`
      select id, user_id, company_id, otp, is_verified,
             extract(epoch from ((now() at time zone 'Asia/Dhaka') - coalesce(updated_at, created_at))) as seconds_ago
      from quizapp_participantdetail
      where user_id = ${user.id} and company_id = ${portalId}
      order by id desc
      limit 1
    `
    const participant = participants[0]
    if (!participant) {
      return c.json({ error: 'User profile does not exist for this portal.' }, 400)
    }

    const checked = await verifyOtpCode(msisdn, otp, 'passkey')
    if (!checked.ok) {
      const error = checked.error === 'expired' ? 'OTP has expired. Please request a new code.'
        : checked.error === 'wrong_code' ? 'Invalid OTP.'
        : checked.error === 'too_many_attempts' ? 'Too many wrong tries. Please request a new code.'
        : 'No active OTP request found. Please request a new OTP.'
      return c.json({ error }, 400)
    }

    const hashed = hashPasskey(newPasskey)

    await sql`
      update auth_user
      set passkey = ${hashed},
          is_active = true,
          last_login = (now() at time zone 'Asia/Dhaka')
      where id = ${user.id}
    `

    await sql`
      update quizapp_participantdetail
      set passkey = ${hashed},
          otp = null,
          is_verified = true,
          updated_at = (now() at time zone 'Asia/Dhaka')
      where id = ${participant.id}
    `

    const token = await createToken(user.id)
    const [isSubscribe, isSubscribeSports, isSubscribeBcs, isSubscribeTournament] = await Promise.all(
      [34, 75, 149, 150].map((eventId) => hasQuizAccess(user.id, user.username, eventId)),
    )
    const whitelisted = isWhitelistedMsisdn(user.username)

    return c.json({
      ...makeAuthResponse(token.key, { is_verified: true }, 'Passkey reset successfully. You are now logged in.', true),
      token: token.key,
      is_verified: true,
      has_passkey: true,
      prompt_set_passkey: false,
      isSubscribe,
      isSubscribeSports,
      isSubscribeBcs,
      isSubscribeTournament,
      isSubscribeWordly: whitelisted,
      isSubscribeSpellingBee: whitelisted,
      isSubscribeMemoryMatch: whitelisted,
      isSubscribeSudokuEasy: whitelisted,
      isSubscribeSudokuMedium: whitelisted,
      isSubscribeSudokuHard: whitelisted,
      isSubscribeSudokuExpert: whitelisted,
    })
  } catch (error) {
    console.error('Reset passkey failed:', error)
    return c.json({ error: 'Unable to reset passkey.' }, 500)
  }
}
