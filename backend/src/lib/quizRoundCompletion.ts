/** A completed timed round ends after all answers or its server deadline. */
export const isQuizRoundComplete = (
  expectedCount: number,
  clicks: Array<{ questionId: number }>,
  serverDeadlineReached = false,
) => Number.isSafeInteger(expectedCount) && expectedCount > 0
  && clicks.length <= expectedCount
  && clicks.every(click => Number.isSafeInteger(click.questionId) && click.questionId > 0)
  && new Set(clicks.map(click => click.questionId)).size === clicks.length
  && (clicks.length === expectedCount || serverDeadlineReached)
