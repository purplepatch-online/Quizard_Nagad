/**
 * Pushes events and data to the Google Tag Manager dataLayer.
 * Standardizes event pushing across the application.
 * 
 * @param {string} eventName - The name of the event to push.
 * @param {Object} [params={}] - Additional data parameters for the event.
 */
export const pushToDataLayer = (eventName, params = {}) => {
  if (typeof window === 'undefined') return;

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    event: eventName,
    qcid: sessionStorage.getItem('cid') || undefined,
    ...params
  });
};
