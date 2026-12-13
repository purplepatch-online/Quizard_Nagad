"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const PIXEL_ID = process.env.NEXT_PUBLIC_SNAP_PIXEL_ID;

function getSnapPhoneNumber() {
  if (typeof window === "undefined") return "";

  let storedPhone = "";
  try {
    storedPhone = window.localStorage.getItem("user_msisdn") || "";
  } catch {
    return "";
  }

  const digits = storedPhone.replace(/\D/g, "");
  if (digits.length === 10 && /^1[3-9]\d{8}$/.test(digits)) {
    return `+880${digits}`;
  }
  if (digits.length === 11 && /^01[3-9]\d{8}$/.test(digits)) {
    return `+88${digits}`;
  }
  if (digits.length === 13 && /^8801[3-9]\d{8}$/.test(digits)) {
    return `+${digits}`;
  }
  return "";
}

function initializeSnapPixel() {
  if (typeof window === "undefined" || !PIXEL_ID) return null;

  if (!window.snaptr) {
    const snaptr = function () {
      if (snaptr.handleRequest) {
        snaptr.handleRequest.apply(snaptr, arguments);
      } else {
        snaptr.queue.push(arguments);
      }
    };

    snaptr.queue = [];
    window.snaptr = snaptr;

    const script = document.createElement("script");
    script.async = true;
    script.src = "https://sc-static.net/scevent.min.js";
    document.head.appendChild(script);
  }

  if (window.__quizardSnapPixelId !== PIXEL_ID) {
    window.__quizardSnapPixelId = PIXEL_ID;
    window.__quizardSnapPixelUserPhone = undefined;
  }

  // Quizard collects mobile numbers. Snap Pixel hashes this identifier; never
  // send a placeholder or infer email, name, or postal-code data.
  const phoneNumber = getSnapPhoneNumber();
  if (window.__quizardSnapPixelUserPhone !== phoneNumber) {
    const userData = phoneNumber ? { user_phone_number: phoneNumber } : {};
    window.snaptr("init", PIXEL_ID, userData);
    window.__quizardSnapPixelUserPhone = phoneNumber;
  }

  return window.snaptr;
}

export default function SnapPixelTracker() {
  const pathname = usePathname();
  const lastTrackedPath = useRef("");

  useEffect(() => {
    if (!PIXEL_ID || pathname?.startsWith('/admin')) return;

    const snaptr = initializeSnapPixel();
    const currentPath = pathname || "/";

    if (snaptr && lastTrackedPath.current !== currentPath) {
      lastTrackedPath.current = currentPath;
      snaptr("track", "PAGE_VIEW");
    }
  }, [pathname]);

  return null;
}
