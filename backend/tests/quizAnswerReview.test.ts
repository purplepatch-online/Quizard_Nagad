import { describe, expect, test } from 'bun:test'
import { buildReviewRows, normalizeOption } from '../src/lib/quizAnswerReviewUtils'

describe('quiz answer review mapping', () => {
  test('normalizes option labels consistently', () => {
    expect(normalizeOption('Option2')).toBe('2')
    expect(normalizeOption(' option 3 ')).toBe('3')
  })

  test('builds ordered snapshots and ignores duplicate clicks', () => {
    const rows = buildReviewRows({
      summaryId: 12,
      userId: 7,
      portalId: 15,
      eventId: 34,
      roundNumber: 1,
      clicks: [
        { questionId: 101, selectedOption: 'Option1', isRight: 1 },
        { questionId: 102, selectedOption: 'Option3', isRight: 0 },
        { questionId: 101, selectedOption: 'Option2', isRight: 0 },
      ],
      questions: [
        { id: 101, question: 'One?', option1: 'Yes', option2: 'No', answer: 'Option1' },
        { id: 102, question: 'Two?', option1: 'A', option2: 'B', option3: 'C', answer: 'Option2' },
      ],
    })

    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ questionId: 101, questionOrder: 1, isCorrect: true, pointsEarned: 1 })
    expect(rows[1]).toMatchObject({ questionId: 102, questionOrder: 2, isCorrect: false, correctAnswer: 'Option2' })
    expect(rows[1].options.option3).toBe('C')
  })
})
