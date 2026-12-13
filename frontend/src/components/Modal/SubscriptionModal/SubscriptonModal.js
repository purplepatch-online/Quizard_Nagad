"use client";

import { useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import SubscriptionFeedback from "../SubscriptionFeedback";
import ArcadeSuccess from "../../Arcade/ArcadeSuccess";
import GameOver from "../../Arcade/GameOver";
import { dataContext } from "../../../context/DataContext.js";
import { readSubscriptionCheckout, verifySubscriptionCheckout } from "../../../services/subscriptionVerification";
import activityLogSubmission from "../../../helper/activitylog";
import { trackGAdsEvent } from "../../../helper/gadsEvent";
import { queueMetaPurchaseTracking } from "../../../helper/metaPurchaseTracking";
import trackTikTokEvent from "../../../helper/tiktokPixelEvent";
import trackSnapEvent from "../../../helper/snapPixelEvent";
import MetaGuestProfileSetup from './MetaGuestProfileSetup';
import trackFBEvent from '../../../helper/metaPixelEvent';

export default function SubscriptionModal({
  showSubscriptionModal, setShowSubscriptionModal, searchParams, setSearchParams,
}) {
  const router = useRouter();
  const { token, setToken, playerData, setPlayerData } = useContext(dataContext);
  const [checkout] = useState(() => {
    let storedCheckout = null;
    try {
      if (typeof window !== 'undefined') storedCheckout = window.localStorage.getItem('subscription_checkout');
    } catch { /* The authenticated callback also carries the checkout identity. */ }
    return readSubscriptionCheckout(searchParams, storedCheckout);
  });
  const [status, setStatus] = useState("verifying");
  const [attempt, setAttempt] = useState(0);
  const [guestProfileSkipped, setGuestProfileSkipped] = useState(false);
  const skipGuestProfile = useCallback(() => setGuestProfileSkipped(true), []);

  useEffect(() => {
    if (!showSubscriptionModal) return;
    if (!token || !checkout.service) {
      setStatus("error");
      return;
    }
    const controller = new AbortController();
    let timer;
    let snapTimer;
    queueMetaPurchaseTracking(checkout);
    function sendSnapPurchase(retries = 20) {
      const purchase = checkout.snapPurchase;
      if (controller.signal.aborted || !purchase?.eventId) return;
      const key = `snap_purchase_${purchase.eventId}`;
      try {
        if (sessionStorage.getItem(key)) return;
        const price = Number(purchase.value);
        const properties = {
          price: Number.isFinite(price) ? price.toFixed(2) : '',
          currency: purchase.currency,
          transaction_id: purchase.order_id,
          item_ids: purchase.content_ids,
          item_category: purchase.content_category,
        };
        if (Number.isFinite(price) && price > 0
          && trackSnapEvent(purchase.eventName || 'PURCHASE', properties, purchase.eventId)) {
          sessionStorage.setItem(key, 'true');
        } else if (retries > 0) {
          snapTimer = setTimeout(() => sendSnapPurchase(retries - 1), 250);
        }
      } catch { /* Tracking cannot interrupt a confirmed payment. */ }
    }
    setStatus("verifying");
    async function verify(remaining = 3) {
      try {
        const profile = await verifySubscriptionCheckout(token, checkout, controller.signal);
        if (controller.signal.aborted) return;
        if (!profile) {
          if (remaining > 0) timer = setTimeout(() => verify(remaining - 1), 2000);
          else setStatus("pending");
          return;
        }
        setPlayerData(profile);
        setStatus("success");
        sendSnapPurchase();
        if (checkout.adPurchase?.eventId) {
          const key = `tiktok_purchase_${checkout.adPurchase.eventId}`;
          try {
            if (!localStorage.getItem(key)) {
              trackTikTokEvent('Purchase', checkout.adPurchase, checkout.adPurchase.eventId);
              trackTikTokEvent('Subscribe', checkout.adPurchase, checkout.adPurchase.eventId);
              localStorage.setItem(key, 'true');
            }
          } catch { /* Tracking must not interrupt successful checkout. */ }
        }
        // Callback URL visits alone must not generate successful subscription events.
        const trackingKey = `subscription_verified_${checkout.subscriptionRequestId || checkout.serviceType}`;
        if (!sessionStorage.getItem(trackingKey)) {
          sessionStorage.setItem(trackingKey, "true");
          activityLogSubmission(`subscription_success-${checkout.serviceType}`);
          trackGAdsEvent("subscribe", {
            event_category: "nagad-subscription", event_label: checkout.serviceType,
          });
        }
      } catch {
        if (!controller.signal.aborted) setStatus("error");
      }
    }
    void verify();
    return () => {
      controller.abort();
      clearTimeout(timer);
      clearTimeout(snapTimer);
    };
  }, [token, attempt, showSubscriptionModal, checkout, setPlayerData]);

  function close() {
    setShowSubscriptionModal(false);
    const cleanParams = new URLSearchParams(searchParams.toString());
    for (const key of ["status", "reference", "subscription_request_id"]) cleanParams.delete(key);
    setSearchParams(cleanParams);
    if (status === "success") localStorage.removeItem("subscription_checkout");
  }

  function play() {
    if (status !== "success" || !checkout.service) return;
    localStorage.removeItem("subscription_checkout");
    setShowSubscriptionModal(false);
    // Profile flags have already been refreshed and verified for this event.
    router.replace(`/quiz?eventId=${checkout.service.eventId}`);
  }

  if (showSubscriptionModal && !guestProfileSkipped && status === 'success' && checkout.serviceType === 'BCS' && /^20\d{8}$/.test(playerData?.msisdn || playerData?.username || '')) {
    return <MetaGuestProfileSetup requestId={checkout.subscriptionRequestId} onClose={close} onNotRequired={skipGuestProfile} onDone={result => {
      try {
        localStorage.setItem('AuthToken', result.token);
        localStorage.setItem('user_msisdn', result.msisdn);
      } catch { /* The server cookie still preserves the paired login. */ }
      setPlayerData(previous => ({ ...previous, msisdn: result.msisdn, username: result.msisdn, name: result.name }));
      setToken(result.token);
      try { trackFBEvent('CompleteRegistration', {}, `registration-${checkout.subscriptionRequestId}`); } catch { /* Tracking is optional. */ }
    }}/>;
  }
  if (!showSubscriptionModal) return null;
  if (status === "success" && checkout.service) {
    // 3 s popup, then straight into the game (the server already confirmed the payment).
    return <ArcadeSuccess
      serviceName={checkout.service.name}
      href={`/quiz?eventId=${checkout.service.eventId}`}
      onPlay={() => { try { localStorage.removeItem("subscription_checkout"); } catch { /* ignore */ } }}
    />;
  }
  if (status === "pending" || status === "error") {
    return <GameOver
      variant="pending"
      onCheckAgain={() => setAttempt(value => value + 1)}
      onHome={() => { close(); router.replace("/"); }}
    />;
  }
  return <SubscriptionFeedback
    open={showSubscriptionModal}
    status={status}
    serviceName={checkout.service?.name}
    onPlay={play}
    onRetry={() => setAttempt(value => value + 1)}
    onClose={close}
  />;
}
