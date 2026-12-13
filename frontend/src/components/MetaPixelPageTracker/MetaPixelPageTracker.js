"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import trackFBEvent from "../../helper/metaPixelEvent";

export default function MetaPixelPageTracker() {
  const pathname = usePathname();
  const lastPath = useRef('');
  useEffect(() => {
    if (!pathname || pathname.startsWith('/admin') || lastPath.current === pathname) return;
    let timer;
    const send = (attempt = 0) => {
      if (typeof window.fbq === 'function') {
        trackFBEvent('PageView'); lastPath.current = pathname;
      } else if (attempt < 20) timer = setTimeout(() => send(attempt + 1), 250);
    };
    send();
    return () => clearTimeout(timer);
  }, [pathname]);

  return null;
}
