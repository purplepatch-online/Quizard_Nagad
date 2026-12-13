import { afterEach, expect, test } from 'bun:test'
import { createHmac } from 'node:crypto'
import { buildStarcomConversion, sendStarcom, StarcomDeliveryError, starcomClick, starcomRetrySeconds } from '../src/lib/starcom'
import { queueStarcomConversion } from '../src/lib/starcomQueue'
import { deliverStarcomJob } from '../src/lib/starcomDelivery'

const previous = process.env.STARCOM_QCIDS
afterEach(() => { if (previous === undefined) delete process.env.STARCOM_QCIDS; else process.env.STARCOM_QCIDS = previous })
const now = Date.now()
const subscription = () => ({ id: 44, user_id: 3, company_id: 15, campaign_id: 9001, payer: '1712345678',
  currency: 'BDT', subscriptionRequestId: 'starcom-test', request_data: { starcom: { qcid: 9001,
    click_id: 'a'.repeat(512), clicked_at: new Date(now - 1000).toISOString() } } })
const payment = () => ({ paymentStatus: 'SUCCEEDED_PAYMENT', trxId: 'real-trx', paymentId: 123, amount: 15,
  timeStamp: new Date(now).toISOString(), firstPayment: true })

test('Starcom reports actual discounted payment and full click, only internal user identity', () => {
  process.env.STARCOM_QCIDS = '9001'
  const job = buildStarcomConversion(subscription(), payment(), now)!
  expect(job.payload).toEqual({ pid: 'f5a524eb-f721-4f19-a602-45bf5a7f8963', click_id: 'a'.repeat(512),
    event: 'subscribe', val: 15, cur: 'BDT', order_id: 'real-trx', user_id: '3' })
  expect(JSON.stringify(job)).not.toContain('1712345678')
  expect(buildStarcomConversion(subscription(), { ...payment(), firstPayment: false }, now)).not.toBeNull()
  expect(starcomClick('a'.repeat(513))).toBe(false)
  expect(starcomClick(' abc ')).toBe(false)
})

test('pending, failed, renewal, missing trx/actual amount, other sources and expired clicks cannot report', () => {
  process.env.STARCOM_QCIDS = '9001'
  for (const p of [{ ...payment(), paymentStatus: 'PENDING' }, { ...payment(), paymentStatus: 'FAILED_PAYMENT' },
    { ...payment(), paymentType: 'renewal' }, { ...payment(), trxId: undefined }, { ...payment(), amount: undefined }]) {
    expect(buildStarcomConversion(subscription(), p, now)).toBeNull()
  }
  expect(buildStarcomConversion({ ...subscription(), campaign_id: 289 }, payment(), now)).toBeNull()
  const s = subscription(); s.request_data.starcom.clicked_at = new Date(now - 7 * 86400000 - 1).toISOString()
  expect(buildStarcomConversion(s, payment(), now)).toBeNull()
  s.request_data.starcom.clicked_at = new Date(now - 7 * 86400000).toISOString()
  expect(buildStarcomConversion(s, payment(), now)).not.toBeNull()
  process.env.STARCOM_QCIDS = ''
  expect(buildStarcomConversion(subscription(), payment(), now)).toBeNull()
})

test('signs exactly the UTF-8 bytes transmitted and never follows redirects', async () => {
  const body = JSON.stringify({ click_id: "unchanged~.%2B", val: 15 })
  const receipt = await sendStarcom(body, 'unit-test-secret', (async (url: any, options: any) => {
    expect(url).toBe('https://rtb.adzoic.com/t/conv/s2s')
    expect(options.body).toBe(body)
    expect(options.redirect).toBe('error')
    expect(options.headers['X-Signature']).toBe('sha256=' + createHmac('sha256', 'unit-test-secret').update(body).digest('hex'))
    return Response.json({ status: 'ok', conversion_id: 'receipt-1' })
  }) as any)
  expect(receipt.conversionId).toBe('receipt-1')
})

test('400/403 are permanent; 5xx and timeouts retry; any received 200 is terminal', async () => {
  for (const status of [400, 403, 500, 503]) {
    try { await sendStarcom('{}', 'test', (async () => new Response('', { status })) as any); throw Error('Expected failure') }
    catch (e) { expect(e).toBeInstanceOf(StarcomDeliveryError); expect((e as StarcomDeliveryError).retryable).toBe(status >= 500) }
  }
  await expect(sendStarcom('{}', 'test', (async () => { throw Error('timeout') }) as any)).rejects.toBeInstanceOf(StarcomDeliveryError)
  expect((await sendStarcom('{}', 'test', (async () => new Response('broken', { status: 200 })) as any)).conversionId).toBeNull()
  expect([1, 2, 3, 4, 5].map(starcomRetrySeconds)).toEqual([60, 300, 1800, 7200, 7200])
})

function fakeDb(prior = false, persisted = true) {
  const writes: any[] = []
  const tx: any = async (parts: any, ...values: any[]) => {
    const q = parts.join('?')
    if (q.includes('"PayloadJson"')) return persisted ? [{ id: 10, PayloadJson: payment(), ReceivedAt: new Date(now).toISOString() }] : []
    if (q.includes('select s.id from subscription_subscriptions')) return prior ? [{ id: 2 }] : []
    if (q.includes('insert into starcom_conversion_jobs')) writes.push(values)
    return []
  }
  tx.begin = async (fn: any) => fn(tx)
  return { tx, writes }
}

test('queue requires persisted processed payment and excludes any prior paid game', async () => {
  process.env.STARCOM_QCIDS = '9001'
  for (const [prior, persisted] of [[true, true], [false, false]]) {
    const db = fakeDb(prior, persisted)
    await queueStarcomConversion(db.tx, subscription(), payment())
    expect(db.writes).toHaveLength(0)
  }
  const db = fakeDb()
  await queueStarcomConversion(db.tx, subscription(), { ...payment(), trxId: 'renewal-trx' })
  expect(db.writes).toHaveLength(0)
  await queueStarcomConversion(db.tx, subscription(), payment())
  expect(db.writes).toHaveLength(1)
})

test('a 200 without receipt gets a terminal status rather than another delivery attempt', async () => {
  const updates: any[] = []
  const tx: any = async (parts: any, ...values: any[]) => { updates.push({ q: parts.join('?'), values }); return [] }
  tx.begin = async (fn: any) => fn(tx)
  await deliverStarcomJob(tx, { id: 1, attempts: 1, request_body: '{}' }, 'test',
    (async () => Response.json({ status: 'ok' })) as any)
  expect(updates.at(-1).values).toContain('accepted_missing_receipt')
  expect(updates.at(-1).values).not.toContain('queued')
})
