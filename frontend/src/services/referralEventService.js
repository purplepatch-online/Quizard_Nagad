import clientFetch from '@/lib/clientFetch';
import { baseUrl, portal } from '../context/DataContext.js';

function authConfig(token, signal) {
  return {
    signal,
    cache: 'no-store',
    headers: { Authorization: `Token ${token}` },
  };
}

function assertToken(token) {
  if (!token) throw new Error('Authentication is required');
}

/**
 * Gets the server-calculated event price. The response is display data only;
 * subscription checkout recalculates the amount before requesting payment.
 */
export async function fetchReferralEventPrice(token, eventId, basePrice, signal) {
  assertToken(token);
  if (!Number.isInteger(Number(eventId)) || Number(basePrice) < 0) {
    throw new Error('Invalid event pricing request');
  }

  const campaign = typeof window === 'undefined' ? {} : {
    qcid: sessionStorage.getItem('cid') || undefined,
    campaign_visit_id: sessionStorage.getItem('campaign_visit_id') || undefined,
  };
  const { data } = await clientFetch.get(
    `${baseUrl}/api/referral/events/${Number(eventId)}/price`,
    { ...authConfig(token, signal), params: { portal, ...campaign } }
  );
  return data;
}

/**
 * Legacy entry endpoint. The backend requires verified subscription checkout and
 * rejects calls that attempt to manufacture a purchase without payment.
 */
export async function purchaseReferralEvent(token, eventId, basePrice, transactionId, signal) {
  assertToken(token);
  if (!Number.isInteger(Number(eventId)) || Number(basePrice) < 0) {
    throw new Error('Invalid event purchase request');
  }

  const { data } = await clientFetch.post(
    `${baseUrl}/api/referral/events/${Number(eventId)}/purchase`,
    null,
    {
      ...authConfig(token, signal),
      params: {
        basePrice,
        portal,
        ...(transactionId ? { transactionId } : {}),
      },
    }
  );
  return data;
}

