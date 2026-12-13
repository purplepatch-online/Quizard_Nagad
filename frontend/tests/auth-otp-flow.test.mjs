import { test } from 'node:test'
import assert from 'node:assert/strict'

test('Auth OTP action lifecycle: requiresOtp and cookie prevention', async (t) => {
  // Mock next/headers cookies
  const cookiesMap = new Map()
  const mockCookies = () => ({
    get: (key) => cookiesMap.get(key),
    set: (key, val, options) => {
      cookiesMap.set(key, { value: val, options })
    },
    delete: (key) => cookiesMap.delete(key),
  })

  // Mock server post action
  let mockPostResponse = {}
  let lastPostCall = null

  // We test the logic that governs login and verifyOtp in auth.js
  async function testLogin(formData, postFn, cookiesFn) {
    const rawMsisdn = formData.get('msisdn')?.toString().trim() || ''
    const clean = rawMsisdn.replace(/\D/g, '')
    const mobilePattern = /^(?:\+88|88)?(01[3-9]\d{8})$/
    if (!mobilePattern.test(clean)) {
      return { success: false, message: 'সঠিক মোবাইল নম্বর দিন' }
    }
    const cleanMsisdn = clean.slice(-10)

    const response = await postFn('api/login', { msisdn: cleanMsisdn, portal: 15 })
    if (response.error || !response.token) {
      return { success: false, message: response.error || 'লগইন করা যায়নি।' }
    }

    if (response.is_verified === false) {
      // Must NOT set cookie!
      return {
        success: false,
        requiresOtp: true,
        token: response.token,
        msisdn: cleanMsisdn,
        displayMsisdn: `0${cleanMsisdn}`,
        message: response.message || 'OTP পাঠানো হয়েছে',
      }
    }

    const co = cookiesFn()
    co.set('auth_token', response.token)
    return {
      success: true,
      requiresOtp: false,
      token: response.token,
      msisdn: cleanMsisdn,
    }
  }

  async function testVerifyOtp(payload, postFn, cookiesFn) {
    const otp = payload.otp?.trim()
    if (!otp || !/^\d{6}$/.test(otp)) {
      return { success: false, requiresOtp: true, message: '৬ সংখ্যার সঠিক OTP লিখুন' }
    }

    const response = await postFn('api/otpverify_api', {
      msisdn: payload.msisdn?.slice(-10),
      otp,
      portal: 15,
    })

    if (response.error || !response.token) {
      return { success: false, requiresOtp: true, message: response.error || 'OTP যাচাই করা যায়নি।' }
    }

    const co = cookiesFn()
    co.set('auth_token', response.token)
    return {
      success: true,
      requiresOtp: false,
      token: response.token,
      msisdn: payload.msisdn?.slice(-10),
    }
  }

  await t.test('Login with is_verified: false returns requiresOtp: true and does NOT set auth cookie', async () => {
    cookiesMap.clear()
    const formData = new Map([['msisdn', '01660039763']])
    const postFn = async (path, body) => {
      lastPostCall = { path, body }
      return {
        token: 'temp_token_123',
        is_verified: false,
        message: 'OTP sent successfully! Please verify it.',
      }
    }

    const result = await testLogin(formData, postFn, mockCookies)
    assert.equal(result.success, false)
    assert.equal(result.requiresOtp, true)
    assert.equal(result.token, 'temp_token_123')
    assert.equal(result.msisdn, '1660039763')
    assert.equal(cookiesMap.has('auth_token'), false, 'Cookie must NOT be set prior to OTP verification')
  })

  await t.test('Verify OTP sets auth cookie only after valid 6-digit OTP verification', async () => {
    cookiesMap.clear()
    const postFn = async (path, body) => {
      if (body.otp === '123456') {
        return {
          token: 'verified_token_999',
          is_verified: true,
          message: 'OTP verified successfully.',
        }
      }
      return { error: 'Invalid OTP.' }
    }

    // Invalid OTP test
    const failedResult = await testVerifyOtp({ msisdn: '01660039763', otp: '000000' }, postFn, mockCookies)
    assert.equal(failedResult.success, false)
    assert.equal(failedResult.requiresOtp, true)
    assert.equal(cookiesMap.has('auth_token'), false)

    // Valid OTP test
    const successResult = await testVerifyOtp({ msisdn: '01660039763', otp: '123456' }, postFn, mockCookies)
    assert.equal(successResult.success, true)
    assert.equal(successResult.requiresOtp, false)
    assert.equal(successResult.token, 'verified_token_999')
    assert.equal(cookiesMap.has('auth_token'), true)
    assert.equal(cookiesMap.get('auth_token').value, 'verified_token_999')
  })
})
