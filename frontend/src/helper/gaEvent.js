import { pushToDataLayer } from "./gtmHelper";

/**
 * Standard event logging for GA4 via GTM
 * @param {string} category 
 * @param {string} action 
 */
export default function analyticEvent(category, action) {
  pushToDataLayer("ga4_event", {
    event_category: category,
    event_action: action,
  });
}

/**
 * Log a custom event with name and parameters
 * @param {string} eventName 
 * @param {object} params 
 */
export const logEvent = (eventName, params = {}) => {
  pushToDataLayer(eventName, params);
};

/**
 * Set user data for GA4 tracking via GTM
 * @param {object} user 
 */
export const setGAUserData = (user) => {
  if (!user) return;
  
  let checkSubscription = 
    user.isSubscribe || 
    user.isSubscribeTournament || 
    user.isSubscribeSports || 
    user.isSubscribeBcs;
  
  pushToDataLayer("user_properties", {
    user_id: user?.msisdn,
    user_plan: checkSubscription ? "Subscribed" : "Registered",
  });
};

