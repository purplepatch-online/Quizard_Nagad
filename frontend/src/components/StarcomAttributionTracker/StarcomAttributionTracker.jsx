'use client';

import { useContext, useEffect, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { dataContext, baseUrl } from '../../context/DataContext';
import { starcomAttributionPayload } from '../../helper/starcomAttribution';

export default function StarcomAttributionTracker() {
  const path = usePathname();
  const search = useSearchParams();
  const { token } = useContext(dataContext);
  const saved = useRef('');
  useEffect(() => {
    if (path?.startsWith('/admin')) return;
    const attribution = starcomAttributionPayload();
    if (!token || !attribution.starcom_click_id) return;
    const key = JSON.stringify([token, attribution.starcom_qcid, attribution.starcom_click_id]);
    if (saved.current === key) return;
    const controller = new AbortController();
    fetch(`${baseUrl}/api/starcom/attribution/`, { method: 'POST', signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Token ${token}` },
      body: JSON.stringify(attribution) }).then(async response => {
        if (response.ok && (await response.json()).captured) saved.current = key;
      }).catch(() => {});
    return () => controller.abort();
  }, [path, search, token]);
  return null;
}
