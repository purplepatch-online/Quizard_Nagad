export default function trackSnapEvent(eventName, properties = {}, eventId = null) {
  if (typeof window === 'undefined' || typeof window.snaptr !== 'function') return false;
  try {
    const params = { ...properties };
    if (eventId) params.client_dedup_id = eventId;
    window.snaptr('track', eventName, params);
    return true;
  } catch {
    // Optional ad tracking must never interrupt a user action or payment flow.
    return false;
  }
}
