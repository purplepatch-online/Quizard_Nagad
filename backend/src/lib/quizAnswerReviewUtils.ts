export type ReviewClick = {
  questionId: number
  selectedOption: string
  isRight: number
}

export type ReviewQuestion = {
  id: number
  question?: string | null
  option1?: string | null
  option2?: string | null
  option3?: string | null
  option4?: string | null
  answer?: string | null
}

export const normalizeOption = (value: unknown) => String(value ?? '').replace(/option/gi, '').trim().toLowerCase()

export const buildReviewRows = ({
  clicks,
  questions,
  summaryId,
  userId,
  portalId,
  eventId,
  roundNumber,
}: {
  clicks: ReviewClick[]
  questions: ReviewQuestion[]
  summaryId: number
  userId: number
  portalId: number
  eventId: number
  roundNumber: number
}) => {
  const questionMap = new Map(questions.map((question) => [Number(question.id), question]))
  const seen = new Set<number>()
  return clicks.flatMap((click, index) => {
    const questionId = Number(click.questionId)
    if (!questionId || seen.has(questionId)) return []
    seen.add(questionId)
    const question = questionMap.get(questionId)
    if (!question) return []
    const isCorrect = Boolean(Number(click.isRight))
    return [{
      summaryId,
      userId,
      portalId,
      eventId,
      roundNumber,
      questionId,
      questionOrder: index + 1,
      questionText: String(question.question ?? ''),
      options: {
        option1: question.option1 ?? '',
        option2: question.option2 ?? '',
        option3: question.option3 ?? '',
        option4: question.option4 ?? '',
      },
      selectedAnswer: String(click.selectedOption ?? ''),
      correctAnswer: String(question.answer ?? ''),
      isCorrect,
      pointsEarned: isCorrect ? 1 : 0,
    }]
  })
}
