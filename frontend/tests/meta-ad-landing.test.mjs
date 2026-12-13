import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { getMetaAdPresentation } from '../src/lib/metaAdLanding.js';

test('BCS QCIDs 289 and 295 use the supplied Meta creative for event 149', () => {
  for (const qcid of ['289', '295']) {
    const ad = getMetaAdPresentation('tournament/BCS', qcid);
    assert.equal(ad.eventId, 149);
    assert.equal(ad.serviceType, 'BCS');
    assert.equal(ad.image, '/banners/campaign/Meta_Ads.jpeg');
    assert.equal(ad.presentationQcid, '295');
    assert.ok(existsSync(new URL(`../public${ad.image}`, import.meta.url)));
  }
});

test('the ad presentation does not change other campaign routes or IDs', () => {
  for (const [path, id] of [['campaign3', '295'], ['tournament/BCS', '46'], ['tournament/Sports', '295'], ['tournament/BCS', undefined]]) {
    assert.equal(getMetaAdPresentation(path, id), null);
  }
});
