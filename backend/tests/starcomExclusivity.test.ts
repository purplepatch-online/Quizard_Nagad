import { afterEach, expect, test } from 'bun:test'
import { campaignConversion } from '../src/lib/campaigns'
import { starcomCampaignIds } from '../src/lib/starcom'

const previous = process.env.STARCOM_QCIDS
afterEach(() => { if (previous === undefined) delete process.env.STARCOM_QCIDS; else process.env.STARCOM_QCIDS = previous })

test('Starcom records the internal conversion but cannot enqueue generic GET even with an enabled vendor', async () => {
  process.env.STARCOM_QCIDS = '9001'
  for (const qcid of [9001, 9002]) {
    const queries: string[] = []
    const db: any = async (parts: any, ...values: any[]) => {
      const query = parts.join('?'); queries.push(query)
      if (query.includes('insert into campaign_conversions')) return [{ id: 1 }]
      if (query.includes('select * from campaign_adnetwork')) return [{
        passback_url: 'https://example.com/convert?click={click_id}', enabled: true, callback_enabled: true,
      }]
      return []
    }
    await campaignConversion({ id: 5, amount: 30, campaign_attribution: {
      campaign_id: qcid, visit_id: 'visit', vendor_id: 7, click_id: 'click',
    } }, { paymentStatus: 'SUCCEEDED_PAYMENT', trxId: 'transaction' }, true, db)
    expect(queries.some(q => q.includes('update campaign_campaign'))).toBe(true)
    expect(queries.some(q => q.includes('select * from campaign_adnetwork'))).toBe(qcid !== 9001)
    expect(queries.some(q => q.includes('insert into campaign_callback_jobs'))).toBe(qcid !== 9001)
  }
})

test('only explicitly configured valid QCIDs select the Starcom-only delivery mechanism', () => {
  expect(starcomCampaignIds({ STARCOM_QCIDS: '9001, 9001,0,invalid,-1,9002' })).toEqual([9001, 9002])
  expect(starcomCampaignIds({})).toEqual([])
})
