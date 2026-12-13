import { pushToDataLayer } from "./gtmHelper";

/**
 * Pushes Axon tracking events to the GTM dataLayer.
 * 
 * @param {string} eventName - The name of the event.
 * @param {Object} [params={}] - Additional parameters for the event.
 */
export const pushAxonEvent = (eventName, params = {}) => {
  pushToDataLayer(eventName, params);
};
