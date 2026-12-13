import clientFetch from '@/lib/clientFetch';
import { baseUrl } from '../../context/DataContext.js';

export const isPlayerHasTournamentPlayData = async (msisdn, token) => {
  if(!msisdn) return false;
  const res = await clientFetch.get(`${baseUrl}/money/getUserDailyQuizExceptTournamentLeaderboardData/?msisdn=${msisdn}`, { headers: { Authorization: `Token ${token}` } });
  let dataArray = Array.isArray(res.data) ? res.data : [];
  let playData = dataArray.find(item => item.msisdn === msisdn);
  return playData !== undefined;
}