import { describe, expect, test } from 'bun:test'
import { adEventTimestamp, buildAdJobs, checkoutAdMetadata, normalizedAdPhone, safeAdUrl, sendAdJob } from '../src/lib/adEvents'

const subscription = { id: 8, user_id: 9, company_id: 15, payer: '01712345678', serviceType: 'Daily', currency: 'BDT', amount: 30,
  request_data: { tiktok_event_id: 'checkout-123', tiktok_ttclid: 'tt-click', tiktok_ttp: 'tt-cookie', tiktok_page_url: 'https://quizard.live/tournaments/sports', reddit_rdt_cid: 'reddit-click', reddit_landing_url: 'https://quizard.live/campaign7?rdt_cid=reddit-click', snap_landing_url: 'https://quizard.live/?ScCid=snap-click' } }
const payment = { paymentStatus: 'SUCCEEDED_PAYMENT', paymentId: 'payment-1', amount: 15, firstPayment: true }

describe('ported platform event contracts', () => {
  test('Meta uses actual first-payment value, hashed phone and stable payment identity', () => {
    const event = buildAdJobs(subscription, payment).find(job => job.provider === 'meta')!.payload.data[0]
    expect(event.event_name).toBe('Purchase')
    expect(event.event_id).toBe('quizard-payment-payment-1')
    expect(event.custom_data.value).toBe(15)
    expect(event.custom_data.currency).toBe('BDT')
    expect(event.user_data.ph[0]).toHaveLength(64)
    expect(JSON.stringify(event)).not.toContain('01712345678')
    expect(buildAdJobs(subscription, { ...payment, firstPayment: false }).some(job => job.provider === 'meta')).toBe(false)
  })
  test('Meta authenticates server-side, checks acceptance and isolates test events', async () => {
    const job = buildAdJobs(subscription, payment).find(job => job.provider === 'meta')!
    const env = { META_CAPI_ACCESS_TOKEN: 'test-secret', META_GRAPH_API_VERSION: 'v23.0' }
    const fetcher = (async (url: any, options: any) => {
      expect(String(url)).toBe('https://graph.facebook.com/v23.0/28185392587808216/events')
      expect(String(url)).not.toContain('test-secret')
      expect(options.headers.Authorization).toBe('Bearer test-secret')
      return Response.json({ events_received: 1 })
    }) as typeof fetch
    expect(await sendAdJob(job, {}, fetcher)).toBe('unconfigured')
    expect(await sendAdJob(job, env, fetcher)).toBe('sent')
    expect(await sendAdJob(job, { ...env, META_CAPI_TEST_EVENT_CODE: 'TEST1' }, fetcher)).toBe('validated')
    await expect(sendAdJob(job, env, (async () => Response.json({ error: { message: 'invalid' } })) as typeof fetch)).rejects.toThrow('Provider rejected')
    await expect(sendAdJob(job, env, (async () => new Response('', { status: 500 })) as typeof fetch)).rejects.toThrow('HTTP 500')
  })
  test('requires confirmed payment and real identity; never registration status alone', () => {
    expect(buildAdJobs(subscription, { status: 'SUCCEEDED' })).toEqual([])
    expect(buildAdJobs(subscription, { ...payment, paymentStatus: 'FAILED' })).toEqual([])
    expect(buildAdJobs(subscription, { ...payment, paymentId: null })).toEqual([])
    expect(buildAdJobs(subscription, { ...payment, amount: 'invalid' })).toEqual([])
  })
  test('preserves shared TikTok event id and Purchase/Subscribe schema', () => {
    const job = buildAdJobs(subscription, payment)[0]
    expect(job.provider).toBe('tiktok')
    expect(job.payload.data.map((event: any) => event.event)).toEqual(['Purchase', 'Subscribe'])
    expect(job.payload.data[0].event_id).toBe('checkout-123')
    expect(job.payload.data[0].properties.value).toBe(15)
    expect(job.payload.data[0].user.ttclid).toBe('tt-click')
    expect(job.payload.data[0].user.phone).toHaveLength(64)
  })
  test('Snap preserves approved exchange rate, click id, stable purchase identity', () => {
    const event = buildAdJobs(subscription, payment).find(job => job.provider === 'snap')!.payload.data[0]
    expect(event.event_id).toBe('quizard-payment-payment-1')
    expect(event.custom_data.currency).toBe('USD')
    expect(event.custom_data.value).toBe('0.12')
    expect(event.user_data.sc_click_id).toBe('snap-click')
    expect(event.custom_data.order_id).toBe('payment-1')
    expect(buildAdJobs(subscription, { ...payment, timeStamp: '2000-01-01T00:00:00Z' }).some(job => job.provider === 'snap')).toBe(false)
  })
  test('Reddit remains attribution gated and identity sharing opt-in', () => {
    const job = buildAdJobs(subscription, payment).find(job => job.provider === 'reddit')!
    const event = job.payload.data.events[0]
    expect(event.type.tracking_type).toBe('PURCHASE')
    expect(event.metadata.conversion_id).toBe('quizard-payment-payment-1')
    expect(event.click_id).toBe('reddit-click')
    expect(event.user).toBeUndefined()
    expect(buildAdJobs({ ...subscription, request_data: {} }, payment).some(job => job.provider === 'reddit')).toBe(false)
    expect(buildAdJobs(subscription, { ...payment, firstPayment: false }).some(job => job.provider === 'reddit')).toBe(false)
  })
  test('normalizes phones and interprets Bangladesh database timestamps as UTC instants', () => {
    expect(normalizedAdPhone('+8801712345678')).toBe('8801712345678')
    expect(normalizedAdPhone('01712345678')).toBe('8801712345678')
    expect(normalizedAdPhone('bad')).toBe('')
    expect(adEventTimestamp('2026-10-12 12:00:00')).toBe(adEventTimestamp('2026-10-12T06:00:00Z'))
  })
  test('checkout metadata excludes arbitrary fields and sensitive URL parameters', () => {
    const metadata = checkoutAdMetadata({ token: 'secret', tiktok_event_id: 'checkout', snap_landing_url: 'https://quizard.live/?ScCid=ok&token=secret' }, '1.2.3.4', 'agent')
    expect(metadata.token).toBeUndefined()
    expect(metadata.tiktok_event_id).toBe('checkout')
    expect(metadata.snap_landing_url).toBe('https://quizard.live/?ScCid=ok')
    expect(safeAdUrl('https://attacker.test/')).toBe('https://quizard.live/')
  })
  test('delivery preserves provider credentials and reports API rejections', async () => {
    const calls: any[] = []
    const fetcher = (async (url: any, options: any) => { calls.push({ url, options }); return Response.json({ code: 0 }) }) as typeof fetch
    const job = buildAdJobs(subscription, payment)[0]
    expect(await sendAdJob(job, {}, fetcher)).toBe('unconfigured')
    expect(calls).toHaveLength(0)
    expect(await sendAdJob(job, { TIKTOK_PIXEL_ID: 'pixel', TIKTOK_EVENTS_API_ACCESS_TOKEN: 'token' }, fetcher)).toBe('sent')
    expect(calls[0].options.headers['Access-Token']).toBe('token')
    expect(JSON.parse(calls[0].options.body).event_source_id).toBe('pixel')
    await expect(sendAdJob(job, { TIKTOK_PIXEL_ID: 'pixel', TIKTOK_EVENTS_API_ACCESS_TOKEN: 'token' }, (async () => Response.json({ code: 400 })) as typeof fetch)).rejects.toThrow('Provider rejected')
  })
  test('Snap validation is not marked as a delivered production conversion', async () => {
    const job = buildAdJobs(subscription, payment).find(job => job.provider === 'snap')!
    const env = { SNAP_PIXEL_ID: 'pixel', SNAP_CONVERSIONS_API_ACCESS_TOKEN: 'token', SNAP_CAPI_TEST_MODE: 'true' }
    const fetcher = (async (url: any) => { expect(String(url)).toContain('/events/validate?'); return Response.json({ status: 'VALID' }) }) as typeof fetch
    expect(await sendAdJob(job, env, fetcher)).toBe('validated')
  })
})
