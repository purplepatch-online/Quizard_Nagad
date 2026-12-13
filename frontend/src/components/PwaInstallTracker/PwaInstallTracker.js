"use client";

import { useEffect } from "react";
import activityLogSubmission from "../../helper/activitylog";
import analyticEvent from "../../helper/gaEvent";

/**
 * Tracks browser web-app install for the native install flow (no custom UI).
 *
 * - `beforeinstallprompt`: the browser is offering install (install available).
 *   We do NOT preventDefault, so the browser keeps its native install UI.
 * - `appinstalled`: the install completed — the definitive success signal for
 *   all install paths (address-bar icon, browser menu, etc.).
 *
 * Both are logged to the backend via activityLogSubmission and to GA4 (through
 * GTM) via analyticEvent. msisdn is resolved inside activityLogSubmission from
 * the stored user_msisdn when the user is logged in.
 */
export default function PwaInstallTracker() {
  useEffect(() => {
    const handleBeforeInstallPrompt = () => {
      // Keep the browser's native install UI (no preventDefault). Log once per session.
      if (sessionStorage.getItem("pwa_install_available_logged")) return;
      sessionStorage.setItem("pwa_install_available_logged", "true");

      activityLogSubmission("pwa_install_available");
      analyticEvent("pwa-install", "install-available");
    };

    const handleAppInstalled = () => {
      // Guard so a completed install is counted once.
      if (localStorage.getItem("pwa_install_logged")) return;
      localStorage.setItem("pwa_install_logged", "true");

      activityLogSubmission("pwa_install_success");
      analyticEvent("pwa-install", "install-success");
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  return null;
}
