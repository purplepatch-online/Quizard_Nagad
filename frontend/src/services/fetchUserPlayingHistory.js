import clientFetch from '@/lib/clientFetch';
import { baseUrl } from '../context/DataContext.js';

export const fetchUserPlayingHistory = async (token, eventId) => {
  const eventQuery = eventId ? `&event_id=${encodeURIComponent(eventId)}` : '';
  const res = await clientFetch.get(`${baseUrl}/api/participantProfile/playing_history/?portal=15${eventQuery}`, {
    headers: { Authorization: `Token ${token}` }
  });
  return res.data;
}
