import { expect, test } from 'bun:test'
import { queueAdConversions } from '../src/lib/adConversionQueue'

function fakeDatabase(previous: any[] = []) {
  const jobs = new Map<string, any>()
  const calls: string[] = []
  const tx: any = async (parts: TemplateStringsArray, ...values: any[]) => {
    const query = parts.join('?'); calls.push(query)
    if (query.includes('select "PayloadJson"')) return previous
    if (query.includes('insert into ad_conversion_jobs')) jobs.set(`${values[0]}:${values[1]}`, values)
    return []
  }
  tx.json = (value: any) => value
  return { begin: async (callback: any) => callback(tx), jobs, calls }
}
const subscription = { id: 1, user_id: 3, payer: '01712345678', amount: 30, currency: 'BDT', subscriptionRequestId: 'request',
  request_data: { ad_tracking_version: '1', tiktok_event_id: 'checkout', reddit_utm_source: 'reddit' } }
const payment = { paymentStatus: 'SUCCEEDED_PAYMENT', paymentId: 'one', firstPayment: true }

test('new successful checkout queues four providers; duplicate callback retains identical event ids', async () => {
  const db = fakeDatabase([{ PayloadJson: JSON.stringify(payment) }])
  await queueAdConversions(db, subscription, payment)
  const first = JSON.stringify([...db.jobs.values()])
  await queueAdConversions(db, subscription, payment)
  expect(db.jobs.size).toBe(4)
  // Ignore protocol timestamp variation; stable IDs are the deduplication contract.
  expect([...db.jobs.values()].map(v => v[2])).toEqual(['checkout', 'quizard-payment-one', 'quizard-payment-one', 'quizard-payment-one'])
  expect(first).toContain('checkout')
  expect(db.calls[0]).toContain('for update')
  expect(db.calls.some(query => query.includes('on conflict (subscription_id, provider) do nothing'))).toBe(true)
})
test('renewals, failed callbacks and imported subscriptions do not create acquisition jobs', async () => {
  const db = fakeDatabase([{ PayloadJson: JSON.stringify(payment) }])
  await queueAdConversions(db, subscription, { ...payment, paymentId: 'two' })
  await queueAdConversions(db, subscription, { ...payment, paymentStatus: 'FAILED' })
  await queueAdConversions(db, { ...subscription, request_data: {} }, payment)
  expect(db.jobs.size).toBe(0)
})

test('first recorded successful charge queues Purchase despite a false gateway firstPayment flag', async () => {
  for (const firstPayment of [false, 'false']) {
    const charge = { ...payment, firstPayment }
    const db = fakeDatabase([{ PayloadJson: JSON.stringify(charge) }])
    await queueAdConversions(db, subscription, charge)
    expect(db.jobs.size).toBe(4)
    const meta = db.jobs.get('1:meta')
    expect(meta[2]).toBe('quizard-payment-one')
    expect(meta[3].data[0].custom_data.value).toBe(30)
    await queueAdConversions(db, subscription, { ...charge, paymentId: 'renewal', firstPayment: true })
    expect(db.jobs.size).toBe(4)
    expect(db.jobs.get('1:meta')[2]).toBe('quizard-payment-one')
  }
})

test('missing persisted payment evidence and missing payment identity cannot create Purchase', async () => {
  const db = fakeDatabase()
  await queueAdConversions(db, subscription, payment)
  expect(db.jobs.size).toBe(0)
  const unidentified = fakeDatabase([{ PayloadJson: JSON.stringify({ paymentStatus: 'SUCCEEDED_PAYMENT' }) }])
  await queueAdConversions(unidentified, subscription, { paymentStatus: 'SUCCEEDED_PAYMENT' })
  expect(unidentified.jobs.size).toBe(0)
})
