import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import sql from '../src/db'
import { app } from '../src/index'
import { initDatabaseSchema } from '../scripts/initTestDb'

describe('Admin User Analytics Endpoints', () => {
  let adminToken: string
  let testUserId: number

  beforeAll(async () => {
    await initDatabaseSchema()

    // Ensure admin user and token exist
    const adminUser = (await sql`
      select u.id, t.key
      from auth_user u
      join authtoken_token t on t.user_id = u.id
      where u.is_staff = true or u.is_superuser = true
      limit 1
    `)[0]

    if (adminUser?.key) {
      adminToken = adminUser.key
    } else {
      const u = (await sql`
        insert into auth_user (username, password, first_name, last_name, email, is_staff, is_active, is_superuser, date_joined)
        values (${'admin_user_analytics_' + Date.now()}, 'pbkdf2_sha256$mock', ${'UserAdmin_' + Date.now()}, 'Test', ${`admin_${Date.now()}@example.com`}, true, true, true, (now() at time zone 'Asia/Dhaka'))
        returning id
      `)[0]
      const t = (await sql`
        insert into authtoken_token (key, user_id, created)
        values (${'user_admin_token_' + Date.now()}, ${u.id}, (now() at time zone 'Asia/Dhaka'))
        returning key
      `)[0]
      adminToken = t.key
    }

    // Seed a known test user with rating, streak, and plays
    const testMsisdn = `171${String(Date.now()).slice(-7)}`
    const userRow = (await sql`
      insert into auth_user (username, password, first_name, email, is_staff, is_active, is_superuser, rating, rating_band, date_joined)
      values (${testMsisdn}, 'pbkdf2_sha256$mock', ${'Trivia Master ' + testMsisdn}, 'testuser@example.com', false, true, false, 45, 'Expert', (now() at time zone 'Asia/Dhaka'))
      returning id
    `)[0]
    testUserId = Number(userRow.id)

    await sql`
      insert into quizapp_participantdetail (user_id, name, company_id, point, rating, rating_band, hightest, created_at)
      values (${testUserId}, 'Champion Player', 15, 45, 45, 'Expert', 55, (now() at time zone 'Asia/Dhaka'))
    `

    await sql`
      insert into quizapp_user_streak (user_id, msisdn, portal_id, current_streak, longest_streak, total_xp, last_played_date, created_at)
      values (${testUserId}, ${testMsisdn}, 15, 7, 14, 250, (now() at time zone 'Asia/Dhaka')::date, (now() at time zone 'Asia/Dhaka'))
      on conflict (msisdn, portal_id) do update set current_streak = 7, longest_streak = 14, total_xp = 250
    `

    await sql`
      insert into quizard_participant_rating_history (user_id, portal_id, event_id, round_score, rating_before, rating_delta, rating_after, rating_band, created_at)
      values (${testUserId}, 15, 34, 42, 40, 5, 45, 4, (now() at time zone 'Asia/Dhaka'))
    `

    await sql`
      insert into quizapp_quizplaysummery (user_id, msisdn, event_id, portal_id, category, right_count, time_taken, is_valid, created_at)
      values (${testUserId}, ${testMsisdn}, 34, 15, 'Daily', 42, 120, true, (now() at time zone 'Asia/Dhaka'))
    `
  })

  afterAll(async () => {
    if (testUserId) {
      await sql`delete from quizard_participant_rating_history where user_id = ${testUserId}`
      await sql`delete from quizapp_quizplaysummery where user_id = ${testUserId}`
      await sql`delete from quizapp_user_streak where user_id = ${testUserId}`
      await sql`delete from quizapp_participantdetail where user_id = ${testUserId}`
      await sql`delete from subscription_subscriptions where user_id = ${testUserId} or payer = (select username from auth_user where id=${testUserId})`
      await sql`delete from quizapp_xp_ledger where user_id=${testUserId}`
      await sql`delete from auth_user where id = ${testUserId}`
    }
  })

  test('ordinary players cannot access list or private detail analytics', async () => {
    const token = `analytics_player_${Date.now()}`
    await sql`insert into authtoken_token (key,user_id) values (${token},${testUserId})`
    try {
      for (const path of ['/api/admin/analytics/users', `/api/admin/analytics/users/${testUserId}`]) {
        expect((await app.request(path,{headers:{Authorization:`Token ${token}`}})).status).toBe(401)
      }
    } finally { await sql`delete from authtoken_token where key=${token}` }
  })

  test('validates pagination, search bounds, and filter enums', async () => {
    for (const query of ['page=abc','page=1.5','limit=101','band=unknown','sort_by=unsafe','subscription=invalid']) {
      expect((await app.request(`/api/admin/analytics/users?${query}`,{headers:{Authorization:`Token ${adminToken}`}})).status).toBe(400)
    }
    expect((await app.request('/api/admin/analytics/users?search=8801712345678',{headers:{Authorization:`Token ${adminToken}`}})).status).toBe(200)
  })

  test('subscription filters precede pagination and follow latest provider state including payer imports', async () => {
    const headers = {Authorization:`Token ${adminToken}`}
    const username = (await sql`select username from auth_user where id=${testUserId}`)[0].username
    await sql`insert into subscription_subscriptions (user_id,company_id,"serviceType",status,active,expired) values (${testUserId},15,'Daily','SUCCEEDED',false,false)`
    let res = await app.request(`/api/admin/analytics/users?search=${testUserId}&subscription=subscribed&limit=1`,{headers})
    let data = await res.json()
    expect(data.pagination.total).toBe(1)
    expect(data.users[0].activeServices).toEqual(['daily'])
    await sql`insert into subscription_subscriptions (user_id,company_id,"serviceType",status,active,expired) values (${testUserId},15,'Daily','CANCELLED',true,false)`
    data = await (await app.request(`/api/admin/analytics/users?search=${testUserId}&subscription=subscribed`,{headers})).json()
    expect(data.pagination.total).toBe(0)
    expect(data.users).toEqual([])
    await sql`insert into subscription_subscriptions (payer,company_id,"serviceType",status,active,expired) values (${username},15,'Sports','SUCCEEDED',false,false)`
    data = await (await app.request(`/api/admin/analytics/users?search=${testUserId}&subscription=subscribed`,{headers})).json()
    expect(data.pagination.total).toBe(1)
    expect(data.users[0].activeServices).toEqual(['sports'])
    const detail = await (await app.request(`/api/admin/analytics/users/${testUserId}`,{headers})).json()
    expect(detail.activeServices).toEqual(['sports'])
    expect(detail.subscriptions.length).toBe(3)
  })

  test('duplicate participant profiles do not inflate totals and pending attempts preserve paid entitlement', async () => {
    const headers = {Authorization:`Token ${adminToken}`}
    await sql`insert into quizapp_participantdetail (user_id, name, company_id, hightest) values (${testUserId}, 'Latest Profile', 15, 55)`
    await sql`insert into subscription_subscriptions (user_id,company_id,"serviceType",status,active,expired)
      values (${testUserId},15,'BCS','SUCCEEDED',false,false), (${testUserId},15,'BCS','INITIALIZED',true,false)`
    const data = await (await app.request(`/api/admin/analytics/users?search=${testUserId}`,{headers})).json()
    expect(data.pagination.total).toBe(1)
    expect(data.users.length).toBe(1)
    expect(data.users[0].nickname).toBe('Latest Profile')
    expect(data.users[0].activeServices).toContain('bcs')
  })

  test('XP audit returns the complete ledger and preserves Bangladesh timestamps', async () => {
    const username = (await sql`select username from auth_user where id=${testUserId}`)[0].username
    for(let i=0;i<22;i++) await sql`insert into quizapp_xp_ledger (user_id,msisdn,portal_id,xp_amount,source_event,balance_after,created_at)
      values (${testUserId},${username},15,10,'quiz_completion',${(i+1)*10},'2026-10-12 09:30:00'::timestamp)`
    const data = await (await app.request(`/api/admin/analytics/users/${testUserId}`,{headers:{Authorization:`Token ${adminToken}`}})).json()
    expect(data.xpLedger.length).toBe(22)
    expect(data.xpLedger[0].createdAt).toBe('2026-10-12T09:30:00')
    expect(data.xpLedger[0].balanceAfter).toBe(220)
  })

  test('GET /api/admin/analytics/users requires authentication', async () => {
    const res = await app.request('/api/admin/analytics/users')
    expect(res.status).toBe(401)
  })

  test('GET /api/admin/analytics/users returns summary and paginated user list', async () => {
    const res = await app.request('/api/admin/analytics/users?limit=10&page=1', {
      headers: { 'Authorization': `Token ${adminToken}` },
    })
    expect(res.status).toBe(200)

    const data = await res.json()
    expect(data.summary).toBeDefined()
    expect(typeof data.summary.totalUsers).toBe('number')
    expect(typeof data.summary.avgRating).toBe('number')
    expect(Array.isArray(data.users)).toBe(true)
    expect(data.users.length).toBeGreaterThan(0)
    expect(data.pagination).toBeDefined()
    expect(data.pagination.page).toBe(1)
  })

  test('GET /api/admin/analytics/users supports search and band filtering', async () => {
    const res = await app.request(`/api/admin/analytics/users?search=${testUserId}&band=Expert`, {
      headers: { 'Authorization': `Token ${adminToken}` },
    })
    expect(res.status).toBe(200)

    const data = await res.json()
    expect(data.users.length).toBeGreaterThanOrEqual(1)
    const found = data.users.find((u: any) => u.id === testUserId)
    expect(found).toBeDefined()
    expect(found.rating).toBe(45)
    expect(found.ratingBand).toBe('Expert')
  })

  test('GET /api/admin/analytics/users/:id returns complete in-depth analytics', async () => {
    const res = await app.request(`/api/admin/analytics/users/${testUserId}`, {
      headers: { 'Authorization': `Token ${adminToken}` },
    })
    expect(res.status).toBe(200)

    const data = await res.json()
    expect(data.user).toBeDefined()
    expect(data.user.id).toBe(testUserId)
    expect(data.user.rating).toBe(45)
    expect(data.user.ratingBand).toBe('Expert')

    // Streak stats
    expect(data.streak).toBeDefined()
    expect(data.streak.currentStreak).toBe(7)
    expect(data.streak.longestStreak).toBe(14)
    expect(data.streak.totalXp).toBe(250)

    // Rating trajectory
    expect(Array.isArray(data.ratingHistory)).toBe(true)
    expect(data.ratingHistory.length).toBeGreaterThanOrEqual(1)
    expect(data.ratingHistory[0].ratingAfter).toBe(45)

    // Playing statistics
    expect(data.playingStats).toBeDefined()
    expect(data.playingStats.totalPlays).toBeGreaterThanOrEqual(1)
    expect(data.playingStats.bestScore).toBe(42)

    // Recent plays
    expect(Array.isArray(data.recentPlays)).toBe(true)
    expect(data.recentPlays[0].rightCount).toBe(42)
  })

  test('GET /api/admin/analytics/users/:id returns 404 for nonexistent user and 400 for invalid ID', async () => {
    const res404 = await app.request('/api/admin/analytics/users/999999999', {
      headers: { 'Authorization': `Token ${adminToken}` },
    })
    expect(res404.status).toBe(404)

    const res400 = await app.request('/api/admin/analytics/users/invalid-id', {
      headers: { 'Authorization': `Token ${adminToken}` },
    })
    expect(res400.status).toBe(400)
  })
})
