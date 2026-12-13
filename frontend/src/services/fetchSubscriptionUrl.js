import clientFetch from '@/lib/clientFetch';
import { baseUrl, portal } from '../context/DataContext.js';
import { pushAxonEvent } from "../helper/axonTracking";
import trackFBEvent from "../helper/metaPixelEvent";

export const fetchSubscriptionUrl = async (token, service_type, eventId) => {
  if (!token) throw new Error('Authentication is required');
  if (!service_type) throw new Error('Subscription service type is required');
  const searchParams = new URLSearchParams(window.location.search);
  const paramsObject = Object.fromEntries(searchParams);
  const config = {
    headers: { Authorization: `Token ${token}` },
  };
  const cookies = document.cookie.split(';').map(value => value.trim());
  const getCookie = name => cookies.find(value => value.startsWith(`${name}=`))?.slice(name.length + 1) || null;
  const fbp = getCookie('_fbp');
  const fbclid = new URLSearchParams(window.location.search).get('fbclid');
  const fbc = getCookie('_fbc') || (fbclid ? `fb.1.${Date.now()}.${fbclid}` : null);

  const res = await clientFetch
    .post(
      `${baseUrl}/subscription/create/`,
      { portal, qcid: sessionStorage.getItem("cid") || null, campaign_visit_id: sessionStorage.getItem('campaign_visit_id'), service_type, event_id: eventId, fbp, fbc },
      config
    )
  
  // If already subscribed, return response WITHOUT tracking checkout
  if (res.data?.isSubscribe) {
    return res.data;
  }
  
  // Only track checkout for new subscriptions
  if (!res.data?.subscriptionRequestId && !res.data?.redirectURL && !res.data?.bkashURL) {
    throw new Error(res.data?.message || 'Unable to create subscription checkout');
  }

  localStorage.setItem("subscription_checkout", JSON.stringify({
    serviceType: res.data.serviceType || service_type,
    subscriptionRequestId: res.data.subscriptionRequestId,
    time: Date.now(),
  }));
  const price = Number(res.data?.firstPaymentAmount ?? res.data?.finalPrice ?? res.data?.amount ?? res.data?.price);
  if (Number.isFinite(price)) {
    trackFBEvent('InitiateCheckout', {
      value: price,
      currency: res.data?.currency || 'BDT',
      content_name: service_type,
    }, `checkout_${res.data.subscriptionRequestId}`);
  }
    
  pushAxonEvent('begin_checkout', {
    items: [{
      item_id: eventId,
      item_name: service_type,
      price: Number.isFinite(price) ? price : undefined,
      currency: 'BDT',
      quantity: 1,
      image_url: undefined,
      item_category_id: undefined,
      item_variant_id: undefined,
    }],
    value: Number.isFinite(price) ? price : undefined,
    currency: res.data?.currency || 'BDT'
  });
  return res.data;
}
