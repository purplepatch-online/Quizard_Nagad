# Revenue from provider evidence

## Corrected calculation

The dashboard range report previously read only `analytics_payment_facts`, which was stale and omitted valid provider payment records. A separate daily report read that ledger without the same verification rules, divided a billing service's revenue among active CMS events, and launched a delete/insert snapshot write from a GET request. It converted money into fictional payment counts using `revenue / 30`, zeroed the 40 BDT bucket, and could interleave concurrent requests into duplicate snapshot rows. These snapshots are not reliable cash evidence. Renaming their service labels does not correct their counts.

`src/analytics/paymentSource.ts` now supplies a read-only SQL relation shared by the dashboard and daily revenue report. It combines:

- `webhook_webhook`: legacy provider payment notifications.
- `subscription_webhook_events`: current provider payment notifications, parsed from `PayloadJson`.
- `analytics_payment_facts`: supplemental immutable records (including confirmed checkouts and refunds), used when stronger raw notification evidence is absent.

Raw notifications join a Quizard subscription by its provider request/subscription identifier and `company_id=15`. Latest matching request identity has priority; fields are not mixed across subscriptions. Raw provider evidence overrides stale cached amounts/classification. Duplicate callbacks and overlapping old/new records are deduplicated by payment ID and transaction ID. A payment with conflicting successful raw amounts is excluded from verified revenue and flagged `amount_conflict`. Unmatched raw notifications are not asserted to belong to Quizard; they require separate source reconciliation. Wordly subscriptions under portal 18 are excluded.

Confirmed gross is the exact sum of `amount_minor` for matched successful verified subscription and renewal records, divided by 100 only for display. The CMS current price never reprices historical charges. Actual 30 BDT and 40 BDT provider records remain distinct. Refunds remain separate and reduce net collections; one-time checkouts and unknown payment types are excluded from subscription revenue. An ordinary failed attempt is not automatically a reconciliation problem. Bad amounts, conflicting amounts and unclassified/unverified successful records remain reconciliation items.

The provider's explicit `firstPayment=true` means subscription; `false` means renewal. This flag takes priority over receipt date and creation-date hints. Without a flag, matching due date and subscription creation date can identify an initial charge; later due dates indicate renewal. Otherwise the payment stays unknown. Do not infer a first charge from today's subscription status, its price, gameplay, or the existence of a new account. An absent initial-payment notification requires provider evidence before it can be counted.

All database timestamps without a timezone are Bangladesh local timestamps. ISO provider timestamps with `Z` or an offset are converted to Asia/Dhaka once. API boundaries use `>= from::date AND < to::date + 1`. Raw notification selection includes later received callbacks for payment dates in the range. PostgreSQL 16+ `pg_input_is_valid` guards malformed JSON/timestamps. Raw legacy payment-time columns must retain their existing Bangladesh-local semantics.

## Event attribution

Cash belongs to the subscription's billing service. Daily rows use service names such as `Tournament`, not a share allocated to each active event. An event filter uses an explicitly recorded event ID when available. Without explicit attribution, a single active CMS event with the same service and matching campaign dates can resolve the event. Multiple matching events leave the cash at service level, unallocated; it is never divided between them. Changing current CMS configuration cannot retrospectively prove which event a shared historical subscription was intended for. Rule 157's `Gaza` service is independent from `Tournament` and receives no Tournament money.

## API endpoints

Base URL: `https://cms.quizard.live`. Every endpoint requires an authenticated staff session: `Authorization: Token <staff-token>`.

- `GET /api/admin/analytics/report/revenue/overview?from=2026-10-08&to=2026-10-13`: dashboard metrics, daily series, paginated payment rows and `extra.paymentAmounts` (actual amount/service counts and exact minor-unit revenue).
- Alias: `GET /api/admin/analytics/revenue/overview` with the same parameters.
- `GET /api/admin/analytics/report/revenue/transactions?from=...&to=...`: payment evidence, provider identifiers and source.
- `GET /api/admin/analytics/report/revenue/renewals?from=...&to=...`: recurring-payment report.
- `GET /api/admin/analytics/report/revenue/refunds?from=...&to=...`: provider-confirmed refunds.
- `GET /api/admin/analytics/report/revenue/reconciliation?from=...&to=...`: unresolved evidence.
- `GET /api/admin/analytics/revenue/daily?date=2026-10-13`: daily KPIs and billing-service breakdown. Alias `/api/admin/analytics/daily-revenue`.

Optional range-report filters include `event_id=150` for Tournament Quiz, `event_id=157` for Gaza, `provider`, `status`, `q`, `page` and `page_size`. Money metrics and `extra.paymentAmounts.amount_minor` / `revenue_minor` are minor-unit strings (100 = BDT 1). Chart `value` fields and daily `revenue_bdt` are BDT. Daily gameplay and historical base KPIs retain their separate existing data sources; referral growth and unsubscribe rates are no longer fabricated by dividing totals across services.

The dashboard computes totals, chart, denomination breakdown and page from one materialized canonical relation. Its existing `extra.daily` subreport remains available and runs concurrently through the same source normalization for the final selected day. Redis report cache uses a new version namespace with a 30-second TTL. No payment ingestion or revenue snapshot write runs from these report reads. Financial query errors propagate instead of silently becoming zero revenue. No periodic payment worker has been re-enabled.

## Verification and deployment

[verify_quizard_revenue.sql](sql/verify_quizard_revenue.sql) contains the exact source relation and a service/amount summary for psql. It executes inside `BEGIN READ ONLY`; edit its `from_date`/`to_date` variables as needed. Never run fixture tests or reporting snapshot rebuilds against live.

Read-only verification on 2026-10-15 for 8–13 October found BDT 54,472 from 1,577 matched successful provider payments, compared with the stale ledger's BDT 32,242 from 893 verified records. Tournament service: BDT 35,500 (823 payments of BDT 40 and 86 payments of BDT 30). Daily: BDT 10,242; Sports: BDT 6,090; BCS: BDT 2,640. All successful raw payment notifications in this range explicitly reported `firstPayment=false`, so initial-payment revenue remains zero on the available evidence. This does not prove that no first charges occurred outside these captured payment sources.

The former BDT 58,650 snapshot total contains the described reporting errors and must not be treated as verified revenue. These changes do not rewrite existing `report_dailycharging` rows. If another consumer needs that table repaired, perform a separate, backed-up, explicitly scoped reconciliation from provider evidence; relabeling or changing prices is insufficient. The new API no longer depends on it.

Deploy the backend changes to activate the corrected endpoints. No production payment data or report table was changed during read-only verification. Existing production columns were inspected; isolated test initialization now includes the same legacy webhook columns. Regression tests cover source overlap, actual amounts, first charges, explicit renewal flags, UTC-to-Dhaka boundaries, unknown types, event isolation, and absence of snapshot writes.

## Revenue by quiz or tournament

Range reports return `extra.eventRevenue`, grouped by event ID and billing service over the complete filtered range, independently of transaction pagination. Each row includes `name`, `event_id`, `service_type`, `payments`, `subscription_minor`, `renewal_minor`, and `revenue_minor`. The CMS revenue overview displays these rows above the timeline. Unresolved event attribution stays at billing-service level and is labeled explicitly; shared service cash is never split among events.

## Long date ranges and errors

Payment notification identities are deduplicated before subscription lookups, and the matches are joined back to payment evidence. This resolves each request/subscription pair once rather than repeating the lookup for every callback. The revenue overview without an explicit status filter reads successful records only, because failed attempts cannot contribute to collections. The transactions and reconciliation topics retain full payment status coverage. The same actual-amount and payment-identity rules apply to both paths.

Production revenue reads run in PostgreSQL READ ONLY transactions with a 20-second limit per SQL statement. Cancellation returns HTTP 504 with JSON code `REPORT_TIMEOUT` and advice to choose a shorter range or retry. A cold long-range report still performs provider reconciliation, so it is not guaranteed to finish under load. Reports longer than 31 days are cached for five minutes; other reports remain cached for 30 seconds. The response `asOf` records generation time. No periodic aggregation or payment synchronization worker is added.

The frontend uses a 50-second request deadline, preserves JSON validation messages and translates HTML gateway responses into useful errors. It never displays a raw JSON parser exception. A read-only live check on 2026-10-15 for February 1–October 15 completed in approximately 19.3 seconds. These timings are observations, not response-time guarantees.

## Provisional subscription card

`GET /api/admin/analytics/report/subscriptions/overview` adds the `provisional_users` count metric. It counts distinct non-staff Quizard users whose latest currently eligible subscription agreement was registered within `[from, to + 1 day)` (provider `createdAt`, falling back to database `created_at`) and has no recorded positive successful payment for that agreement before the end of `to`. The quiz filter and user filter apply. Multiple unpaid service agreements count as one user. Pending/initialized checkouts, cancelled/expired agreements, unknown accounts and portal 18 are excluded.

Registration can be stored as REGISTERED/ACTIVE or SUCCEEDED/SUCCESS by this backend; the existing shared entitlement interpretation selects completed eligible agreements. A successful subscription registration is not proof that money was collected. The check uses successful positive amounts from legacy notifications, modern notifications and verified payment facts. Payment identities are matched in batches. Raw notification reads begin one day before the registration window; verified payment facts also check earlier stored history. Provider registration dates prevent a recently imported old agreement from being treated as a new unpaid registration. Failed charges, zero charges and payments after the selected end date do not remove a provisional user from that range. Provider ISO timestamps convert to Dhaka before comparison. The metric reflects currently eligible agreements created in range, not a reconstructed historical subscription-state snapshot. Missing payment evidence can leave an agreement classified as provisional; it is an observed no-payment count, not a provider bank settlement guarantee.
