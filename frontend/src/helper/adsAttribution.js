import { getRedditAttributionPayload } from './redditAttribution.js';
import { starcomAttributionPayload } from './starcomAttribution.js';

export function captureAdsAttribution() {
  if (typeof window === 'undefined') return {};
  try {
    const url = new URL(window.location.href);
    const stored = JSON.parse(sessionStorage.getItem('ads_attribution_v1') || '{}');
    for (const key of ['ttclid', 'fbclid', 'ScCid']) {
      if (url.searchParams.get(key)) stored[key] = url.searchParams.get(key);
    }
    const safe = new URL(url.origin + url.pathname);
    if (stored.ScCid) safe.searchParams.set('ScCid', stored.ScCid);
    if (!url.searchParams.has('subscription_request_id') && !url.searchParams.has('reference')) stored.snap_landing_url = safe.toString();
    sessionStorage.setItem('ads_attribution_v1', JSON.stringify(stored));
    return stored;
  } catch { return {}; }
}

export function adsCheckoutPayload() {
  if (typeof window === 'undefined') return {};
  const starcom = starcomAttributionPayload();
  try {
    const attribution = captureAdsAttribution();
    const cookie = name => {
      const match = document.cookie.split(';').map(value => value.trim()).find(value => value.startsWith(`${name}=`));
      return match ? match.slice(name.length + 1) : '';
    };
    const eventId = window.crypto?.randomUUID?.() || `tiktok-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    return {
      ...starcom,
      ...getRedditAttributionPayload(),
      fbp: cookie('_fbp'),
      fbc: cookie('_fbc') || (attribution.fbclid ? `fb.1.${Date.now()}.${attribution.fbclid}` : ''),
      tiktok_event_id: eventId, tiktok_ttp: cookie('_ttp'), tiktok_ttclid: attribution.ttclid || '',
      tiktok_page_url: window.location.origin + window.location.pathname,
      snap_landing_url: attribution.snap_landing_url || window.location.origin + window.location.pathname,
    };
  } catch { return starcom; }
}
