const QUEUE_KEY = 'meta_pending_purchases_v1';
const sentIds = new Set();
export const META_PURCHASE_PENDING_EVENT = 'quizard:meta-purchase-pending';

export function readPendingMetaPurchases(storage, now = Date.now()) {
  try {
    const entries = JSON.parse(storage?.getItem(QUEUE_KEY) || '[]');
    return Array.isArray(entries) ? entries.filter(entry =>
      typeof entry?.subscriptionRequestId === 'string' && entry.subscriptionRequestId
      && typeof entry.serviceType === 'string' && Number.isFinite(entry.expiresAt)
      && entry.expiresAt > now).slice(-5) : [];
  } catch { return []; }
}

export function savePendingMetaPurchases(entries, storage) {
  try { storage?.setItem(QUEUE_KEY, JSON.stringify(entries)); } catch { /* Storage is optional. */ }
}

export function queueMetaPurchaseTracking(checkout) {
  if (typeof window === 'undefined' || !checkout.subscriptionRequestId || !checkout.serviceType) return;
  let storage;
  try { storage = window.sessionStorage; } catch { /* Track in memory if storage is blocked. */ }
  const entries = readPendingMetaPurchases(storage);
  const entry = entries.find(item => item.subscriptionRequestId === checkout.subscriptionRequestId)
    || { subscriptionRequestId: checkout.subscriptionRequestId, serviceType: checkout.serviceType,
      expiresAt: Date.now() + 5 * 60 * 1000 };
  savePendingMetaPurchases([...entries.filter(item => item.subscriptionRequestId !== entry.subscriptionRequestId), entry], storage);
  window.dispatchEvent(new CustomEvent(META_PURCHASE_PENDING_EVENT, { detail: entry }));
}

function pause(ms, signal) {
  return new Promise(resolve => {
    if (signal?.aborted) return resolve();
    const done = () => { clearTimeout(timer); signal?.removeEventListener('abort', done); resolve(); };
    const timer = setTimeout(done, ms);
    signal?.addEventListener('abort', done, { once: true });
  });
}

// Entitlement and payment confirmation are separate. Only server Purchase
// metadata authorizes a Pixel event; subscription access alone never does.
export async function pollConfirmedMetaPurchase({ entry, fetchPurchase, track, storage, signal,
  wait = pause, now = Date.now, maxAttempts = 100 }) {
  let purchase;
  for (let attempt = 0; attempt < maxAttempts && now() < entry.expiresAt; attempt++) {
    if (signal?.aborted) return 'cancelled';
    try {
      purchase ||= await fetchPurchase(entry, signal);
      if (signal?.aborted) return 'cancelled';
      if (purchase?.eventId) {
        const { eventId, ...properties } = purchase;
        const key = `meta_purchase_${eventId}`;
        let stored = false;
        try { stored = Boolean(storage?.getItem(key)); } catch { /* Use in-memory dedup. */ }
        if (stored || sentIds.has(eventId)) return 'sent';
        if (track('Purchase', properties, eventId)) {
          sentIds.add(eventId);
          try { storage?.setItem(key, 'true'); } catch { /* Use in-memory dedup. */ }
          return 'sent';
        }
      }
    } catch (error) {
      if (signal?.aborted) return 'cancelled';
      if ([401, 403].includes(error?.status || error?.response?.status)) return 'unauthorized';
      // A temporary verification/network failure does not invalidate payment.
    }
    if (attempt + 1 < maxAttempts) await wait(Math.min(3000, entry.expiresAt - now()), signal);
  }
  return 'expired';
}
