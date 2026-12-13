"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import {
  captureRedditAttribution,
} from "../../helper/redditAttribution";

const REDDIT_PIXEL_ID = process.env.NEXT_PUBLIC_REDDIT_PIXEL_ID || "a2_jrcruzos0yum";

function ensureRedditPixel() {
  if (typeof window === "undefined") return null;

  if (!window.rdt) {
    (function (w, d) {
      if (w.rdt) return;
      const pixel = function (...args) {
        if (pixel.sendEvent) pixel.sendEvent.apply(pixel, args);
        else pixel.callQueue.push(args);
      };
      pixel.callQueue = [];
      w.rdt = pixel;

      const script = d.createElement("script");
      script.src = `https://www.redditstatic.com/ads/pixel.js?pixel_id=${encodeURIComponent(REDDIT_PIXEL_ID)}`;
      script.async = true;
      const firstScript = d.getElementsByTagName("script")[0];
      firstScript.parentNode.insertBefore(script, firstScript);
    })(window, document);

    window.rdt("init", REDDIT_PIXEL_ID);
  }

  return window.rdt;
}

function isCampaignOrGamePage(pathname, query) {
  return /^\/campaign(?:\d+)?(?:\/|$)/i.test(pathname) ||
    /^\/tournaments?(?:\/|$)/i.test(pathname) ||
    /^\/quiz(?:\/|$)/i.test(pathname) ||
    (pathname === "/" && new URLSearchParams(query).has("qcid"));
}

function isPaymentReturn(query) {
  const params = new URLSearchParams(query);
  return ["reference", "paymentId", "subscriptionRequestId", "subscription_request_id", "bkashSubscriptionStatus"]
    .some((key) => params.has(key));
}

export default function RedditPixelTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lastPageKey = useRef("");
  const query = searchParams?.toString() || "";

  useEffect(() => {
    captureRedditAttribution();
    if (pathname?.startsWith('/admin')) return;

    const pageKey = `${pathname || "/"}?${query}`;
    if (lastPageKey.current === pageKey) return;
    lastPageKey.current = pageKey;

    const pixel = ensureRedditPixel();
    if (!pixel) return;

    // Explicit route tracking is needed because Next.js navigates without a full reload.
    // Avoid sending gateway return URLs and their transaction identifiers to Reddit.
    if (!isPaymentReturn(query)) pixel("track", "PageVisit");
    if (isCampaignOrGamePage(pathname || "/", query)) {
      pixel("track", "ViewContent");
    }
  }, [pathname, query]);

  return null;
}
