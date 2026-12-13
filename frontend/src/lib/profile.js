'use server'
import { getEventCatalog } from './eventCatalogServer'

import { get_with_token, post_with_token } from './action'
import { PORTAL_ID } from '../config/quizConfig'

const PORTAL = PORTAL_ID.DEFAULT

/**
 * Fetch detailed user profile.
 */
export async function getProfile(portal = PORTAL) {
  const response = await get_with_token(`api/clients/participant_profile_only/?portal=${portal}`)
  if (response.error) return null
  return Array.isArray(response) ? response[0] : response
}

/**
 * Fetch payment history.
 */
export async function getPaymentHistory() {
  const response = await get_with_token('paymentHistotyApi/?portal=15')
  if (response.error) return []
  return response
}

/**
 * Fetch referral history.
 */
export async function getReferralHistory() {
  const response = await get_with_token('weeklyRefRecord')
  if (response.error) return []
  return response
}

/**
 * Fetch profile extra data / achievements.
 */
export async function getProfileExtraData() {
  const response = await get_with_token('api/profileSummeryOneApi/?portal=15')
  if (response.error) return null
  return response
}

/**
 * Server action to update user participant profile info (name, avatar, etc.).
 */
export async function updateParticipantProfile(payload, portal = PORTAL) {
  const response = await post_with_token(`api/participantProfileEdit/?portal=${portal}`, payload)
  if (response.error) {
    return { success: false, message: response.error }
  }
  return { success: true, data: response }
}

/**
 * Server action to update user profile info.
 */
export async function updateProfile(prevState, formData) {
  const name = formData.get('name')?.toString().trim()
  const avatarId = formData.get('avatar_id') ? parseInt(formData.get('avatar_id')) : null
  const avatarImg = formData.get('avatar_img')?.toString().trim()

  const payload = {}
  if (name) payload.name = name
  if (avatarId) payload.avatar_id = avatarId
  if (avatarImg) payload.avatar_img = avatarImg

  const response = await post_with_token(`api/participantProfileEdit/?portal=${PORTAL}`, payload)

  if (response.error) {
    return { success: false, message: response.error }
  }

  return { success: true, data: response, message: 'প্রোফাইল আপডেট সফল হয়েছে' }
}

/**
 * Fetch rating history & summary for a specific event/quiz from backend.
 * Endpoint: /api/ParticipantProfile/rating_history
 */
export async function getRatingHistory(eventId = 34, portal = PORTAL, year, month) {
  let query = `api/ParticipantProfile/rating_history?portalId=${portal}&eventId=${eventId}`
  if (year) query += `&year=${year}`
  if (month !== undefined && month !== null && month !== 'all') {
    const backendMonth = parseInt(month, 10) + 1;
    query += `&month=${backendMonth}`;
  }

  const response = await get_with_token(query)
  if (response?.error) return null
  return response
}

/**
 * Fetch rating history across all quiz categories / tournaments concurrently using async Promise.
 * Aggregates the maximum of current and highest ratings for the user's whole rating and peak.
 */
export async function getAllQuizRatings(portal = PORTAL) {
  const [catalog, data] = await Promise.all([getEventCatalog(), get_with_token(`api/ParticipantProfile/rating_history/all?portalId=${portal}`)]);
  const ratings = Object.fromEntries(catalog.map(event => [event.key, data?.ratings?.[event.id] || { currentRating: 0, highestRating: 0, recentHistory: [] }]));
  const latestRating = typeof data?.latestRating === 'number' ? data.latestRating : (data?.ratings ? Object.values(data.ratings).map(r => r.currentRating)[0] ?? 0 : 0);
  const maxHighestRating = typeof data?.peakRating === 'number' ? data.peakRating : Math.max(0, ...Object.values(ratings).map(r => r.highestRating));
  return {
    ratings,
    latestRating,
    currentRating: latestRating,
    maxCurrentRating: latestRating,
    maxHighestRating,
  };
}
