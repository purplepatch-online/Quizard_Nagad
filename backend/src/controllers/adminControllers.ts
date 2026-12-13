import type { Context } from 'hono'
import sql from '../db'
import { getEventCatalog } from '../lib/eventCatalog'
import { questionDifficultyLevels } from '../lib/questionSelectionPolicy'
import { requireAdmin, limitParam } from '../lib/requestAuth'

const guard = async (c: Context) => {
  const access = await requireAdmin(c)
  if (access.status !== 200) return c.json({ error: access.status === 401 ? 'Unauthorized' : 'Forbidden' }, access.status)
  return null
}

export const getAdminOverview = async (c: Context) => {
  const denied = await guard(c)
  if (denied) return denied
  const [questions, dailyWinners, weeklyWinners] = await Promise.all([
    sql`
      select count(*)::int as total_questions,
             count(*) filter (where lower(status) = 'pending')::int as pending_questions,
             count(*) filter (where lower(status) = 'approved')::int as approved_questions,
             count(*) filter (where lower(status) = 'rejected')::int as rejected_questions
      from cms_questions
    `,
    sql`
      with latest as (select max(date) as latest_date from quizapp_dailywinnerhistorytemp)
      select latest.latest_date,
             count(*) filter (where h.status = 1)::int as pending,
             count(*) filter (where h.status = 2)::int as approved,
             count(*) filter (where h.status = 3)::int as disbursed
      from latest
      left join quizapp_dailywinnerhistorytemp h on h.date = latest.latest_date
      group by latest.latest_date
    `,
    sql`
      with latest as (
        select week_start_date, week_end_date
        from quizapp_weeklywinnerhistorytemp
        order by week_start_date desc nulls last, week_end_date desc nulls last
        limit 1
      )
      select latest.week_start_date, latest.week_end_date,
             count(*) filter (where h.status = 1)::int as pending,
             count(*) filter (where h.status = 2)::int as approved,
             count(*) filter (where h.status = 3)::int as disbursed
      from latest
      left join quizapp_weeklywinnerhistorytemp h
        on h.week_start_date = latest.week_start_date
       and h.week_end_date = latest.week_end_date
      group by latest.week_start_date, latest.week_end_date
    `,
  ])
  const q = questions[0] ?? {}
  const d = dailyWinners[0] ?? {}
  const w = weeklyWinners[0] ?? {}
  return c.json({
    totalQuestions: Number(q.total_questions ?? 0),
    pendingQuestions: Number(q.pending_questions ?? 0),
    approvedQuestions: Number(q.approved_questions ?? 0),
    rejectedQuestions: Number(q.rejected_questions ?? 0),
    pendingDailyWinners: Number(d.pending ?? 0),
    pendingWeeklyWinners: Number(w.pending ?? 0),
    totalApprovedDailyWinners: Number(d.approved ?? 0),
    totalApprovedWeeklyWinners: Number(w.approved ?? 0),
    disbursedDailyWinners: Number(d.disbursed ?? 0),
    disbursedWeeklyWinners: Number(w.disbursed ?? 0),
    latestDailyDate: d.latest_date ?? null,
    latestWeeklyStartDate: w.week_start_date ?? null,
    latestWeeklyEndDate: w.week_end_date ?? null,
  })
}

export const getAdminQuestions = async (c: Context) => {
  const denied = await guard(c)
  if (denied) return denied
  const page = Math.max(Number(c.req.query('page') ?? 1), 1)
  const pageSize = limitParam(c.req.query('pageSize') ?? c.req.query('limit'), 20, 500)
  const status = c.req.query('status')?.trim() || null
  const categoryId = Number(c.req.query('categoryId')) || null
  const eventId = Number(c.req.query('eventId')) || null
  const search = c.req.query('search')?.trim() || null
  let eventCategoryIds: number[] = []
  if (eventId) {
    const event = (await sql`select category from cms_rules where id = ${eventId} limit 1`)[0]
    const rawCategory = String(event?.category ?? '').replace(/^\[|\]$/g, '')
    eventCategoryIds = rawCategory.split(/[,;\s]+/).map((value) => Number(value.replaceAll('"', ''))).filter(Number.isInteger)
  }
  const eventFilter = eventId
    ? (eventCategoryIds.length ? sql`category_id in ${sql(eventCategoryIds)}` : sql`false`)
    : sql`true`
  const filters = sql`${eventFilter} and (${status}::text is null or status = ${status}) and (${categoryId}::bigint is null or category_id = ${categoryId}) and (${search}::text is null or question ilike ${search ? `%${search}%` : null})`
  const [total, questions, explanationCoverage] = await Promise.all([
    sql`select count(*)::int as count from cms_questions where ${filters}`,
    sql`select * from cms_questions where ${filters} order by id desc limit ${pageSize} offset ${(page - 1) * pageSize}`,
    sql`select count(*)::int as total, count(*) filter (where nullif(btrim(explanation), '') is not null)::int as completed from cms_questions`,
  ])
  return c.json({
    items: questions, questions, total: total[0]?.count ?? 0, page, pageSize,
    explanationCoverage: { total: explanationCoverage[0]?.total ?? 0, completed: explanationCoverage[0]?.completed ?? 0, missing: Number(explanationCoverage[0]?.total ?? 0) - Number(explanationCoverage[0]?.completed ?? 0) },
  })
}

export const getAdminQuestionCategories = async (c: Context) => {
  const denied = await guard(c)
  if (denied) return denied
  const rows = await sql`select id, name from cms_category order by name`
  return c.json(rows.map((row: any) => ({ id: Number(row.id), name: String(row.name ?? `Category ${row.id}`) })))
}

export const bulkModerateAdminQuestions = async (c: Context) => {
  const denied = await guard(c)
  if (denied) return denied
  const body = await jsonBody(c)
  const action = String(body.action ?? '').trim().toLowerCase()
  if (!['approve', 'delete'].includes(action)) return c.json({ error: 'Action must be approve or delete.' }, 400)
  const status = String(body.status ?? '').trim() || null
  const categoryId = Number(body.categoryId) || null
  const eventId = Number(body.eventId) || null
  const search = String(body.search ?? '').trim() || null
  let eventCategoryIds: number[] = []
  if (eventId) {
    const event = (await sql`select category from cms_rules where id = ${eventId} limit 1`)[0]
    const rawCategory = String(event?.category ?? '').replace(/^\[|\]$/g, '')
    eventCategoryIds = rawCategory.split(/[,;\s]+/).map((value) => Number(value.replaceAll('"', ''))).filter(Number.isInteger)
  }
  const eventFilter = eventId
    ? (eventCategoryIds.length ? sql`category_id in ${sql(eventCategoryIds)}` : sql`false`)
    : sql`true`
  const filters = sql`${eventFilter} and (${status}::text is null or status = ${status}) and (${categoryId}::bigint is null or category_id = ${categoryId}) and (${search}::text is null or question ilike ${search ? `%${search}%` : null})`
  const changed = action === 'approve'
    ? await sql`update cms_questions set status = 'approved', updated_at = (now() at time zone 'Asia/Dhaka') where ${filters} returning id`
    : await sql`delete from cms_questions where ${filters} returning id`
  return c.json({ action, affected: changed.length })
}

export const getAdminRules = async (c: Context) => {
  const denied = await guard(c)
  if (denied) return denied
  const portal = Number(c.req.query('portalId') ?? 15)
  if (!Number.isInteger(portal) || portal <= 0) return c.json({ error: 'portalId must be a positive integer.' }, 400)
  return c.json(await getEventCatalog(portal))
}

const jsonBody = async (c: Context) => {
  try { return await c.req.json<Record<string, any>>() } catch { return {} }
}

export const createAdminQuestion = async (c: Context) => {
  const denied = await guard(c)
  if (denied) return denied
  const body = await jsonBody(c)
  const question = String(body.question ?? body.text ?? '').trim()
  const option1 = String(body.option1 ?? '').trim()
  const option2 = String(body.option2 ?? '').trim()
  const answer = String(body.ans ?? body.answer ?? '').trim()
  const explanation = String(body.explanation ?? '').trim()
  if (!question || !option1 || !option2 || !answer || !explanation) return c.json({ error: 'Text, Option1, Option2, Answer, and Explanation are required.' }, 400)
  const weightage = questionDifficultyLevels(body.weightage ?? 2)
  if (!weightage) return c.json({ error: 'Difficulty must contain integer levels from 1 to 6.' }, 400)
  const options = Number(body.options_nub ?? body.optionsNub ?? 2)
  const row = (await sql`
    insert into cms_questions (question, options_nub, option1, option2, option3, option4, ans, explanation, created_at, updated_at, user_id, company_id, status, time_allocated, weightage, category_id)
    values (${question}, ${Number.isInteger(options) ? options : 2}, ${option1}, ${option2}, ${body.option3 ?? null}, ${body.option4 ?? null}, ${answer}, ${explanation}, (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka'), ${body.user_id ?? null}, ${body.company_id ?? null}, ${body.status ?? 'pending'}, ${Number(body.time_allocated ?? 30) || 30}, ${JSON.stringify(weightage)}, ${body.category_id ?? null}) returning *
  `)[0]
  return c.json(row, 201)
}

export const bulkCreateAdminQuestions = async (c: Context) => {
  const denied = await guard(c)
  if (denied) return denied
  const body = await jsonBody(c)
  const questions = Array.isArray(body.questions) ? body.questions : []
  if (!questions.length) return c.json({ error: 'No questions provided in bulk payload.' }, 400)
  if (questions.length > 1000) return c.json({ error: 'A bulk request may contain at most 1,000 questions.' }, 413)

  const errors: Array<{ row: number; message: string }> = []
  const normalized: Array<Record<string, unknown>> = []
  const normalizeAnswer = (value: unknown) => {
    const answer = String(value ?? '').trim().toLowerCase().replace(/\s+/g, '')
    const match = answer.match(/^(?:option)?([1-4])$/) || answer.match(/^([a-d])$/)
    if (!match) return null
    const number = /^[1-4]$/.test(match[1]) ? match[1] : String(match[1].charCodeAt(0) - 96)
    return `option${number}`
  }
  const positiveInteger = (value: unknown, fallback: number | null) => {
    if (value === undefined || value === null || value === '') return fallback
    const number = Number(value)
    return Number.isSafeInteger(number) && number > 0 ? number : null
  }
  const scheduledAtDefault = body.scheduled_at ?? body.scheduledAt ?? null

  questions.forEach((item: any, index: number) => {
    const row = index + 1
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      errors.push({ row, message: 'Question must be a JSON object.' })
      return
    }
    let question = String(item.question ?? item.text ?? '').trim()
    const imageUrl = String(item.image_url ?? item.imageUrl ?? '').trim()
    if (imageUrl && !question.includes('![')) {
      let url: URL
      try { url = new URL(imageUrl) } catch { errors.push({ row, message: 'Image URL must be a valid HTTP or HTTPS URL.' }); return }
      if (!['http:', 'https:'].includes(url.protocol)) { errors.push({ row, message: 'Image URL must use HTTP or HTTPS.' }); return }
      const caption = String(item.image_caption ?? item.imageCaption ?? 'Question image').replace(/[\[\]\r\n]/g, ' ').trim()
      question = `![${caption}](${url.toString()})\n\n${question}`
    }
    const options = [1, 2, 3, 4].map((number) => String(item[`option${number}`] ?? '').trim())
    const answer = normalizeAnswer(item.ans ?? item.answer)
    const explanation = String(item.explanation ?? '').trim()
    const categoryId = positiveInteger(item.category_id ?? item.categoryId, 40)
    const companyId = positiveInteger(item.company_id ?? item.companyId, 15)
    const userId = item.user_id === undefined || item.user_id === null || item.user_id === '' ? null : positiveInteger(item.user_id, null)
    const timeAllocated = positiveInteger(item.time_allocated ?? item.timeAllocated, 10)
    const status = String(item.status ?? 'pending').trim().toLowerCase()
    const scheduledAt = item.scheduled_at ?? item.scheduledAt ?? scheduledAtDefault
    const weightage = questionDifficultyLevels(item.weightage ?? 2)
    const optionsNumber = Number(item.options_nub ?? item.optionsNumber ?? 4)
    const rowErrors: string[] = []
    const requiredOptions = optionsNumber === 2 ? options.slice(0, 2) : options
    if (!question) rowErrors.push('Question text is required.')
    if (question.length > 10_000) rowErrors.push('Question text must be 10,000 characters or fewer.')
    options.forEach((option, optionIndex) => {
      if (optionIndex < optionsNumber && !option) rowErrors.push(`Option ${optionIndex + 1} is required.`)
      if (option.length > 2_000) rowErrors.push(`Option ${optionIndex + 1} must be 2,000 characters or fewer.`)
    })
    const nonEmptyOptions = requiredOptions.filter(Boolean)
    if (new Set(nonEmptyOptions.map((option) => option.toLocaleLowerCase())).size !== nonEmptyOptions.length) rowErrors.push('All options must be different.')
    if (!answer) rowErrors.push('Correct answer must be option1–option4 or A–D.')
    else if (Number(answer.slice(-1)) > optionsNumber) rowErrors.push(`Correct answer must point to one of the ${optionsNumber} available options.`)
    if (!explanation) rowErrors.push('Explanation is required.')
    if (explanation.length > 10_000) rowErrors.push('Explanation must be 10,000 characters or fewer.')
    if (![2, 4].includes(optionsNumber)) rowErrors.push('options_nub must be 2 or 4.')
    if (!categoryId) rowErrors.push('category_id must be a positive integer.')
    if (!companyId) rowErrors.push('company_id must be a positive integer.')
    if (item.user_id !== undefined && item.user_id !== null && item.user_id !== '' && !userId) rowErrors.push('user_id must be a positive integer.')
    if (!timeAllocated || timeAllocated > 3600) rowErrors.push('time_allocated must be between 1 and 3,600 seconds.')
    if (!['pending', 'approved', 'rejected'].includes(status)) rowErrors.push('status must be pending, approved, or rejected.')
    if (scheduledAt !== null && scheduledAt !== undefined && scheduledAt !== '') {
      const value = String(scheduledAt)
      const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/)
      if (!match) rowErrors.push('scheduled_at must use YYYY-MM-DDTHH:mm in Asia/Dhaka.')
      else {
        const [year, month, day, hour, minute] = match.slice(1).map(Number)
        const date = new Date(Date.UTC(year, month - 1, day, hour, minute))
        if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day || hour > 23 || minute > 59) {
          rowErrors.push('scheduled_at must be a valid Bangladesh-local date and time.')
        }
      }
    }
    if (!weightage) {
      rowErrors.push('weightage must contain integer difficulty levels from 1 to 6.')
    }
    if (rowErrors.length) {
      errors.push(...rowErrors.map((message) => ({ row, message })))
      return
    }
    normalized.push({
      question, options_nub: optionsNumber, option1: options[0], option2: options[1], option3: options[2] || null, option4: options[3] || null,
      ans: answer, explanation, category_id: categoryId, company_id: companyId, user_id: userId,
      status, time_allocated: timeAllocated, weightage,
      scheduled_at: scheduledAt ? String(scheduledAt).replace('T', ' ') : null,
    })
  })
  if (errors.length) return c.json({ error: 'Some questions need correction. No rows were inserted.', rowErrors: errors.slice(0, 200), totalErrors: errors.length }, 400)

  const inserted = await sql.begin(async (tx) => tx`
    insert into cms_questions (
      question, options_nub, option1, option2, option3, option4, ans, explanation,
      category_id, company_id, user_id, status, time_allocated, weightage, scheduled_at, created_at, updated_at
    )
    select q.question, q.options_nub, q.option1, q.option2, q.option3, q.option4, q.ans, q.explanation,
           q.category_id, q.company_id, q.user_id, q.status, q.time_allocated, q.weightage::text,
           q.scheduled_at::timestamp,
           (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka')
    from jsonb_to_recordset(${tx.json(normalized as any)}::jsonb) as q(
      question text, options_nub integer, option1 text, option2 text, option3 text, option4 text,
      ans text, explanation text, category_id bigint, company_id bigint, user_id bigint,
      status text, time_allocated integer, weightage jsonb, scheduled_at timestamp
    )
    returning id
  `)
  return c.json({ created: inserted.length, skipped: 0, ids: inserted.map((row: any) => Number(row.id)) }, 201)
}

export const updateAdminQuestionStatus = async (c: Context) => {
  const denied = await guard(c)
  if (denied) return denied
  const id = Number(c.req.param('id'))
  const body = await jsonBody(c)
  const status = String(body.status ?? '').trim()
  if (!Number.isInteger(id) || !status) return c.json({ error: 'A valid status is required.' }, 400)
  const rows = await sql`update cms_questions set status = ${status}, updated_at = (now() at time zone 'Asia/Dhaka') where id = ${id} returning *`
  return rows[0] ? c.json(rows[0]) : c.json({ error: `Question ${id} not found.` }, 404)
}

export const updateAdminQuestion = async (c: Context) => {
  const denied = await guard(c)
  if (denied) return denied
  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id)) return c.json({ error: 'A valid question id is required.' }, 400)
  const body = await jsonBody(c)
  const question = String(body.question ?? body.text ?? '').trim()
  const option1 = String(body.option1 ?? '').trim()
  const option2 = String(body.option2 ?? '').trim()
  const answer = String(body.ans ?? body.answer ?? '').trim()
  const explanation = String(body.explanation ?? '').trim()
  if (!question || !option1 || !option2 || !answer || !explanation) return c.json({ error: 'Text, Option1, Option2, Answer, and Explanation are required.' }, 400)
  const weightage = questionDifficultyLevels(body.weightage ?? 2)
  if (!weightage) return c.json({ error: 'Difficulty must contain integer levels from 1 to 6.' }, 400)
  const options = Number(body.options_nub ?? body.optionsNub ?? body.optionsNumber ?? 4)
  const rows = await sql`
    update cms_questions
    set question = ${question}, options_nub = ${Number.isInteger(options) ? options : 4},
        option1 = ${option1}, option2 = ${option2}, option3 = ${body.option3 ?? null}, option4 = ${body.option4 ?? null},
        ans = ${answer}, explanation = ${explanation}, company_id = ${body.company_id ?? body.companyId ?? null}, category_id = ${body.category_id ?? body.categoryId ?? null},
        time_allocated = ${Number(body.time_allocated ?? body.timeAllocated ?? 30) || 30}, weightage = ${JSON.stringify(weightage)},
        updated_at = (now() at time zone 'Asia/Dhaka')
    where id = ${id} returning *
  `
  return rows[0] ? c.json(rows[0]) : c.json({ error: `Question ${id} not found.` }, 404)
}

export const deleteAdminQuestion = async (c: Context) => {
  const denied = await guard(c)
  if (denied) return denied
  const id = Number(c.req.param('id'))
  const rows = await sql`delete from cms_questions where id = ${id} returning id`
  return rows[0] ? c.body(null, 204) : c.json({ error: `Question ${id} not found.` }, 404)
}

export const getAdminWinners = async (c: Context) => {
  const denied = await guard(c)
  if (denied) return denied
  const isWeekly = (c.req.query('type') ?? 'daily').toLowerCase() === 'weekly'
  const table = isWeekly ? 'quizapp_weeklywinnerhistorytemp' : 'quizapp_dailywinnerhistorytemp'
  const page = Math.max(Number(c.req.query('page') ?? 1), 1)
  const pageSize = limitParam(c.req.query('pageSize'), 20, 500)
  const status = c.req.query('status') == null || c.req.query('status') === '' ? null : Number(c.req.query('status'))
  const eventId = c.req.query('eventId') == null || c.req.query('eventId') === '' ? null : Number(c.req.query('eventId'))
  const portalId = c.req.query('portalId') == null || c.req.query('portalId') === '' ? null : Number(c.req.query('portalId'))
  const date = c.req.query('date')?.trim() || null
  const dateColumn = isWeekly ? 'h.week_start_date' : 'h.date'
  const subscriptionColumn = isWeekly ? 'null::bigint' : 'h.subscription_id'
  const updatedColumn = isWeekly ? 'null::timestamp' : 'h.updated_at'
  const winnerType = isWeekly ? 'weekly' : 'daily'
  const where = `($1::int is null or h.status = $1) and ($2::int is null or h.event_id = $2) and ($3::date is null or ${dateColumn} = $3::date) and ($4::int is null or h.portal_id = $4)`
  const values = [status, eventId, date, portalId, pageSize, (page - 1) * pageSize]
  const rows = await sql.unsafe(`
    select h.id, h.msisdn, h.payer, h.event_id, h.service_type, h.category,
           h.right_count, h.time_taken, h.serial_no, h.user_id,
           ${subscriptionColumn} as subscription_id, ${dateColumn} as date, h.status, h.created_at, ${updatedColumn} as updated_at, h.portal_id,
           coalesce(nullif(trim(p.name), ''), u.username, h.msisdn) as display_name,
           coalesce(nullif(trim(p.rating_band), ''), nullif(trim(u.rating_band), ''), 'Brainy') as rating_band,
           (select l.amount from quizapp_winnerpayoutledger l where l.winner_type = '${winnerType}' and l.winner_id = h.id) as payout_amount
    from ${table} h
    left join auth_user u on u.id = h.user_id
    left join lateral (
      select pd.name, pd.rating_band, pd.name_is_custom, pd.updated_at, pd.id
      from quizapp_participantdetail pd
      where pd.user_id = h.user_id
      order by pd.name_is_custom desc nulls last, pd.updated_at desc nulls last, pd.id desc
      limit 1
    ) p on true
    where ${where}
    order by ${dateColumn} desc nulls last, h.id desc
    limit $5 offset $6
  `, values)
  const totalRows = await sql.unsafe(`select count(*)::int as count from ${table} h where ${where}`, [status, eventId, date, portalId])
  const items = rows.map((row: any) => ({
    ...row,
    name: row.display_name,
    serialNo: Number(row.serial_no ?? 0),
    eventId: Number(row.event_id ?? 0),
    serviceType: row.service_type,
    rightCount: Number(row.right_count ?? 0),
    timeTaken: Number(row.time_taken ?? 0),
    ratingBand: row.rating_band,
  }))
  return c.json({ items, totalCount: Number(totalRows[0]?.count ?? 0), total: Number(totalRows[0]?.count ?? 0), page, pageSize })
}

export const updateAdminWinnerStatus = async (c: Context) => {
  const access = await requireAdmin(c)
  if (!access.user) return c.json({ error: access.status === 401 ? 'Unauthorized' : 'Forbidden' }, access.status)
  const type = c.req.param('type')?.toLowerCase()
  if (type !== 'daily' && type !== 'weekly') return c.json({ error: 'Winner type must be daily or weekly.' }, 400)
  const isWeekly = type === 'weekly'
  const table = isWeekly ? 'quizapp_weeklywinnerhistorytemp' : 'quizapp_dailywinnerhistorytemp'
  const id = Number(c.req.param('id'))
  const body = await jsonBody(c)
  const status = Number(body.status)
  if (![1, 2, 3, -1, 0].includes(status)) return c.json({ error: 'Invalid winner status.' }, 400)
  const amount = Number(body.payout_amount)
  if (status === 3 && (!Number.isFinite(amount) || amount <= 0 || amount > 10000000 || Math.round(amount * 100) !== amount * 100)) {
    return c.json({ error: 'Enter the actual disbursed amount in BDT (greater than 0).' }, 400)
  }

  const outcome = await sql.begin(async (tx) => {
    const record = (await tx.unsafe(`select id, user_id, event_id, portal_id, status from ${table} where id = $1 for update`, [id]))[0]
    if (!record) return { error: 'Winner record not found.', statusCode: 404 }
    if (Number(record.status) === 3 && status !== 3) return { error: 'A disbursed winner record cannot be changed.', statusCode: 409 }
    if (status === 3) {
      if (Number(record.status) !== 2) return { error: 'Only approved winners can be disbursed.', statusCode: 409 }
      const existingPayment = (await tx`select id from quizapp_winnerpayoutledger where winner_type = ${type} and winner_id = ${id} limit 1`)[0]
      if (existingPayment) return { error: 'This winner already has a recorded disbursement.', statusCode: 409 }
      await tx`
        insert into quizapp_winnerpayoutledger
          (winner_type, winner_id, user_id, event_id, portal_id, amount, currency, disbursed_at, recorded_by)
        values (${type}, ${id}, ${Number(record.user_id)}, ${Number(record.event_id)}, ${Number(record.portal_id)}, ${amount}, 'BDT', (now() at time zone 'Asia/Dhaka'), ${access.user!.id})
      `
    }
    const updatedAt = isWeekly ? '' : ", updated_at = (now() at time zone 'Asia/Dhaka')"
    const rows = await tx.unsafe(`update ${table} set status = $1${updatedAt} where id = $2 returning id`, [status, id])
    return rows[0] ? { success: true, id, type, newStatus: status } : { error: 'Winner record not found.', statusCode: 404 }
  })
  if ('error' in outcome) return c.json({ error: outcome.error }, outcome.statusCode as 404 | 409)
  return c.json(outcome)
}

export const getAdminReferralPayments = async (c: Context) => {
  const denied = await guard(c)
  if (denied) return denied
  const portal = Number(c.req.query('portalId') ?? 15)
  const includeConfirmed = c.req.query('includeConfirmed') === 'true'
  const date = c.req.query('date')
  const startDate = c.req.query('startDate')
  const endDate = c.req.query('endDate')
  const rangeStart = startDate || endDate || ''
  const rangeEnd = endDate || startDate || ''
  const dateFilter = date
    ? sql`and r.created_at >= ${date}::date and r.created_at < (${date}::date + interval '1 day')`
    : startDate || endDate
      ? sql`and r.created_at >= ${rangeStart}::date and r.created_at < (${rangeEnd}::date + interval '1 day')`
      : sql``
  const rows = await sql`
    select r.id, r.referee_id as referrer_user_id, coalesce(ref.username, 'Unknown referrer') as referrer_name,
           coalesce(ref.username, '') as referrer_msisdn, r.referral_user_id as referred_user_id,
           coalesce(inv.username, '') as referred_user_msisdn, r.amount, r.status, r.created_at, r.updated_at
    from quizapp_referdetails r left join auth_user ref on ref.id = r.referee_id left join auth_user inv on inv.id = r.referral_user_id
    where r.portal_id = ${portal}
      and r.amount > 0
      and r.referee_id is not null
      and r.referral_user_id is not null
      and ref.id is not null
      and inv.id is not null
      and (${includeConfirmed} or r.status <> 'CONFIRMED')
      ${dateFilter}
    order by r.status = 'CONFIRMED', r.created_at desc
  `
  return c.json(rows)
}

export const confirmAdminReferralPayment = async (c: Context) => {
  const denied = await guard(c)
  if (denied) return denied
  const id = Number(c.req.param('id'))
  const portal = Number(c.req.query('portalId') ?? 15)
  const rows = await sql`update quizapp_referdetails r
    set status = 'CONFIRMED', updated_at = (now() at time zone 'Asia/Dhaka')
    where r.id = ${id} and r.portal_id = ${portal} and r.amount > 0
      and r.referee_id is not null and r.referral_user_id is not null
      and exists (select 1 from auth_user ref where ref.id = r.referee_id)
      and exists (select 1 from auth_user inv where inv.id = r.referral_user_id)
    returning r.id, r.referee_id as referrer_user_id, r.referral_user_id as referred_user_id, r.amount, r.status, r.created_at, r.updated_at`
  return rows[0] ? c.json(rows[0]) : c.json({ error: 'Referral payment not found or has no payable amount.' }, 404)
}

export const updateAdminRule = async (c: Context) => {
  const denied = await guard(c)
  if (denied) return denied
  const id = Number(c.req.param('id'))
  const portal = Number(c.req.query('portalId') ?? 15)
  const body = await jsonBody(c)
  if (!Number.isInteger(id) || !Number.isInteger(portal) || portal <= 0) return c.json({ error: 'A valid rule id and portalId are required.' }, 400)
  const rule = (await sql`select id from cms_rules where id = ${id} and (company_id = ${portal} or company_id is null) limit 1`)[0]
  if (!rule) return c.json({ error: `Rule ${id} not found.` }, 404)

  const fields: Record<string, { column: string; keys: string[]; transform?: (value: any) => any }> = {
    events: { column: 'events', keys: ['events'] },
    eventType: { column: 'event_type', keys: ['eventType', 'event_type'] },
    round: { column: 'round', keys: ['round'], transform: (value) => value === '' || value == null ? null : Number(value) },
    questionSet: { column: 'question_set', keys: ['questionSet', 'question_set'], transform: (value) => value === '' || value == null ? null : Number(value) },
    passingScore: { column: 'passing_score', keys: ['passingScore', 'passing_score'], transform: (value) => value === '' || value == null ? null : Number(value) },
    allocatedTime: { column: 'allocated_time', keys: ['allocatedTime', 'allocated_time'], transform: (value) => value === '' || value == null ? null : Number(value) },
    bannerUrl: { column: 'banner_url', keys: ['bannerUrl', 'banner_url'] },
    status: { column: 'status', keys: ['status'], transform: (value) => String(value ?? '').trim().toLowerCase() },
    type: { column: 'type', keys: ['type'] },
    language: { column: 'language', keys: ['language'] },
    sDate: { column: 'sdate', keys: ['sDate', 'sdate'], transform: (value) => value || null },
    eDate: { column: 'edate', keys: ['eDate', 'edate'], transform: (value) => value || null },
    leaderboardDuration: { column: 'leaderboardDuration', keys: ['leaderboardDuration'] },
    termsConditions: { column: 'termsConditions', keys: ['termsConditions'] },
    winningPrize: { column: 'winningPrize', keys: ['winningPrize'] },
    prize1: { column: 'prize1', keys: ['prize1'] },
    prize2: { column: 'prize2', keys: ['prize2'] },
    prize3: { column: 'prize3', keys: ['prize3'] },
    subscriptionPrice: { column: 'subscription_price', keys: ['subscriptionPrice', 'subscription_price'], transform: (value) => value === '' || value == null ? null : Number(value) },
    subscriptionCurrency: { column: 'subscription_currency', keys: ['subscriptionCurrency', 'subscription_currency'] },
    subscriptionFrequency: { column: 'subscription_frequency', keys: ['subscriptionFrequency', 'subscription_frequency'] },
    subscriptionServiceType: { column: 'subscription_service_type', keys: ['subscriptionServiceType', 'subscription_service_type'] },
  }
  const updates: Array<{ column: string; value: any }> = []
  for (const field of Object.values(fields)) {
    const key = field.keys.find((candidate) => Object.prototype.hasOwnProperty.call(body, candidate))
    if (!key) continue
    const value = field.transform ? field.transform(body[key]) : body[key]
    if (['round', 'questionSet', 'passingScore', 'allocatedTime'].some((name) => fields[name].column === field.column) && value != null && (!Number.isInteger(value) || value < 0)) return c.json({ error: `${field.column} must be a non-negative integer.` }, 400)
    if (field.column === 'status' && !['active', 'inactive'].includes(value)) return c.json({ error: 'Status must be active or inactive.' }, 400)
    updates.push({ column: field.column, value })
  }
  if (!updates.length) return c.json({ error: 'No editable fields supplied.' }, 400)
  const assignments = updates.map(({ column }, index) => `"${column}" = $${index + 1}`).join(', ')
  await sql.unsafe(`update cms_rules set ${assignments}, updated_at = (now() at time zone 'Asia/Dhaka') where id = $${updates.length + 1} and (company_id = $${updates.length + 2} or company_id is null)`, [...updates.map(({ value }) => value), id, portal])
  return c.json({ success: true, id })
}
