import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captureStarcomAttribution, starcomAttributionPayload, STARCOM_STORAGE_KEY } from '../src/helper/starcomAttribution.js';
import clientFetch from '../src/lib/clientFetch.js';

function browser(url, storage = new Map()) {
  const api = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) };
  globalThis.localStorage = api; globalThis.sessionStorage = api;
  globalThis.document = { cookie: '' };
  globalThis.window = { location: new URL(url), localStorage: api, crypto: { randomUUID: () => 'event-id' } };
  return storage;
}

test('full 512 character click is unchanged across new tabs and redirects, without resetting age', () => {
  const click = 'opaque_~-.%2B'.repeat(40).slice(0, 512);
  assert.equal(click.length, 512);
  const storage = browser(`https://quizard.live/campaign?qcid=9001&click_id=${encodeURIComponent(click)}`);
  const first = captureStarcomAttribution();
  assert.equal(first.click_id, click);
  browser('https://quizard.live/subscription/success?reference=private', storage);
  assert.deepEqual(captureStarcomAttribution(), first);
  assert.deepEqual(starcomAttributionPayload(), { starcom_click_id: click, starcom_qcid: '9001', starcom_clicked_at: first.clicked_at });
});

test('expired clicks, other campaigns, organic visitors and unavailable storage do not invent attribution', () => {
  const storage = browser('https://quizard.live/');
  assert.equal(captureStarcomAttribution(), null);
  storage.set(STARCOM_STORAGE_KEY, JSON.stringify({ qcid: '9001', click_id: 'old', clicked_at: new Date(Date.now() - 8 * 86400000).toISOString() }));
  assert.equal(captureStarcomAttribution(), null);
  window.location = new URL('https://quizard.live/campaign?qcid=9001&click_id=new');
  assert.ok(captureStarcomAttribution());
  window.location = new URL('https://quizard.live/campaign?qcid=295');
  assert.equal(captureStarcomAttribution(), null);
  window.localStorage.getItem = () => { throw Error('blocked'); };
  assert.deepEqual(starcomAttributionPayload(), {});
});

test('login and checkout carry attribution while preserving all existing request fields', async () => {
  browser('https://quizard.live/campaign?qcid=9001&click_id=signed-opaque');
  const requests = [];
  globalThis.fetch = async (_, config) => { requests.push(JSON.parse(config.body)); return Response.json({ ok: true }); };
  await clientFetch.post('https://cms.quizard.live/api/login/', { msisdn: '1712345678', portal: 15 });
  await clientFetch.post('https://cms.quizard.live/subscription/create/', { service_type: 'Daily', campaign_visit_id: 'existing', qcid: '9001' });
  assert.equal(requests[0].starcom_click_id, 'signed-opaque');
  assert.equal(requests[0].msisdn, '1712345678');
  assert.equal(requests[1].starcom_click_id, 'signed-opaque');
  assert.equal(requests[1].campaign_visit_id, 'existing');
  assert.equal(requests[1].service_type, 'Daily');
});
