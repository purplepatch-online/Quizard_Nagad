# Ad tracking migration

Browser integrations are ported from live/next16 into the existing tamaldfg UI. The advertiser confirmed the previous Meta Pixel ID, 28185392587808216, as the migrated site's default.

The root layout loads Meta, TikTok, Reddit and Snapchat. Route trackers handle client navigation and skip admin screens. New campaign previews under admin paths do not emit ad events. Reddit skips payment callback PageVisit events. Click IDs survive navigation and are included in native fetch subscription-create requests; the old Axios interceptor is unused.

Current login sends Meta/TikTok Lead; new account creation sends CompleteRegistration. Quiz details and campaign subscribe buttons restore TikTok ViewContent/AddToCart semantics. A real checkout response emits TikTok InitiateCheckout with the discounted first-payment amount when applicable and the generated checkout event ID. Already-subscribed responses do not emit checkout events.

Snap Pixel sends Page View on each non-admin route, View Content when a quiz detail is opened, and Add to Cart when a subscription CTA is selected. Snap CAPI sends Purchase only from the backend's confirmed first-successful-payment outbox job. The verified return flow sends the matching Pixel Purchase with the same `client_dedup_id`/CAPI `event_id`, `transaction_id`/CAPI `order_id`, and server-calculated amount/currency. The purchase is not inferred from a callback URL. Browser storage prevents repeated pixel purchases. Reddit Purchase remains server-only.

Configure NEXT_PUBLIC_META_PIXEL_ID, NEXT_PUBLIC_TIKTOK_PIXEL_ID, NEXT_PUBLIC_REDDIT_PIXEL_ID and NEXT_PUBLIC_SNAP_PIXEL_ID at build time. TikTok and Reddit retain their live/next16 defaults; Snapchat needs an explicit ID. Backend tokens stay server-side. See Quizard-Backend-Node/docs/14-ad-tracking-migration.md for the migration and backend configuration.

Meta Purchase webhook timing: the root `MetaPurchaseTracker` independently polls
the authenticated verification endpoint for the exact checkout request ID, for
up to five minutes. Subscription entitlement can become active before its first
payment webhook creates the Meta outbox job. Play is enabled by the existing
profile check while tracking continues after closing the modal or navigating.
Pending request IDs/service types are saved in session storage (never tokens or
purchase values) so the same tab resumes after reload. Only server-returned
`metaPurchase` metadata emits Purchase; absent metadata, renewals, and expired
polling do not manufacture a conversion. Pixel readiness and temporary network
failures are retried. Session storage plus memory deduplicates by server event ID,
including when storage is blocked. Backend CAPI delivery remains independent.

Confirmed Meta Purchase metadata can also be returned when entitlement is false
after a later cancellation. The background tracker uses that server payment
evidence; Play still requires the active subscription profile flag.

Meta Purchase CAPI is implemented in the Node backend's payment outbox; see docs/15-meta-capi.md there for migration, configuration and testing. The analytics/meta internal collector is unchanged. No new server PageView sender is added; the unidentified external CAPI connection must remain intact until its owner is known.

Run `node --test tests/ads-tracking.test.mjs` and `node --experimental-vm-modules --test tests/subscription-verification.test.mjs`, then `npm run build`. Live reception and attribution must be verified in each platform after deployment; local tests do not submit production ad events.
