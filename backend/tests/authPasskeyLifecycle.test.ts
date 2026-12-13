import { describe, test, expect, beforeAll, afterAll } from 'bun:test'
import { app } from '../src/index'
import sql from '../src/db'
import { initDatabaseSchema } from '../scripts/initTestDb'
import { reveSmsConfig } from '../src/lib/nagad/config'
import { validatePasskeyFormat, hashPasskey, verifyPasskey } from '../src/lib/passkeyService'

// [FEATURE PAUSED - COST OPTIMIZATION: Re-enable describe when OTP & passkey are unpaused after boss approval]
describe.skip('Auth Passkey Lifecycle & Management (Paused for Cost Optimization)', () => {
  const testPhone = '01899112233'
  const testMsisdn = '1899112233'
  let authToken = ''
  let testUserId = 0

  beforeAll(async () => {
    await initDatabaseSchema()
    process.env.ENABLE_LOGIN_OTP = 'true'
    process.env.SMS_GATEWAY_CALLER_ID = 'QUIZARD'
    process.env.OTP_TEST_MSISDNS = testMsisdn
    process.env.OTP_TEST_FIXED_CODE = '123456'

    // Clean up any prior test artifacts
    await sql`delete from quizapp_participantdetail where user_id in (select id from auth_user where username = ${testMsisdn})`
    await sql`delete from authtoken_token where user_id in (select id from auth_user where username = ${testMsisdn})`
    await sql`delete from auth_user where username = ${testMsisdn}`
  })

  afterAll(async () => {
    if (testUserId) {
      await sql`delete from quizapp_participantdetail where user_id = ${testUserId}`
      await sql`delete from authtoken_token where user_id = ${testUserId}`
      await sql`delete from auth_user where id = ${testUserId}`
    }
  })

  test('SMS gateway configuration uses "QUIZARD" caller ID', () => {
    const config = reveSmsConfig()
    expect(config.callerId).toBe('QUIZARD')
  })

  test('Passkey format validation strictly enforces 4 to 6 numeric digits (0-9)', () => {
    // Valid passkeys
    expect(validatePasskeyFormat('1234')).toBe(true)
    expect(validatePasskeyFormat('987654')).toBe(true)
    expect(validatePasskeyFormat('0000')).toBe(true)
    expect(validatePasskeyFormat(12345)).toBe(true)

    // Invalid passkeys
    expect(validatePasskeyFormat('123')).toBe(false) // too short (< 4)
    expect(validatePasskeyFormat('1234567')).toBe(false) // too long (> 6)
    expect(validatePasskeyFormat('abcd')).toBe(false) // alphabetic
    expect(validatePasskeyFormat('12a4')).toBe(false) // alphanumeric
    expect(validatePasskeyFormat('')).toBe(false)
    expect(validatePasskeyFormat(null)).toBe(false)
    expect(validatePasskeyFormat(undefined)).toBe(false)
  })

  test('PBKDF2 passkey hashing and constant-time verification', () => {
    const passkey = '4567'
    const hash = hashPasskey(passkey)
    expect(hash.startsWith('pbkdf2:10000:')).toBe(true)
    expect(verifyPasskey(passkey, hash)).toBe(true)
    expect(verifyPasskey('9999', hash)).toBe(false)
  })

  test('POST /api/login triggers OTP flow when account has no passkey set', async () => {
    const res = await app.request('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ msisdn: testPhone, portal: 15 }),
    })

    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.is_verified).toBe(false)
    expect(data.has_passkey).toBe(false)
    expect(data.prompt_set_passkey).toBe(true)
    expect(data.requires_passkey).toBeUndefined()
    expect(data.token).toBeDefined()
    authToken = data.token

    const userRow = (await sql`select id from auth_user where username = ${testMsisdn}`)[0]
    expect(userRow).toBeDefined()
    testUserId = userRow.id
  })

  test('POST /api/otp/verify verifies user and indicates passkey prompt is recommended', async () => {
    const res = await app.request('/api/otp/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Token ${authToken}`,
      },
      body: JSON.stringify({ otp: '123456', portal: 15 }),
    })

    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.is_verified).toBe(true)
    expect(data.has_passkey).toBe(false)
    expect(data.prompt_set_passkey).toBe(true)
  })

  test('POST /api/passkey/set enforces authentication and validation', async () => {
    // 1. Missing authentication
    const unauthRes = await app.request('/api/passkey/set', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passkey: '1234' }),
    })
    expect(unauthRes.status).toBe(401)

    // 2. Invalid passkey format (non-digits)
    const invalidRes = await app.request('/api/passkey/set', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Token ${authToken}`,
      },
      body: JSON.stringify({ passkey: 'abcd' }),
    })
    expect(invalidRes.status).toBe(400)
    const invalidData = await invalidRes.json()
    expect(invalidData.error).toContain('4 to 6 numeric digits')

    // 3. Mismatched confirm_passkey
    const mismatchRes = await app.request('/api/passkey/set', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Token ${authToken}`,
      },
      body: JSON.stringify({ passkey: '1234', confirm_passkey: '5678' }),
    })
    expect(mismatchRes.status).toBe(400)
    const mismatchData = await mismatchRes.json()
    expect(mismatchData.error).toBe('Passkey confirmation does not match.')
  })

  test('POST /api/passkey/set successfully stores hashed passkey in DB', async () => {
    const res = await app.request('/api/passkey/set', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Token ${authToken}`,
      },
      body: JSON.stringify({ passkey: '8899', confirm_passkey: '8899', portal: 15 }),
    })

    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.success).toBe(true)
    expect(data.has_passkey).toBe(true)
    expect(data.prompt_set_passkey).toBe(false)

    // Verify database storage
    const user = (await sql`select passkey from auth_user where id = ${testUserId}`)[0]
    expect(user.passkey).toBeDefined()
    expect(user.passkey.startsWith('pbkdf2:10000:')).toBe(true)
    expect(verifyPasskey('8899', user.passkey)).toBe(true)
  })

  test('GET /api/me returns has_passkey: true and never leaks the passkey hash', async () => {
    const res = await app.request('/api/me', {
      method: 'GET',
      headers: {
        Authorization: `Token ${authToken}`,
      },
    })

    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.has_passkey).toBe(true)
    expect(data.prompt_set_passkey).toBe(false)
    expect(data.user).toBeDefined()
    expect(data.user.passkey).toBeUndefined()
  })

  test('POST /api/login triggers passkey challenge without dispatching OTP SMS', async () => {
    const res = await app.request('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ msisdn: testPhone, portal: 15 }),
    })

    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.requires_passkey).toBe(true)
    expect(data.has_passkey).toBe(true)
    expect(data.is_verified).toBe(false)
    expect(data.message).toContain('passkey')
  })

  test('POST /api/passkey/login rejects incorrect passkey with HTTP 400', async () => {
    const res = await app.request('/api/passkey/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ msisdn: testPhone, passkey: '0000', portal: 15 }),
    })

    expect(res.status).toBe(400)
    const data = await res.json()
    expect(data.error).toBe('Invalid passkey.')
  })

  test('POST /api/passkey/login succeeds with valid passkey and returns session token', async () => {
    const res = await app.request('/api/passkey/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ msisdn: testPhone, passkey: '8899', portal: 15 }),
    })

    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.is_verified).toBe(true)
    expect(data.has_passkey).toBe(true)
    expect(data.prompt_set_passkey).toBe(false)
    expect(data.token).toBeDefined()
  })

  test('POST /api/login also accepts passkey directly in body', async () => {
    const res = await app.request('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ msisdn: testPhone, passkey: '8899', portal: 15 }),
    })

    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.is_verified).toBe(true)
    expect(data.has_passkey).toBe(true)
    expect(data.token).toBeDefined()
  })

  test('POST /api/passkey/forgot triggers OTP dispatch for passkey reset', async () => {
    const res = await app.request('/api/passkey/forgot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ msisdn: testPhone, portal: 15 }),
    })

    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.success).toBe(true)
    expect(data.requires_otp).toBe(true)

    // Verify OTP was registered in database
    const participant = (
      await sql`select otp, is_verified from quizapp_participantdetail where user_id = ${testUserId} and company_id = 15`
    )[0]
    expect(participant.otp).toBeDefined()
  })

  test('POST /api/passkey/reset validates OTP and updates to new passkey', async () => {
    // 1. Rejects wrong OTP
    const wrongOtpRes = await app.request('/api/passkey/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        msisdn: testPhone,
        otp: '999999',
        new_passkey: '2233',
        portal: 15,
      }),
    })
    expect(wrongOtpRes.status).toBe(400)

    // 2. Accepts valid test OTP and sets new passkey '2233'
    const successRes = await app.request('/api/passkey/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        msisdn: testPhone,
        otp: '123456',
        new_passkey: '2233',
        portal: 15,
      }),
    })

    expect(successRes.status).toBe(200)
    const successData = await successRes.json()
    expect(successData.is_verified).toBe(true)
    expect(successData.has_passkey).toBe(true)
    expect(successData.token).toBeDefined()

    // 3. Old passkey '8899' is now invalid
    const oldLoginRes = await app.request('/api/passkey/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ msisdn: testPhone, passkey: '8899', portal: 15 }),
    })
    expect(oldLoginRes.status).toBe(400)

    // 4. New passkey '2233' succeeds
    const newLoginRes = await app.request('/api/passkey/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ msisdn: testPhone, passkey: '2233', portal: 15 }),
    })
    expect(newLoginRes.status).toBe(200)
    const newLoginData = await newLoginRes.json()
    expect(newLoginData.is_verified).toBe(true)
  })
})
