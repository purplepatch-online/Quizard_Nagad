'use client';

import { useContext, useEffect, useState } from 'react';
import { dataContext } from '../../context/DataContext';
import { fetchConfirmedMetaPurchase } from '../../services/subscriptionVerification';
import trackFBEvent from '../../helper/metaPixelEvent';
import { META_PURCHASE_PENDING_EVENT, pollConfirmedMetaPurchase,
  readPendingMetaPurchases, savePendingMetaPurchases } from '../../helper/metaPurchaseTracking';

export default function MetaPurchaseTracker() {
  const { token } = useContext(dataContext);
  const [pending, setPending] = useState([]);
  useEffect(() => {
    let storage;
    try { storage = window.sessionStorage; } catch { /* Storage is optional. */ }
    setPending(previous => {
      const combined = [...readPendingMetaPurchases(storage), ...previous];
      return [...new Map(combined.map(entry => [entry.subscriptionRequestId, entry])).values()];
    });
    const queued = ({ detail }) => setPending(previous => [...previous.filter(entry =>
      entry.subscriptionRequestId !== detail.subscriptionRequestId), detail]);
    window.addEventListener(META_PURCHASE_PENDING_EVENT, queued);
    return () => window.removeEventListener(META_PURCHASE_PENDING_EVENT, queued);
  }, []);

  useEffect(() => {
    if (!token || !pending.length) return;
    const controller = new AbortController();
    let storage;
    try { storage = window.sessionStorage; } catch { /* Storage is optional. */ }
    for (const entry of pending) {
      void pollConfirmedMetaPurchase({ entry, storage, signal: controller.signal,
        fetchPurchase: (checkout, signal) => fetchConfirmedMetaPurchase(token, checkout, signal),
        track: trackFBEvent,
      }).then(result => {
        if (controller.signal.aborted || result === 'cancelled') return;
        setPending(previous => {
          const remaining = previous.filter(item => item.subscriptionRequestId !== entry.subscriptionRequestId);
          savePendingMetaPurchases(remaining, storage);
          return remaining;
        });
      });
    }
    return () => controller.abort();
  }, [token, pending]);
  return null;
}
