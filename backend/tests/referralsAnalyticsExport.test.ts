import { beforeAll, expect, test } from 'bun:test'
import { Hono } from 'hono'
import ExcelJS from 'exceljs'
import sql from '../src/db'
import analyticsRoute from '../src/routes/analyticsReportRoute'
import { initDatabaseSchema } from '../scripts/initTestDb'
import { referralsReport } from '../src/analytics/services/rewards'
import { parseReportFilters } from '../src/analytics/filters'
import { createReferralWorkbook } from '../src/analytics/referralExport'

const app = new Hono().route('/api', analyticsRoute)

beforeAll(async () => {
  await initDatabaseSchema()
})

test('referralsReport enriches player profiles, supports search and calculates correct metrics', async () => {
  const prefix = `ref-test-${Date.now()}`
  const [refUser] = await sql`
    insert into auth_user(username, first_name, is_staff, is_active)
    values(${prefix + '-ref'}, ${'RefUser_' + prefix}, false, true)
    returning id
  `
  const [buyerUser] = await sql`
    insert into auth_user(username, first_name, is_staff, is_active)
    values(${prefix + '-buyer'}, ${'BuyerUser_' + prefix}, false, true)
    returning id
  `

  await sql`
    insert into quizapp_participantdetail(user_id, company_id, name, name_is_custom, code)
    values
      (${refUser.id}, 15, 'Referrer Champion', true, ${'code-' + prefix}),
      (${buyerUser.id}, 15, 'Referred Player', true, ${'buyer-code-' + prefix})
  `

  const [rule] = await sql`
    insert into cms_rules(events, company_id, is_event, subscription_price)
    values('Referral Tournament', 15, true, 2.00)
    returning id
  `

  const [referDetail] = await sql`
    insert into quizapp_referdetails(referral_user_id, referee_id, referred_code, portal_id, amount, status, created_at)
    values(${buyerUser.id}, ${refUser.id}, ${'code-' + prefix}, 15, 0.00, 'PENDING', (now() at time zone 'Asia/Dhaka'))
    returning id
  `

  const [eventReward] = await sql`
    insert into quizapp_referral_event_rewards(
      event_id, buyer_user_id, referrer_user_id, event_base_price, discounted_price_paid,
      referrer_commission_amount, referrer_is_subscribed, commission_status, portal_id, created_at
    )
    values(
      ${rule.id}, ${buyerUser.id}, ${refUser.id}, 2.00, 1.00,
      1.00, true, 'CONFIRMED', 15, (now() at time zone 'Asia/Dhaka')
    )
    returning id
  `

  const [sub] = await sql`
    insert into subscription_subscriptions(user_id, payer, "paymentStatus", status, "serviceType", company_id)
    values(${refUser.id}, '1799887766', 'SUCCEEDED_PAYMENT', 'SUCCEEDED', 'Daily', 15)
    returning id
  `

  try {
    const [d] = await sql`select (now() at time zone 'Asia/Dhaka')::date::text as day`
    const filters = parseReportFilters(
      { from: d.day, to: d.day, page_size: '10' },
      new Date(`${d.day}T12:00:00+06:00`)
    )

    // 1. Overview topic test
    const overview = await referralsReport('overview', filters)
    expect(overview.total).toBeGreaterThanOrEqual(1)
    const matchedOverview = overview.items.find((item: any) => item.id === String(referDetail.id))
    expect(matchedOverview).toBeDefined()
    expect(matchedOverview.referrer_name).toBe('Referrer Champion')
    expect(matchedOverview.referrer_payer).toBe('01799887766')
    expect(matchedOverview.buyer_name).toBe('Referred Player')
    expect(matchedOverview.referral_code).toBe('code-' + prefix)
    expect(matchedOverview.bonus_xp).toBe(50)
    expect(matchedOverview.events_purchased).toBe(1)
    expect(Number(matchedOverview.commission_amount)).toBe(1.00)
    expect(matchedOverview.status).toBe('PENDING')

    // Search filter test (by name and by payer)
    const searched = await referralsReport('overview', { ...filters, q: 'Referrer Champion' })
    expect(searched.items.some((item: any) => item.id === String(referDetail.id))).toBe(true)

    const searchedByPayer = await referralsReport('overview', { ...filters, q: '1799887766' })
    expect(searchedByPayer.items.some((item: any) => item.id === String(referDetail.id))).toBe(true)

    const searchNone = await referralsReport('overview', { ...filters, q: 'Nonexistent Player XYZ' })
    expect(searchNone.items.some((item: any) => item.id === String(referDetail.id))).toBe(false)

    // 2. Commissions topic test
    const commissions = await referralsReport('commissions', filters)
    expect(commissions.total).toBeGreaterThanOrEqual(1)
    const matchedCommission = commissions.items.find(
      (item: any) => item.id === `event-${eventReward.id}`
    )
    expect(matchedCommission).toBeDefined()
    expect(matchedCommission.event_name).toBe('Referral Tournament')
    expect(matchedCommission.referrer_name).toBe('Referrer Champion')
    expect(matchedCommission.referrer_payer).toBe('01799887766')
    expect(matchedCommission.buyer_name).toBe('Referred Player')
    expect(matchedCommission.base_price).toBe('2.00')
    expect(matchedCommission.price_paid).toBe('1.00')
    expect(matchedCommission.commission_amount).toBe('1.00')
    expect(matchedCommission.referrer_is_subscribed).toBe(true)
    expect(matchedCommission.status).toBe('CONFIRMED')
  } finally {
    await sql`delete from subscription_subscriptions where id = ${sub.id}`
    await sql`delete from quizapp_referral_event_rewards where id = ${eventReward.id}`
    await sql`delete from quizapp_referdetails where id = ${referDetail.id}`
    await sql`delete from cms_rules where id = ${rule.id}`
    await sql`delete from quizapp_participantdetail where user_id in (${refUser.id}, ${buyerUser.id})`
    await sql`delete from auth_user where id in (${refUser.id}, ${buyerUser.id})`
  }
})

test('createReferralWorkbook generates valid Excel spreadsheets for overview and commissions', async () => {
  const [d] = await sql`select (now() at time zone 'Asia/Dhaka')::date::text as day`
  const filters = parseReportFilters({ from: d.day, to: d.day })

  // 1. Overview Workbook
  const overviewRows = [
    {
      id: '100',
      date: '2026-10-15T14:30:00',
      referrer_name: 'Top Referrer',
      referrer_msisdn: '01712345678',
      referrer_payer: '01799887766',
      referrer_id: '500',
      buyer_name: 'New Player',
      buyer_msisdn: '01812345678',
      buyer_id: '501',
      referral_code: 'REF12345',
      bonus_xp: 50,
      events_purchased: 2,
      commission_amount: 15.0,
      status: 'CONFIRMED',
    },
  ]

  const overviewBytes = await createReferralWorkbook('overview', overviewRows, filters)
  const overviewWb = new ExcelJS.Workbook()
  await overviewWb.xlsx.load(Buffer.from(overviewBytes))
  const overviewSheet = overviewWb.worksheets[0]
  expect(overviewSheet.name).toBe('Referral Relationships')
  expect(overviewSheet.views[0].ySplit).toBe(4)
  const overviewHeaders = overviewSheet.getRow(4).values as string[]
  expect(overviewHeaders).toContain('Relationship ID')
  expect(overviewHeaders).toContain('Referrer Phone')
  expect(overviewHeaders).toContain('Referrer Payer')
  expect(overviewHeaders).toContain('Referred Phone')
  expect(overviewHeaders).toContain('Referral Code')
  expect(overviewHeaders).toContain('Commission (BDT)')
  expect(overviewSheet.getColumn(5).numFmt).toBe('@')
  expect(overviewSheet.getRow(5).getCell(5).value).toBe('01799887766')

  // 2. Commissions Workbook
  const commissionRows = [
    {
      id: 'event-50',
      date: '2026-10-15T15:00:00',
      commission_type: 'tournament_purchase',
      event_name: 'Super Quiz',
      event_id: '150',
      referrer_name: 'Top Referrer',
      referrer_msisdn: '01712345678',
      referrer_payer: '01799887766',
      referrer_id: '500',
      referrer_is_subscribed: true,
      buyer_name: 'New Player',
      buyer_msisdn: '01812345678',
      buyer_id: '501',
      base_price: 10.0,
      price_paid: 5.0,
      commission_amount: 5.0,
      status: 'CONFIRMED',
    },
  ]

  const commissionBytes = await createReferralWorkbook('commissions', commissionRows, filters)
  const commWb = new ExcelJS.Workbook()
  await commWb.xlsx.load(Buffer.from(commissionBytes))
  const commSheet = commWb.worksheets[0]
  expect(commSheet.name).toBe('Referral Commissions')
  expect(commSheet.views[0].ySplit).toBe(4)
  const commHeaders = commSheet.getRow(4).values as string[]
  expect(commHeaders).toContain('Record ID')
  expect(commHeaders).toContain('Tournament / Event')
  expect(commHeaders).toContain('Referrer Payer')
  expect(commHeaders).toContain('Referrer Subscribed')
  expect(commHeaders).toContain('Commission (BDT)')
  expect(commSheet.getColumn(8).numFmt).toBe('@')
  expect(commSheet.getRow(5).getCell(8).value).toBe('01799887766')
})

test('GET /api/admin/analytics/referrals/export is protected and returns spreadsheet binary', async () => {
  // 1. Unauthorized check
  const unauth = await app.request('/api/admin/analytics/referrals/export')
  expect(unauth.status).toBe(401)

  // 2. Staff user token
  const prefix = `export-staff-${Date.now()}`
  const token = crypto.randomUUID().replaceAll('-', '').padEnd(40, 'a')
  const [staff] = await sql`
    insert into auth_user(username, first_name, is_staff, is_active)
    values(${prefix}, ${'Staff_' + prefix}, true, true)
    returning id
  `
  await sql`insert into authtoken_token(key, user_id) values(${token}, ${staff.id})`

  try {
    const headers = { Authorization: `Token ${token}` }
    const [d] = await sql`select (now() at time zone 'Asia/Dhaka')::date::text as day`

    // Overview export test
    const resOverview = await app.request(
      `/api/admin/analytics/referrals/export?topic=overview&from=${d.day}&to=${d.day}`,
      { headers }
    )
    expect(resOverview.status).toBe(200)
    expect(resOverview.headers.get('Content-Type')).toContain('spreadsheetml')
    expect(resOverview.headers.get('Content-Disposition')).toContain('.xlsx')

    const wbOverview = new ExcelJS.Workbook()
    await wbOverview.xlsx.load(Buffer.from(await resOverview.arrayBuffer()))
    expect(wbOverview.worksheets[0].name).toBe('Referral Relationships')

    // Commissions export test
    const resComm = await app.request(
      `/api/admin/analytics/referrals/export?topic=commissions&from=${d.day}&to=${d.day}`,
      { headers }
    )
    expect(resComm.status).toBe(200)
    expect(resComm.headers.get('Content-Type')).toContain('spreadsheetml')
    expect(resComm.headers.get('Content-Disposition')).toContain('.xlsx')

    const wbComm = new ExcelJS.Workbook()
    await wbComm.xlsx.load(Buffer.from(await resComm.arrayBuffer()))
    expect(wbComm.worksheets[0].name).toBe('Referral Commissions')
  } finally {
    await sql`delete from authtoken_token where user_id = ${staff.id}`
    await sql`delete from auth_user where id = ${staff.id}`
  }
})
