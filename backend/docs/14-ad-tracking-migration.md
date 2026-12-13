# Ad tracking on tamaldfg

Source: Quizard Django backend `develop_m` and Next.js frontend `live/next16`. Target: Node backend and Next.js frontend `tamaldfg`.

## Existing Meta integration

The new frontend already has Meta Pixel, PageView, Lead, InitiateCheckout and a Purchase after backend subscription verification. The advertiser confirmed the previous Pixel ID 28185392587808216 for the migrated site; `NEXT_PUBLIC_META_PIXEL_ID` explicitly overrides it.

`POST /api/analytics/meta` remains an internal collector for ViewContent, Lead and InitiateCheckout. No legacy Meta sender was found. A new first-payment Purchase CAPI sender now uses the payment outbox; see docs/15-meta-capi.md. The frontend does not call the internal collector.

## Browser and server event flow

The frontend initializes the old TikTok, Reddit and Snapchat pixels. It tracks route navigation, restores TikTok Lead/CompleteRegistration and content/checkout events on equivalent current UI actions, and enriches native subscription-create requests with click IDs, cookies and shared TikTok event IDs. The Axios interceptor from the source cannot serve the new native-fetch implementation.

Checkout saves a bounded allowlist in subscription_subscriptions.request_data alongside the existing campaign attribution. No campaign eligibility, bKash pricing, entitlement or referral rules are replaced. Tracking metadata has `ad_tracking_version: "1"` so imported historical subscriptions are excluded.

A SUCCEEDED_PAYMENT webhook with a stable payment identity queues the first payment of a newly tracked subscription. Registration/ACTIVE status alone does not queue conversions. The webhook applies its existing subscription updates before queuing. Failed ad queuing is logged without failing payment processing. Duplicate callbacks and the replay route can reattempt queue creation. A worker also recovers newly tracked confirmed payments whose queue creation failed.

ad_conversion_jobs has a unique (subscription_id, provider) constraint. Database row locks serialize queue creation and workers use SKIP LOCKED to claim jobs. Stable provider event IDs protect retries after uncertain network outcomes. One job per provider/subscription preserves acquisition behavior and excludes renewals. TikTok sends Purchase and Subscribe with the checkout event ID; Snapchat sends PURCHASE with quizard-payment-{paymentId}; Reddit sends PURCHASE with the same stable payment identity only if rdt_cid or reddit utm_source was captured.

The worker checks every 30 seconds, sends at most 20 jobs per tick and uses a 10-second request timeout. Failed deliveries retry after five minutes and stop after 20 attempts. Missing credentials remain queued. Snapchat validation mode records validated, not sent. Recovering a stalled sending job reuses its provider event IDs. Payloads contain hashed match keys and therefore should be treated as restricted marketing data; errors never log tokens or raw payloads.

## Deployment configuration

Apply migrations/20261012_ad_conversion_jobs.sql to the target PostgreSQL database before deployment. It adds request_data if absent and creates the outbox and pending-job index. It does not send historical data or alter campaign tables. All new database timestamps use Asia/Dhaka; outgoing provider timestamps are epoch instants.

Frontend build variables:

- NEXT_PUBLIC_META_PIXEL_ID: 28185392587808216 (advertiser-confirmed previous dataset).
- NEXT_PUBLIC_TIKTOK_PIXEL_ID: source default DAOD27RC77UF5LAHGRGG.
- NEXT_PUBLIC_REDDIT_PIXEL_ID: source default a2_jrcruzos0yum.
- NEXT_PUBLIC_SNAP_PIXEL_ID: required; no source default was found.

Backend environment variables (reuse valid existing credentials; never use NEXT_PUBLIC for secrets):

- TIKTOK_PIXEL_ID and TIKTOK_EVENTS_API_ACCESS_TOKEN.
- SNAP_PIXEL_ID and SNAP_CONVERSIONS_API_ACCESS_TOKEN.
- SNAP_CAPI_BDT_PER_USD: source-approved default 122.85; Snapchat Purchase converts BDT to USD only for its event.
- SNAP_CAPI_TEST_MODE: true validates instead of delivering production events.
- REDDIT_PIXEL_ID and REDDIT_CONVERSION_ACCESS_TOKEN.
- REDDIT_SEND_MATCH_KEYS: source default false; true includes hashed phone/external ID and request IP/user agent.
- ENABLE_AD_CONVERSION_WORKER: false disables dispatch; otherwise enabled.

Both frontend and backend pixel IDs must agree. Backend has no embedded access tokens. Frontend variables require a rebuild. Use platform test-event tools and a new actual successful payment to verify provider receipt after deployment. Database queue status alone does not establish campaign attribution in Ads Manager.

## Verification and pending work

Tests cover provider payloads, rejection handling, click IDs, Bangladesh timezone conversion, blocked storage, native checkout behavior, duplicate callbacks, renewals and imported-subscription exclusion. Production API calls and production database writes are not performed as part of local verification. Full database integration tests require an isolated test DATABASE_URL; do not point them at the live database.

Meta first-payment Purchase CAPI requires the additional migration and configuration in docs/15-meta-capi.md. Axon/GTM and CPAlead campaign logic remain in their current paths.

Local verification on 2026-10-12: 29 selected backend tests passed (including all 10 ad tracking tests); seven frontend tracking/subscription tests passed; the Node backend bundle and ad-module type checks passed; the frontend production build passed. Full controller type checking also encounters a pre-existing postgres overload error in authControllers.ts:107, outside this change. Full database integration tests were not run because the new backend folder has no isolated DATABASE_URL configuration. Frontend build warned that local sitemap article data could not be fetched from 127.0.0.1:5001; this did not fail the build.
