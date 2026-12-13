const GADS_ID = "AW-18220209988";

const gtag = (...args) => {
  if (typeof window === "undefined" || typeof window.gtag !== "function") return;
  window.gtag(...args);
};

export const trackGAdsEvent = (eventName, params = {}) => {
  gtag("event", eventName, { send_to: GADS_ID, ...params });
};

export const trackGAdsConversion = (conversionLabel, params = {}) => {
  gtag("event", "conversion", {
    send_to: `${GADS_ID}/${conversionLabel}`,
    ...params,
  });
};
