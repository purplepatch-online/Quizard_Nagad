import { createCipheriv, generateKeyPairSync, publicEncrypt, sign, constants, privateDecrypt, randomBytes } from 'node:crypto'
import type { NagadConfig } from '../../src/lib/nagad/config'
import { rsaDecryptPkcs1 } from '../../src/lib/nagad/client'

/**
 * A stand-in for Nagad's API that speaks the real wire format: requests are RSA-encrypted to the "gateway"
 * key and signed by the merchant; answers are encrypted to the merchant and signed by the gateway.
 * Tests choose how each charge ends.
 */
const pem = () => generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
})

export const merchantKeys = pem()
export const gatewayKeys = pem()
export const otherKeys = pem()
export const SYM_KEY = randomBytes(32).toString('hex')
export const SYM_IV = randomBytes(16).toString('hex')
export const MERCHANT_ID = '683002007104225'

export const fakeConfig = (): NagadConfig => ({
  baseUrl: 'http://sandbox.mynagad.com:30001',
  merchantId: MERCHANT_ID,
  merchantPrivateKey: merchantKeys.privateKey,
  gatewayPublicKey: gatewayKeys.publicKey,
  symmetricKey: SYM_KEY,
  symmetricIv: SYM_IV,
  clientIpV4: '127.0.0.1',
  clientType: 'PC_WEB',
  apiVersion: 'v-4.0.1',
  locale: 'EN',
  callbackUrl: 'http://localhost:5012/nagad/callback',
  tokenEncryptionKey: 'test-token-encryption-key-0123456789abcdef',
  timeoutMs: 5000,
})

/** Nagad's callback token: hex AES-CBC with PKCS7 padding. */
export const encryptToken = (plain: string, key = SYM_KEY, iv = SYM_IV) => {
  const bytes = Buffer.from(key, 'hex')
  const cipher = createCipheriv(bytes.length === 32 ? 'aes-256-cbc' : 'aes-128-cbc', bytes, Buffer.from(iv, 'hex'))
  return Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]).toString('hex')
}

/** Encrypts for the merchant and signs as `signer` (the gateway unless a test forges it). */
export const sealForMerchant = (payload: unknown, signer = gatewayKeys.privateKey) => {
  const plain = Buffer.from(JSON.stringify(payload))
  return {
    sensitiveData: publicEncrypt({ key: merchantKeys.publicKey, padding: constants.RSA_PKCS1_PADDING }, plain).toString('base64'),
    signature: sign('sha256', plain, signer).toString('base64'),
  }
}

const openFromMerchant = (sensitiveData: string) => {
  try {
    return JSON.parse(privateDecrypt({ key: gatewayKeys.privateKey, padding: constants.RSA_PKCS1_PADDING }, Buffer.from(sensitiveData, 'base64')).toString())
  } catch {
    // Bun cannot do PKCS#1 private decryption: same manual path as the client.
    const { createPrivateKey } = require('node:crypto')
    return JSON.parse(rsaDecryptPkcs1(createPrivateKey(gatewayKeys.privateKey), Buffer.from(sensitiveData, 'base64')).toString())
  }
}

export type ChargeOutcome = 'success' | 'insufficient' | 'no-answer' | 'server-error'

export class FakeNagad {
  calls: { path: string; token: string | null; body: any }[] = []
  /** Outcome of the next charges, in order; then `defaultCharge`. */
  chargeQueue: ChargeOutcome[] = []
  defaultCharge: ChargeOutcome = 'success'
  /** What Check Payment Status says for an order whose charge got no answer. */
  verifyStatus: 'Success' | 'Failed' | 'Pending' = 'Success'
  eligible: boolean | null = true
  private refs = new Map<string, { orderId: string; outcome?: ChargeOutcome }>()
  private n = 0

  charges() { return this.calls.filter((c) => c.path.startsWith('check-out/complete') && c.token) }

  fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input))
    const path = url.pathname.replace(/^\/api\/dfs\//, '')
    const headers = (init?.headers ?? {}) as Record<string, string>
    const token = headers['X-KM-Payment-Token'] ?? null
    const body = init?.body ? JSON.parse(String(init.body)) : null
    this.calls.push({ path: path + url.search, token, body })
    const json = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })

    if (path.startsWith('check-out/initialize/')) {
      const orderId = path.split('/')[3].split('?')[0]
      const ref = `REF${++this.n}${orderId}`
      this.refs.set(ref, { orderId })
      return json(200, sealForMerchant({ paymentReferenceId: ref, challenge: randomBytes(8).toString('hex') }))
    }
    if (path.startsWith('check-out/complete/')) {
      const ref = decodeURIComponent(path.split('/')[2])
      const order = openFromMerchant(body.sensitiveData)
      if (!token) {
        return json(200, { status: 'Success', callBackUrl: `http://sandbox.mynagad.com:30001/check-out/consent/${ref}?customer=${order.customerId}` })
      }
      const outcome = this.chargeQueue.shift() ?? this.defaultCharge
      this.refs.set(ref, { ...this.refs.get(ref)!, outcome })
      if (outcome === 'success') return json(200, { status: 'Success', paymentInfo: { statusCode: '00_0000_000', message: 'Successful Transaction', txnId: `TX${this.n}` } })
      if (outcome === 'insufficient') return json(400, { status: 'Failed', reason: '16_0006_106', message: 'Insufficient balance' })
      if (outcome === 'server-error') return json(503, { status: 'Error' })
      throw new Error('socket hang up')
    }
    if (path.startsWith('verify/payment/')) {
      const ref = decodeURIComponent(path.split('/')[2])
      const known = this.refs.get(ref)
      if (!known) return json(404, { reason: 'not found' })
      return json(200, { merchantId: MERCHANT_ID, orderId: known.orderId, status: this.verifyStatus, statusCode: this.verifyStatus === 'Success' ? '000' : '999', issuerPaymentRefNo: `ISS${ref}`, amount: '30.00' })
    }
    if (path === 'purchase/check/eligibility') {
      return this.eligible === null ? json(500, {}) : json(200, { eligible: this.eligible })
    }
    if (path === 'authorization/cancel') return json(200, { status: 'Success' })
    return json(404, {})
  }) as typeof fetch
}
