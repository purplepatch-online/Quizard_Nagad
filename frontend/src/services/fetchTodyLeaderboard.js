import clientFetch from '@/lib/clientFetch';
import { baseUrl, portal } from '../context/DataContext.js';

export const fetchTodyLeaderboard = async (eventId) => {
  if(!eventId) return [];
  const res = await clientFetch.get(`${baseUrl}/api/leaderboard/?portal=${portal}&event_id=${eventId}`);
  return res.data;
}