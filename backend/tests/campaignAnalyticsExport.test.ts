import { beforeAll, expect, test } from 'bun:test'
import { Hono } from 'hono'
import ExcelJS from 'exceljs'
import sql from '../src/db'
import analyticsRoute from '../src/routes/analyticsReportRoute'
import { initDatabaseSchema } from '../scripts/initTestDb'
import { campaignReport } from '../src/analytics/services/activity'
import { parseReportFilters } from '../src/analytics/filters'
import { createCampaignWorkbook } from '../src/analytics/campaignExport'

const app = new Hono().route('/api', analyticsRoute)

beforeAll(async () => {
  await initDatabaseSchema()
})

test('campaign funnel report supports subsequence search and calculates conversion metrics', async () => {
  const rollback = new Error('rollback campaign export fixture')
  try {
  await sql.begin(async tx => {
    const [vendor] = await tx`insert into campaign_adnetwork(name) values('Samsung AdNetwork') returning id`
    const [campaign] = await tx`
      insert into campaign_campaign(name, service, company_id, vendor_id, lookback_days, status)
      values('Wordly Summer Championship 2026', 15, 15, ${vendor.id}, 14, 'active')
      returning id
    `
    const dateStr = '2026-10-18'

    // Insert visits
    await tx`
      insert into campaign_visits(id, session_id, campaign_id, is_registration, created_at)
      values
        (gen_random_uuid(), gen_random_uuid(), ${campaign.id}, false, ${dateStr}::timestamp),
        (gen_random_uuid(), gen_random_uuid(), ${campaign.id}, true, ${dateStr}::timestamp)
    `

    // Insert checkout
    const [checkout]=await tx`
      insert into subscription_subscriptions(campaign_id, status, "isPassback", created_at, company_id)
      values (${campaign.id}, 'SUCCEEDED', true, ${dateStr}::timestamp, 15) returning id
    `

    // Insert payment
    const paymentKey = `camp-test-${Date.now()}-${Math.random()}`
    await tx`
      insert into analytics_payment_facts(provider, provider_key, portal_id, subscription_id, campaign_id, kind, status, amount_minor, currency, paid_at, verified, quality, source, source_record)
      values ('bkash', ${paymentKey}, 15, ${checkout.id}, ${campaign.id}, 'renewal', 'succeeded', 2000, 'BDT', ${dateStr}::timestamp, true, 'complete', 'test', ${paymentKey})
    `

    const filters = parseReportFilters({
      from: dateStr,
      to: dateStr,
      campaign_id: String(campaign.id),
    })

    const report = await campaignReport('funnel', filters, tx)
    expect(report.total).toBe(1)
    expect(report.items[0]).toMatchObject({
      campaign_id: String(campaign.id),
      campaign_name: 'Wordly Summer Championship 2026',
      vendor_name: 'Samsung AdNetwork',
      landing_page_visitors: 2,
      registrations: 1,
      subscriptions: 1,
      paid_subscriptions: 1,
      revenue_bdt: 20,
      lookback_days: 14,
    })

    // Test subsequence matching: 'wrdly' matches 'Wordly Summer Championship 2026'
    const subseqFilters = parseReportFilters({
      from: dateStr,
      to: dateStr,
      campaign_id: String(campaign.id),
      q: 'wrdly',
    })
    const subseqReport = await campaignReport('funnel', subseqFilters, tx)
    expect(subseqReport.items.some(it => String(it.campaign_id) === String(campaign.id))).toBe(true)

    // Subsequence matching vendor: 'smsng' matches 'Samsung AdNetwork'
    const vendorSubseqFilters = parseReportFilters({
      from: dateStr,
      to: dateStr,
      campaign_id: String(campaign.id),
      q: 'smsng',
    })
    const vendorReport = await campaignReport('funnel', vendorSubseqFilters, tx)
    expect(vendorReport.items.some(it => String(it.campaign_id) === String(campaign.id))).toBe(true)

    // Unmatched subsequence should not match
    const nonMatchFilters = parseReportFilters({
      from: dateStr,
      to: dateStr,
      campaign_id: String(campaign.id),
      q: 'xyz987',
    })
    const nonMatchReport = await campaignReport('funnel', nonMatchFilters, tx)
    expect(nonMatchReport.items.some(it => String(it.campaign_id) === String(campaign.id))).toBe(false)

    // Test Excel workbook creation
    const file = await createCampaignWorkbook(report.items, filters)
    expect(file).toBeInstanceOf(Uint8Array)
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(Buffer.from(file))
    const sheet = workbook.worksheets[0]
    expect(sheet.name).toBe('Campaign Performance')
    expect(sheet.getCell(1, 1).value).toBe('CampaignReportExport')
    const headers = sheet.getRow(4).values as string[]
    expect(headers).toContain('Date')
    expect(headers).toContain('Campaign ID')
    expect(headers).toContain('Campaign Name')
    expect(headers).toContain('Vendor Name')
    expect(headers).toContain('Landing page visitor')
    expect(headers).toContain('Click on Registration')
    expect(headers).toContain('Registration')
    expect(headers).toContain('Subscription')
    expect(headers).toContain('Paid Subscriptions')
    expect(headers).toContain('Previous Paid Subscriptions')
    expect(headers).toContain('Total Paid Subscriptions')
    expect(headers).toContain('Churn')
    expect(headers).toContain('Success Rate')
    expect(headers).toContain('Postback')
    expect(headers).toContain('Lookback')
    expect(headers).toContain('Revenue (BDT)')

    // Row data check
    const row5 = sheet.getRow(5)
    expect(row5.getCell(headers.indexOf('Campaign Name')).value).toBe('Wordly Summer Championship 2026')
    expect(row5.getCell(headers.indexOf('Vendor Name')).value).toBe('Samsung AdNetwork')
    throw rollback
  })
  } catch (error) { if (error !== rollback) throw error }
})

test('campaign export endpoint requires authentication and rejects unauthenticated requests', async () => {
  const res = await app.request('/api/admin/analytics/campaigns/export?from=2026-10-18&to=2026-10-18')
  expect(res.status).toBe(401)
})

test('campaign funnel enforces first-time subscription monotonicity: subscriptions <= registrations', async () => {
  await sql.begin(async tx => {
    const [vendor] = await tx`insert into campaign_adnetwork(name) values('Monotonicity AdNetwork') returning id`
    const [campaign] = await tx`
      insert into campaign_campaign(name, service, company_id, vendor_id, lookback_days, status)
      values('Monotonic Funnel Test Campaign', 15, 15, ${vendor.id}, 14, 'active')
      returning id
    `
    const testDate = '2026-10-25'
    const priorDate = '2026-10-10'

    // Create 3 users with unique usernames
    const suffix = Date.now().toString().slice(-7)
    const [user1] = await tx`insert into auth_user (username, first_name) values (${'0171' + suffix}, 'First Timer') returning id`
    const [user2] = await tx`insert into auth_user (username, first_name) values (${'0172' + suffix}, 'Duplicate Clicker') returning id`
    const [userOld] = await tx`insert into auth_user (username, first_name) values (${'0173' + suffix}, 'Prior Subscriber') returning id`

    // userOld had a subscription on prior date
    await tx`
      insert into subscription_subscriptions (user_id, campaign_id, status, "isPassback", created_at, company_id)
      values (${userOld.id}, ${campaign.id}, 'SUCCEEDED', false, ${priorDate}::timestamp, 15)
    `

    // Visits on testDate:
    // user1 registers
    await tx`
      insert into campaign_visits (id, session_id, campaign_id, user_id, is_registration, created_at)
      values (gen_random_uuid(), gen_random_uuid(), ${campaign.id}, ${user1.id}, true, ${testDate}::timestamp)
    `
    // user2 registers
    await tx`
      insert into campaign_visits (id, session_id, campaign_id, user_id, is_registration, created_at)
      values (gen_random_uuid(), gen_random_uuid(), ${campaign.id}, ${user2.id}, true, ${testDate}::timestamp)
    `
    // userOld logs in via campaign but is not a new registration
    await tx`
      insert into campaign_visits (id, session_id, campaign_id, user_id, is_registration, created_at)
      values (gen_random_uuid(), gen_random_uuid(), ${campaign.id}, ${userOld.id}, false, ${testDate}::timestamp)
    `

    // Subscriptions on testDate:
    // user1 subscribes once
    await tx`
      insert into subscription_subscriptions (user_id, campaign_id, status, "isPassback", created_at, company_id)
      values (${user1.id}, ${campaign.id}, 'SUCCEEDED', false, ${testDate}::timestamp, 15)
    `
    // user2 clicks checkout twice (duplicate attempts)
    await tx`
      insert into subscription_subscriptions (user_id, campaign_id, status, "isPassback", created_at, company_id)
      values
        (${user2.id}, ${campaign.id}, 'FAILED', false, ${testDate}::timestamp, 15),
        (${user2.id}, ${campaign.id}, 'SUCCEEDED', true, ${testDate}::timestamp + interval '2 minutes', 15)
    `
    // userOld attempts subscription again on testDate (returning subscriber)
    await tx`
      insert into subscription_subscriptions (user_id, campaign_id, status, "isPassback", created_at, company_id)
      values (${userOld.id}, ${campaign.id}, 'SUCCEEDED', true, ${testDate}::timestamp, 15)
    `

    const filters = parseReportFilters({
      from: testDate,
      to: testDate,
      campaign_id: String(campaign.id),
    })

    const report = await campaignReport('funnel', filters, tx)
    expect(report.total).toBe(1)
    const row = report.items[0]

    // Funnel monotonicity check
    expect(row.landing_page_visitors).toBe(3)
    expect(row.click_on_reg).toBe(3)
    expect(row.registrations).toBe(2) // user1 and user2 only
    expect(row.subscriptions).toBe(2) // user1 and user2 once, userOld excluded (returning), user2 deduplicated
    expect(row.paid_subscriptions).toBeLessThanOrEqual(row.subscriptions)
    expect(row.subscriptions).toBeLessThanOrEqual(row.registrations)
    expect(row.registrations).toBeLessThanOrEqual(row.click_on_reg)
    expect(row.click_on_reg).toBeLessThanOrEqual(row.landing_page_visitors)
  })
})

test('campaign funnel report captures live payments from subscription_webhook_events after October 11', async () => {
  await sql.begin(async tx => {
    const [vendor] = await tx`insert into campaign_adnetwork(name) values('Live bKash Network') returning id`
    const [campaign] = await tx`
      insert into campaign_campaign(name, service, company_id, vendor_id, lookback_days, status)
      values('Post-Oct-11 Live Payment Campaign', 15, 15, ${vendor.id}, 14, 'active')
      returning id
    `
    const dateStr = '2026-10-19'
    const reqId = `PurplePatch-live-test-${Date.now()}`

    // Insert visit & registration
    const uniqueName = `TestLive-${Date.now()}-${Math.floor(Math.random() * 10000)}`
    const [user] = await tx`insert into auth_user(username, first_name, is_active, is_staff, is_superuser, date_joined) values(${'8801700' + Math.floor(Math.random() * 900000 + 100000)}, ${uniqueName}, true, false, false, ${dateStr}::timestamp) returning id`
    await tx`
      insert into campaign_visits(id, session_id, campaign_id, user_id, is_registration, created_at)
      values (gen_random_uuid(), gen_random_uuid(), ${campaign.id}, ${user.id}, true, ${dateStr}::timestamp)
    `

    // Insert subscription
    const [sub] = await tx`
      insert into subscription_subscriptions(user_id, campaign_id, status, "isPassback", "subscriptionRequestId", created_at, company_id)
      values (${user.id}, ${campaign.id}, 'SUCCEEDED', true, ${reqId}, ${dateStr}::timestamp, 15)
      returning id
    `

    // Insert live webhook event (mimicking post-Oct-11 bKash webhook)
    await tx`
      insert into subscription_webhook_events("EventKey", "SubscriptionRequestId", "PaymentStatus", "DueDate", "ReceivedAt", "PayloadJson")
      values (${reqId}, ${reqId}, 'SUCCEEDED_PAYMENT', ${dateStr}::date, ${dateStr}::timestamp + interval '2 minutes', ${JSON.stringify({ paymentId:reqId+'-payment',trxId:reqId+'-trx',firstPayment:true,timeStamp:dateStr+'T00:02:00+06:00',amount:30.0,paidAmount:30.0,paymentStatus:'SUCCEEDED_PAYMENT' })})
    `

    const filters = parseReportFilters({
      from: dateStr,
      to: dateStr,
      campaign_id: String(campaign.id),
    })

    const report = await campaignReport('funnel', filters, tx)
    expect(report.total).toBe(1)
    const row = report.items[0]
    expect(row.paid_subscriptions).toBe(1)
    expect(row.revenue_bdt).toBe(30)
    expect(row.subscriptions).toBe(1)
    expect(row.success_rate).toBe(100)
    expect(row.paid_subscriptions).toBeLessThanOrEqual(row.subscriptions)
    expect(row.subscriptions).toBeLessThanOrEqual(row.registrations)
    expect(row.registrations).toBeLessThanOrEqual(row.click_on_reg)
    expect(row.click_on_reg).toBeLessThanOrEqual(row.landing_page_visitors)

    // Verify series chart data has secondary = 1
    const daySeries = report.series.find(s => s.date === dateStr)
    expect(daySeries).toBeDefined()
    expect(daySeries?.secondary).toBe(1)
  })
})

test('previous paid subscriptions correctly tracks renewals from prior cohorts and computes total paid', async () => {
  await sql.begin(async tx => {
      const [vendor] = await tx`insert into campaign_adnetwork(name) values('Renewal AdNetwork') returning id`
      const [campaign] = await tx`
        insert into campaign_campaign(name, service, company_id, vendor_id, lookback_days, status)
        values('Renewal Test Campaign', 15, 15, ${vendor.id}, 14, 'active')
        returning id
      `
      const priorDate = '2026-10-10'
      const reportDate = '2026-10-18'

      // Prior subscriber from 2026-10-10
      const priorReqId = `renewal-req-${Date.now()}`
      const uniqueName = `user_renew_${Date.now()}_${Math.floor(Math.random() * 10000)}`
      const [user] = await tx`insert into auth_user(username, first_name, is_active, is_staff, is_superuser, date_joined) values(${'8801700' + Math.floor(Math.random() * 900000 + 100000)}, ${uniqueName}, true, false, false, ${priorDate}::timestamp) returning id`

      await tx`
        insert into subscription_subscriptions(user_id, campaign_id, status, "isPassback", "subscriptionRequestId", created_at, company_id)
        values (${user.id}, ${campaign.id}, 'SUCCEEDED', true, ${priorReqId}, ${priorDate}::timestamp, 15)
      `

      // Renewal webhook received on 2026-10-18
      const renewalEventKey = `event-renewal-${Date.now()}`
      await tx`
        insert into subscription_webhook_events("EventKey", "SubscriptionRequestId", "PaymentStatus", "DueDate", "ReceivedAt", "PayloadJson")
        values (${renewalEventKey}, ${priorReqId}, 'SUCCEEDED_PAYMENT', ${reportDate}::date, ${reportDate}::timestamp + interval '1 hour', ${JSON.stringify({ paymentId:priorReqId+'-payment',trxId:priorReqId+'-trx',firstPayment:false,timeStamp:reportDate+'T01:00:00+06:00',amount:30.0,paidAmount:30.0,paymentStatus:'SUCCEEDED_PAYMENT' })})
      `

      const filters = parseReportFilters({
        from: reportDate,
        to: reportDate,
        campaign_id: String(campaign.id),
      })

      const report = await campaignReport('funnel', filters, tx)
      expect(report.total).toBe(1)
      const row = report.items[0]
      expect(row.campaign_id).toBe(String(campaign.id))
      expect(row.paid_subscriptions).toBe(0) // No new subscriptions today
      expect(row.previous_paid_subscriptions).toBe(1) // 1 renewal from Oct 10
      expect(row.total_paid_subscriptions).toBe(1) // Total = 0 + 1
      expect(Number(row.revenue_bdt)).toBe(0)
      expect(Number(row.total_revenue_bdt)).toBe(30)

      // Verify Excel export contains the renewal data
      const file = await createCampaignWorkbook(report.items, filters)
      const workbook = new ExcelJS.Workbook()
      await workbook.xlsx.load(Buffer.from(file))
      const sheet = workbook.worksheets[0]
      const headers = sheet.getRow(4).values as string[]
      const prevIdx = headers.indexOf('Previous Paid Subscriptions')
      const totalIdx = headers.indexOf('Total Paid Subscriptions')
      expect(prevIdx).toBeGreaterThan(0)
      expect(totalIdx).toBeGreaterThan(0)
      expect(sheet.getRow(5).getCell(prevIdx).value).toBe(1)
      expect(sheet.getRow(5).getCell(totalIdx).value).toBe(1)
      expect(sheet.getRow(5).getCell(headers.indexOf('Revenue (BDT)')).value).toBe(30)
      expect(sheet.getRow(5).getCell(headers.indexOf('New Cohort Revenue (BDT)')).value).toBe(0)
      expect(sheet.getRow(5).getCell(headers.indexOf('Previous Cohort Revenue (BDT)')).value).toBe(30)
    })
  })
