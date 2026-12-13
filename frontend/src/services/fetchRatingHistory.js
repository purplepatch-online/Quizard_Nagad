import clientFetch from '@/lib/clientFetch';
import { baseUrl } from '../context/DataContext.js';
import { PORTAL_ID } from '../config/quizConfig';

/**
 * Client-side fetcher for event rating history from the backend.
 * @param {string} token
 * @param {number} eventId
 * @param {number} portalId
 * @param {number} year
 * @param {number|string} month
 */
export const fetchEventRatingHistory = async (token, eventId, portalId = PORTAL_ID.DEFAULT, year = 2026, month = null, signal) => {
  if (!token) return null;
  try {
    let url = `${baseUrl}/api/ParticipantProfile/rating_history?portalId=${portalId}&eventId=${eventId}`;
    if (year) url += `&year=${year}`;
    if (month !== null && month !== undefined && month !== "all") {
      const backendMonth = parseInt(month, 10) + 1;
      url += `&month=${backendMonth}`;
    }

    const headers = token ? { Authorization: `Token ${token}` } : {};
    const res = await clientFetch.get(url, { headers, signal });
    return res.data;
  } catch (err) {
    if (signal?.aborted || clientFetch.isCancel(err)) return null;
    if (err?.response?.status === 401) return null;
    console.warn(`[RatingHistory API] eventId=${eventId}:`, err?.response?.data || err.message);
    return null;
  }
};

/**
 * Client-side fetcher for full-year rating history from dedicated yearly API endpoint.
 */
export const fetchYearlyRatingHistory = async (token, eventId, portalId = PORTAL_ID.DEFAULT, year = 2026, signal) => {
  if (!token) return null;
  try {
    const url = `${baseUrl}/api/ParticipantProfile/rating_history/yearly?portalId=${portalId}&eventId=${eventId}&year=${year}`;
    const headers = token ? { Authorization: `Token ${token}` } : {};
    const res = await clientFetch.get(url, { headers, signal });
    return res.data;
  } catch (err) {
    if (signal?.aborted || clientFetch.isCancel(err)) return null;
    if (err?.response?.status === 401) return null;
    console.warn(`[YearlyRatingHistory API] eventId=${eventId}:`, err?.response?.data || err.message);
    return null;
  }
};

/**
 * Fetch all quiz ratings concurrently on client
 */
export const fetchAllEventRatings = async (token, quizList = [], portalId = PORTAL_ID.DEFAULT, year = 2026, month = null, signal) => {
  if (!token) return { ratings: {}, maxCurrentRating: 0, maxHighestRating: 0 };
  try {
    const { data } = await clientFetch.get(`${baseUrl}/api/ParticipantProfile/rating_history/all`, {
      headers: { Authorization: `Token ${token}` },
      params: { portalId, year, ...(month == null || month === 'all' ? {} : { month: Number(month) + 1 }) },
      signal,
    });
    const ratings = Object.fromEntries(
      (quizList || []).map((quiz) => [
        quiz.id,
        data?.ratings?.[quiz.eventId] || { currentRating: 0, highestRating: 0, recentHistory: [] },
      ])
    );
    return {
      ratings,
      maxCurrentRating: Math.max(0, ...Object.values(ratings).map((r) => r.currentRating || 0)),
      maxHighestRating: Math.max(0, ...Object.values(ratings).map((r) => r.highestRating || 0)),
    };
  } catch (err) {
    if (signal?.aborted || clientFetch.isCancel(err)) {
      return { ratings: {}, maxCurrentRating: 0, maxHighestRating: 0 };
    }
    if (err?.response?.status === 401) {
      return { ratings: {}, maxCurrentRating: 0, maxHighestRating: 0 };
    }
    console.warn('[AllEventRatings API]:', err?.response?.data || err.message);
    return { ratings: {}, maxCurrentRating: 0, maxHighestRating: 0 };
  }
};

