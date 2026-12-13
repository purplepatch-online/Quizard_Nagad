import clientFetch from '@/lib/clientFetch';
import { baseUrl } from '../../context/DataContext.js';

export const isPlayerHasFreePlayData = async (msisdn,token) => {
  if(!msisdn) return false;
  const res = await clientFetch.get(`${baseUrl}/money/playerFreeQuizData/?msisdn=${msisdn}`, { headers: { Authorization: `Token ${token}` } });
  let dataArray = Array.isArray(res.data) ? res.data : [];
  return dataArray.length > 0;
}