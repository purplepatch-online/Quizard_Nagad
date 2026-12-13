"use client";

import { useEffect } from "react";

/**
 * Registers the service worker (public/sw.js) on load.
 * A registered service worker + linked manifest are prerequisites for the
 * browser to fire `beforeinstallprompt` (web app install), and this also
 * lets `navigator.serviceWorker.ready` resolve for push notifications.
 */
export default function SwRegister() {
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;

    navigator.serviceWorker.register("/sw.js").catch((error) => {
      console.error("Service worker registration failed:", error);
    });
  }, []);

  return null;
}
