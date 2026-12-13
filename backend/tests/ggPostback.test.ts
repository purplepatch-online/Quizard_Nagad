import { expect, test } from 'bun:test'
import { campaignConversion } from '../src/lib/campaigns'
import { ggPostbackCampaignIds } from '../src/lib/ggPostback'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// In-memory stand-in for the tables the conversion path touches.
function fakeDatabase(webhooks: any[] = []) {
  const conversions: any[] = []
  const jobs: any[] = []
  const campaignCounts = new Map<number, number>()
  const vendors = [{ id: 2, enabled: true, callback_enabled: true,
    passback_url: 'https://n.gg.agency/ntf1/?token=<TOKEN>&click_id={click_id}' }]
  const db: any = async (parts: TemplateStringsArray, ...values: any[]) => {
    const query = parts.join('?')
    if (query.includes('for update')) return []
    if (query.includes('from subscription_webhook_events')) {
      return webhooks.filter(w => w.SubscriptionRequestId === values[0] && String(w.PaymentStatus).toUpperCase() === 'SUCCEEDED_PAYMENT').slice(0, 1)
    }
    if (query.includes('select id from campaign_conversions where subscription_id')) {
      return conversions.filter(c => c.subscription_id === values[0] && (!query.includes("type in") || ['payment', 'renewal'].includes(c.type))).slice(0, 1)
    }
    if (query.includes('insert into campaign_conversions')) {
      const [provider_key, subscription_id, campaign_id, visit_id] = values
      if (conversions.some(c => c.provider_key === provider_key)) return []
      // The existing (non-allowlisted) path passes the type as a parameter; the GG path inlines 'payment'.
      const type = query.includes("'payment'") ? 'payment' : values[4]
      const row = { id: conversions.length + 1, provider_key, subscription_id, campaign_id, visit_id, type }
      conversions.push(row)
      return [row]
    }
    if (query.includes('update campaign_campaign set conversion_count')) {
      campaignCounts.set(values[0], (campaignCounts.get(values[0]) || 0) + 1); return []
    }
    if (query.includes('from campaign_adnetwork')) return vendors.filter(v => v.id === Number(values[0]) && v.enabled && v.callback_enabled)
    if (query.includes('insert into campaign_callback_jobs')) { jobs.push({ conversion_id: values[0], vendor_id: values[1], url: values[2] }); return [] }
    throw new Error('Unexpected query: ' + query)
  }
  return { db, conversions, jobs, campaignCounts }
}

const on = { GG_POSTBACK_CAMPAIGN_IDS: '302' }
const off = { GG_POSTBACK_CAMPAIGN_FILE: join(tmpdir(), 'no-such-gg-allowlist-file') }
const firstPayment = { paymentStatus: 'SUCCEEDED_PAYMENT', paymentId: 9001, amount: 40, subscriptionRequestId: 'req-302' }
const renewal = { ...firstPayment, paymentId: 9002 }
const subscription = (campaignId: number, clickId: string | null = 'gg-click-123', requestId = 'req-302') => ({
  id: 77, amount: 40, subscriptionRequestId: requestId,
  campaign_attribution: { campaign_id: campaignId, visit_id: 'visit-1', vendor_id: '2', click_id: clickId },
})
const history = (requestId = 'req-302') => [{ SubscriptionRequestId: requestId, PaymentStatus: 'SUCCEEDED_PAYMENT', PayloadJson: JSON.stringify(firstPayment) }]

test('allowlist parsing: default is off, only positive integers count', () => {
  expect(ggPostbackCampaignIds({ GG_POSTBACK_CAMPAIGN_IDS: '' })).toEqual([])
  expect(ggPostbackCampaignIds({ GG_POSTBACK_CAMPAIGN_IDS: ' 302 , abc, -5, 302' })).toEqual([302])
  expect(ggPostbackCampaignIds(off)).toEqual([])
})

test('kill switch file: read on every call, emptying it turns 302 off without a restart', async () => {
  const file = join(mkdtempSync(join(tmpdir(), 'gg-')), 'gg-postback-campaigns')
  const env = { GG_POSTBACK_CAMPAIGN_FILE: file }
  writeFileSync(file, '302\n')
  expect(ggPostbackCampaignIds(env)).toEqual([302])
  const t = fakeDatabase(history())
  await campaignConversion(subscription(302), firstPayment, false, t.db, env)
  expect(t.jobs).toHaveLength(1)
  writeFileSync(file, '')
  const after = fakeDatabase(history())
  await campaignConversion(subscription(302), firstPayment, false, after.db, env)
  expect(after.conversions).toHaveLength(0)
  expect(after.jobs).toHaveLength(0)
})

test('(a) first paid subscription on 302 with click_id: exactly one conversion and one job with that click_id', async () => {
  const t = fakeDatabase(history())
  await campaignConversion(subscription(302), firstPayment, false, t.db, on)
  await campaignConversion(subscription(302), firstPayment, false, t.db, on) // duplicate webhook delivery
  expect(t.conversions).toHaveLength(1)
  expect(t.conversions[0]).toMatchObject({ campaign_id: 302, subscription_id: 77, type: 'payment' })
  expect(t.jobs).toHaveLength(1)
  expect(t.jobs[0].url).toBe('https://n.gg.agency/ntf1/?token=<TOKEN>&click_id=gg-click-123')
  expect(t.jobs[0].vendor_id).toBe(2)
  expect(t.campaignCounts.get(302)).toBe(1)
})

test('(b) a renewal creates no conversion and no job', async () => {
  const t = fakeDatabase([...history(), { SubscriptionRequestId: 'req-302', PaymentStatus: 'SUCCEEDED_PAYMENT', PayloadJson: JSON.stringify(renewal) }])
  await campaignConversion(subscription(302), firstPayment, false, t.db, on)
  await campaignConversion(subscription(302), renewal, false, t.db, on)
  await campaignConversion(subscription(302), renewal, true, t.db, on) // even if a caller marks it verified
  expect(t.conversions).toHaveLength(1)
  expect(t.jobs).toHaveLength(1)
  // A renewal seen alone (first payment recorded before the switch was on) still never counts.
  const alone = fakeDatabase(history())
  await campaignConversion(subscription(302), renewal, false, alone.db, on)
  expect(alone.conversions).toHaveLength(0)
  expect(alone.jobs).toHaveLength(0)
})

test('(c) campaigns 46 and 177 behave exactly as before: unverified webhooks create nothing', async () => {
  for (const campaignId of [46, 177]) {
    const t = fakeDatabase(history())
    await campaignConversion(subscription(campaignId), firstPayment, false, t.db, on)
    await campaignConversion(subscription(campaignId), renewal, false, t.db, on)
    expect(t.conversions).toHaveLength(0)
    expect(t.jobs).toHaveLength(0)
    expect(t.campaignCounts.size).toBe(0)
  }
})

test('(c2) the original verified path for other campaigns is unchanged by the allowlist', async () => {
  const withSwitch = fakeDatabase(history())
  const without = fakeDatabase(history())
  await campaignConversion(subscription(177), firstPayment, true, withSwitch.db, on)
  await campaignConversion(subscription(177), firstPayment, true, without.db, off)
  expect(withSwitch.conversions).toEqual(without.conversions)
  expect(withSwitch.jobs).toEqual(without.jobs)
})

test('(d) with the switch off, 302 behaves as before (unverified webhook creates nothing)', async () => {
  for (const env of [off, { GG_POSTBACK_CAMPAIGN_IDS: '' }, { GG_POSTBACK_CAMPAIGN_IDS: '46' }]) {
    const t = fakeDatabase(history())
    await campaignConversion(subscription(302), firstPayment, false, t.db, env)
    expect(t.conversions).toHaveLength(0)
    expect(t.jobs).toHaveLength(0)
  }
})

test('(e) a payment with no click_id creates no GG job and does not crash', async () => {
  for (const click of [null, '', '   ']) {
    const t = fakeDatabase(history())
    await campaignConversion(subscription(302, click), firstPayment, false, t.db, on)
    expect(t.jobs).toHaveLength(0)
    expect(t.conversions).toHaveLength(1)
  }
})

test('failed, unidentified, unattributed and unrecorded payments create nothing on 302', async () => {
  const t = fakeDatabase(history())
  await campaignConversion(subscription(302), { ...firstPayment, paymentStatus: 'FAILED_PAYMENT' }, false, t.db, on)
  await campaignConversion(subscription(302), { paymentStatus: 'SUCCEEDED_PAYMENT' }, false, t.db, on)
  await campaignConversion({ ...subscription(302), campaign_attribution: null }, firstPayment, false, t.db, on)
  await campaignConversion(subscription(302), { subscriptionStatus: 'CANCELLED' }, false, t.db, on)
  const empty = fakeDatabase([])
  await campaignConversion(subscription(302), firstPayment, false, empty.db, on)
  expect(t.conversions).toHaveLength(0)
  expect(t.jobs).toHaveLength(0)
  expect(empty.conversions).toHaveLength(0)
})
