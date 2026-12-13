// Keep the latest completed round separate from profile-wide rating and XP totals.
export const QUIZ_RESULT_KEY = 'quizPlay_completedResult';
export function readQuizResult(storage, eventId) {
  try {
    const result = JSON.parse(storage.getItem(QUIZ_RESULT_KEY));
    return result && String(result.event_id) === String(eventId) ? result : null;
  } catch {
    return null;
  }
}
export function resultNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
