import clientFetch from '@/lib/clientFetch';
import { baseUrl, portal } from '../context/DataContext.js';

export const fetchPaymentHistory = async (token) => {
  const res = await clientFetch.get(`${baseUrl}/paymentHistotyApi/?portal=${portal}`, {
    headers: { Authorization: `Token ${token}` }
  });
  return res.data;
}