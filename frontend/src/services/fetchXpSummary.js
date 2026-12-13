import clientFetch from '@/lib/clientFetch';
import { baseUrl } from '../context/DataContext.js';

export const fetchXpSummary = async (token, portal = 15) => {
  if (!token) return null;

  const res = await clientFetch.get(`${baseUrl}/api/participantProfile/xp_summary`, {
    headers: {
      Authorization: `Token ${token}`,
      "Cache-Control": "no-cache"
    },
    params: {
      portal,
      _: Date.now()
    }
  });
  return res.data;
};

export const fetchActivityHistory = async (token, year, month = null, portal = 15, signal) => {
  if (!token) return null;

  const params = {
    year: year ?? new Date().getFullYear(),
    portal,
    _: Date.now()
  };
  if (month !== null && month !== undefined && month !== "all") {
    params.month = parseInt(month, 10) + 1; // 0-based to 1-based (Jan = 1, Sep = 9)
  }

  const res = await clientFetch.get(`${baseUrl}/api/participantProfile/daily_activity`, {
    headers: {
      Authorization: `Token ${token}`,
      "Cache-Control": "no-cache"
    },
    params,
    signal
  });
  return res.data;
};
