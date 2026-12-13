import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adsCheckoutPayload } from '../src/helper/adsAttribution.js';
import clientFetch from '../src/lib/clientFetch.js';
import trackFBEvent from '../src/helper/metaPixelEvent.js';
import trackSnapEvent from '../src/helper/snapPixelEvent.js';

test('Meta Purchase passes exact server event ID and actual amount to Pixel', () => {
  const calls = [];
  globalThis.window = { fbq: (...args) => calls.push(args) };
  const properties = { value: 15, currency: 'BDT', content_ids: ['Daily'], content_type: 'product' };
  assert.equal(trackFBEvent('Purchase', properties, 'quizard-payment-one'), true);
  assert.deepEqual(calls[0], ['track', 'Purchase', properties, { eventID: 'quizard-payment-one' }]);
  globalThis.window = {};
  assert.equal(trackFBEvent('Purchase', properties, 'quizard-payment-one'), false);
});

test('Snap events use canonical names and match server Purchase dedup identifiers', () => {
  const calls = [];
  globalThis.window = { snaptr: (...args) => calls.push(args) };
  assert.equal(trackSnapEvent('PAGE_VIEW'), true);
  assert.equal(trackSnapEvent('VIEW_CONTENT', { item_ids: ['150'] }), true);
  assert.equal(trackSnapEvent('ADD_CART', { item_ids: ['150'] }), true);
  assert.equal(trackSnapEvent('PURCHASE', {
    price: 0.12, currency: 'USD', transaction_id: 'payment-1',
  }, 'quizard-payment-payment-1'), true);
  assert.deepEqual(calls[3], ['track', 'PURCHASE', {
    price: 0.12, currency: 'USD', transaction_id: 'payment-1',
    client_dedup_id: 'quizard-payment-payment-1',
  }]);
  globalThis.window = {};
  assert.equal(trackSnapEvent('PAGE_VIEW'), false);
});

function browser(url = 'https://quizard.live/campaign7?ttclid=tt-click&rdt_cid=rd-click&ScCid=snap-click') {
  const makeStorage = () => {
    const values = new Map();
    return { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value) };
  };
  const events = [];
  globalThis.sessionStorage = makeStorage();
  globalThis.localStorage = makeStorage();
  globalThis.document = { cookie: '_ttp=tt-cookie; _fbp=fb-cookie' };
  globalThis.window = { location: new URL(url), localStorage, crypto: { randomUUID: () => 'shared-id' }, ttq: { track: (...args) => events.push(args) }, setTimeout };
  return events;
}

test('captures all click IDs through navigation and excludes private callback fields', () => {
  browser();
  const first = adsCheckoutPayload();
  assert.equal(first.tiktok_ttclid, 'tt-click');
  assert.equal(first.reddit_rdt_cid, 'rd-click');
  assert.equal(first.tiktok_ttp, 'tt-cookie');
  assert.equal(first.tiktok_event_id, 'shared-id');
  assert.equal(first.snap_landing_url, 'https://quizard.live/campaign7?ScCid=snap-click');
  window.location = new URL('https://quizard.live/?subscription_request_id=private-id&reference=secret');
  const next = adsCheckoutPayload();
  assert.equal(next.tiktok_ttclid, 'tt-click');
  assert.ok(!next.reddit_landing_url.includes('private-id'));
  assert.ok(!next.snap_landing_url.includes('secret'));
});

test('native checkout carries attribution, tracks actual discounted price and preserves request fields', async () => {
  const events = browser();
  let request;
  globalThis.fetch = async (_url, options) => {
    request = JSON.parse(options.body);
    return Response.json({ subscriptionRequestId: 'request-1', serviceType: 'Daily', amount: 30, firstPaymentAmount: 15, currency: 'BDT' });
  };
  const response = await clientFetch.post('https://cms.quizard.live/subscription/create/', { service_type: 'Daily', campaign_visit_id: 'existing-visit' });
  assert.equal(response.data.subscriptionRequestId, 'request-1');
  assert.equal(request.campaign_visit_id, 'existing-visit');
  assert.equal(request.tiktok_event_id, 'shared-id');
  assert.equal(events[0][0], 'InitiateCheckout');
  assert.equal(events[0][1].value, 15);
  assert.equal(events[0][2].event_id, 'shared-id');
});

test('already subscribed and unrelated requests do not emit checkout or receive ad fields', async () => {
  const events = browser();
  const bodies = [];
  globalThis.fetch = async (_url, options) => { bodies.push(JSON.parse(options.body)); return Response.json({ isSubscribe: true }); };
  await clientFetch.post('https://cms.quizard.live/subscription/create/', { service_type: 'Daily' });
  await clientFetch.post('https://cms.quizard.live/api/login/', { msisdn: '1712345678' });
  assert.equal(events.length, 0);
  assert.deepEqual(bodies[1], { msisdn: '1712345678' });
});

test('unavailable tracking storage does not break native checkout', async () => {
  browser();
  sessionStorage.getItem = () => { throw new Error('blocked'); };
  localStorage.getItem = () => { throw new Error('blocked'); };
  localStorage.setItem = () => { throw new Error('blocked'); };
  globalThis.fetch = async () => Response.json({ subscriptionRequestId: 'request-2', amount: 30 });
  const response = await clientFetch.post('https://cms.quizard.live/subscription/create/', { service_type: 'Daily' });
  assert.equal(response.data.subscriptionRequestId, 'request-2');
});
