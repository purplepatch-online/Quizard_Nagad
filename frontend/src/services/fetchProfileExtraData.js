import clientFetch from '@/lib/clientFetch';
import { baseUrl } from '../context/DataContext.js';

export const fetchProfileExtraData = async (token) => {
  const res = await clientFetch.get(`${baseUrl}/profileSummeryOneApi/?portal=15`, {
    headers: { Authorization: `Token ${token}` }
  });
  return res.data;
}