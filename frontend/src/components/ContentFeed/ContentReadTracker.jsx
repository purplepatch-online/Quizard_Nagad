"use client";

import { useEffect } from "react";
const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || "https://cms.quizard.live";
let ephemeralVisitorId;

export default function ContentReadTracker({ slug }) {
  useEffect(() => {
    if (!slug) return;
    let visitorId;
    try {
      visitorId = localStorage.getItem("quizard-content-reader");
      if (!visitorId) {
        visitorId = crypto.randomUUID();
        localStorage.setItem("quizard-content-reader", visitorId);
      }
    } catch {
      ephemeralVisitorId ||= crypto.randomUUID();
      visitorId = ephemeralVisitorId;
    }
    let stopped = false, timer, attempts = 0;
    const record = async () => {
      attempts++;
      try {
        const response = await fetch(`${BASE_URL}/api/v1/content/${encodeURIComponent(slug)}/read`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ visitorId }), keepalive: true,
        });
        if (response.ok || (response.status >= 400 && response.status < 500 && response.status !== 429)) return;
      } catch { /* Retry transient failures with the same deduplication identity. */ }
      if (!stopped && attempts < 3) timer = setTimeout(record, 2000);
    };
    void record();
    return () => { stopped = true; clearTimeout(timer); };
  }, [slug]);
  return null;
}
