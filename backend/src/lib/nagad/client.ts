import {
  constants, createDecipheriv, createPrivateKey, createPublicKey, privateDecrypt, publicEncrypt,
  randomBytes, sign, verify, type KeyObject,
} from 'node:crypto'
import { nagadConfig, type NagadConfig } from './config'

/**
 * Nagad Direct Debit Payment API (guide v1.5, API v-4.0.1): Check Out Initialize, Place Order,
 * Check Payment Eligibility, Cancel Authorization, Check Payment Status, and callback token decryption.
 *
 * sensitiveData is the JSON payload RSA (PKCS#1 v1.5) encrypted with Nagad's public key, then Base64.
 * signature is the same JSON signed with the merchant private key using SHA256withRSA, then Base64.
 * The guide's text says SHA1, but the sandbox uses and returns SHA256, so SHA256 is used both ways.
 * Responses are decrypted with the merchant private key and rejected unless Nagad's signature verifies.
 */

export const NagadPurpose = {
  /** Consent: Nagad's page, then number, OTP and PIN. Amount is always 0. */
  TokenGen: 'DIRECT_DEBIT_TOKEN_GEN',
  /** Direct debit with a saved token. No customer interaction. */
  TokenTxn: 'DIRECT_DEBIT_TOKEN_TXN',
} as const

/** Guide 4.5.2: after these Place Order errors the merchant must delete the stored token. */
export const DEAD_TOKEN_REASONS = new Set(['16_0006_078', '16_0006_079', '16_0006_090', '16_0006_091'])
export const NAGAD_SUCCESS_CODE = '00_0000_000'
const FINAL_FAILURES = new Set(['Failed', 'Aborted', 'InvalidRequest', 'Fraud', 'UnKnownFailed', 'Cancelled'])

export class NagadError extends Error {
  constructor(message: string, readonly reason: string | null = null) { super(message) }
}

export type NagadInit = { orderId: string; paymentReferenceId: string; challenge: string }

/**
 * Place Order result. definitive=false means we cannot tell whether Nagad processed a direct debit
 * (timeout, dropped connection, 5xx, unreadable body): check it later with Check Payment Status.
 */
export type NagadPlaceOrder = {
  success: boolean
  definitive: boolean
  redirectUrl: string | null
  status: string | null
  statusCode: string | null
  message: string | null
  txnId: string | null
  reason: string | null
}

export type NagadPaymentStatus = {
  status: string
  statusCode: string | null
  orderId: string | null
  issuerPaymentRef: string | null
  amount: string | null
  isSuccess: boolean
  isFinalFailure: boolean
}

type Fetch = typeof fetch

/** Letters and digits only, 18 characters (the guide allows 5 to 20). */
export const newOrderId = (prefix: string) => prefix + randomBytes(8).toString('hex').toUpperCase()
const newChallenge = () => randomBytes(20).toString('hex').toUpperCase()

/** Bangladesh time (UTC+6) as yyyyMMddHHmmss. */
export const dhakaStamp = (date = new Date()) =>
  new Date(date.getTime() + 6 * 3600_000).toISOString().replace(/\D/g, '').slice(0, 14)

/** Nagad's yyyyMMddHHmmss (Bangladesh time) as an instant. */
export const parseNagadTime = (value: string | null | undefined): Date | null => {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(String(value ?? '').trim())
  if (!m) return null
  const date = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}+06:00`)
  return Number.isNaN(date.getTime()) ? null : date
}

export const readKey = (value: string, privateKey: boolean): KeyObject => {
  const content = value.trim()
  if (!content) throw new NagadError('Nagad keys are not configured (NAGAD_MERCHANT_PRIVATE_KEY / NAGAD_GATEWAY_PUBLIC_KEY).')
  if (content.startsWith('-----BEGIN ')) return privateKey ? createPrivateKey(content) : createPublicKey(content)
  const der = Buffer.from(content.replace(/\s+/g, ''), 'base64')
  return privateKey
    ? createPrivateKey({ key: der, format: 'der', type: 'pkcs8' })
    : createPublicKey({ key: der, format: 'der', type: 'spki' })
}

/**
 * RSA PKCS#1 v1.5 decryption. Bun refuses RSA_PKCS1_PADDING for private decryption, so the block is
 * decrypted raw and the 00 02 PS 00 padding removed here. Only Nagad's own responses are decrypted,
 * and their signature is checked right after.
 */
export const rsaDecryptPkcs1 = (privateKey: KeyObject, data: Buffer) => {
  const block = privateDecrypt({ key: privateKey, padding: constants.RSA_NO_PADDING }, data)
  if (block[0] !== 0 || block[1] !== 2) throw new NagadError('Nagad response could not be decrypted.')
  const separator = block.indexOf(0, 2)
  if (separator < 10) throw new NagadError('Nagad response could not be decrypted.')
  return block.subarray(separator + 1)
}

/** Encrypts with Nagad's public key and signs with the merchant private key (SHA256withRSA). */
export const seal = (plaintext: Buffer, gatewayPublic: KeyObject, merchantPrivate: KeyObject) => ({
  sensitiveData: publicEncrypt({ key: gatewayPublic, padding: constants.RSA_PKCS1_PADDING }, plaintext).toString('base64'),
  signature: sign('sha256', plaintext, merchantPrivate).toString('base64'),
})

/** Decrypts with the merchant private key and checks Nagad's signature. Null if the signature is not Nagad's. */
export const open = (sensitiveData: string, signature: string, merchantPrivate: KeyObject, gatewayPublic: KeyObject) => {
  const bytes = rsaDecryptPkcs1(merchantPrivate, Buffer.from(sensitiveData, 'base64'))
  return verify('sha256', bytes, gatewayPublic, Buffer.from(signature, 'base64')) ? bytes : null
}

/** Guide 5.2.7: the callback token is hex, AES-CBC with PKCS7 padding, with the hex symmetric key and IV. */
export const decryptToken = (hexToken: string, symmetricKeyHex: string, symmetricIvHex: string) => {
  const keyBytes = Buffer.from(symmetricKeyHex.trim(), 'hex')
  const iv = Buffer.from(symmetricIvHex.trim(), 'hex')
  const cipher = keyBytes.length === 16 ? 'aes-128-cbc' : keyBytes.length === 24 ? 'aes-192-cbc' : keyBytes.length === 32 ? 'aes-256-cbc' : null
  if (!cipher || iv.length !== 16) throw new NagadError('NAGAD_SYMMETRIC_KEY / NAGAD_SYMMETRIC_IV are not valid hex AES values.')
  const body = hexToken.trim()
  if (!/^[0-9a-f]+$/i.test(body) || body.length % 32 !== 0) throw new NagadError('Nagad token is not valid hex.')
  const decipher = createDecipheriv(cipher, keyBytes, iv)
  return Buffer.concat([decipher.update(Buffer.from(body, 'hex')), decipher.final()]).toString('utf8')
}

const str = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim() : null

const readJson = async (response: Response) => {
  const text = await response.text()
  try { return { json: JSON.parse(text) as any, text } } catch { return { json: null, text } }
}

export class NagadClient {
  /** Without arguments it reads the environment and the global fetch on every call. */
  constructor(private readonly given?: NagadConfig, private readonly httpGiven?: Fetch) {}

  private get o() { return this.given ?? nagadConfig() }
  private get http(): Fetch { return this.httpGiven ?? ((input, init) => fetch(input, init)) }

  private get merchantId() {
    if (!/^\d{15}$/.test(this.o.merchantId)) throw new NagadError('NAGAD_MERCHANT_ID must be the 15-digit merchant id.')
    return this.o.merchantId
  }

  private keys() {
    return { merchant: readKey(this.o.merchantPrivateKey, true), gateway: readKey(this.o.gatewayPublicKey, false) }
  }

  private sealJson(payload: unknown) {
    const { merchant, gateway } = this.keys()
    return seal(Buffer.from(JSON.stringify(payload), 'utf8'), gateway, merchant)
  }

  private async send(method: 'GET' | 'POST', path: string, body?: unknown, token?: string | null) {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-KM-IP-V4': this.o.clientIpV4,
      'X-KM-Client-Type': this.o.clientType,
      'X-KM-Api-Version': this.o.apiVersion,
    }
    if (token) headers['X-KM-Payment-Token'] = token
    return this.http(`${this.o.baseUrl}/api/dfs/${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(this.o.timeoutMs),
    })
  }

  /** 5.3 Check Out Initialize. */
  async initialize(purpose: string, orderId: string): Promise<NagadInit> {
    const dateTime = dhakaStamp()
    const signed = this.sealJson({ merchantId: this.merchantId, datetime: dateTime, orderId, challenge: newChallenge() })
    const path = `check-out/initialize/${this.merchantId}/${orderId}?locale=${encodeURIComponent(this.o.locale)}&purpose=${purpose}`
    const response = await this.send('POST', path, { dateTime, ...signed })
    const { json } = await readJson(response)
    if (!response.ok || !json) {
      console.warn('[nagad] initialize failed', { purpose, status: response.status, reason: json?.reason, message: json?.message })
      throw new NagadError(`Initialize failed (${response.status}): ${json?.reason ?? ''} ${json?.message ?? ''}`.trim(), str(json?.reason))
    }
    const { merchant, gateway } = this.keys()
    const bytes = open(String(json.sensitiveData ?? ''), String(json.signature ?? ''), merchant, gateway)
    if (!bytes) throw new NagadError('Initialize response signature is not from Nagad.')
    const fields = JSON.parse(bytes.toString('utf8'))
    const paymentReferenceId = str(fields.paymentReferenceId)
    const challenge = str(fields.challenge)
    if (!paymentReferenceId || !challenge) throw new NagadError('Nagad initialize response is missing fields.')
    return { orderId, paymentReferenceId, challenge }
  }

  /**
   * 5.4 Place Order. Consent: amount 0 and the customerId, no token.
   * Direct debit: the amount and the plain token (X-KM-Payment-Token), no customerId.
   * For a direct debit it never throws once the request may have reached Nagad: it returns definitive=false.
   */
  async placeOrder(init: NagadInit, amount: number, customerId: string | null, token: string | null): Promise<NagadPlaceOrder> {
    const debit = Boolean(token)
    const payload: Record<string, string> = {
      merchantId: this.merchantId,
      orderId: init.orderId,
      amount: debit ? amount.toFixed(2) : '0',
      currencyCode: '050',
      challenge: init.challenge,
    }
    if (!debit) {
      if (!customerId) throw new NagadError('Authorization needs a customerId.')
      payload.customerId = customerId
    }
    const signed = this.sealJson(payload)
    const request = { ...signed, merchantCallbackURL: this.o.callbackUrl || null }

    let response: Response
    let parsed: { json: any; text: string }
    try {
      response = await this.send('POST', `check-out/complete/${encodeURIComponent(init.paymentReferenceId)}`, request, token)
      parsed = await readJson(response)
    } catch (error: any) {
      if (!debit) throw new NagadError(`Nagad did not answer: ${error?.message ?? 'network error'}`)
      console.warn('[nagad] place order (direct debit) got no answer', { orderId: init.orderId, message: error?.message })
      return { success: false, definitive: false, redirectUrl: null, status: null, statusCode: null, message: 'No answer from Nagad.', txnId: null, reason: null }
    }

    const root = parsed.json
    if (!root || typeof root !== 'object') {
      console.warn('[nagad] place order: body is not JSON', { orderId: init.orderId, status: response.status })
      return { success: false, definitive: !debit || response.status < 500, redirectUrl: null, status: null, statusCode: null, message: 'Unexpected answer from Nagad.', txnId: null, reason: null }
    }
    const info = root.paymentInfo && typeof root.paymentInfo === 'object' ? root.paymentInfo : {}
    const status = str(root.status)
    const reason = str(root.reason)
    const statusCode = str(info.statusCode) ?? str(root.statusCode) ?? reason
    const message = str(info.message) ?? str(root.message)
    const redirectUrl = str(root.callBackUrl)

    let success: boolean
    if (!response.ok || status !== 'Success') success = false
    else if (debit) success = statusCode === null || statusCode === NAGAD_SUCCESS_CODE
    else success = Boolean(redirectUrl)

    if (!success) {
      console.warn('[nagad] place order not successful', {
        kind: debit ? 'debit' : 'authorization', orderId: init.orderId, http: response.status, status, statusCode, message, devMessage: root.devMessage,
      })
    }
    const definitive = success || !debit || response.status < 500
    return { success, definitive, redirectUrl, status, statusCode, message, txnId: str(info.txnId), reason }
  }

  /** 5.6 Check Payment Eligibility. True or false from Nagad; null when Nagad could not answer. */
  async checkEligibility(customerId: string, maskedAccNo: string, amount: number, token: string): Promise<boolean | null> {
    const signed = this.sealJson({
      merchantId: this.merchantId, customerId, maskedAccNo, tokenType: 'DIRECT_DEBIT',
      amount: amount.toFixed(2), dateTime: dhakaStamp(), challenge: newChallenge(),
    })
    try {
      const response = await this.send('POST', 'purchase/check/eligibility', { merchantId: this.merchantId, ...signed }, token)
      const { json } = await readJson(response)
      if (!response.ok) {
        console.warn('[nagad] eligibility check failed', { status: response.status, reason: json?.reason, message: json?.message })
        return json?.reason && DEAD_TOKEN_REASONS.has(json.reason) ? false : null
      }
      return typeof json?.eligible === 'boolean' ? json.eligible : null
    } catch (error: any) {
      console.warn('[nagad] eligibility check got no usable answer', { message: error?.message })
      return null
    }
  }

  /** 5.7 Cancel Authorization: revokes the customer's token. */
  async cancelAuthorization(customerId: string, maskedAccNo: string, token: string): Promise<boolean> {
    const signed = this.sealJson({
      merchantId: this.merchantId, customerId, maskedAccNo, tokenType: 'DIRECT_DEBIT',
      dateTime: dhakaStamp(), challenge: newChallenge(),
    })
    const response = await this.send('POST', 'authorization/cancel', { merchantId: this.merchantId, ...signed }, token)
    if (response.ok) return true
    const { json } = await readJson(response)
    console.warn('[nagad] cancel authorization failed', { status: response.status, reason: json?.reason, message: json?.message })
    // The token is already dead at Nagad: nothing left to cancel.
    return Boolean(json?.reason && DEAD_TOKEN_REASONS.has(json.reason))
  }

  /** 5.8 Check Payment Status. Null when Nagad could not answer. */
  async verifyPayment(paymentReferenceId: string): Promise<NagadPaymentStatus | null> {
    try {
      const response = await this.send('GET', `verify/payment/${encodeURIComponent(paymentReferenceId)}`)
      const { json } = await readJson(response)
      if (!response.ok || !json) {
        console.warn('[nagad] check payment status failed', { status: response.status, reason: json?.reason })
        return null
      }
      if (str(json.merchantId) && str(json.merchantId) !== this.merchantId) {
        console.error('[nagad] check payment status answered for another merchant')
        return null
      }
      const status = str(json.status)
      if (!status) return null
      return {
        status,
        statusCode: str(json.statusCode),
        orderId: str(json.orderId),
        issuerPaymentRef: str(json.issuerPaymentRefNo),
        amount: str(json.amount),
        isSuccess: status === 'Success',
        isFinalFailure: FINAL_FAILURES.has(status),
      }
    } catch (error: any) {
      console.warn('[nagad] check payment status got no usable answer', { message: error?.message })
      return null
    }
  }

  decryptToken(hexToken: string) {
    return decryptToken(hexToken, this.o.symmetricKey, this.o.symmetricIv)
  }

  isOurMerchant(merchantId: string | null | undefined) {
    return Boolean(merchantId) && merchantId === this.o.merchantId
  }

  /**
   * Only send a player to Nagad's own pages: https on a Nagad host, or the configured API host
   * (the sandbox serves its pages over http on the same host as the API).
   */
  isNagadPage(url: string | null | undefined): URL | null {
    let page: URL
    try { page = new URL(String(url ?? '').trim()) } catch { return null }
    if (page.username || page.password) return null
    const apiHost = new URL(this.o.baseUrl).hostname.toLowerCase()
    const host = page.hostname.toLowerCase()
    const nagadHost = host === 'mynagad.com' || host.endsWith('.mynagad.com') || host === 'nagad.com.bd' || host.endsWith('.nagad.com.bd')
    if (host === apiHost && (page.protocol === 'https:' || page.protocol === 'http:')) return page
    return page.protocol === 'https:' && nagadHost ? page : null
  }
}
