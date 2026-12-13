import { test, expect } from 'bun:test'
import { Hono } from 'hono'
import sql from '../src/db'
import { getPaymentHistory } from '../src/controllers/profileControllers'
import { getUserAnalyticsDetail } from '../src/controllers/analyticsReportControllers'

test('getPaymentHistory returns past succeeded webhook payments even when latest status failed', async () => {
  const testPhone = '1799990001'
  const tokenKey = 'test_token_payment_history_1'
  const [user] = await sql`
    insert into auth_user (username, first_name, last_name, email, password, is_staff, is_active, is_superuser, date_joined)
    values (${testPhone}, 'Payment', 'Tester', 'test@test.com', 'hash', false, true, false, (now() at time zone 'Asia/Dhaka'))
    returning id
  `
  const userId = Number(user.id)
  await sql`
    insert into authtoken_token (key, user_id, created)
    values (${tokenKey}, ${userId}, (now() at time zone 'Asia/Dhaka'))
  `

  try {
    const [sub] = await sql`
      insert into subscription_subscriptions
        (user_id, company_id, "serviceType", status, "paymentStatus", payer, amount, active, expired,
         "subscriptionRequestId", "SubscriptionID", created_at, updated_at)
      values
        (${userId}, 15, 'Daily', 'SUCCEEDED', 'FAILED_PAYMENT', ${testPhone}, 30.00, true, false,
         'TestReq-12345', 999888777, (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka'))
      returning id
    `
    const subId = Number(sub.id)

    // Insert a succeeded webhook event
    await sql`
      insert into subscription_webhook_events
        ("SubscriptionId", "SubscriptionRequestId", "PaymentStatus", "TransactionId", "DueDate", "ReceivedAt", "PayloadJson")
      values
        (999888777, 'TestReq-12345', 'SUCCEEDED_PAYMENT', 'TRX_TEST_SUCCESS', '2026-10-18', (now() at time zone 'Asia/Dhaka'),
         ${JSON.stringify({ amount: 30.0, trxId: 'TRX_TEST_SUCCESS', paymentStatus: 'SUCCEEDED_PAYMENT' })})
    `

    const app = new Hono()
    app.get('/paymentHistory', getPaymentHistory)

    const res = await app.request('/paymentHistory?portal=15', {
      headers: { Authorization: `Token ${tokenKey}` }
    })
    expect(res.status).toBe(200)
    const json = await res.json() as any[]
    expect(json.length).toBeGreaterThan(0)
    expect(json[0].payment_status).toBe('SUCCEEDED_PAYMENT')
    expect(json[0].payment_id).toBe('TRX_TEST_SUCCESS')
    expect(Number(json[0].amount)).toBe(30)
  } finally {
    await sql`delete from subscription_webhook_events where "SubscriptionId" = 999888777`
    await sql`delete from subscription_subscriptions where user_id = ${userId}`
    await sql`delete from authtoken_token where key = ${tokenKey}`
    await sql`delete from auth_user where id = ${userId}`
  }
})

test('getUserAnalyticsDetail handles unpaid failed subscriptions and succeeded subscriptions correctly', async () => {
  const testPhone = '1799990002'
  const tokenKey = 'test_token_payment_history_2'
  const [user] = await sql`
    insert into auth_user (username, first_name, last_name, email, password, is_staff, is_active, is_superuser, date_joined)
    values (${testPhone}, 'Detail', 'Tester', 'test2@test.com', 'hash', true, true, true, (now() at time zone 'Asia/Dhaka'))
    returning id
  `
  const userId = Number(user.id)
  await sql`
    insert into authtoken_token (key, user_id, created)
    values (${tokenKey}, ${userId}, (now() at time zone 'Asia/Dhaka'))
  `

  try {
    // 1. Unpaid subscription where mandate succeeded but payment failed
    await sql`
      insert into subscription_subscriptions
        (user_id, company_id, "serviceType", status, "paymentStatus", payer, amount, active, expired,
         "subscriptionRequestId", "SubscriptionID", "startDate", created_at, updated_at)
      values
        (${userId}, 15, 'Gaza', 'SUCCEEDED', 'FAILED_PAYMENT', ${testPhone}, 40.00, true, false,
         'TestReq-54321', 999888666, null, '2026-10-22 14:00:00'::timestamp, (now() at time zone 'Asia/Dhaka'))
    `

    // 2. Paid subscription with successful webhook
    const todayRows = await sql`select to_char((now() at time zone 'Asia/Dhaka')::date, 'YYYY-MM-DD') as today, to_char((now() at time zone 'Asia/Dhaka')::date + interval '7 days', 'YYYY-MM-DD') as expiry`
    const testDueDate = todayRows[0].today
    const testExpiryDate = todayRows[0].expiry

    await sql`
      insert into subscription_subscriptions
        (user_id, company_id, "serviceType", status, "paymentStatus", payer, amount, active, expired,
         "subscriptionRequestId", "SubscriptionID", "startDate", created_at, updated_at)
      values
        (${userId}, 15, 'Daily', 'SUCCEEDED', 'FAILED_PAYMENT', ${testPhone}, 30.00, true, false,
         'TestReq-99999', 999888555, null, (now() at time zone 'Asia/Dhaka') - interval '1 day', (now() at time zone 'Asia/Dhaka'))
    `
    await sql`
      insert into subscription_webhook_events
        ("SubscriptionId", "SubscriptionRequestId", "PaymentStatus", "TransactionId", "DueDate", "ReceivedAt", "PayloadJson")
      values
        (999888555, 'TestReq-99999', 'SUCCEEDED_PAYMENT', 'TRX_TEST_DAILY', ${testDueDate}, (now() at time zone 'Asia/Dhaka'),
         ${JSON.stringify({ amount: 30.0, trxId: 'TRX_TEST_DAILY', paymentStatus: 'SUCCEEDED_PAYMENT' })})
    `

    const app = new Hono()
    app.get('/admin/user-detail/:id', getUserAnalyticsDetail)

    const res = await app.request(`/admin/user-detail/${userId}?tab=subscriptions`, {
      headers: { Authorization: `Token ${tokenKey}` }
    })
    expect(res.status).toBe(200)
    const data = await res.json() as any
    expect(data.subscriptions.length).toBe(2)

    // Gaza: Unpaid
    const gaza = data.subscriptions.find((s: any) => s.serviceType === 'Gaza')
    expect(gaza).toBeDefined()
    expect(gaza.status).toBe('FAILED_PAYMENT')
    expect(gaza.startDate).toBeNull()
    expect(gaza.expiryDate).toBeNull()
    expect(gaza.lastPaymentDate).toBeNull()
    expect(gaza.totalPaidCount).toBe(0)

    // Daily: Paid
    const daily = data.subscriptions.find((s: any) => s.serviceType === 'Daily')
    expect(daily).toBeDefined()
    expect(daily.status).toBe('SUCCEEDED')
    expect(daily.startDate).toBe(testDueDate)
    expect(daily.expiryDate).toBe(testExpiryDate)
    expect(daily.lastPaymentDate).toBe(testDueDate)
    expect(daily.totalPaidCount).toBe(1)
  } finally {
    await sql`delete from subscription_webhook_events where "SubscriptionId" in (999888666, 999888555)`
    await sql`delete from subscription_subscriptions where user_id = ${userId}`
    await sql`delete from authtoken_token where key = ${tokenKey}`
    await sql`delete from auth_user where id = ${userId}`
  }
})
