"use client";
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { captureAdsAttribution } from '../../helper/adsAttribution';

export default function TikTokPageTracker() {
  const pathname = usePathname();
  const last = useRef('');
  useEffect(() => {
    if (!pathname || pathname.startsWith('/admin')) return;
    captureAdsAttribution();
    if (last.current === pathname) return;
    let timer;
    const send = (attempt = 0) => {
      if (typeof window.ttq?.page === 'function') {
        window.ttq.page(); last.current = pathname;
      } else if (attempt < 20) timer = setTimeout(() => send(attempt + 1), 250);
    };
    send();
    return () => clearTimeout(timer);
  }, [pathname]);
  return null;
}
