# Starcom conversion tracking (specification v1.0, 15 October 2026)

Implementation branch: `tamaldfg`. This feature adds tracking to Quizard's existing bKash subscription flow. It does not replace a checkout, entitlement check, existing advertising event, or campaign presentation. Banglalink/MySQL is a different project; this migration is **PostgreSQL only**.

## Required configuration and your launch steps

19 October update: fetched and fast-forwarded backend `tamaldfg` to `d3c00a4` and frontend to `a4aa33c`, preserving earlier local changes. Local environment has QCID 301 and delivery disabled; signing secret is present (value never printed). Staging read-only check found no campaign 301: configure its published Tournament event 150 campaign in staging before a complete staging browser test. No production record or permanent migration was changed. Focused backend checks: 25 unit/route/regression tests and one PostgreSQL integration test passed; the integration schema is rolled back.

Confirmed campaign: **Quiz Tournament Campaign _CPA Campaign_V1_July 26_Samsung Galaxy M56 Offer**, QCID **301**. Advertiser landing template: `https://quizard.live/campaign?qcid=301&click_id={click_id}`. Set `STARCOM_QCIDS=301` in the backend environment. Keep delivery disabled until migration and release checks are complete. Supplied 720x1080 PNG is bundled in the frontend as `/banners/campaign/starcom-301.png`. The phone form appears after 3 seconds and uses existing registration/login before checkout. CMS campaign 301 must publish Tournament event 150. `src/lib/starcomOffer.ts` enforces a BDT 40 base price after campaign attribution validation; existing eligible referral discounts still apply, and reporting uses the actual paid amount. The owner reports Starcom confirmed duplicate requests with the same order_id count once; retain that confirmation for the joint acceptance test.

1. In the existing campaign CMS, create an ad network named **Starcom**, with click parameter **click_id**. Enable the network, but keep its generic GET callback/postback **disabled** and its passback URL empty: this implementation sends the signed JSON POST instead. As a code-enforced safeguard, every QCID listed in STARCOM_QCIDS is excluded from generic GET queue creation and delivery even if the CMS switch is enabled accidentally. Old queued generic GET jobs for those QCIDs are marked failed with a suppression reason. Internal campaign conversions and all other campaigns continue normally. Disabling STARCOM_ENABLED pauses signed delivery without falling back to generic GET.
2. Create a separate campaign for Starcom, select the intended quiz/event, price/offer and landing creative. Set its attribution lookback to **7 days**. Publish it, enable it, and confirm its start/end dates allow traffic. Use its own configuration (not an unrelated legacy campaign mapping). The new campaign's ID is its QCID. No real campaign is seeded automatically because the intended game/creative has not yet been chosen.
3. Send Starcom this URL, replacing `YOUR_QCID` with that campaign's real ID:

   `https://quizard.live/campaign?qcid=YOUR_QCID&click_id={click_id}`

   Unknown QCIDs, including `0`, remain invalid. Open the landing first and verify the expected game, amount and checkout flow.
4. Obtain the signing secret through Starcom's secure channel. Add the following to the **backend only** environment:

   ```dotenv
   STARCOM_ENABLED=false
   STARCOM_QCIDS=YOUR_QCID
   STARCOM_SIGNING_SECRET=YOUR_PRIVATE_SIGNING_SECRET
   # Optional: comma-separated internal auth_user IDs for the acceptance test.
   STARCOM_TEST_USER_IDS=
   ```

   The PID is the specification's fixed `f5a524eb-f721-4f19-a602-45bf5a7f8963`. No frontend environment variable or script token is needed. Never place the secret in `NEXT_PUBLIC_*`, CMS callback URLs or browser code.
5. Apply `migrations/20261017_starcom_tracking.sql` to **pp_quiz_portal_stage** first and deploy both staging applications. Use a PostgreSQL client, for example `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f migrations/20261017_starcom_tracking.sql` when DATABASE_URL is a PostgreSQL URI. If your configuration is an ADO connection string, select the database in your SQL client and execute the file there. Do not put passwords in pasted commands. This migration is transactional and rerunnable; it creates the four Starcom tables and widens existing click-id columns to text. Schedule the two ALTER statements appropriately because PostgreSQL needs table locks.
6. After staging checks, apply that same migration to **pp_quiz_portal** as part of the approved live release and deploy both repositories. The live backend is `/var/www/QuizardBackendLive`, `QuizardBackendLive.service`, `https://cms.quizard.live`. The live frontend is `/var/www/QuizardFrontendLive`, `QuizardFrontendLive.service`, `https://quizard.live`. Staging uses `/var/www/QuizardBackend`, `QuizardBackend.service`, `https://dotnet.quizard.live` and `QuizardFrontend.service` / `https://bin.quizard.live`. No test fixtures run on production.
7. Set `STARCOM_ENABLED=true` and restart the appropriate backend service only once the secret, real QCID and migration are ready. Keep this flag false to stop outbound delivery; existing subscriptions keep operating. Leaving STARCOM_QCIDS empty disables attribution hooks as well. Every backend instance may run the worker: row locks and unique constraints coordinate claims.
8. Complete the live acceptance test below with Starcom before scaling spend. A 200 response alone is not proof of attribution.

Do not run the sandbox initializer or campaign import script on production to enable this feature. Do not update existing subscription/payment rows to simulate a payment.

## Checklist mapped to the PDF

| PDF requirement | Code status | Operational requirement |
| --- | --- | --- |
| Section 1: keep existing checkout and tags | Added independent tracking helpers and queue; existing provider payloads unchanged | Regression checks and staging smoke test |
| Sections 1–2: registered QCID | Server allowlist plus existing published CMS campaign validation | Create/publish the campaign and provide its QCID |
| Section 2: exact click_id, up to 512 characters | Captured without trimming, double decoding or truncation; text storage | Starcom supplies real IDs |
| Section 2: localStorage/new tabs | Dedicated storage survives tab changes; repeated same click does not reset its time | Browser storage must be available for browser-only continuity |
| Sections 2/4: save server-side early | Campaign visit records the click; login binds the visit; authenticated tracker also saves it; checkout stores a snapshot before redirect | Apply migration and configure QCID |
| Section 2: preserve query through landing | Existing campaign visit receives original query; stored snapshot survives bKash return | Verify final ad URL/any external redirect during acceptance |
| Section 2: verify-path trigger | Verification reconciles persisted successful payment evidence; webhook hook and worker also recover | Actual bKash payment callback must be received |
| Section 3: POST endpoint/PID/event/currency | Exact specified HTTPS endpoint, PID, subscribe and BDT | Obtain signing secret |
| Section 3: actual amount and trxID | Uses confirmed payment amount, never CMS list price; real trxId/trxID/transactionId, never paymentId fallback | Provider confirmation must contain actual amount and trxID |
| Section 3: internal user ID/no mobile | Outbound user_id is the internal ID; phone is absent | None |
| Section 3: HMAC-SHA256 raw bytes | Serialize once, store exact body, sign and transmit that same UTF-8 string | Correct secret |
| Section 3: receipt stored next to trxID | order_id/conversion_id in permanent queue row | Review receipt SQL below |
| Section 3: 400/403 not retried unchanged | Terminal failure with HTTP status and attempt log | Correct config/request; reconcile before any manual replay |
| Section 3: 5xx/timeouts retry | 1 min, 5 min, 30 min, then 2 h intervals until 24 h after confirmed payment | Starcom must clarify durable order_id idempotency, below |
| Section 3: no resend after 200 | sent or accepted_missing_receipt terminal state; permanent per-user/per-order uniqueness | Never reset these rows for a test |
| Section 3: first-ever paid subscription only | Global per-user job, prior payment history across all Quizard games and imported payer-only subscriptions | Accurate historical payment records required |
| Section 3: pending/failed/renewal/resubscription exclusion | Confirmed processed payment only; prior paid history excludes resubscriptions; explicit renewal flags excluded | None |
| Section 3: seven-day window/no organic | Configured QCID + exact click + recorded click time; expired/no-click ignored | Actual provider click timestamp is not decoded from opaque IDs |
| Section 4: queue and retry isolation | Dedicated background worker; failed tracking cannot reject login or payment | Backend process must remain running |
| Section 4: log each delivery | Exact request body stored once, each attempt's HTTP status/error/receipt logged | Use protected database access |
| Section 5: test subscription flagged | STARCOM_TEST_USER_IDS sets is_test on queue records; own reconciliation figures can exclude it | Set internal ID before the real test payment |
| Section 5: real mobile Bangladesh payment, attribution and duplicate acceptance | Pending external acceptance | Starcom and advertiser must execute together |

## How it works

Browser `click_id` plus QCID -> dedicated localStorage -> campaign visit/login and authenticated `/api/starcom/attribution/` -> `starcom_attributions` -> immutable `request_data.starcom` snapshot on the pending subscription -> persisted bKash success -> `starcom_conversion_jobs` -> background signed POST -> receipt and attempt log.

`POST /api/starcom/attribution/` requires the normal user Token authorization and a JSON body with `starcom_qcid`, `starcom_click_id` and `starcom_clicked_at` (ISO instant). Browser time can only move the recorded click earlier; repeated clicks never extend it. The server-recorded campaign visit timestamp takes precedence at login. Source QCIDs must be allowlisted and published in the CMS. Other campaign identifiers cannot inherit the Starcom source. The dedicated fields do not overwrite existing Meta/TikTok/Snap/Reddit metadata.

Only a processed `SUCCEEDED_PAYMENT` webhook is evidence for delivery. The existing `isSubscribe` entitlement can reflect registration before charge, so verification alone never fabricates a conversion. The verification hook reads the already persisted payment. The worker also recovers missed enqueues independently of browser returns, within the permitted delivery period. Callbacks, verification retries, concurrent services and multiple workers cannot create a second row for the same user/order.

Business timestamps use Asia/Dhaka in timestamp-without-time-zone columns. Exported tracking snapshots carry `+06:00` explicitly; provider timestamps retain their specified timezone. The attribution window compares click time with payment time, not job execution time. Browser receipt time approximates click time because click_id is opaque and the specification provides no authenticated click timestamp.

Historical exclusion reads subscription payment status plus current/legacy webhook evidence and verified analytics payment facts. It does not mark existing accounts as new merely because this integration was installed later. If the database has no historical evidence for an old payer, exact first-ever classification cannot be established from this integration alone.

The gateway's firstPayment flag is not sufficient by itself: existing provider history shows that it can be false on a real initial charge. Explicit renewal transaction types are excluded, and persisted user-wide payment history determines whether the charge is the first paid subscription.

## Delivery edge cases to agree with Starcom

- A successful HTTP 200 immediately stops retries, even if JSON or conversion_id is invalid. The row becomes `accepted_missing_receipt`; ask Starcom to reconcile order_id without resending.
- If a process dies mid-delivery, a stale sending job is marked failed after five minutes, with an unknown-outcome diagnostic. Ask Starcom about that order before replaying; the job is not silently resent.
- The PDF requires timeout retries, but also says duplicate suppression lasts only a few minutes. If Starcom accepted an event and the response was lost, a later prescribed retry could be counted again. **Obtain written confirmation that order_id is idempotent throughout the 24-hour retry window**, or a receipt lookup API. Client-side code cannot guarantee exactly once across an ambiguous network timeout without that provider support. Normal acknowledged successes are never resent locally.
- No signing secret or real campaign was available during development. No real charge or external postback was generated by the automated tests.

## Database verification and own figures

Use PostgreSQL on the configured Node backend database. These are new feature tables, unrelated to Banglalink MySQL tables:

```sql
SELECT user_id, qcid, length(click_id) AS click_length, clicked_at, updated_at
FROM starcom_attributions ORDER BY updated_at DESC LIMIT 20;

SELECT user_id, subscription_id, qcid, order_id AS bkash_trx_id,
       conversion_id, status, attempts, http_status, is_test,
       created_at, expires_at, last_error
FROM starcom_conversion_jobs ORDER BY id DESC LIMIT 50;

SELECT j.order_id, j.conversion_id, j.request_body, a.attempt,
       a.http_status, a.error, a.created_at
FROM starcom_conversion_jobs j
LEFT JOIN starcom_delivery_attempts a ON a.job_id=j.id
ORDER BY j.id DESC, a.attempt DESC LIMIT 100;

SELECT qcid, count(*) FILTER (WHERE status='sent') AS accepted_new_subscribers,
       coalesce(sum((request_body::jsonb->>'val')::numeric)
         FILTER (WHERE status='sent'),0) AS accepted_amount_bdt
FROM starcom_conversion_jobs WHERE is_test=false GROUP BY qcid;
```

Accepted in the last query means server receipt, not independently verified Starcom attribution. Keep test records flagged instead of changing platform revenue/payment history. Existing platform analytics are unchanged.

## Acceptance test

1. Publish the correct offer and share its actual QCID with Starcom; verify the signed secret privately.
2. Log in with a previously unpaid test account, identify its internal auth_user.id, and set STARCOM_TEST_USER_IDS before the charge.
3. Starcom clicks a real live ad on a mobile device in Bangladesh. Confirm the landing has the entire click_id and correct QCID.
4. Complete a real lowest-tier bKash payment. Do not synthesize a success webhook or manually set payment flags.
5. Confirm one queue row has status sent; share its order_id/trxID and conversion_id with Starcom.
6. Ask Starcom to confirm campaign/creative attribution, subscribe event, actual paid amount and BDT in their reports. Confirm is_test=true in our reconciliation data.
7. Coordinate their deliberate duplicate acceptance test using their approved procedure. Do not reset a sent job or issue a second production postback yourself. Confirm no extra conversion is counted.
8. Resolve the timeout/idempotency question above. Only scale spend after the acceptance criteria pass.

## Verification commands

Backend protocol/regression: `bun test tests/starcom.test.ts tests/adConversionQueue.test.ts tests/adEvents.test.ts`.
Database integration: `bun test tests/starcomDatabase.test.ts` with a valid TEST_DATABASE_URL for staging or an isolated local sandbox. Its temporary schema is rolled back. Never point this test at production.
Frontend: `node --experimental-vm-modules --test tests/starcom-attribution.test.mjs tests/ads-tracking.test.mjs tests/meta-purchase-tracking.test.mjs tests/subscription-verification.test.mjs`, then `npm run build`.

## Complete change inventory

Backend (`Quizard-Backend-Node`):

- `.gitignore`: include the new migration in Git.
- `migrations/20261017_starcom_tracking.sql`: four new tables and lossless click-column widths.
- `src/lib/starcom.ts`: validation, attribution window, payload, signature, delivery protocol and retry schedule.
- `src/lib/starcomOffer.ts`: validated campaign 301 Tournament base price of BDT 40; `tests/starcomOffer.test.ts` verifies source/game isolation.
- `src/lib/starcomQueue.ts`: server attribution, checkout snapshot, first-user historical checks and unique queue insertion.
- `src/lib/starcomConversions.ts`: optional, failure-isolated application hooks.
- `src/lib/starcomDelivery.ts`: receipt persistence, attempt logs and retry decisions.
- `src/jobs/starcomConversionWorker.ts`: recovery, locked claims and background delivery.
- `src/routes/starcomRoute.ts`: authenticated browser attribution API.
- `src/controllers/authControllers.ts`: bind click attribution at login.
- `src/controllers/subscriptionControllers.ts`: save attribution before redirect and reconcile on verify.
- `src/lib/adConversions.ts`: enqueue Starcom independently after the existing committed payment hook.
- `src/lib/campaigns.ts`: preserve 512-character IDs and the first landing timestamp for allowlisted Starcom campaigns.
- `src/lib/campaignCallbackQueue.ts`: suppress generic GET jobs for Starcom QCIDs only, including already queued jobs.
- `src/jobs/campaignWorker.ts`: use the guarded generic callback claim.
- `src/index.ts`: mount the new route and start its worker.
- `tests/starcom.test.ts`: protocol, validation and queue unit tests.
- `tests/starcomDatabase.test.ts`: actual PostgreSQL migration/attribution/queue/receipt tests with rollback.
- `tests/starcomRoute.test.ts`: authenticated API contract tests.
- `tests/starcomExclusivity.test.ts`: keep Starcom signed-POST-only while preserving other campaigns' GET callbacks.
- `docs/STARCOM_TRACKING.md`: this checklist and operational handoff.

Frontend (`quizard-nextjs-frontend`):

- `.gitignore`: include the new regression test in Git.
- `src/helper/starcomAttribution.js`: dedicated localStorage capture and payload.
- `src/components/StarcomAttributionTracker/StarcomAttributionTracker.jsx`: authenticated persistence on session/URL changes.
- `src/app/layout.js`: mount the tracker under Suspense.
- `src/helper/adsAttribution.js`: optional Starcom metadata in checkout payloads.
- `src/lib/clientFetch.js`: optional metadata in native login requests.
- `tests/starcom-attribution.test.mjs`: click persistence and request-preservation regression tests.
- `docs/STARCOM_TRACKING.md`: frontend behavior and deployment checklist.

The pre-existing local deletion of `public/banners/campaign/camp3_latest.jpeg` was preserved; it is not part of this implementation.

## Verification record

- 25 backend Starcom/protocol/API/database/exclusive-delivery and existing advertising regression tests passed in the latest staging run. The database fixtures were rolled back. The earlier 23-test set also passed against a disposable local PostgreSQL 18 database.
- 20 frontend attribution, existing advertising, Meta Purchase and subscription verification tests passed.
- Frontend production build passed with the staging API target. Backend application bundle compiled successfully.
- The full backend suite on the disposable local database had 169 passes and 7 failures in content/gameplay tests while Redis was unavailable. The full frontend suite also encounters existing analytics harness failures (`react` useEffect mock missing). These suites are not claimed fully green; those unrelated files were not modified.
- No production migration, real payment, external Starcom POST, commit, push or deployment was performed. The updated staging database login was verified without exposing its password. No signing secret or real Starcom QCID has been supplied yet.
