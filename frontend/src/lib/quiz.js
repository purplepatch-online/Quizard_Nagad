'use server'

import { getEventCatalog } from './eventCatalogServer'
import { get, get_live, get_with_token, post_with_token } from './action'

const PORTAL = 15

/**
 * Fetch quiz rules/events for a portal.
 * Used by QuizPage to determine if quiz exists and its config.
 * @param {number} portal - portal ID (default 15)
 * @param {boolean} isEvent - filter by is_event flag
 */
export async function getRules(portal = PORTAL, isEvent = true) {
  if (portal===15 && isEvent) return (await getEventCatalog()).filter(event=>event.status==='active');
  const response = await get(`api/rules/?portal=${portal}&is_event=${isEvent}`)
  if (response.error) return []
  return response
}

/**
 * Fetch category rules (is_event=false).
 */
export async function getCategoryRules(portal = PORTAL) {
  const response = await get(`api/rules/category/?portal=${portal}`)
  if (response.error) return []
  return response
}

/**
 * Fetch the user's playing history for today.
 * Returns { event_history: [], round_play: {}, memorymatch_history: [] }
 */
export async function getPlayingHistory(portal = PORTAL, page = 1, pageSize = 10) {
  const response = await get_with_token(`api/participantProfile/playing_history/?portal=${portal}&page=${page}&page_size=${pageSize}`)
  if (response.error) return { error: response.error, event_history: [], round_play: { portal, round: 0 }, memorymatch_history: [] }
  return response
}

/**
 * Fetch the leaderboard data for a given event.
 * @param {number} eventId - event ID (e.g. 1 for daily, 2 for weekly)
 * @param {number} portal - portal ID
 */
export async function getLeaderboard(eventId = 1, portal = PORTAL) {
  const response = await get_live(`api/leaderboard?event_id=${eventId}&portal=${portal}`)
  if (response.error) return []
  return response
}

/**
 * Fetch the current user's leaderboard position.
 */
export async function getUserLeaderboard(portal = PORTAL) {
  const response = await get_with_token(`api/participantProfile/user_leaderboard?portal=${portal}`)
  if (response.error) return null
  return response
}

/**
 * Fetch the winner list.
 * @param {number} portal
 */
export async function getWinnerList(portal = PORTAL) {
  const response = await get(`api/winnerlist/?portal=${portal}`)
  if (response.error) return []
  return response
}

/**
 * Fetch today's leaderboard.
 */
export async function getTodayLeaderboard(portal = PORTAL) {
  const response = await get(`money/topWinnerData?event_id=1`)
  if (response.error) return []
  return response
}

/**
 * Fetch weekly winner by user data.
 */
export async function getWeeklyWinnerByUserNData(msisdn, portal = PORTAL) {
  const response = await get(`money/weeklyWinnerByUserNData?msisdn=${msisdn}&portal=${portal}`)
  if (response.error) return []
  return response
}

/**
 * Submit a quiz answer.
 * @param {object} answerData - { is_right, msisdn, round_number, question, selected_answer, category, event, portal, ondemand }
 */
export async function getQuizAnswerReview(summaryId, portal = PORTAL) {
  const response = await get_with_token(`api/participantProfile/playing_history/${encodeURIComponent(summaryId)}/review?portal=${portal}`)
  if (response.error) return null
  return response
}

export async function submitAnswer(answerData) {
  return await post_with_token('api/participant/', answerData)
}

/**
 * Fetch questions for a quiz.
 */
export async function getQuestions(eventId, round, portal = PORTAL) {
  return await get_with_token(`api/question/?event_id=${eventId}&round=${round}&portal=${portal}`)
}
