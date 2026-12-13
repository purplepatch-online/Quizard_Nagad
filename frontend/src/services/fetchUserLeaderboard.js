import axios from "axios";
import { baseUrl } from '../context/DataContext.js';

export const fetchUserLeaderboard = async (token, eventId, signal) => {
  try {
    const headers = token ? { Authorization: `Token ${token}` } : {};
    const eventQuery = eventId ? `&event_id=${eventId}` : '';
    const res = await axios.get(`${baseUrl}/api/participantProfile/user_leaderboard?portal=15${eventQuery}`, {
      headers,
      signal,
      timeout: 15000,
    });
    return res.data;
  } catch (err) {
    console.warn('[UserLeaderboard API]:', err?.response?.data || err.message);
    return null;
  }
};
