import clientFetch from '@/lib/clientFetch';
import { baseUrl } from '../context/DataContext.js';

export const fetchXpCatalog = async (token, portal = 15, eventId = null) => {
  if (!token) return null;

  const params = {
    portal,
    _: Date.now(),
  };
  if (eventId) {
    params.event_id = eventId;
  }

  const res = await clientFetch.get(`${baseUrl}/api/xp/catalog`, {
    headers: {
      Authorization: `Token ${token}`,
      "Cache-Control": "no-cache",
    },
    params,
  });
  return res.data;
};

export const redeemExtraRound = async (token, portalId = 15, eventId = 150) => {
  if (!token) throw new Error("অনুগ্রহ করে প্রথমে লগইন করুন।");

  const res = await clientFetch.post(
    `${baseUrl}/api/xp/redeem/extra-round`,
    {
      portalId,
      eventId,
    },
    {
      headers: {
        Authorization: `Token ${token}`,
        "Content-Type": "application/json",
      },
    }
  );
  return res.data;
};

export const redeemStreakRepair = async (token, portalId = 15, targetDate) => {
  if (!token) throw new Error("অনুগ্রহ করে প্রথমে লগইন করুন।");
  if (!targetDate) throw new Error("তারিখ প্রদান করা আবশ্যক।");

  const res = await clientFetch.post(
    `${baseUrl}/api/xp/redeem/streak-repair`,
    {
      portalId,
      targetDate,
    },
    {
      headers: {
        Authorization: `Token ${token}`,
        "Content-Type": "application/json",
      },
    }
  );
  return res.data;
};
