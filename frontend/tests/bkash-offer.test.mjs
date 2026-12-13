import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { getBkashOfferPresentation } from '../src/lib/bkashOffer.js';

test('Starcom 301 uses its supplied artwork, three-second form and BDT 40 Tournament', () => {
  const offer = getBkashOfferPresentation('campaign', '301');
  assert.equal(offer.price, 40);
  assert.equal(offer.eventId, 150);
  assert.equal(offer.loginRevealDelayMs, 3000);
  assert.equal(offer.height, 1080);
  assert.ok(existsSync(new URL(`../public${offer.image}`, import.meta.url)));
  assert.equal(getBkashOfferPresentation('campaign3', '301'), null);
});

test('QCID 46 campaign3 uses the supplied offer banner and legacy three-second login reveal', () => {
  const offer = getBkashOfferPresentation('campaign3', '46');
  assert.equal(offer.image, '/banners/campaign/bkash_offer.jpeg');
  assert.equal(offer.loginRevealDelayMs, 3000);
  assert.ok(existsSync(new URL(`../public${offer.image}`, import.meta.url)));
  assert.deepEqual(getBkashOfferPresentation('campaign3', 46), offer);
});

test('other campaign IDs and campaign routes retain their CMS presentation', () => {
  for (const [path, qcid] of [['campaign', '46'], ['campaign3', '47'], ['campaign3', undefined], ['campaign3', ['46', '47']], ['campaign', '177'], ['campaign', '288'], ['campaign3', '281']]) {
    assert.equal(getBkashOfferPresentation(path, qcid), null);
  }
});

test('Golden Goose campaign IDs use the offer banner on their original paths only', () => {
  for (const [path, qcid] of [['campaign3', '177'], ['campaign3', '288'], ['campaign', '281']]) {
    assert.deepEqual(getBkashOfferPresentation(path, qcid), {
      image: '/banners/campaign/bkash_offer.jpeg', loginRevealDelayMs: 3000,
      eventId: 150, serviceType: 'Tournament', price: 40,
    });
  }
});
