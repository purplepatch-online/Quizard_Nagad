# Snapchat Pixel and Conversions API

The existing `ad_conversion_jobs` outbox already supports `snap`; no new schema
migration is needed for this implementation. Existing server CAPI creates a
`PURCHASE` only for the first confirmed successful subscription payment of a
tracked checkout. Renewals, failed callbacks, imported payments, and callback
URL visits alone do not create a Snap purchase.

The frontend Snap Pixel sends `PAGE_VIEW` on non-admin route navigation,
`VIEW_CONTENT` when a quiz detail is opened, and `ADD_CART` when the
subscription CTA is selected. After authenticated subscription verification,
the frontend also sends a `PURCHASE` Pixel event only if the matching backend
first-payment CAPI job exists. Pixel `client_dedup_id` equals CAPI `event_id`,
and Pixel `transaction_id` equals CAPI `custom_data.order_id`. The browser uses
the server's purchase amount/currency and cannot supply or fabricate purchase
values. Page View, View Content, and Add to Cart are Pixel-only events; CAPI
Purchase remains server-authoritative.

The backend reads `SNAP_PIXEL_ID` and `SNAP_CONVERSIONS_API_ACCESS_TOKEN` from
its environment. Optional `SNAP_CAPI_TEST_MODE=true` sends to Snap's validation
endpoint and marks accepted rows as `validated`, not production-delivered.
`SNAP_CAPI_BDT_PER_USD` controls the existing BDT-to-USD conversion (default
122.85). The token is never sent to the browser or written into logs.

The subscription verification endpoint returns only `snapPurchase` event ID,
event name, and custom purchase data after checking the authenticated user's
subscription. It does not return the CAPI token or user match keys. The worker
delivers CAPI independently of browser tracking and retries failures with the
same stable event ID.

Configure `NEXT_PUBLIC_SNAP_PIXEL_ID` at frontend build time. It must be the
same asset ID as backend `SNAP_PIXEL_ID`. The local frontend/backend IDs and
backend CAPI token configuration were present and matched the supplied Snap
asset ID during this implementation. Keep production secrets/config in the
deployment environment; after deploying, restart the backend and rebuild the
frontend. Verify Page View, View Content, Add to Cart, and a fresh successful
first payment in Snap Events Manager. Confirm Purchase deduplication uses both
`client_dedup_id`/`event_id` and `transaction_id`/`order_id`.
