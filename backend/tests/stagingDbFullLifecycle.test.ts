import { describe, expect, test } from 'bun:test'
import sql from '../src/db'
import { app } from '../src/index'

describe('Staging Database Comprehensive Lifecycle Tests (Read, Write, Update, Delete)', () => {
  const adminUsername = 'admin_stage_' + Date.now().toString().slice(-6)
  const player1Username = '17' + Date.now().toString().slice(-8)
  const player2Username = '18' + (Date.now() + 1).toString().slice(-8)
  const adminToken = 'adm_tok_' + Date.now()
  const player1Token = 'p1_tok_' + Date.now()
  const player2Token = 'p2_tok_' + Date.now()
  const apiKey = 'quizard-internal-analytics-2026'

  let adminUserId = 0
  let player1UserId = 0
  let player2UserId = 0
  let createdRuleId = 0
  let createdQuestionId = 0

  test('setup test users, tokens, and participant details in staging DB', async () => {
    // 1. Create Admin User
    const [admin] = await sql`
      INSERT INTO auth_user (username, password, first_name, last_name, is_staff, is_superuser, is_active, rating, rating_band, date_joined)
      VALUES (${adminUsername}, 'hashed_pw', ${'StageAdmin_' + adminUsername}, 'Admin', true, true, true, 50, 'Master', (now() at time zone 'Asia/Dhaka'))
      RETURNING id
    `
    adminUserId = Number(admin.id)
    await sql`INSERT INTO authtoken_token (key, user_id) VALUES (${adminToken}, ${adminUserId})`

    // 2. Create Player 1
    const [p1] = await sql`
      INSERT INTO auth_user (username, password, first_name, last_name, is_staff, is_superuser, is_active, rating, rating_band, date_joined)
      VALUES (${player1Username}, 'hashed_pw', ${'Player1_' + player1Username}, 'One', false, false, true, 25, 'Thinker', (now() at time zone 'Asia/Dhaka'))
      RETURNING id
    `
    player1UserId = Number(p1.id)
    await sql`INSERT INTO authtoken_token (key, user_id) VALUES (${player1Token}, ${player1UserId})`
    await sql`
      INSERT INTO quizapp_participantdetail (user_id, company_id, name, avatar_id, rating, rating_band, code, created_at, updated_at)
      VALUES (${player1UserId}, 15, 'Player One', 1, 25, 'Thinker', ${'REF' + player1UserId}, (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka'))
    `
    // Active tournament & daily subscriptions for Player 1
    await sql`
      INSERT INTO subscription_subscriptions (user_id, company_id, "serviceType", status, active, expired, "paymentStatus", payer, created_at, updated_at)
      VALUES (${player1UserId}, 15, 'Daily', 'SUCCEEDED', true, false, 'SUCCEEDED_PAYMENT', ${player1Username}, (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka')),
             (${player1UserId}, 15, 'Tournament', 'SUCCEEDED', true, false, 'SUCCEEDED_PAYMENT', ${player1Username}, (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka'))
    `
    // Streak and XP records for Player 1
    await sql`
      INSERT INTO quizapp_user_streak (user_id, msisdn, portal_id, current_streak, longest_streak, total_xp, last_played_date, updated_at)
      VALUES (${player1UserId}, ${player1Username}, 15, 3, 5, 120, ((now() at time zone 'Asia/Dhaka')::date - interval '1 day'), (now() at time zone 'Asia/Dhaka'))
      ON CONFLICT (msisdn, portal_id) DO UPDATE SET total_xp = 120
    `

    // 3. Create Player 2 (Referee)
    const [p2] = await sql`
      INSERT INTO auth_user (username, password, first_name, last_name, is_staff, is_superuser, is_active, rating, rating_band, date_joined)
      VALUES (${player2Username}, 'hashed_pw', ${'Player2_' + player2Username}, 'Two', false, false, true, 20, 'Brainy', (now() at time zone 'Asia/Dhaka'))
      RETURNING id
    `
    player2UserId = Number(p2.id)
    await sql`INSERT INTO authtoken_token (key, user_id) VALUES (${player2Token}, ${player2UserId})`
    await sql`
      INSERT INTO quizapp_participantdetail (user_id, company_id, name, avatar_id, rating, rating_band, code, created_at, updated_at)
      VALUES (${player2UserId}, 15, 'Player Two', 2, 20, 'Brainy', ${'REF' + player2UserId}, (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka'))
    `

    expect(adminUserId).toBeGreaterThan(0)
    expect(player1UserId).toBeGreaterThan(0)
    expect(player2UserId).toBeGreaterThan(0)
  })

  test('Quiz play lifecycle: create participant, record play, and submit score', async () => {
    // 1. Participant creation
    const resPart = await app.request('/api/participant', {
      method: 'POST',
      headers: { Authorization: `Token ${player1Token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ portal: 15, event: 34 }),
    })
    expect(resPart.status).toBe(200)
    const bodyPart = await resPart.json()
    expect(bodyPart.status).toBe(true)

    // 2. Record quiz play
    const resRec = await app.request('/api/participant/quizplay_record', {
      method: 'POST',
      headers: { Authorization: `Token ${player1Token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ portal: 15, event: 34, round: 1 }),
    })
    expect(resRec.status).toBe(200)

    // 3. Start Redis quiz session and record clicks
    const { startQuizSession, recordQuizClick, removeQuizSession } = await import('../src/lib/quizSessionStore')
    await startQuizSession(player1UserId, 34, 1, 180, 5)
    for (let i = 1; i <= 5; i++) {
      await recordQuizClick(player1UserId, 34, 1, { questionId: i, selectedOption: 'Option1', clientElapsedSeconds: i }, true)
    }

    // 4. Submit quiz play result
    const resSubmit = await app.request('/api/participant/quizplay_result_submit', {
      method: 'POST',
      headers: { Authorization: `Token ${player1Token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event: 34,
        portal: 15,
        round_number: 1,
        right_count: 5,
        time_taken: 15,
        question_count: 5,
      }),
    })
    expect(resSubmit.status).toBe(200)
    const submitData = await resSubmit.json()
    expect(submitData.status).toBe(true)
    expect(submitData.is_valid).toBe(true)
    expect(submitData.right_count).toBe(5)
    expect(submitData.question_count).toBe(5)
    expect(submitData.xp_awarded).toBeGreaterThan(0)

    await removeQuizSession(player1UserId, 34, 1)

    // Verify written rows in staging DB
    const playSummary = await sql`
      SELECT id, right_count, time_taken, is_valid 
      FROM quizapp_quizplaysummery 
      WHERE user_id = ${player1UserId} AND event_id = 34
      ORDER BY id DESC LIMIT 1
    `
    expect(playSummary.length).toBe(1)
    expect(Number(playSummary[0].right_count)).toBe(5)
    expect(playSummary[0].is_valid).toBe(true)

    // Verify XP ledger write
    const xpRecords = await sql`
      SELECT xp_amount, source_event FROM quizapp_xp_ledger WHERE user_id = ${player1UserId}
    `
    expect(xpRecords.length).toBeGreaterThan(0)
  })

  test('CMS Rules & Tournaments: create, update, price update, and delete tournament rule', async () => {
    // 1. Create Tournament Rule via admin route
    const newRulePayload = {
      events: 'Staging Championship ' + Date.now(),
      eventType: 'Tournament',
      round: 3,
      questionSet: 20,
      passingScore: 10,
      allocatedTime: 120,
      subscriptionPrice: 45,
      subscriptionCurrency: 'BDT',
      subscriptionFrequency: 'WEEKLY',
      status: 'active',
      sDate: '2026-10-01',
      eDate: '2026-12-31',
      category: [1, 2],
      prize1: 'Tk 5000',
      prize2: 'Tk 2500',
      prize3: 'Tk 1000',
    }

    const resCreate = await app.request('/api/admin/rules?portalId=15', {
      method: 'POST',
      headers: { Authorization: `Token ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(newRulePayload),
    })
    expect(resCreate.status).toBe(201)
    const createData = await resCreate.json()
    expect(createData.success).toBe(true)
    expect(createData.id).toBeDefined()
    createdRuleId = Number(createData.id)

    // 2. Read back from DB
    const [ruleInDb] = await sql`SELECT id, events, subscription_price::numeric as price FROM cms_rules WHERE id = ${createdRuleId}`
    expect(ruleInDb).toBeDefined()
    expect(Number(ruleInDb.price)).toBe(45)

    // 3. Price update & Tournament rule modification
    const resUpdate = await app.request(`/api/admin/rules/${createdRuleId}?portalId=15`, {
      method: 'PUT',
      headers: { Authorization: `Token ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscriptionPrice: 55,
        round: 4,
        allocatedTime: 150,
      }),
    })
    expect(resUpdate.status).toBe(200)
    const updateData = await resUpdate.json()
    expect(updateData.success).toBe(true)

    // Verify price updated in DB
    const [updatedRuleInDb] = await sql`SELECT subscription_price::numeric as price, round FROM cms_rules WHERE id = ${createdRuleId}`
    expect(Number(updatedRuleInDb.price)).toBe(55)
    expect(Number(updatedRuleInDb.round)).toBe(4)

    // 4. Verify Event Catalog reflects updated tournament
    const resCatalog = await app.request('/api/event-catalog?portal=15')
    expect(resCatalog.status).toBe(200)
    const catalog = await resCatalog.json()
    const foundInCatalog = catalog.find((item: any) => item.id === createdRuleId)
    expect(foundInCatalog).toBeDefined()
    expect(Number(foundInCatalog.subscription_price)).toBe(55)

    // 5. Delete tournament rule
    const resDelete = await app.request(`/api/admin/rules/${createdRuleId}?portalId=15`, {
      method: 'DELETE',
      headers: { Authorization: `Token ${adminToken}` },
    })
    expect(resDelete.status).toBe(200)
    const deletedCheck = await sql`SELECT id FROM cms_rules WHERE id = ${createdRuleId}`
    expect(deletedCheck.length).toBe(0)
  })

  test('CMS Questions CRUD: create, update, change status, and delete question', async () => {
    // 1. Create Question
    const questionPayload = {
      question: 'What is the capital of Bangladesh?',
      option1: 'Dhaka',
      option2: 'Chittagong',
      option3: 'Sylhet',
      option4: 'Rajshahi',
      ans: 'Dhaka',
      explanation: 'Dhaka has been the capital since 1971.',
      category_id: 1,
      company_id: 15,
      weightage: 2,
      time_allocated: 30,
      options_nub: 4,
    }

    const resCreateQ = await app.request('/api/admin/questions', {
      method: 'POST',
      headers: { Authorization: `Token ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(questionPayload),
    })
    expect(resCreateQ.status).toBe(201)
    const createQData = await resCreateQ.json()
    expect(createQData.id).toBeDefined()
    createdQuestionId = Number(createQData.id)

    // 2. Read from DB
    const [qRow] = await sql`SELECT id, question, ans, status FROM cms_questions WHERE id = ${createdQuestionId}`
    expect(qRow.question).toBe('What is the capital of Bangladesh?')
    expect(qRow.ans).toBe('Dhaka')

    // 3. Update Question Content
    const resUpdateQ = await app.request(`/api/admin/questions/${createdQuestionId}`, {
      method: 'PUT',
      headers: { Authorization: `Token ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...questionPayload,
        question: 'Updated: What is the official capital of Bangladesh?',
      }),
    })
    expect(resUpdateQ.status).toBe(200)
    const [updatedQRow] = await sql`SELECT question FROM cms_questions WHERE id = ${createdQuestionId}`
    expect(updatedQRow.question).toContain('Updated:')

    // 4. Update Question Status to approved
    const resStatus = await app.request(`/api/admin/questions/${createdQuestionId}/status`, {
      method: 'PUT',
      headers: { Authorization: `Token ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'approved' }),
    })
    expect(resStatus.status).toBe(200)
    const [approvedQRow] = await sql`SELECT status FROM cms_questions WHERE id = ${createdQuestionId}`
    expect(approvedQRow.status).toBe('approved')

    // 5. Delete Question
    const resDelQ = await app.request(`/api/admin/questions/${createdQuestionId}`, {
      method: 'DELETE',
      headers: { Authorization: `Token ${adminToken}` },
    })
    expect(resDelQ.status).toBe(204)
    const delCheck = await sql`SELECT id FROM cms_questions WHERE id = ${createdQuestionId}`
    expect(delCheck.length).toBe(0)
  })

  test('Referral system: apply referral code, view summary, and admin confirmation', async () => {
    // Player 1's referral code
    const player1Code = 'REF' + player1UserId

    // 1. Player 2 applies Player 1's referral code
    const resApply = await app.request('/api/referral/code', {
      method: 'PUT',
      headers: { Authorization: `Token ${player2Token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: player1Code, portal: 15 }),
    })
    expect(resApply.status).toBe(200)
    const applyData = await resApply.json()
    expect(applyData.success).toBe(true)
    expect(applyData.xpAwarded).toBe(50)

    // 2. Fetch referral summary for Player 1
    const resSummary = await app.request('/api/referral/summary?portal=15', {
      headers: { Authorization: `Token ${player1Token}` },
    })
    expect(resSummary.status).toBe(200)
    const summaryData = await resSummary.json()
    expect(summaryData.totalReferredPlayers).toBeGreaterThanOrEqual(1)

    // 3. Admin referral payments view
    const resAdminRef = await app.request('/api/admin/referral-payments?portalId=15', {
      headers: { Authorization: `Token ${adminToken}` },
    })
    expect(resAdminRef.status).toBe(200)

    // 4. Weekly ref record
    const resWeeklyRef = await app.request('/api/weeklyRefRecord', {
      headers: { Authorization: `Token ${player1Token}` },
    })
    expect(resWeeklyRef.status).toBe(200)
  })

  test('Purchasing tournaments and buying extra rounds with XP', async () => {
    // 1. Check tournament event price
    const resPrice = await app.request('/api/events/150/price?portal=15', {
      headers: { Authorization: `Token ${player1Token}` },
    })
    expect(resPrice.status).toBe(200)
    const priceData = await resPrice.json()
    expect(priceData.basePrice).toBeGreaterThan(0)
    expect(priceData.finalPrice).toBeDefined()

    // 2. A client request alone cannot fabricate a paid entry or referral credit
    const resPurchase = await app.request('/api/events/150/purchase?portal=15', {
      method: 'POST',
      headers: { Authorization: `Token ${player1Token}` },
    })
    expect(resPurchase.status).toBe(409)
    const purchaseData = await resPurchase.json()
    expect(purchaseData.success).toBe(false)
    expect(purchaseData.code).toBe('PAYMENT_VERIFICATION_REQUIRED')

    // 3. Redeem Extra Tournament Round with XP (deducts 60 XP)
    const resRedeem = await app.request('/api/xp/redeem/extra-round', {
      method: 'POST',
      headers: { Authorization: `Token ${player1Token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ portalId: 15, eventId: 150 }),
    })
    expect(resRedeem.status).toBe(200)
    const redeemData = await resRedeem.json()
    expect(redeemData.success).toBe(true)
    expect(redeemData.xpDeducted).toBe(60)

    // Verify extra round record written to staging DB
    const extraRows = await sql`
      SELECT rounds_count, rounds_used 
      FROM quizapp_user_extra_round 
      WHERE user_id = ${player1UserId} AND event_id = 150
    `
    expect(extraRows.length).toBeGreaterThan(0)
    expect(Number(extraRows[0].rounds_count)).toBeGreaterThanOrEqual(1)
  })

  test('Player Profile: fetch, update name/avatar, and read user leaderboard', async () => {
    // 1. Fetch Profile
    const resProfile = await app.request('/api/participantProfile?portal=15', {
      headers: { Authorization: `Token ${player1Token}` },
    })
    expect(resProfile.status).toBe(200)
    const profileList = await resProfile.json()
    expect(Array.isArray(profileList)).toBe(true)
    expect(Number(profileList[0].user_id)).toBe(player1UserId)

    // 2. Update Profile Name and Avatar
    const resUpdateProfile = await app.request('/api/participantProfile?portal=15', {
      method: 'POST',
      headers: { Authorization: `Token ${player1Token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Champion Staging Player',
        avatar_id: 5,
      }),
    })
    expect(resUpdateProfile.status).toBe(200)
    const updateResult = await resUpdateProfile.json()
    expect(updateResult.profile.name).toBe('Champion Staging Player')
    expect(updateResult.profile.avatar_id).toBe(5)

    // Verify persistence in staging DB
    const [pDetail] = await sql`
      SELECT name, avatar_id FROM quizapp_participantdetail WHERE user_id = ${player1UserId} AND company_id = 15
    `
    expect(pDetail.name).toBe('Champion Staging Player')
    expect(pDetail.avatar_id).toBe(5)

    // 3. User leaderboard & Profile summary
    const resUserLb = await app.request('/api/participantProfile/user_leaderboard?portal=15&event_id=34', {
      headers: { Authorization: `Token ${player1Token}` },
    })
    expect(resUserLb.status).toBe(200)

    const resSummaryOne = await app.request('/api/profileSummeryOneApi', {
      headers: { Authorization: `Token ${player1Token}` },
    })
    expect(resSummaryOne.status).toBe(200)
  })

  test('Day streaks and activity history tracking', async () => {
    const resActivity = await app.request('/api/participantProfile/activity_history?portal=15', {
      headers: { Authorization: `Token ${player1Token}` },
    })
    expect(resActivity.status).toBe(200)
    const activityData = await resActivity.json()
    expect(activityData.currentStreak).toBeDefined()
    expect(activityData.longestStreak).toBeDefined()
    expect(Array.isArray(activityData.dailyActivity)).toBe(true)

    const resDaily = await app.request('/api/participantProfile/daily_activity?portal=15', {
      headers: { Authorization: `Token ${player1Token}` },
    })
    expect(resDaily.status).toBe(200)
  })

  test('Winners & Leaderboards: daily, weekly, tournament, and previous day winners', async () => {
    // 1. Daily Winners report
    const resDailyWinners = await app.request(`/api/winners/daily?api_key=${apiKey}&limit=5`)
    expect(resDailyWinners.status).toBe(200)
    const dailyData = await resDailyWinners.json()
    expect(Array.isArray(dailyData.items)).toBe(true)

    // 2. Weekly Winners report
    const resWeeklyWinners = await app.request(`/api/winners/weekly?api_key=${apiKey}&limit=5`)
    expect(resWeeklyWinners.status).toBe(200)
    const weeklyData = await resWeeklyWinners.json()
    expect(Array.isArray(weeklyData.items)).toBe(true)

    // 3. Tournament Winners report
    const resTournWinners = await app.request(`/api/winners/tournament?api_key=${apiKey}&limit=5`)
    expect(resTournWinners.status).toBe(200)
    const tournData = await resTournWinners.json()
    expect(Array.isArray(tournData.items)).toBe(true)

    // 4. Winner Summary report
    const resSummary = await app.request(`/api/winners/summary?api_key=${apiKey}`)
    expect(resSummary.status).toBe(200)
    const summary = await resSummary.json()
    expect(summary.summary).toBeDefined()
    expect(summary.summary.total_winners).toBeDefined()

    // 5. Leaderboard endpoints
    const resLb = await app.request('/api/leaderboard?portal=15&event_id=34')
    expect(resLb.status).toBe(200)

    const resTWinner = await app.request('/api/money/tWinnerApiFrontend?portalId=15&eventId=150')
    expect(resTWinner.status).toBe(200)

    const resYesterday = await app.request('/api/money/tWinnerApiFrontendYesterday?portalId=15&eventId=150')
    expect(resYesterday.status).toBe(200)

    const resTop = await app.request('/api/money/topWinnerData?portalId=15&eventId=150')
    expect(resTop.status).toBe(200)
  }, 30000)

  test('clean up staging DB test fixtures', async () => {
    if (player1UserId) {
      await sql`DELETE FROM quizapp_quizanswerreview WHERE user_id = ${player1UserId}`
      await sql`DELETE FROM quizard_participant_rating_history WHERE user_id = ${player1UserId}`
      await sql`DELETE FROM quizapp_xp_ledger WHERE user_id = ${player1UserId}`
      await sql`DELETE FROM quizapp_user_streak WHERE user_id = ${player1UserId}`
      await sql`DELETE FROM quizapp_user_extra_round WHERE user_id = ${player1UserId}`
      await sql`DELETE FROM quizapp_referral_event_rewards WHERE buyer_user_id = ${player1UserId} OR referrer_user_id = ${player1UserId}`
      await sql`DELETE FROM quizapp_referdetails WHERE referral_user_id = ${player1UserId} OR referee_id = ${player1UserId}`
      await sql`DELETE FROM quizapp_quizplaysummery WHERE user_id = ${player1UserId}`
      await sql`DELETE FROM quizapp_participantdetail WHERE user_id = ${player1UserId}`
      await sql`DELETE FROM subscription_subscriptions WHERE user_id = ${player1UserId}`
      await sql`DELETE FROM authtoken_token WHERE user_id = ${player1UserId}`
      await sql`DELETE FROM auth_user WHERE id = ${player1UserId}`
    }

    if (player2UserId) {
      await sql`DELETE FROM quizapp_xp_ledger WHERE user_id = ${player2UserId}`
      await sql`DELETE FROM quizapp_user_streak WHERE user_id = ${player2UserId}`
      await sql`DELETE FROM quizapp_referdetails WHERE referral_user_id = ${player2UserId} OR referee_id = ${player2UserId}`
      await sql`DELETE FROM quizapp_participantdetail WHERE user_id = ${player2UserId}`
      await sql`DELETE FROM authtoken_token WHERE user_id = ${player2UserId}`
      await sql`DELETE FROM auth_user WHERE id = ${player2UserId}`
    }

    if (adminUserId) {
      await sql`DELETE FROM authtoken_token WHERE user_id = ${adminUserId}`
      await sql`DELETE FROM auth_user WHERE id = ${adminUserId}`
    }

    if (createdRuleId) {
      await sql`DELETE FROM cms_rules WHERE id = ${createdRuleId}`
    }

    if (createdQuestionId) {
      await sql`DELETE FROM cms_questions WHERE id = ${createdQuestionId}`
    }

    expect(true).toBe(true)
  })
})
