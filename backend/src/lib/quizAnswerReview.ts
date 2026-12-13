import sql from '../db'
import { buildReviewRows, type ReviewQuestion, type ReviewClick } from './quizAnswerReviewUtils'

export const persistQuizAnswerReview = async (input: {
  clicks: ReviewClick[]
  summaryId: number
  userId: number
  portalId: number
  eventId: number
  roundNumber: number
}) => {
  if (!input.summaryId || !input.clicks.length) return 0
  const questionIds = [...new Set(input.clicks.map((click) => Number(click.questionId)).filter(Boolean))]
  if (!questionIds.length) return 0
  const questions = await sql<ReviewQuestion[]>`
    select id, question, option1, option2, option3, option4, ans as answer
    from cms_questions
    where id in ${sql(questionIds)}
  `
  const rows = buildReviewRows({ ...input, questions })
  for (const row of rows) {
    await sql`
      insert into quizapp_quizanswerreview
        (summary_id, user_id, portal_id, event_id, round_number, question_id,
         question_order, question_text, options, selected_answer, correct_answer,
         is_correct, points_earned, answered_at, created_at, updated_at)
      values
        (${row.summaryId}, ${row.userId}, ${row.portalId}, ${row.eventId}, ${row.roundNumber}, ${row.questionId},
         ${row.questionOrder}, ${row.questionText}, ${JSON.stringify(row.options)}::jsonb, ${row.selectedAnswer}, ${row.correctAnswer},
         ${row.isCorrect}, ${row.pointsEarned}, (now() at time zone 'Asia/Dhaka'),
         (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka'))
      on conflict (summary_id, question_id) do update set
        question_order = excluded.question_order,
        question_text = excluded.question_text,
        options = excluded.options,
        selected_answer = excluded.selected_answer,
        correct_answer = excluded.correct_answer,
        is_correct = excluded.is_correct,
        points_earned = excluded.points_earned,
        answered_at = excluded.answered_at,
        updated_at = (now() at time zone 'Asia/Dhaka')
    `
  }
  return rows.length
}
