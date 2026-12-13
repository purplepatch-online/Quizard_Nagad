import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import sql from '../src/db'
import { app } from '../src/index'
import { isSubscriptionEntitled } from '../src/lib/subscriptionEntitlement'
import { dhakaToday, playableEvent, invalidateEventCatalog } from '../src/lib/eventCatalog'
import { getEventEntitlements, hasQuizAccess } from '../src/lib/subscriptionAccess'
import { initDatabaseSchema } from '../scripts/initTestDb'

describe('imported Django subscription compatibility', () => {
  test('successful imported payments retain access when legacy active flags were never set', () => {
    for (const active of [false, 0, '0', null]) {
      expect(isSubscriptionEntitled({ status: 'SUCCEEDED', active, expired: false })).toBe(true)
    }
    expect(isSubscriptionEntitled({ status: ' succeeded ', active: false })).toBe(true)
    expect(isSubscriptionEntitled({ status: 'SUCCESS', active: false })).toBe(true)
  })
  test('cancelled, expired, failed and unfinished subscriptions cannot grant access', () => {
    for (const status of ['CANCELLED', 'CANCELED', 'EXPIRED', 'UNREGISTERED', 'REJECTED', 'FAILED', 'PENDING', 'INITIALIZED', '', null]) {
      expect(isSubscriptionEntitled({ status, active: true, expired: false })).toBe(false)
    }
    for (const expired of [true, 1, '1', 'true']) expect(isSubscriptionEntitled({ status: 'SUCCEEDED', active: true, expired })).toBe(false)
    expect(isSubscriptionEntitled(null)).toBe(false)
  })
  test('non-success provider states continue to require an active flag', () => {
    for (const status of ['REGISTERED', 'ACTIVE']) {
      expect(isSubscriptionEntitled({ status, active: false })).toBe(false)
      expect(isSubscriptionEntitled({ status, active: true })).toBe(true)
    }
  })
})

describe('playableEvent availability rules', () => {
  test('rejects inactive events', () => {
    expect(playableEvent({ status: 'inactive', sdate: '2026-01-01', edate: '2026-12-31' }, '2026-06-01')).toBe(false)
  })
  test('rejects upcoming events whose start date is in the future', () => {
    expect(playableEvent({ status: 'active', sdate: '2026-10-22', edate: '2027-04-19' }, '2026-10-12')).toBe(false)
  })
  test('allows events on their exact start date', () => {
    expect(playableEvent({ status: 'active', sdate: '2026-10-12', edate: '2027-04-19' }, '2026-10-12')).toBe(true)
  })
  test('allows ongoing events between start and end dates', () => {
    expect(playableEvent({ status: 'active', sdate: '2026-07-01', edate: '2026-12-31' }, '2026-10-12')).toBe(true)
  })
  test('rejects ended events whose end date has passed', () => {
    expect(playableEvent({ status: 'active', sdate: '2026-01-01', edate: '2026-05-01' }, '2026-10-12')).toBe(false)
  })
})

describe('upcoming tournament entitlement and checkout rules', () => {
  let testUser: any
  let testToken: string

  beforeAll(async () => {
    await initDatabaseSchema()
    invalidateEventCatalog()
    const suffix = Date.now()
    const username = `testsub_${suffix}`
    const userRow = (await sql`
      insert into auth_user (username, password, first_name, last_name, email, is_staff, is_active, is_superuser, date_joined)
      values (${username}, 'pbkdf2_sha256$mock', ${'Sub_' + suffix}, 'Tester', ${`sub_${suffix}@example.com`}, false, true, false, (now() at time zone 'Asia/Dhaka'))
      returning id, username
    `)[0]
    testUser = userRow

    const tokenRow = (await sql`
      insert into authtoken_token (key, created, user_id)
      values (${`token_testsub_${suffix}`}, (now() at time zone 'Asia/Dhaka'), ${userRow.id})
      returning key
    `)[0]
    testToken = tokenRow.key

    // Grant an active Tournament subscription to testUser
    await sql`
      insert into subscription_subscriptions (user_id, company_id, "serviceType", status, active, expired, amount, created_at, updated_at)
      values (${userRow.id}, 15, 'Tournament', 'SUCCEEDED', true, false, 40.00, (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka'))
    `
  })

  afterAll(async () => {
    if (testUser?.id) {
      await sql`delete from subscription_subscriptions where user_id = ${testUser.id}`
      await sql`delete from authtoken_token where user_id = ${testUser.id}`
      await sql`delete from auth_user where id = ${testUser.id}`
    }
  })

  test('upcoming tournament 157 is not entitled even if user has active Tournament subscription', async () => {
    const entitlements = await getEventEntitlements(testUser.id, testUser.username)
    expect(entitlements[157]).toBe(false)
    expect(entitlements[150]).toBe(true)
  })

  test('hasQuizAccess rejects upcoming tournament 157 for active subscriber', async () => {
    const access157 = await hasQuizAccess(testUser.id, testUser.username, 157)
    expect(access157).toBe(false)

    const access150 = await hasQuizAccess(testUser.id, testUser.username, 150)
    expect(access150).toBe(true)
  })

  test('POST /subscription/create rejects checkout for upcoming tournament with 400', async () => {
    const res = await app.request('/subscription/create', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Token ${testToken}`,
      },
      body: JSON.stringify({
        service_type: 'Tournament',
        event_id: 157,
      }),
    })

    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.upcoming).toBe(true)
    expect(body.status).toBe(false)
    expect(body.message).toContain('available on its start date')
  })
})
