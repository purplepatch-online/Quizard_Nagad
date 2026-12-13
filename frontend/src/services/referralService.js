import clientFetch from '@/lib/clientFetch';
import { baseUrl, portal } from '@/context/DataContext';

export async function fetchReferralSummary(token, signal) {
  if (!token) return null;
  const response = await clientFetch.get(`${baseUrl}/api/referral/summary`, {
    params: { portal }, headers: { Authorization: `Token ${token}` },
    cache: 'no-store', signal, timeout: 15000,
  });
  if (!response.data || !Array.isArray(response.data.referrals)) throw new Error('Invalid referral summary');
  return response.data;
}
