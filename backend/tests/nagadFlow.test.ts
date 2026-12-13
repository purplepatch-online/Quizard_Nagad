import { beforeAll, beforeEach, describe, expect, test } from 'bun:test'

// Run against a throwaway copy of the Nagad database (never live): TEST_DATABASE_URL must point at it.
process.env.NAGAD_TOKEN_ENCRYPTION_KEY = 'test-token-encryption-key-0123456789abcdef'
process.env.OTP_HASH_SECRET = 'test-otp-hash-secret-0123456789'
process.env.REVE_SMS_LOG_ONLY = 'true'
process.env.RENEWAL_RETRY_AFTER_HOURS = '6,24,48'
process.env.REMINDER_TIME_OF_DAY = '10:00'

const { default: sql } = await import('../src/db')
const { NagadClient } = await import('../src/lib/nagad/client')
const { NagadSubscriptionService, SubStatus, PaymentState, reminderDueAt } = await import('../src/lib/nagad/subscriptions')
const { requestOtp, verifyOtpCode, resendWaitSeconds } = await import('../src/lib/otp')
const { FakeNagad, MERCHANT_ID, encryptToken, fakeConfig } = await import('./helpers/fakeNagad')

const MSISDN = '01700000001'
let userId = 0
let now = new Date('2026-12-14T04:00:00Z') // 10:00 in Dhaka
const sms: { to: string; text: string; purpose: string }[] = []

const makeService = (fake: InstanceType<typeof FakeNagad>) =>
  new NagadSubscriptionService(new NagadClient(fakeConfig(), fake.fetch), () => now, async (to, text, purpose) => { sms.push({ to: String(to), text, purpose }) })

const ledgerRow = async (requestId: string) => (await sql`
  insert into subscription_subscriptions ("subscriptionRequestId", status, "serviceType", payer, amount, user_id, company_id, request_data, "subscriptionReference", created_at)
  values (${requestId}, 'PENDING', 'Daily', ${MSISDN}, 30, ${userId}, 15, ${sql.json({ event_id: 34 })}, 'NAGAD', now())
  returning id
`)[0].id

/** Starts a subscription and completes Nagad's consent page with a valid callback. */
const subscribe = async (service: InstanceType<typeof NagadSubscriptionService>, fake: InstanceType<typeof FakeNagad>, callbackStatus = 'Success', serviceType = 'Daily', eventId = 34) => {
  const requestId = `QZ-TEST-${crypto.randomUUID()}`
  const started = await service.start({
    userId, msisdn: MSISDN, eventId, serviceType, gameName: 'Islamic Quiz', weeklyFee: 30,
    firstPaymentAmount: null, periodDays: 7, subscriptionRequestId: requestId, ledgerSubscriptionId: await ledgerRow(requestId),
  })
  if ('error' in started) throw new Error(started.error)
  const auth = (await sql`select * from nagad_payments where subscription_id = ${started.subscriptionId} and kind = 1`)[0]
  const result = await service.handleCallback({
    merchant: MERCHANT_ID, order_id: auth.order_id, payment_ref_id: auth.payment_reference_id, status: callbackStatus,
    status_code: callbackStatus === 'Success' ? '00_0000_000' : callbackStatus === 'Aborted' ? '9999' : '16_0006_106',
    customer_id: `QZ${userId}E${eventId}`, account_no: '017****0001', token: encryptToken('NAGAD-TOKEN-1'), token_expiry_dt: '20301231235959',
  })
  return { requestId, subscriptionId: started.subscriptionId, result }
}

beforeAll(async () => {
  const [{ db }] = await sql`select current_database() as db`
  if (db !== 'quizard_nagad_test') throw new Error(`Refusing to run against ${db}`)
  userId = (await sql`
    insert into auth_user (username, password, is_superuser, first_name, last_name, email, is_staff, is_active, date_joined)
    values (${MSISDN}, '', false, '', '', '', false, true, now()) on conflict do nothing returning id
  `)[0]?.id ?? (await sql`select id from auth_user where username = ${MSISDN}`)[0].id
})

beforeEach(async () => {
  await sql`delete from nagad_payments`
  await sql`delete from nagad_tokens`
  await sql`delete from nagad_subscriptions`
  await sql`delete from auth_otp_codes`
  sms.length = 0
  now = new Date('2026-12-14T04:00:00Z')
})


describe('Nagad subscription flow', () => {
  test('consent success: token saved encrypted, first week charged, Active, ledger SUCCEEDED_PAYMENT, paid SMS', async () => {
    const fake = new FakeNagad()
    const service = makeService(fake)
    const { requestId, subscriptionId, result } = await subscribe(service, fake)
    expect(result?.outcome).toBe('SUCCEEDED')
    const sub = (await service.byId(subscriptionId))!
    expect(sub.status).toBe(SubStatus.Active)
    expect(new Date(sub.paid_until!).getTime() - now.getTime()).toBe(7 * 86400_000)
    expect(new Date(sub.next_charge_at!).getTime()).toBe(new Date(sub.paid_until!).getTime())
    const [token] = await sql`select protected_token from nagad_tokens`
    expect(token.protected_token).not.toContain('NAGAD-TOKEN-1')
    expect(fake.charges()[0].token).toBe('NAGAD-TOKEN-1')
    const [ledger] = await sql`select status, "paymentStatus" from subscription_subscriptions where "subscriptionRequestId" = ${requestId}`
    expect(ledger.paymentStatus).toBe('SUCCEEDED_PAYMENT')
    expect(sms.map((m) => m.purpose)).toEqual(['PaymentResult'])
  })

  test('a repeated callback does not charge twice', async () => {
    const fake = new FakeNagad()
    const service = makeService(fake)
    const { subscriptionId } = await subscribe(service, fake)
    const auth = (await sql`select * from nagad_payments where subscription_id = ${subscriptionId} and kind = 1`)[0]
    const again = await service.handleCallback({ merchant: MERCHANT_ID, payment_ref_id: auth.payment_reference_id, status: 'Success', customer_id: `QZ${userId}E34`, token: encryptToken('NAGAD-TOKEN-1') })
    expect(again?.outcome).toBe('SUCCEEDED')
    expect(fake.charges().length).toBe(1)
  })

  test('cancelled on Nagad page -> CANCELLED; other failure -> FAILED; forged token -> FAILED; wrong merchant ignored', async () => {
    const fake = new FakeNagad()
    const service = makeService(fake)
    expect((await subscribe(service, fake, 'Aborted')).result?.outcome).toBe('CANCELLED')
    expect((await subscribe(service, fake, 'Failed')).result?.outcome).toBe('FAILED')

    const requestId = `QZ-TEST-${crypto.randomUUID()}`
    const started = await service.start({ userId, msisdn: MSISDN, eventId: 34, serviceType: 'Daily', gameName: 'Q', weeklyFee: 30, firstPaymentAmount: null, periodDays: 7, subscriptionRequestId: requestId, ledgerSubscriptionId: null })
    if ('error' in started) throw new Error(started.error)
    const auth = (await sql`select * from nagad_payments where subscription_id = ${started.subscriptionId} and kind = 1`)[0]
    expect(await service.handleCallback({ merchant: '999999999999999', payment_ref_id: auth.payment_reference_id, status: 'Success' })).toBeNull()
    const forged = await service.handleCallback({ merchant: MERCHANT_ID, payment_ref_id: auth.payment_reference_id, status: 'Success', customer_id: `QZ${userId}E34`, token: 'ab'.repeat(16) })
    expect(forged?.outcome).toBe('FAILED')
    expect(fake.charges().length).toBe(0)
  })

  test('first charge fails -> subscription Failed', async () => {
    const fake = new FakeNagad()
    fake.chargeQueue = ['insufficient']
    const { subscriptionId, result } = await subscribe(makeService(fake), fake)
    expect(result?.outcome).toBe('FAILED')
    expect((await sql`select status from nagad_subscriptions where id = ${subscriptionId}`)[0].status).toBe(SubStatus.Failed)
  })

  test('no answer on the first charge -> PENDING, then reconciled to paid without charging again', async () => {
    const fake = new FakeNagad()
    fake.chargeQueue = ['no-answer']
    fake.verifyStatus = 'Pending'
    const service = makeService(fake)
    const { subscriptionId, result } = await subscribe(service, fake)
    expect(result?.outcome).toBe('PENDING')
    fake.verifyStatus = 'Success'
    now = new Date(now.getTime() + 5 * 60_000)
    await service.renewDue()
    expect((await service.byId(subscriptionId))!.status).toBe(SubStatus.Active)
    expect(fake.charges().length).toBe(1)
  })

  test('renewal failures retry after 6 h, 24 h, 48 h with an SMS each time, then Expired', async () => {
    const fake = new FakeNagad()
    const service = makeService(fake)
    const { requestId, subscriptionId } = await subscribe(service, fake)
    fake.defaultCharge = 'insufficient'
    const gaps: number[] = []
    for (let i = 0; i < 4; i++) {
      const before = (await service.byId(subscriptionId))!
      now = new Date(new Date(before.next_charge_at!).getTime() + 60_000)
      await service.renewDue()
      const after = (await service.byId(subscriptionId))!
      if (after.next_charge_at) gaps.push(Math.round((new Date(after.next_charge_at).getTime() - now.getTime()) / 3600_000))
    }
    expect(gaps).toEqual([6, 24, 48])
    const sub = (await service.byId(subscriptionId))!
    expect(sub.status).toBe(SubStatus.Expired)
    expect(sub.next_charge_at).toBeNull()
    expect(sms.filter((m) => m.purpose === 'RenewalResult').length).toBe(3)
    const [ledger] = await sql`select status, "cancelledBy" from subscription_subscriptions where "subscriptionRequestId" = ${requestId}`
    expect(ledger.status).toBe('CANCELLED')
    expect(ledger.cancelledBy).toBe('RENEWAL_FAILED')
  })

  test('renewal success extends the paid period by one week', async () => {
    const fake = new FakeNagad()
    const service = makeService(fake)
    const { subscriptionId } = await subscribe(service, fake)
    const first = (await service.byId(subscriptionId))!
    now = new Date(new Date(first.next_charge_at!).getTime() + 60_000)
    await service.renewDue()
    const after = (await service.byId(subscriptionId))!
    expect(new Date(after.paid_until!).getTime() - new Date(first.paid_until!).getTime()).toBe(7 * 86400_000)
    expect(fake.charges().length).toBe(2)
  })

  test('two renewal runs at once never charge one subscription twice', async () => {
    const fake = new FakeNagad()
    const service = makeService(fake)
    const { subscriptionId } = await subscribe(service, fake)
    const first = (await service.byId(subscriptionId))!
    now = new Date(new Date(first.next_charge_at!).getTime() + 60_000)
    await Promise.all([service.renewDue(), service.renewDue(), makeService(fake).renewDue()])
    expect(fake.charges().length).toBe(2)
    expect((await sql`select count(*)::int as n from nagad_payments where kind = 2 and status = ${PaymentState.Succeeded}`)[0].n).toBe(2)
  })

  test('reminder: sent once the day before from 10:00 Dhaka, never twice, and not after unsubscribe', async () => {
    const fake = new FakeNagad()
    const service = makeService(fake)
    const { subscriptionId } = await subscribe(service, fake)
    const sub = (await service.byId(subscriptionId))!
    const due = reminderDueAt(new Date(sub.next_charge_at!))
    now = new Date(due.getTime() - 60_000)
    expect(await service.sendReminders()).toBe(0)
    now = new Date(due.getTime() + 60_000)
    expect(await service.sendReminders()).toBe(1)
    expect(await service.sendReminders()).toBe(0)

    const other = await subscribe(service, fake, 'Success', 'Sports', 75)
    await service.cancel((await service.byId(other.subscriptionId))!, 'test')
    const otherSub = (await service.byId(other.subscriptionId))!
    expect(otherSub.status).toBe(SubStatus.Cancelled)
    expect(otherSub.next_charge_at).toBeNull()
    expect(await service.sendReminders()).toBe(0)
    expect(fake.calls.some((c) => c.path === 'authorization/cancel')).toBe(true)
  })
})

describe('OTP login codes', () => {
  const PHONE = '01800000002'
  test('resend wait doubles: 30 s, 60 s, 120 s', () => {
    expect([0, 1, 2].map((n) => resendWaitSeconds(n, 30))).toEqual([30, 60, 120])
  })

  test('resend inside the wait is refused, and the hourly limit applies', async () => {
    let t = new Date('2026-12-14T04:00:00Z')
    const first = await requestOtp(PHONE, 'login', t)
    expect(first.ok).toBe(true)
    expect((await requestOtp(PHONE, 'login', new Date(t.getTime() + 10_000))).ok).toBe(false)
    let sent = 1
    for (let i = 0; i < 10; i++) {
      t = new Date(t.getTime() + 5 * 60_000)
      const r = await requestOtp(PHONE, 'login', t)
      if (r.ok) sent++
      else if (r.error === 'hourly_limit') break
    }
    expect(sent).toBeLessThanOrEqual(6)
    const [{ n }] = await sql`select count(*)::int as n from auth_otp_codes where msisdn like '%1800000002'`
    expect(n).toBeLessThanOrEqual(6)
    const rows = await sql`select code_hash from auth_otp_codes`
    for (const row of rows) expect(String(row.code_hash)).toMatch(/^[0-9a-f]{64}$/)
  })

  test('wrong codes: 5 tries then locked; expired codes refused', async () => {
    const t = new Date()
    expect((await requestOtp(PHONE, 'login', t)).ok).toBe(true)
    const results = []
    for (let i = 0; i < 6; i++) results.push(await verifyOtpCode(PHONE, String(100000 + i), 'login', t))
    expect(results.slice(0, 4).every((r) => !r.ok && r.error === 'wrong_code')).toBe(true)
    expect((results[4] as any).error).toBe('too_many_attempts')
    expect(results[5].ok).toBe(false)
    expect((results[5] as any).error).toBe('too_many_attempts')

    await sql`delete from auth_otp_codes`
    expect((await requestOtp(PHONE, 'login', t)).ok).toBe(true)
    const late = await verifyOtpCode(PHONE, '123456', 'login', new Date(t.getTime() + 6 * 60_000))
    expect((late as any).error).toBe('expired')
  })
})
