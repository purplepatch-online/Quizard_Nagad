import { createHash } from 'node:crypto'

export type AdProvider = 'tiktok' | 'snap' | 'reddit' | 'meta'
export type AdJob = { provider: AdProvider; eventId: string; payload: any }
const hash = (value: unknown) => createHash('sha256').update(String(value).trim().toLowerCase()).digest('hex')
const snapCurrencies = new Set('USD AED AUD BGN BRL CAD CHF CLP CNY COP CZK DKK EGP EUR GBP GIP HKD HRK HUF IDR ILS INR JPY KRW KWD KZT LBP MXN MYR NGN NOK NZD PEN PHP PKR PLN QAR RON RUB SAR SEK SGD THB TRY TWD TZS UAH VND ZAR ALL BHD DZD GHS IQD ISK JOD KES MAD OMR XOF'.split(' '))
export function normalizedAdPhone(value: unknown) {
  let digits = String(value ?? '').replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.startsWith('880')) digits = digits.slice(3)
  if (digits.startsWith('0')) digits = digits.slice(1)
  return /^1\d{9}$/.test(digits) ? `880${digits}` : ''
}

export function adEventTimestamp(value: unknown, fallback = Date.now()) {
  if (!value) return Math.floor(fallback / 1000)
  const raw = value instanceof Date ? value.toISOString() : String(value)
  // PostgreSQL timestamps without a timezone hold Bangladesh local time.
  const date = new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw) ? raw : `${raw.replace(' ', 'T')}+06:00`)
  return Number.isNaN(date.getTime()) ? Math.floor(fallback / 1000) : Math.floor(date.getTime() / 1000)
}

export function safeAdUrl(value: unknown, snap = false) {
  try {
    const url = new URL(String(value))
    if (url.protocol !== 'https:' || !(url.hostname === 'quizard.live' || url.hostname.endsWith('.quizard.live'))) return 'https://quizard.live/'
    const params = new URLSearchParams()
    for (const key of snap ? ['ScCid'] : ['rdt_cid', 'qcid', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) {
      if (url.searchParams.get(key)) params.set(key, url.searchParams.get(key)!)
    }
    url.search = params.toString(); url.hash = ''; url.username = ''; url.password = ''
    return url.toString()
  } catch { return 'https://quizard.live/' }
}

export function checkoutAdMetadata(body: any, ip: string, userAgent: string, referer?: string) {
  const metadata: Record<string, string> = {}
  for (const key of ['fbp', 'fbc', 'tiktok_event_id', 'tiktok_ttclid', 'tiktok_ttp', 'tiktok_page_url', 'tiktok_content_id', 'tiktok_content_name', 'reddit_rdt_cid', 'reddit_qcid', 'reddit_utm_source', 'reddit_utm_medium', 'reddit_utm_campaign', 'reddit_utm_content', 'reddit_utm_term', 'reddit_landing_url', 'snap_landing_url']) {
    if (typeof body[key] === 'string') metadata[key] = body[key].slice(0, 2000)
  }
  metadata.tiktok_ip = ip.slice(0, 100)
  metadata.tiktok_user_agent = userAgent.slice(0, 1000)
  metadata.snap_landing_url = safeAdUrl(metadata.snap_landing_url || referer, true)
  metadata.reddit_landing_url = safeAdUrl(metadata.reddit_landing_url)
  metadata.ad_tracking_version = '1'
  return metadata
}

export function buildAdJobs(subscription: any, payment: any, env: Record<string, string | undefined> = process.env): AdJob[] {
  if (String(payment.paymentStatus).toUpperCase() !== 'SUCCEEDED_PAYMENT') return []
  const paymentId = payment.paymentId || payment.trxId || payment.transactionId
  if (!paymentId) return []
  const metadata = subscription.request_data || {}
  const amount = Number(payment.amount ?? subscription.amount)
  if (!Number.isFinite(amount) || amount <= 0) return []
  const currency = String(subscription.currency || 'BDT').toUpperCase()
  const service = String(subscription.serviceType || 'Quizard subscription')
  const phone = normalizedAdPhone(payment.payer || subscription.payer || subscription.username)
  const eventTime = adEventTimestamp(payment.trxDate || payment.timeStamp || payment.received_at)
  if (eventTime < Math.floor(Date.now() / 1000) - 6 * 86400) return []
  const firstPayment = payment.firstPayment !== false && payment.firstPayment !== 'false'
  const eventId = `quizard-payment-${paymentId}`
  const jobs: AdJob[] = []
  const tiktokId = String(metadata.tiktok_event_id || paymentId || subscription.subscriptionRequestId)
  const tiktokUser: any = { external_id: hash(subscription.user_id), ip: metadata.tiktok_ip || '', user_agent: metadata.tiktok_user_agent || '' }
  if (phone) tiktokUser.phone = hash(`+${phone}`)
  if (metadata.tiktok_ttclid) tiktokUser.ttclid = metadata.tiktok_ttclid
  if (metadata.tiktok_ttp) tiktokUser.ttp = metadata.tiktok_ttp
  jobs.push({ provider: 'tiktok', eventId: tiktokId, payload: {
    event_source: 'web', event_source_id: env.TIKTOK_PIXEL_ID,
    data: ['Purchase', 'Subscribe'].map(event => ({ event, event_time: eventTime, event_id: tiktokId,
      user: tiktokUser, page: { url: safeAdUrl(metadata.tiktok_page_url) },
      properties: { contents: [{ content_id: String(metadata.tiktok_content_id || service), content_type: 'product', content_name: metadata.tiktok_content_name || service, price: amount, num_items: 1 }], content_type: 'product', currency, value: amount, status: 'completed' },
    })),
  } })
  if (!firstPayment) return jobs
  const metaUser: any = {}
  if (subscription.user_id != null) metaUser.external_id = [hash(subscription.user_id)]
  if (phone) metaUser.ph = [hash(phone)]
  if (metadata.tiktok_ip) metaUser.client_ip_address = metadata.tiktok_ip
  if (metadata.tiktok_user_agent) metaUser.client_user_agent = metadata.tiktok_user_agent
  if (/^fb\.\d+\.\d+\..+/.test(metadata.fbp || '')) metaUser.fbp = metadata.fbp
  if (/^fb\.\d+\.\d+\..+/.test(metadata.fbc || '')) metaUser.fbc = metadata.fbc
  jobs.push({ provider: 'meta', eventId, payload: { data: [{
    event_name: 'Purchase', event_time: eventTime, event_id: eventId,
    action_source: 'website', event_source_url: safeAdUrl(metadata.tiktok_page_url),
    user_data: metaUser,
    custom_data: { value: amount, currency, content_ids: [service], content_type: 'product',
      content_name: service, contents: [{ id: service, quantity: 1, item_price: amount }], order_id: String(paymentId) },
  }] } })
  if (phone && eventTime >= Math.floor(Date.now() / 1000) - 6 * 86400) {
    const rate = Number(env.SNAP_CAPI_BDT_PER_USD || '122.85')
    // Preserve the approved Django BDT-to-USD conversion; never invent a rate.
    const snapCurrency = currency === 'BDT' ? 'USD' : currency
    const value = currency === 'BDT' ? amount / rate : amount
    if (Number.isFinite(value) && value > 0 && snapCurrencies.has(snapCurrency)) {
      const url = safeAdUrl(metadata.snap_landing_url, true)
      const clickId = new URL(url).searchParams.get('ScCid')
      jobs.push({ provider: 'snap', eventId, payload: { data: [{
        event_name: 'PURCHASE', event_time: eventTime, event_id: eventId, action_source: 'WEB', event_source_url: url,
        user_data: { ph: hash(phone), ...(clickId ? { sc_click_id: clickId } : {}) },
        custom_data: { currency: snapCurrency, value: value.toFixed(2), order_id: String(paymentId), content_ids: [`${subscription.company_id || 'quizard'}-${service}`], content_name: `Quizard ${service} subscription`, content_category: 'game subscription', num_items: '1' },
      }] } })
    }
  }
  const clickId = String(metadata.reddit_rdt_cid || '').trim()
  if (clickId || String(metadata.reddit_utm_source || '').toLowerCase() === 'reddit') {
    const event: any = { event_at: eventTime * 1000, event_source_url: safeAdUrl(metadata.reddit_landing_url), action_source: 'WEBSITE', type: { tracking_type: 'PURCHASE' },
      metadata: { conversion_id: eventId, currency, value: amount, item_count: 1, products: [{ id: `${subscription.company_id || 'quizard'}-${service}`, name: `Quizard ${service} subscription`, category: 'game subscription', quantity: 1, item_price: amount }] } }
    if (clickId) event.click_id = clickId
    if (env.REDDIT_SEND_MATCH_KEYS === 'true') {
      event.user = { external_id: hash(subscription.user_id) }
      if (phone) event.user.phone_number = hash(`+${phone}`)
      if (metadata.tiktok_ip) event.user.ip_address = metadata.tiktok_ip
      if (metadata.tiktok_user_agent) event.user.user_agent = metadata.tiktok_user_agent
    }
    jobs.push({ provider: 'reddit', eventId, payload: { data: { events: [event] } } })
  }
  return jobs
}

export async function sendAdJob(job: AdJob, env: Record<string, string | undefined> = process.env, fetcher: typeof fetch = fetch): Promise<'sent' | 'validated' | 'unconfigured'> {
  let url: string
  let headers: Record<string, string> = { 'Content-Type': 'application/json' }
  const payload = structuredClone(job.payload)
  if (job.provider === 'meta') {
    if (!env.META_CAPI_ACCESS_TOKEN) return 'unconfigured'
    const version = env.META_GRAPH_API_VERSION || 'v26.0'
    if (!version || !/^v\d+\.\d+$/.test(version)) return 'unconfigured'
    url = `https://graph.facebook.com/${version}/${encodeURIComponent(env.META_PIXEL_ID || '28185392587808216')}/events`
    headers.Authorization = `Bearer ${env.META_CAPI_ACCESS_TOKEN}`
    if (env.META_CAPI_TEST_EVENT_CODE) payload.test_event_code = env.META_CAPI_TEST_EVENT_CODE
    const time = payload.data?.[0]?.event_time
    if (!Number.isFinite(time) || time < Math.floor(Date.now() / 1000) - 7 * 86400) throw new Error('Meta event is too old')
  } else if (job.provider === 'tiktok') {
    if (!env.TIKTOK_PIXEL_ID || !env.TIKTOK_EVENTS_API_ACCESS_TOKEN) return 'unconfigured'
    url = 'https://business-api.tiktok.com/open_api/v1.3/event/track/'
    payload.event_source_id = env.TIKTOK_PIXEL_ID
    headers['Access-Token'] = env.TIKTOK_EVENTS_API_ACCESS_TOKEN
  } else if (job.provider === 'snap') {
    if (!env.SNAP_PIXEL_ID || !env.SNAP_CONVERSIONS_API_ACCESS_TOKEN) return 'unconfigured'
    url = `https://tr.snapchat.com/v3/${encodeURIComponent(env.SNAP_PIXEL_ID)}/events${env.SNAP_CAPI_TEST_MODE === 'true' ? '/validate' : ''}?access_token=${encodeURIComponent(env.SNAP_CONVERSIONS_API_ACCESS_TOKEN)}`
  } else {
    if (!env.REDDIT_CONVERSION_ACCESS_TOKEN) return 'unconfigured'
    url = `https://ads-api.reddit.com/api/v3/pixels/${encodeURIComponent(env.REDDIT_PIXEL_ID || 'a2_jrcruzos0yum')}/conversion_events`
    headers.Authorization = `Bearer ${env.REDDIT_CONVERSION_ACCESS_TOKEN}`
  }
  const response = await fetcher(url, { method: 'POST', headers, body: JSON.stringify(payload), signal: AbortSignal.timeout(10000) })
  if (!response.ok) throw new Error(`Provider returned HTTP ${response.status}`)
  const result = await response.json() as any
  if (job.provider === 'meta' && (result.error || result.events_received !== payload.data.length)) throw new Error('Provider rejected conversion')
  if ((job.provider === 'tiktok' && result.code !== undefined && result.code !== 0) || result.status === 'INVALID' || (result.errors && (!Array.isArray(result.errors) || result.errors.length))) throw new Error('Provider rejected conversion')
  return (job.provider === 'snap' && env.SNAP_CAPI_TEST_MODE === 'true') || (job.provider === 'meta' && !!env.META_CAPI_TEST_EVENT_CODE) ? 'validated' : 'sent'
}
