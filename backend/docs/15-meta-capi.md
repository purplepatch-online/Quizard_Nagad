# Meta first-payment Purchase

On tamaldfg, Meta browser Pixel uses advertiser-selected dataset 28185392587808216.
Direct CAPI Purchase is a new implementation, not copied from a legacy sender.
Existing PageView, Lead, registration and checkout browser events remain unchanged.
Only Purchase is sent server-side by this integration; no server PageView is added.

The existing payment callback queues a Meta job only for a new tracked checkout's
first successful payment. A row lock, first webhook identity check and unique
(subscription_id, provider) constraint exclude renewals and duplicate callbacks.
Purchase uses the real charged amount, BDT currency, provider payment timestamp
(Unix seconds), normalized SHA256 phone/external ID and optional fbp/fbc/IP/UA.
Naive database timestamps are interpreted as Asia/Dhaka. DB writes remain Dhaka-local.
No raw phone or token is logged. The server ignores client-supplied purchase values.

The verification API returns metaPurchase only from that queued payment job.
Browser Purchase uses its eventId and custom_data, matching the CAPI event_name
and event_id. Existing authenticated ownership checks remain in place.
The worker retries independently of payment processing, checks events_received,
and reuses stable event IDs after errors/crashes.

## Deployment and configuration

Apply migrations/20261012_ad_conversion_jobs.sql first, followed by
migrations/20261012_meta_conversion_jobs.sql. No migrations were run by Codex.
Backend-only secrets/config:
- META_CAPI_ACCESS_TOKEN: access token authorized for the selected dataset.
- META_PIXEL_ID: optional, defaults to 28185392587808216.
- META_GRAPH_API_VERSION: optional override; defaults to v26.0, verified against
  Meta's official facebook-nodejs-business-sdk src/api.js on 2026-10-12.
- META_CAPI_TEST_EVENT_CODE: optional Test Events code. Test jobs are marked
  validated, not sent; remove for production and use a new checkout to validate live delivery.

Frontend NEXT_PUBLIC_META_PIXEL_ID must match the backend dataset, or be omitted
to use the agreed default. Never expose the CAPI token in NEXT_PUBLIC variables.
Restart backend and rebuild frontend after deployment/config changes.
Test a fresh first payment in Meta Test Events; check Purchase value/event ID and
browser/server deduplication. Then remove the test code and verify a fresh live payment.
An unidentified existing CAPI sender may still duplicate purchases if it uses a
different event ID. Do not disconnect it blindly; identify its owner and coordinate.
Imported historical payments are not backfilled.

First-payment classification uses the earliest stored `SUCCEEDED_PAYMENT`
webhook for the tracked subscription, matched by payment identity under the
subscription row lock. A gateway `firstPayment=false` flag no longer rejects
the first recorded successful charge. Later distinct payments remain excluded,
even when their gateway flag says true. Recovery uses the existing worker for
recent tracked payments with no jobs; IDs and the database uniqueness constraint
prevent duplicate delivery jobs. Cancelling access later does not suppress
already-confirmed purchase metadata in the authenticated verification response.

Automated tests use mocked provider requests and injected DB, not production
credentials. Live Meta acceptance and PostgreSQL integration require an isolated
test database and authorized test checkout; neither is implied by unit test success.
