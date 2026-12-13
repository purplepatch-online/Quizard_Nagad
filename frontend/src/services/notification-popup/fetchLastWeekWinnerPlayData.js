import clientFetch from '@/lib/clientFetch';
import { baseUrl } from '../../context/DataContext.js';

export const isPlayerHasLastWeekWinnerPlayData = async (msisdn,token) => {
  if(!msisdn) return false;
  const res = await clientFetch.get(`${baseUrl}/money/weeklyWinnerByUserNData/?msisdn=${msisdn}`, { headers: { Authorization: `Token ${token}` } });
  let dataArray = Array.isArray(res.data) ? res.data : [];
  let playData = dataArray.filter(item => item.msisdn === msisdn);
  playData = dataArray.filter(item => item.msisdn === msisdn && [34, 75, 149, 150].includes(item.event_id));
  if(playData.length === 0) return false;
  let eventId = parseInt(playData[0].event_id);
  let redirectPath = eventId === 34 ? "?active=quiz_weekly" : eventId === 75 ? "?active=sports_weekly" : eventId === 149 ? "?active=bcs_weekly" : "?active=tournament_weekly";
  return redirectPath;
}