import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pollConfirmedMetaPurchase, readPendingMetaPurchases, savePendingMetaPurchases } from '../src/helper/metaPurchaseTracking.js';

const entry = { subscriptionRequestId: 'request-one', serviceType: 'Daily', expiresAt: Date.now() + 300000 };
const storage = () => {
  const values = new Map();
  return { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value) };
};
const wait = async () => {};

test('late payment metadata produces one Purchase with the exact server amount and ID', async () => {
  let reads = 0;
  const calls = [];
  const store = storage();
  const purchase = { eventId: 'late-payment', value: 15, currency: 'BDT', order_id: 'trx-one' };
  const options = { entry, storage: store, wait, maxAttempts: 4,
    fetchPurchase: async () => ++reads < 3 ? null : purchase,
    track: (...args) => { calls.push(args); return true; } };
  assert.equal(await pollConfirmedMetaPurchase(options), 'sent');
  assert.equal(reads, 3);
  assert.deepEqual(calls, [['Purchase', { value: 15, currency: 'BDT', order_id: 'trx-one' }, 'late-payment']]);
  await pollConfirmedMetaPurchase(options);
  assert.equal(calls.length, 1);
});

test('subscription access without payment metadata never emits Purchase and polling is bounded', async () => {
  let reads = 0;
  assert.equal(await pollConfirmedMetaPurchase({ entry, wait, maxAttempts: 3,
    fetchPurchase: async () => { reads++; return null; },
    track: () => { assert.fail('No payment metadata'); },
  }), 'expired');
  assert.equal(reads, 3);
});

test('Pixel readiness is retried without repeatedly querying confirmed payment', async () => {
  let reads = 0;
  let sends = 0;
  assert.equal(await pollConfirmedMetaPurchase({ entry, wait, maxAttempts: 4,
    fetchPurchase: async () => { reads++; return { eventId: 'pixel-ready', value: 40, currency: 'BDT' }; },
    track: () => ++sends === 3,
  }), 'sent');
  assert.equal(reads, 1);
  assert.equal(sends, 3);
});

test('transient API failure retries; expired authentication stops polling', async () => {
  let reads = 0;
  assert.equal(await pollConfirmedMetaPurchase({ entry, wait, maxAttempts: 3,
    fetchPurchase: async () => { if (++reads === 1) throw new Error('network'); return { eventId: 'recovered' }; },
    track: () => true,
  }), 'sent');
  assert.equal(reads, 2);
  assert.equal(await pollConfirmedMetaPurchase({ entry, wait,
    fetchPurchase: async () => { throw Object.assign(new Error('auth'), { status: 401 }); }, track: () => true,
  }), 'unauthorized');
});

test('blocked storage still tracks and deduplicates using memory', async () => {
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  let sends = 0;
  const options = { entry, wait, storage: blocked,
    fetchPurchase: async () => ({ eventId: 'blocked-storage' }), track: () => { sends++; return true; } };
  await pollConfirmedMetaPurchase(options);
  await pollConfirmedMetaPurchase(options);
  assert.equal(sends, 1);
});

test('aborted requests never emit a Purchase after the response arrives', async () => {
  const controller = new AbortController();
  assert.equal(await pollConfirmedMetaPurchase({ entry, wait, signal: controller.signal,
    fetchPurchase: async () => { controller.abort(); return { eventId: 'aborted' }; },
    track: () => { assert.fail('Request aborted'); },
  }), 'cancelled');
});

test('pending checkout resumes from session storage but expired records are removed', () => {
  const store = storage();
  savePendingMetaPurchases([entry, { ...entry, subscriptionRequestId: 'expired', expiresAt: 0 }], store);
  assert.deepEqual(readPendingMetaPurchases(store), [entry]);
  store.setItem('meta_pending_purchases_v1', 'broken');
  assert.deepEqual(readPendingMetaPurchases(store), []);
});
