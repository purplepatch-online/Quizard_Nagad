'use server'

import { cookies, headers as requestHeaders } from 'next/headers'
import { post, get_with_token } from './action'
import { normalizePhone } from './referral'

const PORTAL = 15

/** Passes the player's IP to the backend's per-IP limit (login calls come from this server, not the browser). */
async function relayHeaders(extra = {}) {
  const secret = process.env.OTP_RELAY_SECRET
  if (!secret) return extra
  const h = await requestHeaders()
  const ip = h.get('x-real-ip') || h.get('x-forwarded-for')?.split(',').pop()?.trim()
  return ip ? { ...extra, 'X-Quizard-Client-IP': ip, 'X-Quizard-Relay-Key': secret } : extra
}
const AUTH_COOKIE_MAX_AGE = 60 * 60 * 24 * 30 // stay signed in for 30 days on this device

/**
 * Server action for login — designed for useActionState.
 * Sets auth_token cookie on immediate success (when OTP is disabled).
 * Returns requiresOtp: true when OTP verification is mandatory.
 * @param {object} prevState - previous form state
 * @param {FormData} formData - form submission data
 */
export async function login(prevState, formData) {
  const msisdn = normalizePhone(formData.get('msisdn')?.toString().trim())

  if (!msisdn) {
    return { success: false, message: 'মোবাইল নম্বর দিন' }
  }

  // Validate BD mobile number pattern
  const mobilePattern = /^(?:\+88|88)?(01[3-9]\d{8})$/
  if (!mobilePattern.test(msisdn)) {
    return { success: false, message: 'সঠিক মোবাইল নম্বর দিন' }
  }

  const cleanMsisdn = msisdn.slice(-10)
  const displayMsisdn = msisdn.startsWith('01') ? msisdn : `0${cleanMsisdn}`
  const promo = formData.get('promo')?.toString() || prevState?.promo || null
  const referCode = formData.get('referCode')?.toString().trim() || null

  const response = await post(
    `api/login/${promo ? `?promo=${encodeURIComponent(promo)}` : ''}`,
    {
      msisdn: cleanMsisdn,
      portal: PORTAL,
      qcid: formData.get('qcid')?.toString() || prevState?.qcid || null,
      campaign_visit_id: formData.get('campaign_visit_id')?.toString() || (await cookies()).get('campaign_visit')?.value || null,
      referCode,
    },
    await relayHeaders()
  )

  // [FEATURE PAUSED - COST OPTIMIZATION: Uncomment after approval]
  // If user has passkey configured, prompt for passkey without sending OTP SMS
  /*
  if (response.requires_passkey === true) {
    return {
      success: false,
      requiresOtp: false,
      requiresPasskey: true,
      hasPasskey: true,
      promptSetPasskey: false,
      msisdn: cleanMsisdn,
      displayMsisdn,
      message: response.message || 'আপনার ৪-৬ সংখ্যার পাসকি (Passkey) দিন',
      playerData: response,
    }
  }
  */

  // Login needs the SMS code: no session cookie until the code is verified.
  if (response.requires_otp === true) {
    return {
      success: false,
      requiresOtp: true,
      requiresPasskey: false,
      msisdn: cleanMsisdn,
      displayMsisdn,
      resendAfter: Number(response.resend_after) || 30,
      expiresIn: Number(response.expires_in) || 300,
      message: 'আপনার মোবাইলে ৬ সংখ্যার কোড পাঠানো হয়েছে। কোডটি লিখুন।',
      isNewUser: response.isNewUser === true,
    }
  }
  if (response.error === 'Too many requests. Please wait a minute.') {
    return { success: false, message: 'অনেকবার চেষ্টা করা হয়েছে। এক মিনিট পর আবার চেষ্টা করুন।' }
  }
  if (response.error === 'Too many codes for this number. Please try again later.') {
    return { success: false, message: 'এই নম্বরে অনেকগুলো কোড পাঠানো হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।' }
  }

  if (response.error || !response.token) {
    return {
      success: false,
      message: response.error || 'লগইন করা যায়নি। নম্বর ও ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।',
    }
  }

  // [FEATURE PAUSED - COST OPTIMIZATION: Uncomment after approval]
  // When OTP is required, do NOT set the auth cookie yet.
  // Return requiresOtp flag so client can transition to OTP verification screen.
  /*
  if (response.is_verified === false) {
    return {
      success: false,
      requiresOtp: true,
      requiresPasskey: false,
      token: response.token,
      msisdn: cleanMsisdn,
      displayMsisdn,
      message: response.message || 'আপনার মোবাইলে OTP কোড পাঠানো হয়েছে। কোডটি লিখুন।',
      isNewUser: response.isNewUser === true,
      hasPasskey: response.has_passkey === true,
      promptSetPasskey: response.prompt_set_passkey !== false,
      referralStatus: response.referralStatus || 'not_requested',
      referralXpAwarded: response.referralXpAwarded || 0,
      playerData: response,
    }
  }
  */

  // If already verified (e.g. OTP disabled or whitelisted test number), set cookie now
  const co = await cookies()
  co.set('auth_token', response.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: AUTH_COOKIE_MAX_AGE,
  })

  return {
    success: true,
    requiresOtp: false,
    requiresPasskey: false,
    // [FEATURE PAUSED - COST OPTIMIZATION: Uncomment after approval]
    // hasPasskey: response.has_passkey === true,
    // promptSetPasskey: response.prompt_set_passkey === true,
    hasPasskey: false,
    promptSetPasskey: false,
    message: 'লগইন সফল হয়েছে',
    token: response.token,
    msisdn: cleanMsisdn,
    displayMsisdn,
    playerData: response,
    isNewUser: response.isNewUser === true,
    referralStatus: response.referralStatus || 'not_requested',
    referralXpAwarded: response.referralXpAwarded || 0,
  }
}

/**
 * Server action for OTP verification.
 * Accepts either (prevState, formData) for useActionState or an object with credentials.
 * Sets auth_token cookie on successful OTP verification.
 * @param {object} prevState
 * @param {FormData|object} formData
 */
export async function verifyOtp(prevState, formData) {
  let msisdn = ''
  let otp = ''
  let tempToken = null

  if (formData instanceof FormData) {
    msisdn = normalizePhone(formData.get('msisdn')?.toString().trim())
    otp = formData.get('otp')?.toString().trim()
    tempToken = formData.get('token')?.toString().trim() || prevState?.token || null
  } else if (formData && typeof formData === 'object') {
    msisdn = normalizePhone(formData.msisdn?.toString().trim())
    otp = formData.otp?.toString().trim()
    tempToken = formData.token?.toString().trim() || prevState?.token || null
  }

  if (!msisdn) {
    msisdn = prevState?.msisdn ? normalizePhone(prevState.msisdn) : ''
  }

  if (!otp) {
    return {
      ...prevState,
      success: false,
      requiresOtp: true,
      message: 'OTP কোড লিখুন',
    }
  }

  if (!/^\d{6}$/.test(otp)) {
    return {
      ...prevState,
      success: false,
      requiresOtp: true,
      message: '৬ সংখ্যার সঠিক OTP লিখুন',
    }
  }

  const cleanMsisdn = msisdn ? msisdn.slice(-10) : ''
  const displayMsisdn = msisdn.startsWith('01') ? msisdn : (cleanMsisdn ? `0${cleanMsisdn}` : '')
  const headers = tempToken ? { Authorization: `Token ${tempToken}` } : {}

  const response = await post(
    'api/otpverify_api',
    {
      msisdn: cleanMsisdn,
      otp,
      portal: PORTAL,
    },
    await relayHeaders(headers)
  )

  if (response.error || !response.token) {
    const errorText = response.error === 'Invalid OTP.'
      ? (response.attemptsLeft ? `ভুল কোড। আর ${response.attemptsLeft} বার চেষ্টা করতে পারবেন।` : 'ভুল OTP কোড। আবার চেষ্টা করুন।')
      : response.error === 'OTP has expired. Please request a new code.'
        ? 'OTP কোডের মেয়াদ শেষ হয়ে গেছে। নতুন কোড পাঠান।'
        : response.error === 'Too many wrong tries. Please request a new code.'
          ? 'অনেকবার ভুল কোড দেওয়া হয়েছে। নতুন কোড পাঠান।'
          : response.error === 'No active OTP request found. Please request a new OTP.'
            ? 'কোনো সক্রিয় কোড নেই। নতুন কোড পাঠান।'
            : (response.error || 'OTP যাচাই করা যায়নি।')
    return {
      ...prevState,
      success: false,
      requiresOtp: true,
      message: errorText,
    }
  }

  const co = await cookies()
  co.set('auth_token', response.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: AUTH_COOKIE_MAX_AGE,
  })

  return {
    success: true,
    requiresOtp: false,
    message: 'OTP যাচাই সফল হয়েছে',
    token: response.token,
    msisdn: cleanMsisdn,
    displayMsisdn,
    playerData: response,
    isNewUser: response.isNewUser === true || prevState?.isNewUser === true,
    hasPasskey: response.has_passkey === true,
    promptSetPasskey: response.prompt_set_passkey !== false && response.has_passkey !== true,
    referralStatus: response.referralStatus || prevState?.referralStatus || 'not_requested',
    referralXpAwarded: response.referralXpAwarded || prevState?.referralXpAwarded || 0,
  }
}

/**
 * Server action to resend OTP code.
 * @param {FormData|object} payload
 */
export async function resendOtp(payload) {
  let msisdn = ''
  let tempToken = null

  if (payload instanceof FormData) {
    msisdn = normalizePhone(payload.get('msisdn')?.toString().trim())
    tempToken = payload.get('token')?.toString().trim() || null
  } else if (payload && typeof payload === 'object') {
    msisdn = normalizePhone(payload.msisdn?.toString().trim())
    tempToken = payload.token?.toString().trim() || null
  }

  const cleanMsisdn = msisdn ? msisdn.slice(-10) : ''
  const headers = tempToken ? { Authorization: `Token ${tempToken}` } : {}

  const response = await post(
    'api/otp/resend',
    {
      msisdn: cleanMsisdn,
      portal: PORTAL,
    },
    await relayHeaders(headers)
  )

  if (response.error) {
    return {
      success: false,
      message: response.retryAfter ? `আরেকটি কোড পেতে ${response.retryAfter} সেকেন্ড অপেক্ষা করুন।` : response.error,
      retryAfter: response.retryAfter,
    }
  }

  return {
    success: true,
    resendAfter: Number(response.resend_after) || 30,
    message: 'নতুন কোড পাঠানো হয়েছে। এসএমএস চেক করুন।',
  }
}

/**
 * Server action to log out — clears auth cookie.
 */
export async function logout() {
  const co = await cookies()
  co.delete('auth_token')
  return { success: true }
}

/**
 * Get the current user's profile (server-side).
 * Returns null if not authenticated.
 */
export async function getUser() {
  const response = await get_with_token(`api/clients/participant_profile_only/?portal=${PORTAL}`)
  if (response.error) return null
  // The API returns an array with one profile object
  return Array.isArray(response) ? response[0] : response
}

/**
 * Server action to log in directly using passkey (0-9).
 * Sets auth_token cookie upon successful verification.
 */
export async function loginPasskey(prevState, formData) {
  let msisdn = ''
  let passkey = ''

  if (formData instanceof FormData) {
    msisdn = normalizePhone(formData.get('msisdn')?.toString().trim())
    passkey = formData.get('passkey')?.toString().trim()
  } else if (formData && typeof formData === 'object') {
    msisdn = normalizePhone(formData.msisdn?.toString().trim())
    passkey = formData.passkey?.toString().trim()
  }

  if (!msisdn) msisdn = prevState?.msisdn ? normalizePhone(prevState.msisdn) : ''
  const cleanMsisdn = msisdn ? msisdn.slice(-10) : ''
  const displayMsisdn = msisdn.startsWith('01') ? msisdn : (cleanMsisdn ? `0${cleanMsisdn}` : '')

  if (!passkey || !/^\d{4,6}$/.test(passkey)) {
    return {
      ...prevState,
      success: false,
      requiresPasskey: true,
      message: '৪ থেকে ৬ সংখ্যার সঠিক পাসকি (০-৯) দিন',
    }
  }

  const response = await post('api/passkey/login', {
    msisdn: cleanMsisdn,
    passkey,
    portal: PORTAL,
  })

  if (response.error || !response.token) {
    return {
      ...prevState,
      success: false,
      requiresPasskey: true,
      message: response.error === 'Invalid passkey.' ? 'ভুল পাসকি। আবার চেষ্টা করুন।' : (response.error || 'লগইন ব্যর্থ হয়েছে।'),
    }
  }

  const co = await cookies()
  co.set('auth_token', response.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: AUTH_COOKIE_MAX_AGE,
  })

  return {
    success: true,
    requiresOtp: false,
    requiresPasskey: false,
    hasPasskey: true,
    promptSetPasskey: false,
    message: 'লগইন সফল হয়েছে',
    token: response.token,
    msisdn: cleanMsisdn,
    displayMsisdn,
    playerData: response,
  }
}

/**
 * Server action to set a new numeric passkey (0-9) for the logged-in user.
 */
export async function setPasskeyAction(passkey, confirmPasskey, explicitToken) {
  const token = explicitToken || (await cookies()).get('auth_token')?.value
  if (!token) return { success: false, message: 'প্রথমে লগইন করুন' }

  if (!passkey || !/^\d{4,6}$/.test(String(passkey).trim())) {
    return { success: false, message: 'পাসকি অবশ্যই ৪ থেকে ৬ সংখ্যার (০-৯) হতে হবে' }
  }

  const response = await post(
    'api/passkey/set',
    {
      passkey: String(passkey).trim(),
      confirm_passkey: confirmPasskey ? String(confirmPasskey).trim() : undefined,
      portal: PORTAL,
    },
    { Authorization: `Token ${token}` }
  )

  if (response.error) {
    return { success: false, message: response.error }
  }

  return { success: true, message: 'পাসকি সফলভাবে সেট হয়েছে!' }
}

/**
 * Server action to initiate forgot passkey recovery via SMS OTP.
 */
export async function forgotPasskeyAction(msisdn) {
  const cleanMsisdn = normalizePhone(msisdn).slice(-10)
  const response = await post('api/passkey/forgot', {
    msisdn: cleanMsisdn,
    portal: PORTAL,
  })

  if (response.error) {
    return { success: false, message: response.error }
  }

  return {
    success: true,
    requiresOtp: true,
    message: response.message || 'পাসকি রিসেট করার জন্য OTP পাঠানো হয়েছে।',
  }
}

/**
 * Server action to verify OTP and reset passkey.
 */
export async function resetPasskeyAction(msisdn, otp, newPasskey) {
  const cleanMsisdn = normalizePhone(msisdn).slice(-10)
  const response = await post('api/passkey/reset', {
    msisdn: cleanMsisdn,
    otp: String(otp).trim(),
    new_passkey: String(newPasskey).trim(),
    portal: PORTAL,
  })

  if (response.error || !response.token) {
    return { success: false, message: response.error || 'পাসকি রিসেট করা যায়নি।' }
  }

  const co = await cookies()
  co.set('auth_token', response.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: AUTH_COOKIE_MAX_AGE,
  })

  return {
    success: true,
    token: response.token,
    msisdn: cleanMsisdn,
    displayMsisdn: msisdn.startsWith('01') ? msisdn : (cleanMsisdn ? `0${cleanMsisdn}` : ''),
    playerData: response,
    hasPasskey: true,
    message: 'পাসকি সফলভাবে রিসেট হয়েছে এবং আপনি লগইন করেছেন!',
  }
}
