import clientFetch from '@/lib/clientFetch';
import { baseUrl } from '../../context/DataContext.js';
// https://cms.quizard.live/money/getMidWeekLeaderboardData/?sdate=2025-11-03&msisdn=1718946715
export const isPlayerHasMidWeekWinnerPlayData = async (msisdn,token) => {
  if(!msisdn) return false;
  const today = new Date();
  let checkDay = today.getDay();
  if (checkDay !== 6 && checkDay !== 0) return false;
  let sdate = today.toISOString().split('T')[0];
  const res = await clientFetch.get(`${baseUrl}/money/getMidWeekLeaderboardData/?sdate=${sdate}&msisdn=${msisdn}`, { headers: { Authorization: `Token ${token}` } });
  let dataArray = Array.isArray(res.data) ? res.data : [];
  let playData = dataArray.filter(item => item.msisdn === msisdn && [34, 75, 149, 150].includes(item.event_id));
  if(playData.length === 0) return false;
  let eventId = parseInt(playData[0].event_id);
  let redirectPath = eventId === 34 ? "?active=quiz_weekly" : eventId === 75 ? "?active=sports_weekly" : eventId === 149 ? "?active=bcs_weekly" : "?active=tournament_weekly";
  return {score: playData[0].total_right_count, redirectPath};
}