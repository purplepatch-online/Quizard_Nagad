"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

export default function GoogleAdsPageTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if(pathname.startsWith("/admin"))return;
    if (typeof window === "undefined" || typeof window.gtag !== "function") return;
    window.gtag("event", "page_view", {
      page_path: pathname,
      send_to: "AW-18220209988",
    });
  }, [pathname]);

  return null;
}
