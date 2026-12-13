import { describe, expect, test } from 'bun:test'
import { NagadClient, NagadPurpose, decryptToken, newOrderId, open, readKey, seal } from '../src/lib/nagad/client'
import { protectToken, unprotectToken } from '../src/lib/nagad/tokenVault'
import { parseCallbackQuery } from '../src/controllers/nagadControllers'
import { FakeNagad, SYM_IV, SYM_KEY, encryptToken, fakeConfig, gatewayKeys, merchantKeys, otherKeys, sealForMerchant } from './helpers/fakeNagad'

describe('Nagad crypto', () => {
  test('seal/open round trip (RSA PKCS#1 v1.5 + SHA256withRSA)', () => {
    // Merchant -> gateway: encrypt to the gateway, sign as merchant; the gateway opens it.
    const sealed = seal(Buffer.from('{"a":1}'), readKey(gatewayKeys.publicKey, false), readKey(merchantKeys.privateKey, true))
    const opened = open(sealed.sensitiveData, sealed.signature, readKey(gatewayKeys.privateKey, true), readKey(merchantKeys.publicKey, false))
    expect(opened?.toString()).toBe('{"a":1}')
  })

  test('a response not signed by Nagad is rejected', async () => {
    const forged = sealForMerchant({ paymentReferenceId: 'X', challenge: 'Y' }, otherKeys.privateKey)
    expect(open(forged.sensitiveData, forged.signature, readKey(merchantKeys.privateKey, true), readKey(gatewayKeys.publicKey, false))).toBeNull()

    const client = new NagadClient(fakeConfig(), (async () => new Response(JSON.stringify(forged), { status: 200 })) as unknown as typeof fetch)
    await expect(client.initialize(NagadPurpose.TokenGen, newOrderId('AU'))).rejects.toThrow(/signature/)
  })

  test('initialize + consent order against the fake gateway', async () => {
    const fake = new FakeNagad()
    const client = new NagadClient(fakeConfig(), fake.fetch)
    const init = await client.initialize(NagadPurpose.TokenGen, newOrderId('AU'))
    const order = await client.placeOrder(init, 0, 'QZ1E34', null)
    expect(order.success).toBe(true)
    expect(client.isNagadPage(order.redirectUrl)).not.toBeNull()
    expect(fake.calls[0].path).toContain('purpose=DIRECT_DEBIT_TOKEN_GEN')
  })

  test('callback token decrypts (hex AES-CBC, PKCS7) and garbage does not', () => {
    expect(decryptToken(encryptToken('TOKEN-123'), SYM_KEY, SYM_IV)).toBe('TOKEN-123')
    expect(() => decryptToken('zz', SYM_KEY, SYM_IV)).toThrow()
    expect(() => decryptToken(encryptToken('TOKEN-123').slice(0, 30), SYM_KEY, SYM_IV)).toThrow()
  })

  test('saved tokens are encrypted at rest and tamper-evident', () => {
    const secret = 'x'.repeat(40)
    const sealed = protectToken('plain-token', secret)
    expect(sealed).not.toContain('plain-token')
    expect(unprotectToken(sealed, secret)).toBe('plain-token')
    const parts = sealed.split('.')
    const body = Buffer.from(parts[3], 'base64'); body[0] ^= 1
    const tampered = [...parts.slice(0, 3), body.toString('base64')].join('.')
    expect(() => unprotectToken(tampered, secret)).toThrow()
    expect(() => unprotectToken(sealed, 'y'.repeat(40))).toThrow()
  })

  test('only Nagad pages are followed', () => {
    const client = new NagadClient(fakeConfig(), fetch)
    expect(client.isNagadPage('https://sandbox-ssl.mynagad.com:10061/x')).not.toBeNull()
    expect(client.isNagadPage('http://sandbox.mynagad.com:30001/check-out/x')).not.toBeNull()
    expect(client.isNagadPage('http://evil.mynagad.com/x')).toBeNull()
    expect(client.isNagadPage('https://mynagad.com.evil.com/x')).toBeNull()
    expect(client.isNagadPage('https://user@api.mynagad.com/x')).toBeNull()
  })

  test('callback query accepts &amp;', () => {
    const q = parseCallbackQuery('http://x/nagad/callback?merchant=1&amp;payment_ref_id=R1&amp;status=Success')
    expect(q).toEqual({ merchant: '1', payment_ref_id: 'R1', status: 'Success' })
  })
})
