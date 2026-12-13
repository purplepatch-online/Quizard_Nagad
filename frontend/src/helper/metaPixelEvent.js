const trackFBEvent = (eventName, params = {}, eventId = null) => {
  if (typeof window === 'undefined' || typeof window.fbq !== 'function') return false;
  const options = eventId ? { eventID: eventId } : undefined;
  window.fbq('track', eventName, params, options);
  return true;
};

export default trackFBEvent;
