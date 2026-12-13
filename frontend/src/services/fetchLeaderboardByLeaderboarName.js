import axios from "axios";
import { baseUrl, portal } from '../context/DataContext.js';
import { EVENT_ID } from "../assets/constant";
import { transformQuizardWinnerLeaderboardDataArray, transformTournamentTopDataArray, transformWeeklyLeaderboardDataArray, transformWinnerlistDataArray } from "./transformDataFormat";

const CLIENT_CACHE_TTL_MS = 15_000;
const leaderboardClientCache = new Map();

const getClientCached = (key) => {
  const entry = leaderboardClientCache.get(key);
  if (!entry || (Array.isArray(entry.value) && entry.value.length === 0) || Date.now() - entry.timestamp > CLIENT_CACHE_TTL_MS) {
    leaderboardClientCache.delete(key);
    return null;
  }
  return entry.value;
};

const setClientCached = (key, value) => {
  leaderboardClientCache.set(key, { timestamp: Date.now(), value });
  // Keep this bounded if a user visits many event combinations.
  if (leaderboardClientCache.size > 32) {
    const oldestKey = leaderboardClientCache.keys().next().value;
    if (oldestKey) leaderboardClientCache.delete(oldestKey);
  }
  return value;
};

const fetchLeaderboardByLeaderboarNameUncached = async (leaderboardName, signal) => {
  if(!leaderboardName) return [];
  const liveRequestConfig = signal ? { signal, timeout: 10000 } : { timeout: 10000 };
  const eventWinner = leaderboardName.match(/^winner_event-(\d+)(_weekly)?$/);
  if (eventWinner) {
    const endpoint = eventWinner[2] ? 'weeklyWinner' : 'dailyAllWinnerDataAPIView';
    const res = await axios.get(`${baseUrl}/money/${endpoint}?portal=${portal}&event_id=${eventWinner[1]}`, liveRequestConfig);
    return res.data;
  }
  // for daily leaderboard
  if(leaderboardName === 'leaderboard_daily'){
    const res = await axios.get(`${baseUrl}/api/leaderboard/?portal=${portal}&event_id=${EVENT_ID.DAILY_EVENT}`, liveRequestConfig);
    return res.data;
  }else if(leaderboardName === 'leaderboard_weekly'){
    const res = await axios.get(`${baseUrl}/api/leaderboard/?portal=${portal}&event_id=${EVENT_ID.WEEKLY_EVENT}`, liveRequestConfig);
    return res.data;
  }else if(leaderboardName === 'leaderboard_tournament'){
    const res = await axios.get(`${baseUrl}/api/leaderboard/?portal=${portal}&event_id=${EVENT_ID.TOURNAMENT_EVENT}`, liveRequestConfig);
    return res.data;
  }else if(leaderboardName === 'leaderboard_bcs'){
    const res = await axios.get(`${baseUrl}/api/leaderboard/?portal=${portal}&event_id=${EVENT_ID.BCS_EVENT}`, liveRequestConfig);
    return res.data;
  }
  // for current Week Leaderboard
  else if(leaderboardName === 'leaderboard_w_daily'){
    const res = await axios.get(`${baseUrl}/money/getWeeklyLeaderboardData/?portal=${portal}&event_id=${EVENT_ID.DAILY_EVENT}`, liveRequestConfig);
    return transformWeeklyLeaderboardDataArray(res.data,EVENT_ID.DAILY_EVENT);
  }
  else if(leaderboardName === 'leaderboard_w_weekly'){
    const res = await axios.get(`${baseUrl}/money/getWeeklyLeaderboardData/?portal=${portal}&event_id=${EVENT_ID.WEEKLY_EVENT}`, liveRequestConfig);
    return transformWeeklyLeaderboardDataArray(res.data,EVENT_ID.WEEKLY_EVENT);
  }
  else if(leaderboardName === 'leaderboard_w_tournament'){
    const res = await axios.get(`${baseUrl}/money/getWeeklyLeaderboardData/?portal=${portal}&event_id=${EVENT_ID.TOURNAMENT_EVENT}`, liveRequestConfig);
    return transformWeeklyLeaderboardDataArray(res.data,EVENT_ID.TOURNAMENT_EVENT);
  }
  else if(leaderboardName === 'leaderboard_w_bcs'){
    const res = await axios.get(`${baseUrl}/money/getWeeklyLeaderboardData/?portal=${portal}&event_id=${EVENT_ID.BCS_EVENT}`, liveRequestConfig);
    return transformWeeklyLeaderboardDataArray(res.data,EVENT_ID.BCS_EVENT);
  }
  // for last 7 days winner list
  else if(leaderboardName === 'winner_t_daily'){
    const res = await axios.get(`${baseUrl}/money/topWinnerData/?event_id=${EVENT_ID.DAILY_EVENT}`, liveRequestConfig);
    return transformWinnerlistDataArray(res.data,10);
  }
  else if(leaderboardName === 'winner_weekly'){
    const res = await axios.get(`${baseUrl}/money/weeklyWinner/?portal=${portal}&event_id=${EVENT_ID.WEEKLY_EVENT}`, liveRequestConfig);
    return transformWinnerlistDataArray(res.data,10);
  }
  else if(leaderboardName === 'winner_tournament'){
    const res = await axios.get(`${baseUrl}/money/weeklyWinner/?portal=${portal}&event_id=${EVENT_ID.TOURNAMENT_EVENT}`, liveRequestConfig);
    return transformWinnerlistDataArray(res.data,10);
  }
  else if(leaderboardName === 'winner_t_tournament'){
    const res = await axios.get(`${baseUrl}/money/topWinnerData/?event_id=${EVENT_ID.TOURNAMENT_EVENT}`, liveRequestConfig);
    return transformWinnerlistDataArray(res.data,10);
  }
  else if(leaderboardName === 'winner_t_sports'){
    const res = await axios.get(`${baseUrl}/money/topWinnerData/?event_id=${EVENT_ID.WEEKLY_EVENT}`, liveRequestConfig);
    return transformWinnerlistDataArray(res.data,10);
  }
  else if(leaderboardName === 'winner_bcs'){
    const res = await axios.get(`${baseUrl}/money/weeklyWinner/?portal=${portal}&event_id=${EVENT_ID.BCS_EVENT}`, liveRequestConfig);
    return transformWinnerlistDataArray(res.data,10);
  }

  // for yesterday winner leaderboard
  // http://cms.quizard.live/money/tWinnerApiFrontendYesterday/?event_id=75
  // http://cms.quizard.live/money/tWinnerApiFrontendYesterday/?quizid=34&numberOfWinner=15 
  else if(leaderboardName === 'winner_y_daily'){
    // Approved records are the only public previous-day scoreboard source.
    const res = await getDailyWinnerData('Daily', null, signal, EVENT_ID.DAILY_EVENT);
    return transformQuizardWinnerLeaderboardDataArray(
      (Array.isArray(res) ? res : []).filter((item) => Number(item.event_id) === EVENT_ID.DAILY_EVENT),
      50,
    );
  }
  else if(leaderboardName === 'winner_y_weekly'){
    const res = await getDailyWinnerData('Sports', null, signal, EVENT_ID.WEEKLY_EVENT);
    return transformQuizardWinnerLeaderboardDataArray(res,50);
  }
  else if(leaderboardName === 'winner_y_tournament'){
    const res = await getDailyWinnerData('Tournament', null, signal, EVENT_ID.TOURNAMENT_EVENT);
    return transformQuizardWinnerLeaderboardDataArray(res,40);
  }
  else if(leaderboardName === 'winner_y_bcs'){
    const res = await getDailyWinnerData('BCS', null, signal, EVENT_ID.BCS_EVENT);
    return transformQuizardWinnerLeaderboardDataArray(res,50);
  }
  else{
    return [];
  }
}

export const fetchLeaderboardByLeaderboarName = async (leaderboardName, signal) => {
  // Versioned key prevents an empty response from an older bundle surviving a
  // newly completed daily-winner approval job.
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
  const key = `public:v6:${day}:${leaderboardName}`;
  const cached = getClientCached(key);
  if (cached) return cached;
  const value = await fetchLeaderboardByLeaderboarNameUncached(leaderboardName, signal);
  // Do not cache an empty winner response; the daily freeze job may have just completed.
  return Array.isArray(value) && value.length === 0 ? value : setClientCached(key, value);
};

const fetchCombinedLeaderboardUncached = async (leaderboardName, token, signal) => {
  const eventId = leaderboardName === 'leaderboard_daily' ? EVENT_ID.DAILY_EVENT
    : leaderboardName === 'leaderboard_weekly' ? EVENT_ID.WEEKLY_EVENT
    : leaderboardName === 'leaderboard_tournament' ? EVENT_ID.TOURNAMENT_EVENT
    : leaderboardName === 'leaderboard_bcs' ? EVENT_ID.BCS_EVENT
    : null;

  if (!eventId) return { leaderboard: [], current_user: null };

  if (token) {
    try {
      const config = { signal, timeout: 10000, headers: { Authorization: `Token ${token}` } };
      const response = await axios.get(`${baseUrl}/api/participantLeaderboard?portal=${portal}&event_id=${eventId}`, config);
      const participantLeaderboard = Array.isArray(response.data?.leaderboard) ? response.data.leaderboard : [];
      // The first ranked player is not necessarily the authenticated player.
      // A null current_user means this account has no entry in today's board.
      const currentUser = response.data?.current_user ?? null;

      if (Object.prototype.hasOwnProperty.call(response.data || {}, 'current_user')) {
        return {
          leaderboard: participantLeaderboard,
          current_user: currentUser,
        };
      }

      // If participant endpoint returned only the current user, fetch the full public leaderboard
      const fallbackConfig = signal ? { signal, timeout: 10000 } : { timeout: 10000 };
      const publicResponse = await axios.get(`${baseUrl}/api/leaderboard?portal=${portal}&event_id=${eventId}`, fallbackConfig);
      const publicLeaderboard = Array.isArray(publicResponse.data) ? publicResponse.data : (Array.isArray(publicResponse.data?.leaderboard) ? publicResponse.data.leaderboard : []);

      return {
        leaderboard: publicLeaderboard,
        current_user: currentUser,
      };
    } catch (err) {
      if (axios.isCancel(err) || err?.name === "CanceledError" || err?.code === "ERR_CANCELED" || signal?.aborted) {
        throw err;
      }
      if (err?.response?.status !== 401) {
        console.warn("Participant leaderboard request failed, falling back to public leaderboard:", err?.message);
      }
    }
  }

  const fallbackConfig = signal ? { signal, timeout: 10000 } : { timeout: 10000 };
  const response = await axios.get(`${baseUrl}/api/leaderboard?portal=${portal}&event_id=${eventId}`, fallbackConfig);

  return {
    leaderboard: Array.isArray(response.data) ? response.data : (Array.isArray(response.data?.leaderboard) ? response.data.leaderboard : []),
    current_user: null,
  };
};


export const fetchCombinedLeaderboard = async (leaderboardName, token, signal) => {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
  const key = `combined:v2:${day}:${token || "public"}:${leaderboardName}`;
  const cached = getClientCached(key);
  if (cached) return cached;
  const value = await fetchCombinedLeaderboardUncached(leaderboardName, token, signal);
  return setClientCached(key, value);
};



export async function getDailyWinnerData(serviceType, category = null, signal, eventId = null) {
  const eventQuery = eventId ? `?portal=${portal}&event_id=${eventId}` : `?portal=${portal}`;
  const API_URL = `${baseUrl}/money/dailyAllWinnerDataAPIView${eventQuery}`;
  const STORAGE_KEY = `dailyWinnerData:v3:${eventId ?? "all"}`;
  const cached = sessionStorage.getItem(STORAGE_KEY);

  if (cached) {
    const parsed = JSON.parse(cached);
    const now = new Date();
    const cacheTime = new Date(parsed.timestamp);
    const isSameDay =
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(now) ===
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date(parsed.date));
    const diffMinutes = (now - cacheTime) / 1000 / 60;

    if (isSameDay && diffMinutes < 2 && Array.isArray(parsed.data) && parsed.data.length > 0) {
      return filterAndSort(parsed.data, serviceType, category);
    }
  }

  // ❌ No valid cache → Fetch new data
  try {
    const response = await axios.get(API_URL, signal ? { signal } : {});
    const data = response.data;

    if (data?.message === "No records found") {
      return [];
    }

    // Cache only non-empty winner data. Empty responses become stale as soon
    // as a player completes a new quiz.
    if (Array.isArray(data) && data.length > 0) {
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          data,
          timestamp: new Date().toISOString(),
          date: new Date().toISOString(),
        })
      );
    }

    return filterAndSort(data, serviceType, category);
  } catch (error) {
    // Tab changes intentionally abort the previous request. This is normal
    // control flow, not a failed winner API request.
    if (axios.isCancel(error) || error?.code === 'ERR_CANCELED' || error?.name === 'CanceledError' || signal?.aborted) {
      throw error;
    }
    console.error("Error fetching daily winner data:", error);
    throw error;
  }
}

// 🔹 Helper: filter & sort
function filterAndSort(data, serviceType, category) {
  if (!Array.isArray(data)) {
    return [];
  }
  let filtered = data.filter((item) => String(item.service_type ?? '').toLowerCase() === String(serviceType).toLowerCase());

  if (category !== null) {
    filtered = filtered.filter((item) => item.category === category);
  }

  return filtered.sort((a, b) => a.serial_no - b.serial_no);
}
