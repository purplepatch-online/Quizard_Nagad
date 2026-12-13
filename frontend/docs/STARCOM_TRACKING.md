# Starcom tracking

Implemented on `tamaldfg` for the Starcom specification v1.0 (15 October 2026). Campaign 301 adds the supplied landing artwork and timed phone form using the existing registration and bKash checkout. No new browser advertising pixel is installed.

`src/helper/starcomAttribution.js` captures the URL's exact `click_id` and `qcid`, limits click IDs to 512 URL-safe characters without truncation, and persists them in the dedicated `starcom_attribution_v1` localStorage key for seven days. Reloading the same click does not reset its timestamp. Other campaigns clear this local source so their conversions do not inherit Starcom credit. Existing advertising storage and event IDs remain intact.

`src/components/StarcomAttributionTracker/StarcomAttributionTracker.jsx`, mounted under Suspense in the existing root layout, captures URL/query changes and sends authenticated attribution to `/api/starcom/attribution/` after login or session restoration. Server-action campaign login also preserves attribution through its existing campaign visit. `src/lib/clientFetch.js` includes optional dedicated Starcom fields in native login requests; `src/helper/adsAttribution.js` includes them in the existing subscription/create payload. Existing request fields have precedence.

Only the backend decides whether a QCID is Starcom, verifies payment evidence, checks first-ever paid status, signs requests and delivers the postback. No secret or provider POST is sent from the browser. Storage or tracking errors do not reject checkout. The complete setup, PostgreSQL migration, reconciliation SQL, PDF checklist, acceptance test and timeout/idempotency limitation are documented in the backend repository's `docs/STARCOM_TRACKING.md`.

## Your setup

1. Create/publish a CMS Starcom campaign for the intended quiz and creative. Share its QCID with Starcom. Use `/campaign?qcid=REAL_ID&click_id={click_id}`; `qcid=0` is invalid.
2. Deploy the backend migration and configure the backend QCID allowlist, signing secret and enabled flag. No frontend environment value is needed for Starcom. Use the existing live or staging backend URL matching the deployed frontend.
3. Deploy this frontend with the backend. Existing campaign and bKash workflows remain the paths used by visitors.
4. Run a real acceptance test with Starcom. A local unit test or HTTP 200 does not establish attribution.

## Verification

```sh
node --experimental-vm-modules --test tests/starcom-attribution.test.mjs tests/ads-tracking.test.mjs tests/meta-purchase-tracking.test.mjs tests/subscription-verification.test.mjs
npm run build
```

The tests cover exact 512-character IDs, tab continuity, expiry, other campaigns, unavailable storage, login/checkout payload preservation and regression of the existing advertising/verification flows.
# Campaign 301 landing

19 October verification after pulling latest `tamaldfg`: 24 focused frontend tests passed (including campaign 301 selection and asset availability); `npm run build -- --webpack` completed successfully with the staging API target. Backend compile and 26 focused checks passed. Full browser/payment acceptance remains pending because campaign 301 is absent from staging. No push or deployment was performed.

The supplied 720x1080 PNG is bundled at `public/banners/campaign/starcom-301.png`. `src/lib/bkashOffer.js` selects it only for `/campaign?qcid=301`, with a 3000ms phone-form reveal and Tournament event 150, BDT 40 base price. `CampaignLanding.jsx` preserves the poster aspect ratio and existing login-to-checkout flow. Backend validates campaign attribution and sets the campaign base price; referral eligibility remains unchanged. Publish campaign 301 against event 150 in CMS before testing. No CMS upload is required for this bundled artwork.

