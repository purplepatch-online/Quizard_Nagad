export const STARCOM_STORAGE_KEY = 'starcom_attribution_v1';
const WINDOW_MS = 7 * 86400000;
const validClick = value => typeof value === 'string' && value.length > 0 && value.length <= 512
  && /^[A-Za-z0-9._~!$&'()*+,;=:@%/?-]+$/.test(value);

export function captureStarcomAttribution(now = Date.now()) {
  if (typeof window === 'undefined') return null;
  try {
    const url = new URL(window.location.href);
    const storage = window.localStorage;
    let stored;
    try { stored = JSON.parse(storage.getItem(STARCOM_STORAGE_KEY) || 'null'); } catch { stored = null; }
    const qcid = url.searchParams.get('qcid');
    const click = url.searchParams.get('click_id');
    if (url.searchParams.has('click_id') && (!validClick(click) || !/^[1-9]\d*$/.test(qcid || ''))) {
      storage.removeItem(STARCOM_STORAGE_KEY);
      return null;
    }
    if (qcid && /^[1-9]\d*$/.test(qcid) && validClick(click)) {
      if (stored?.qcid !== qcid || stored?.click_id !== click) {
        stored = { qcid, click_id: click, clicked_at: new Date(now).toISOString() };
        storage.setItem(STARCOM_STORAGE_KEY, JSON.stringify(stored));
      }
    } else if (qcid && stored && qcid !== stored.qcid) {
      // Another campaign must not inherit Starcom credit.
      storage.removeItem(STARCOM_STORAGE_KEY);
      return null;
    }
    const age = now - Date.parse(stored?.clicked_at);
    if (!stored || !validClick(stored.click_id) || !Number.isFinite(age) || age < 0 || age > WINDOW_MS) return null;
    return stored;
  } catch { return null; }
}

export function starcomAttributionPayload() {
  const attribution = captureStarcomAttribution();
  return attribution ? { starcom_click_id: attribution.click_id, starcom_qcid: attribution.qcid,
    starcom_clicked_at: attribution.clicked_at } : {};
}
