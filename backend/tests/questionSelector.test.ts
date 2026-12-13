import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { Hono } from 'hono'
import type { TransactionSql } from 'postgres'
import sql from '../src/db'
import { selectQuizQuestions } from '../src/lib/questionSelector'
import { normalizeQuestionDifficulty } from '../src/lib/questionSelectionPolicy'
import { getQuestions } from '../src/controllers/questionsControllers'
import { createAdminQuestion, updateAdminQuestion, bulkCreateAdminQuestions } from '../src/controllers/adminControllers'
import { initDatabaseSchema } from '../scripts/initTestDb'

const options = { userId: 1, portalId: 1, eventId: 1, count: 60, categoryIds: [100, 200], trial: false, tournament: true, mode: 'adaptive' as const }

async function inBank(check: (tx: TransactionSql) => Promise<void>) {
  await sql.begin(async tx => {
    await tx.unsafe(`
      create temporary table cms_questions (
        id int, question text, option1 text, option2 text, option3 text, option4 text,
        options_nub int, category_id int, ans text, weightage text, company_id int,
        status text, created_at timestamp, scheduled_at timestamp
      ) on commit drop;
      insert into cms_questions
      select level*1000+n, 'Question', 'A', 'B', 'C', 'D', 4,
        case when n<=20 then 100 else 200 end, 'option1', level::text,
        1, 'approved', (now() at time zone 'Asia/Dhaka'), null
      from generate_series(1,6) level cross join generate_series(1,40) n;
      create temporary table cms_rules (id int, event_type text) on commit drop;
      insert into cms_rules values (1,'Tournament'), (2,'Tournament'), (3,'Daily');
      create temporary table quizapp_tournament_question_history (
        question_id int, user_id int, portal_id int, event_id int, presented_at timestamp
      ) on commit drop;
      create temporary table quizard_participant_rating_history (
        id int, user_id int, portal_id int, event_id int, rating_after int, created_at timestamp
      ) on commit drop;
      insert into quizard_participant_rating_history
      select n,1,1,1,0,(now() at time zone 'Asia/Dhaka') from generate_series(1,3) n;
      insert into quizard_participant_rating_history
      select n+3,2,1,1,60,(now() at time zone 'Asia/Dhaka') from generate_series(1,3) n;
    `)
    await check(tx)
  })
}

describe('adaptive PostgreSQL question selection', () => {
  test('low ratings get easy mixes and high ratings get hard mixes with exact round sizes', async () => inBank(async tx => {
    const easy = await selectQuizQuestions(options, tx)
    const hard = await selectQuizQuestions({ ...options, userId: 2 }, tx)
    const mean = (rows: typeof easy) => rows.reduce((sum, row) => sum + row.difficulty, 0) / rows.length
    expect(easy.length).toBe(60)
    expect(hard.length).toBe(60)
    expect(mean(easy)).toBeLessThan(2)
    expect(mean(hard)).toBeGreaterThan(4)
    expect(new Set(hard.map(row => row.id)).size).toBe(60)
  }))
  test('other portals and other events cannot influence this event’s difficulty', async () => inBank(async tx => {
    await tx.unsafe(`
      insert into quizard_participant_rating_history
      select n+10,3,2,1,60,(now() at time zone 'Asia/Dhaka') from generate_series(1,3) n;
      insert into quizard_participant_rating_history
      select n+20,3,1,2,60,(now() at time zone 'Asia/Dhaka') from generate_series(1,3) n;
    `)
    const selected = await selectQuizQuestions({ ...options, userId: 3 }, tx)
    expect(selected.filter(row => row.difficulty === 3).length).toBe(24)
    expect(selected.filter(row => row.difficulty === 6).length).toBe(1)
  }))
  test('normalizes legacy labels identically in SQL and CMS policy', async () => inBank(async tx => {
    await tx`delete from cms_questions`
    for (const [id, label] of ['[1]', '[1,2]', ' [ 5, 6 ] ', '[]', 'invalid', '-1', '99', '2.5', '[1,"6"]'].entries()) {
      await tx`insert into cms_questions (id, question, weightage, company_id, category_id, status) values (${id + 1}, 'Legacy', ${label}, 1, 100, 'approved')`
    }
    const selected = await selectQuizQuestions({ ...options, count: 9 }, tx)
    expect(selected.length).toBe(9)
    for (const row of selected) expect(row.difficulty).toBe(normalizeQuestionDifficulty(row.weightage))
  }))
  test('widens difficulty before repeating any recently seen tournament question', async () => inBank(async tx => {
    await tx.unsafe(`
      insert into quizapp_tournament_question_history
      select id,1,1,2,(now() at time zone 'Asia/Dhaka') from cms_questions where weightage in ('1','2');
    `)
    const selected = await selectQuizQuestions(options, tx)
    expect(selected.length).toBe(60)
    expect(selected.every(row => row.difficulty >= 3 && !row.recently_seen)).toBe(true)
  }))
  test('repeat avoidance respects the seven-day window and daily event scope', async () => inBank(async tx => {
    await tx.unsafe(`
      insert into quizapp_tournament_question_history
      select id,1,1,1,(now() at time zone 'Asia/Dhaka')-interval '8 days' from cms_questions where weightage='1';
      insert into quizapp_tournament_question_history
      select id,1,1,2,(now() at time zone 'Asia/Dhaka') from cms_questions where weightage='2';
    `)
    const selected = await selectQuizQuestions({ ...options, tournament: false }, tx)
    expect(selected.every(row => !row.recently_seen)).toBe(true)
    expect(selected.filter(row => row.difficulty === 1).length).toBe(36)
    expect(selected.filter(row => row.difficulty === 2).length).toBe(15)
  }))
  test('fills a sparse bank from seen questions without duplicates or crossing portal/category limits', async () => inBank(async tx => {
    await tx`delete from cms_questions where id > 1010`
    await tx.unsafe(`
      update cms_questions set company_id = 2 where id=1010;
      update cms_questions set category_id = 999 where id=1009;
      insert into quizapp_tournament_question_history
      select id,1,1,1,(now() at time zone 'Asia/Dhaka') from cms_questions where id>=1005;
    `)
    const selected = await selectQuizQuestions(options, tx)
    expect(selected.length).toBe(8)
    expect(new Set(selected.map(row => row.id)).size).toBe(8)
    expect(selected.filter(row => row.recently_seen).length).toBe(4)
  }))
  test('balances available categories rather than letting the largest category dominate', async () => inBank(async tx => {
    await tx`delete from cms_questions where weightage <> '2'`
    await tx`delete from cms_questions where id > 2025`
    const selected = await selectQuizQuestions({ ...options, count: 10 }, tx)
    expect(selected.filter(row => row.category_id === 100).length).toBe(5)
    expect(selected.filter(row => row.category_id === 200).length).toBe(5)
  }))
  test('only approved, due questions are eligible and trials never include hard questions', async () => inBank(async tx => {
    await tx.unsafe(`
      update cms_questions set status='pending' where id=1001;
      update cms_questions set scheduled_at=(now() at time zone 'Asia/Dhaka')+interval '1 day' where id=1002;
      update cms_questions set scheduled_at=(now() at time zone 'Asia/Dhaka')-interval '1 second' where id=1003;
    `)
    const selected = await selectQuizQuestions({ ...options, trial: true, count: 200 }, tx)
    expect(selected.length).toBe(78)
    expect(selected.every(row => row.difficulty <= 2)).toBe(true)
    expect(selected.some(row => row.id === 1001 || row.id === 1002)).toBe(false)
    expect(selected.some(row => row.id === 1003)).toBe(true)
  }))
  test('prefers recently released questions statistically within the same difficulty and category', async () => inBank(async tx => {
    await tx.unsafe(`
      delete from cms_questions where id not in (2001,2002);
      update cms_questions set created_at=(now() at time zone 'Asia/Dhaka')-interval '365 days';
      update cms_questions set scheduled_at=(now() at time zone 'Asia/Dhaka')-interval '1 minute' where id=2001;
      select setseed(0.42);
    `)
    let fresh = 0
    for (let i = 0; i < 80; i++) {
      const selected = await selectQuizQuestions({ ...options, trial: true, count: 1 }, tx)
      if (selected[0].id === 2001) fresh++
    }
    expect(fresh).toBeGreaterThan(50)
  }))
})

describe('question and CMS API integration', () => {
  const app = new Hono().get('/questions', getQuestions).get('/questions-map', getQuestions)
    .post('/admin/questions', createAdminQuestion).post('/admin/questions/bulk', bulkCreateAdminQuestions)
    .put('/admin/questions/:id', updateAdminQuestion)
  let userId: number, eventId: number, token: string
  const portalId = 9099, categoryId = 990089
  const headers = () => ({ Authorization: `Token ${token}`, 'Content-Type': 'application/json' })
  beforeAll(async () => {
    await initDatabaseSchema()
    token = crypto.randomUUID().replaceAll('-', '')
    userId = Number((await sql`insert into auth_user (username, is_staff) values (${`adaptive_${token}`}, true) returning id`)[0].id)
    await sql`insert into authtoken_token (key, user_id) values (${token}, ${userId})`
    eventId = Number((await sql`insert into cms_rules (events, event_type, company_id, category, round, question_set, subscription_price, sdate, edate)
      values ('Adaptive Test', 'Tournament', ${portalId}, ${JSON.stringify([categoryId])}::jsonb, 10, '12', 0,
      (now() at time zone 'Asia/Dhaka')::date, (now() at time zone 'Asia/Dhaka')::date) returning id`)[0].id)
    await sql`insert into cms_questions (question, option1, option2, ans, weightage, category_id, company_id)
      select 'Adaptive '||n, 'A', 'B', 'option1', ((n%6)+1)::text, ${categoryId}, ${portalId} from generate_series(1,60) n`
  })
  afterAll(async () => {
    if (!userId) return
    await sql`delete from quizapp_tournament_question_history where user_id=${userId}`
    await sql`delete from quizapp_quizplaysummery where user_id=${userId}`
    await sql`delete from cms_questions where company_id=${portalId} and category_id=${categoryId}`
    await sql`delete from cms_rules where id=${eventId}`
    await sql`delete from auth_user where id=${userId}`
  })
  test('both gameplay routes serve exact counts, hide answers and persist every presented question', async () => {
    let total = 0
    for (const endpoint of ['/questions', '/questions-map']) {
      const res = await app.request(`${endpoint}?rules=${eventId}&portal=${portalId}`, { headers: headers() })
      expect(res.status).toBe(200)
      const rows = await res.json()
      expect(rows.length).toBe(12)
      expect(new Set(rows.map((row: any) => row.id)).size).toBe(12)
      for (const row of rows) {
        expect(row.answer).toBeUndefined()
        expect(row.ans).toBeUndefined()
        expect(row.difficulty).toBeUndefined()
      }
      total += rows.length
    }
    const [{ count }] = await sql`select count(*)::int as count from quizapp_tournament_question_history where user_id=${userId}`
    expect(count).toBe(total)
    const [{ repeats }] = await sql`select count(*)::int-count(distinct question_id)::int as repeats from quizapp_tournament_question_history where user_id=${userId}`
    expect(repeats).toBe(0)
  })
  test('rejects unauthenticated question requests', async () => {
    expect((await app.request(`/questions?rules=${eventId}&portal=${portalId}`)).status).toBe(401)
  })
  test('validates six difficulty levels consistently for create, edit and bulk authoring', async () => {
    const body = { question: 'CMS difficulty', option1: 'A', option2: 'B', ans: 'option1', explanation: 'Because A', options_nub: 2, category_id: categoryId, company_id: portalId, weightage: [2, 3] }
    const created = await app.request('/admin/questions', { method: 'POST', headers: headers(), body: JSON.stringify(body) })
    expect(created.status).toBe(201)
    const question = await created.json()
    for (const invalid of [0, 7, 1.5, [], ['3']]) {
      expect((await app.request('/admin/questions', { method: 'POST', headers: headers(), body: JSON.stringify({ ...body, weightage: invalid }) })).status).toBe(400)
      expect((await app.request(`/admin/questions/${question.id}`, { method: 'PUT', headers: headers(), body: JSON.stringify({ ...body, weightage: invalid }) })).status).toBe(400)
    }
    const validBulk = await app.request('/admin/questions/bulk', { method: 'POST', headers: headers(), body: JSON.stringify({ questions: [{ ...body, weightage: 6 }] }) })
    expect(validBulk.status).toBe(201)
    const invalidBulk = await app.request('/admin/questions/bulk', { method: 'POST', headers: headers(), body: JSON.stringify({ questions: [{ ...body, weightage: 99 }] }) })
    expect(invalidBulk.status).toBe(400)
  })
})
