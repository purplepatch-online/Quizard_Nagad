# Daily revenue and user performance accuracy

## Why the October 11–26 export was incomplete

The supplied workbook contained 24 rows, only October 11–15, with activity concentrated on October 11. Quizard's report returned early whenever the legacy `get_renew_rev_email_by_date_range_portal` function returned any rows. That function starts from `report_dailycharging`, uses fixed event IDs and old display names, reads only `webhook_webhook` for first payments, and excludes players whose latest subscription is cancelled. It therefore omits newer callback evidence, activity-only dates and custom events. Errors were swallowed and missing metrics became zeros.

Staging inspection confirmed quiz summaries and newer successful payment callbacks on later days. Recent `subscription_webhook_events.PayloadJson` values also contain a JSON-string root around the JSON object, which previously hid amounts and provider timestamps from the shared evidence reader.

## Correct Quizard source

`getDailyRevenueReport` validates ordered Bangladesh dates and routes portal 15 to `getQuizardDailyRevenue`. Other portals retain their existing legacy source. No legacy report rows are mutated or backfilled. Normal requests read all aggregates inside one read-only repeatable-read snapshot. Shared analytics cache keys advance to v10 so old decoded revenue results cannot be reused.

The new query aggregates payments and quiz results separately and merges the union of `(Dhaka date, normalized billing service)` keys. This prevents payment-to-round multiplication and preserves both payment-only and activity-only rows. No fixed event ID list or charging-snapshot dependency remains for Quizard. Required query errors propagate instead of masquerading as zero activity/revenue.

- Payments: `paymentSource` combines both callback stores and existing reconciled facts. It matches company-15 subscriptions, normalizes object and string-encoded payloads, converts offset-bearing provider timestamps to Asia/Dhaka, deduplicates provider identities and flags conflicting amounts. Actual verified amounts drive revenue; CMS price and quiz-summary amount never stand in for money collected.
- Revenue: successful verified subscription and renewal payments only. Failed, refund, unknown-type and unverified records are excluded. Unknown/unverified success counts appear as quality diagnostics. Counts are payment transactions, not portal-wide distinct subscribers.
- New paid subscriptions: first observed positive verified receipt per subscription agreement. Candidate agreements are checked against older receipts in both callback tables and reconciled facts, outside the selected range too. Same-payment replays do not establish an earlier charge. This does not depend on `firstPayment`, which is false on real first-charge examples. Subsequent in-range successful receipts count as renewals in this report. Canonical payment-source transaction kinds remain unchanged for other reports and unknown-kind cash exclusion.
- Activity: `quizapp_quizplaysummery`, portal 15, `is_valid=true` and positive `question_count`; grouped by recorded service when present, otherwise CMS subscription service, otherwise `Event-{id}`. Includes inactive CMS events' historical activity. Invalid/incomplete summaries are excluded. Do not exclude a historical player because their subscription is cancelled now.
- Player identity: user ID preferred; normalized phone fallback when missing. Unique per date/service across shared-service events. Summing service player counts is not portal-wide distinct users.
- Completed rounds: valid summary count. Correct answers and questions: recorded sums. Accuracy: `100 * correct / questions`; average score: mean correct answers; round time: mean recorded elapsed seconds. No activity produces null averages, not fictitious performance zeros.
- Current campaign: campaign-attributed initial payment on the subscription's creation date. Previous campaign: initial payment later than creation. Organic: no campaign. Referral: qualifying relationship existed at payment time, counted through EXISTS to prevent join fanout; overlaps the campaign/organic categories.
- Subscription bases: subscription records created before each boundary and not cancelled before it, not verified paid entitlements or unique accounts. They are labeled accordingly in the UI. They cannot reconstruct every historical status transition. Registered-account churn remains unavailable. Service unsubscribe rate and referral growth are now calculated from dated subscription/referral evidence as described below.

## API, UI, email, Excel

Existing `/api/admin/analytics/revenue/daily` and `/daily-revenue` routes retain their contract. Service rows additionally expose `completed_rounds`, `correct_answers`, `total_questions`, `accuracy_pct`, `average_score`, `average_round_seconds`, `renewal_charging`, `total_charging`, and payment quality counts. Reports expose `data_source`, `notes`, and `quality`. Date fields are ISO Bangladesh calendar dates. The export now honors `event_id`, matching the report.

The admin table shows the new performance and renewal metrics, failed payments and methodology notes. Excel includes performance columns and a Definitions sheet; nullable values remain blank or explicitly unavailable. Email uses the same report and adds performance and renewal columns. Customer/account identifiers are not added to this aggregate workbook.

## Performance and migration

The shared payment source now performs an indexed subscription lookup per eligible receipt. The previous materialized key-to-evidence nested join could become quadratic when PostgreSQL underestimated evidence cardinality. Payload decoding is materialized once before repeated field extraction.

Apply `migrations/20261028_daily_revenue_evidence.sql` outside a transaction. It creates an unrestricted webhook timestamp index (the old index applied only to positive amounts) and a valid-summary portal/date index. Indexes have been applied to staging only. Deploy this migration separately to production with the backend release; no production changes were made during development.

A staging run for October 11–26 returned 75 daily service rows across all 16 dates in approximately 9 seconds after the fixes. These are staging findings, not independently audited live totals. The corrected Downloads workbook is explicitly labeled STAGING. Re-export from production after deployment to obtain the live result.

## Regression coverage

`dailyRevenueAccuracy.test.ts` uses transaction-local temporary tables and rolls back all fixtures. It covers activity-only/payment-only days, distinct players across shared services, valid/invalid/cross-portal results, weighted accuracy, round times, inactive historical events, cancellation after play, duplicate legacy/new callbacks, double-encoded JSON, UTC/Dhaka midnight, delayed receipt, first/renewal/failed payments, referral attribution, current/previous campaigns, event filtering, reversed ranges and actual Excel cell values. Existing provider-evidence tests cover stale facts, unknown kinds and conflicting amounts. API authentication/JSON/email/XLSX tests remain in `dailyRevenueReport.test.ts`.

Only the sandbox/staging databases are used for tests. No payments, emails or production mutations are needed to validate this change.

## Accumulated revenue view and campaign response comparison

The Quizard daily API now returns `accumulated_services` alongside the unchanged daily `services`. Each accumulated row covers exactly `from` through `to`, inclusive, grouped by normalized billing service. The admin **Daily breakdown / Accumulated by service** selector switches between the two arrays. The end date initializes from the selected report range. Export forwards `view=accumulated` through the Next proxy and exports the same period rows, including the complete date-range label.

Additive payment and performance counters are summed across all days, not the current UI page. Revenue is accumulated in integer paisa before converting to BDT. Period player counts are separately computed with SQL `COUNT(DISTINCT player_key)`, so returning players are not counted again each day. `active_player_days` is the sum of daily service player counts and is deliberately separate. Accuracy is recomputed over all questions; average score and time are calculated over all rounds. Daily averages are never averaged without their weights. Accumulated unsubscribe rates are recomputed using period cancellations divided by period-exposed agreements, rather than summed or averaged from daily rates. Referral growth sums deduplicated daily links. A range with no new activity may still include agreement-base/rate rows.

Campaign funnel API fields have different cohort meanings:

| Field | Campaign response meaning |
| --- | --- |
| `paid_subscriptions` | Paid members of the new checkout cohort |
| `previous_paid_subscriptions` | Payers belonging to earlier subscription cohorts |
| `total_paid_subscriptions` | New + previous cohort counts |
| `revenue_bdt` | New cohort collections only |
| `total_revenue_bdt` | New plus previous cohort collections |

A read-only staging response for campaign 46 on October 25 returned new paid 6, previous paid 62, total paid 68, `revenue_bdt=220`, and `total_revenue_bdt=2800`. This confirms that the two revenue fields are not interchangeable. These are cohort-source observations, not independently verified provider cash totals.

The campaign KPI revenue card already used combined `collections_minor`, while the row displayed only `revenue_bdt`. That explains previous-paid rows with zero displayed revenue. The table now displays `total_revenue_bdt` (with backward-compatible fallback), and Excel includes explicit New Cohort Revenue, Previous Cohort Revenue, and combined Revenue columns. A renewal-only regression verifies a row with new revenue 0 and combined revenue 30 exports combined revenue 30.

Campaign cohort counts must not be added to Revenue transaction counts. As of the October 29 correction, both use the canonical receipt evidence: exact agreement IDs, selected provider payment dates, positive verified amounts and provider deduplication. The former 30 BDT fallback, lifetime/future receipt matching and same-user/campaign-date guesses have been removed. Campaign cancellation counts use cancellation dates rather than the current status of a creation-date cohort. Campaign new/previous payer grouping still differs from transaction counts; see CAMPAIGN_EMAIL_AND_CHURN_AUDIT.md. The cache namespace is v13.

Regression tests cover a returning player on two dates (period unique players 2 versus player-days 3), unequal question counts (weighted accuracy 72%), weighted average score/time, revenue/payment sums, two distinct services, and accumulated Excel date-range preservation. API/workbook tests continue to run only in the sandbox.


## Correction of the five new-paid subscription columns, unsubscribe rate and referral growth

The user-provided October 22–28 campaign workbook has 82 new-cohort paid members, 1,613 previous-cohort payers, 1,695 combined and 22 cohort cancellations. These are campaign-source cohort counts, not a ground-truth first-charge ledger: that SQL can match successful evidence from outside the cohort date/range or another subscription for the same user. The five Revenue columns must use actual agreement/payment identities instead of copying these totals.

Read-only staging inspection found newly created agreements with their first successful actual charge marked `firstPayment: false`. Using that field as the sole new-subscription rule caused the near-zero new-paid/campaign/organic/referral columns. Revenue now selects one earliest positive verified receipt per agreement in range, then searches earlier legacy callbacks, normalized modern callbacks, and verified payment facts for an earlier different payment on that agreement. Agreements with prior successful evidence are excluded from new paid counts. This is first *observed* payment given imported history, not a guarantee that no historical receipt was ever lost. Imported callbacks and first-payment history indexes must be retained.

The four attribution fields use those same new paid agreement identities:

- Current Campaign: non-null campaign, first successful charge on creation date.
- Previous Campaign: non-null campaign, first successful charge after creation date.
- Organic: no campaign assigned.
- Referral: a non-self referral relationship existed by payment time in either current `quizapp_referdetails` or legacy `quizapp_redeemdetails`. Both stores use buyer=`referral_user_id`, owner=`referee_id`, confirmed against the Django signal. Referral is a subset which can overlap the other three; do not add all four as disjoint categories.

Refund, failed, zero-amount and unverified receipts never establish a newly paid agreement. Duplicate receipts count once. A provider first-payment flag changing does not change actual collected revenue. Existing imported history can change which agreement is first observed; no payment or subscription rows are rewritten.

Unsubscribe Rate is `100 * dated cancellations / exposed agreements`. Daily exposure is registered/active/successful/cancelled agreements created by day end and not cancelled before day start. Period exposure counts these agreements once over the whole selected period. The first usable cancellation date comes from `cancelledTime`, or terminal cancellation callbacks for terminal agreements. Incomplete/failed checkouts are not the denominator. Historical cancelled agreements without a usable cancellation date, or with a date before their creation day, are excluded rather than assigned an invented day. An empty denominator returns 0%, with exposure and cancellation counts also exposed on the row for audit. This is an observed agreement-cancellation rate, not unique-customer churn or a reconstructed lifecycle after reactivation.

Referral Growth is the count of newly recorded referred buyers on the relationship's Bangladesh date. Duplicate links across both referral tables are merged using their earliest date; self-links are excluded. Service attribution uses the referred buyer's qualified service agreements known by report end, not the referrer's subscriptions. A buyer may contribute to multiple services; buyers without a service appear under Unattributed, except in an event-scoped report. Referrals are not equivalent to new paid referrals: applying a referral and paying can occur on different days.

Rows now expose `cancellations`, `exposed_agreements`, `period_cancellations` and `period_exposed_agreements`. Zero rates/counts mean no qualifying events under these rules; they are no longer blanket null placeholders. Schema initialization adds the legacy referral table in the sandbox only; production already has it. No production data is changed by this fix.

Regression coverage includes false first-payment flags on real initial charges, earlier receipts outside range, unchanged cash totals, current/previous/organic/referral attribution, cancellation denominator/rate, unequal daily exposure and period aggregation, duplicate modern/legacy referral links, and first-payment/referral time boundaries. Existing fixture tests roll back all inserted evidence.

Read-only staging verification for October 22–28 produced 315 first-observed paid agreements: 63 current campaign, 179 previous campaign and 73 organic. Of these, 22 have a qualifying referral link (overlapping subset). Every daily row reconciled new paid = current + previous + organic. Period referral growth was 3 service-attributed links. Example: Islamic Quiz has 98 new paid (38 current, 41 previous, 19 organic), 4 referred payments, 1.00% observed unsubscribe rate and referral growth 1. Tournament has 156 new paid, 2 referred payments and 2.47% observed unsubscribe rate. The source is staging, not a production audit. The 82 campaign-workbook new-cohort count has a narrower cohort scope and different matching rules, so it must not be substituted for the complete service/organic/older-agreement first-charge counts.

Final validation: 233 backend tests passed, with 1,893 assertions. The corrected staging workbook was opened again with ExcelJS and the seven requested columns were checked directly.
