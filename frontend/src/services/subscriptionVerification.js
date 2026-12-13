import clientFetch from '@/lib/clientFetch';
import { baseUrl, portal } from '../context/DataContext.js';

export const subscriptionServices = {
  Daily: { name: 'ইসলামিক কুইজ চ্যালেঞ্জ', eventId: 34, flag: 'isSubscribe' },
  Sports: { name: 'স্পোর্টস কুইজ অ্যারেনা', eventId: 75, flag: 'isSubscribeSports' },
  Tournament: { name: 'কুইজ টুর্নামেন্ট', eventId: 150, flag: 'isSubscribeTournament' },
  BCS: { name: 'মাইন্ড মাস্টার্স কুইজ', eventId: 149, flag: 'isSubscribeBcs' },
};

export function readSubscriptionCheckout(params, storedValue) {
  let stored = {};
  try { stored = JSON.parse(storedValue || '{}') || {}; } catch { /* Invalid browser storage. */ }
  const serviceType = params.get('service_type') || stored.serviceType;
  const storedMatches = stored.serviceType === serviceType;
  return {
    serviceType,
    subscriptionRequestId: params.get('subscription_request_id')
      || (storedMatches ? stored.subscriptionRequestId : null),
    service: subscriptionServices[serviceType] || null,
  };
}

export async function verifySubscriptionCheckout(token, checkout, signal) {
  if (!token) throw new Error('Authentication is required');
  if (!checkout.service) throw new Error('Unknown subscription service');
  const config = { signal, headers: { Authorization: `Token ${token}` }, cache: 'no-store' };
  const { data } = await clientFetch.post(`${baseUrl}/subscription/verify/`, {
    service_type: checkout.serviceType,
    subscription_request_id: checkout.subscriptionRequestId || null,
  }, config);
  if (data?.isSubscribe !== true) return null;
  checkout.adPurchase = data.adPurchase || null;
  checkout.metaPurchase = data.metaPurchase || null;
  checkout.snapPurchase = data.snapPurchase || null;
  // Wait for the authoritative profile before enabling Play. Never set a
  // subscription flag merely from a callback URL or browser storage.
  const response = await clientFetch.get(
    `${baseUrl}/api/clients/participant_profile_only/?portal=${portal}`, config);
  const profile = response.data?.[0];
  if (!profile?.id || profile[checkout.service.flag] !== true) return null;
  return profile;
}

export async function fetchConfirmedMetaPurchase(token, checkout, signal) {
  if (!token || !checkout.subscriptionRequestId) return null;
  const { data } = await clientFetch.post(`${baseUrl}/subscription/verify/`, {
    service_type: checkout.serviceType,
    subscription_request_id: checkout.subscriptionRequestId,
  }, { signal, timeout: 10000, headers: { Authorization: `Token ${token}` }, cache: 'no-store' });
  // Confirmed payment metadata is authoritative even after access is cancelled.
  return data?.metaPurchase || null;
}
