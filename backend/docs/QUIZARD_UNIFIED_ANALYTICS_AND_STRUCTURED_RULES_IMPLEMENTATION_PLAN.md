# Quizard Unified Analytics and Structured Quiz Rules — Implementation Plan

**Prepared:** 12 October 2026, Asia/Dhaka  
**Project:** `/home/fedora/projects/Quizard-Backend-Node`  
**Frontend:** `/home/fedora/projects/quizard-nextjs-frontend`  
**Scope:** Quizard only, portal 15.  
**Status:** Proposed implementation; this document does not change production behavior.  
**Audience:** Product owner, backend/frontend engineers, finance, operations, and QA.

## 1. Intended result

Build one reporting workspace inside the current Quizard CMS. It should explain revenue, payments, subscriptions, quiz participation, users, rating progression, retention, streaks, XP, referrals, campaigns, content, winners, prize obligations, and operational health.

Each report and each subtab must have a separate, bookmarkable URL. Filters must be represented in query parameters and applied on the server. A copied link, reload, browser Back, export, and scheduled report must reproduce the same report scope.

Replace operational values embedded in free-form prize descriptions with structured inputs. For example, administrators enter **40 winners**, **BDT 10 per winner**, and **daily** in separate controls. The player-facing text is generated as **“সেরা ৪০ জন পাবেন ১০ টাকা বিকাশ ক্যাশ-ইন।”** from those fields. The same effective policy determines winner counts, expected prize obligations, and settlement records.

Use current CMS rule data for current offers and calculations. Preserve transaction amounts and policy snapshots for historical reporting: changing today's subscription price must not change last month's revenue.

### Requirements interpreted explicitly

- “Static filters” means stable, URL-backed GET controls and server parsing. Authenticated analytics remains dynamically rendered; it is not a publicly cached static export.
- “Everything” means a catalog of business and operational reports, with named sources, definitions, and coverage. Unknown or unavailable data is shown as unavailable, not as a fabricated zero.
- “Central values” means shared backend policies and facts. Frontend constants must not independently define event IDs, subscription prices, winner counts, payout amounts, or reward amounts.
- Graphs explain the underlying numbers and support drill-down. Every graph also has an accessible table or export.
- All implementation phases cover Quizard only. Other platforms are outside this plan, including future adapter and migration phases. Reports, imports, exports, and scheduled deliveries enforce portal 15.

## 2. Inspection findings and evidence

### 2.1 Existing legacy analytics service on the VPS

Read-only inspection was performed through SSH. The browser research tool could not open the dashboard directly, so this assessment uses the actual VPS source, Nginx configuration, service definition, and route files. It does not claim an authenticated visual walkthrough of every legacy screen.

| Item | Observed implementation |
|---|---|
| Dashboard URL | `https://analytics.quizard.live/dashboard` |
| Frontend directory | `/home/reactjs/analytics_dashboard_quizard` |
| Nginx static root | `/home/reactjs/analytics_dashboard_quizard/dist` |
| Frontend runtime | Built React/Vite SPA served by Nginx; no Next.js service is needed for this static root |
| Frontend dependencies | React, React Router, Redux Toolkit, RSuite, Chart.js, jQuery/DataTables, JSZip |
| Analytics API | `https://cms.analytics.quizard.live` |
| Backend service | `cmsanalytics.service` |
| Backend directory | `/var/www/analytics-quiz-backend` |
| Backend process | Three Gunicorn workers using a Unix socket at `gunicorn.sock` |
| Backend stack | Django, with configured MySQL and PostgreSQL sources |
| Dashboard navigation | CEO, finance, growth, and technology sections selected through Redux state inside `/dashboard` |
| Event filters | Static event lists in `src/CONSTANT/index.js`; review only the Quizard entries |
| Report filters | Component state and explicit Apply actions; not a unified query-string contract |

### 2.2 Legacy report families to preserve or improve

The following components/routes were found. They are a feature inventory, not proof that every metric is correct or every source is currently available.

| Family | Inspected examples | Replacement destination |
|---|---|---|
| Executive | `CeoDashboard`, Quizard-specific CEO revenue reports | Overview and finance overview |
| Finance | Quizard monthly/annual revenue, MRR/ARR, and bKash finance reports | Revenue, forecasts, reconciliation |
| Growth | Daily revenue/user performance, weekly revenue, campaign reports, player activity | Gameplay, subscriptions, retention, campaigns |
| Player intelligence | Player raw data, player insight, top scorers | Users and player detail routes |
| Rewards | Daily/weekly winner reports, winner insight, cashback, referral cashback and point holders | Winners, prizes, referrals, XP |
| Graphs | `/api/aud_graph/`, `/api/base_graph/`, `/api/revenew_graph/`, `/graph/revenueGraphAPI/` | Explicit time-series APIs with consistent dates and definitions |

Representative legacy API paths discovered in Redux slices include:

- `/money/getCurrentMonthCMSDashboardData/`
- `/money/getMonthlyCMSRevenueData/`
- `/money/getMonthlyCMSFinanceRevenueData/`
- `/money/getDailyCMSGrowthRevenueData/`

Legacy formulas need reconciliation rather than direct copying. Examples in the inspected Django graph code:

1. The monthly active-user graph filters by month without consistently filtering the year.
2. Historical login activity is inferred from the latest `last_login`, which cannot represent every earlier login.
3. The revenue graph reads `.all().first()` from a report table without an explicit reporting date.
4. Some missing daily snapshot data is substituted with zero, even though missing and zero are different states.
5. Source event IDs are manually listed, which misses newly created tournaments.

### 2.3 Current Hono and Next.js starting point

| File/component | Existing capability | Required refactor |
|---|---|---|
| `src/controllers/analyticsReportControllers.ts` | Events, content, users, and user detail APIs | Thin controllers delegating to scoped reporting services |
| `src/routes/analyticsReportRoute.ts` | Four analytics endpoints | Versioned report families, metadata, exports, separate details |
| `src/lib/campaignReports.ts` | Quizard campaign funnel, payment-base snapshots, legacy revenue and campaign reports | Reuse source knowledge; share definitions with interactive reports and exports |
| Frontend `src/app/admin/analytics/page.js` | Parallel initial loading of events, content, and users | Load only the active route's report and needed metadata |
| `AnalyticsStudio.jsx` | Content/user sections and content engagement presentation | Shared shell plus separate report pages |
| `UserAnalyticsTab.jsx` | Filters, user list, detail dialog, hand-built graphs | URL-driven list and separate detail subroutes; shared chart components |
| `RulesStudio.js` | Price, currency, frequency, question/time/XP inputs | Structured prize controls and version publishing workflow |
| `RuleInformation.jsx` | Markdown token substitution for existing fields | Render approved terms and prize descriptions from resolved policy |
| `src/lib/eventCatalog.ts` | Rule-backed event catalog with pricing and descriptions | Historical catalog support, version IDs, structured policy payloads |
| Winner jobs | Daily default limit 50; weekly default limit 10 | Read event-specific effective prize/winner policy, preserving scheduler timing |

Current analytics issues observed in source:

- Content category filtering affects the item list but not every summary/trend query.
- User summary cards are global while the user table is filtered; this is currently documented but can confuse readers unless prominently labelled.
- Some analytics dates use UTC `Date` construction instead of explicit Dhaka business-day bounds.
- Content analytics can flush an in-memory click buffer during a GET request. Readers should not have to trigger persistence.
- Some user histories are returned in full, while recent plays are capped. Each dataset needs explicit pagination and completeness metadata.
- Stored streak counts can be shown as active even after the streak has expired; use the same activity policy as the player profile.
- Hand-built charts and table formatting are repeated across components.
- There is no single financial transaction fact used by all interactive revenue reports.
- Current prize fields `prize1`, `prize2`, and `prize3` are Markdown strings; the settlement limit is defined separately.

### 2.4 Current production/staging boundaries

The inspected VPS now has separate live and staging services. Earlier conversation service mappings are not sufficient for this new plan.

| Environment | Frontend | Backend |
|---|---|---|
| Staging | `bin.quizard.live`, `QuizardFrontend.service`, port 3000 | `dotnet.quizard.live`, `QuizardBackend.service`, port 5001 |
| Live | `quizard.live`, `QuizardFrontendLive.service`, port 3004 | `cms.quizard.live`, `QuizardBackendLive.service`; confirm its listening port before deployment |
| Legacy analytics | Static `analytics.quizard.live` frontend | `cms.analytics.quizard.live`, `cmsanalytics.service` |

Before implementation, verify database/Redis environment separation with redacted connection fingerprints. Do not assume different services mean different data. Shared worker state must have one authoritative scheduler or reliable distributed leases. Do not duplicate payment ingestion or winner settlement while introducing reports.

## 3. Quizard scope and report navigation

All reports are scoped to Quizard portal 15. There is no platform selector or cross-platform total. Archived and active Quizard tournaments remain available as event filters. Any legacy report import must explicitly select portal 15.

Use a shared `/admin/analytics` layout with a readable heading, environment indicator, business timezone, data freshness, report navigation, and filter bar.

`/admin/analytics` redirects to `/admin/analytics/overview`. The currently combined page remains compatible through a redirect or a short transition layer.

### Separate URLs for every report and subtab

| Section | Route | Purpose |
|---|---|---|
| Overview | `/admin/analytics/overview` | Business summary, trends, important changes |
| Revenue | `/admin/analytics/revenue/overview` | Actual collections, refunds, net collections |
| Revenue | `/admin/analytics/revenue/transactions` | Individual payment facts and drill-down |
| Revenue | `/admin/analytics/revenue/renewals` | Renewal attempts, outcomes, amounts |
| Revenue | `/admin/analytics/revenue/refunds` | Refund facts and references to original payments |
| Revenue | `/admin/analytics/revenue/reconciliation` | Source mismatches, duplicate keys, missing mappings |
| Revenue | `/admin/analytics/revenue/forecast` | Clearly labelled price-based forecasts |
| Subscriptions | `/admin/analytics/subscriptions/overview` | Subscriber base and conversion |
| Subscriptions | `/admin/analytics/subscriptions/changes` | Activations, cancellations, expiries, reactivations |
| Subscriptions | `/admin/analytics/subscriptions/cohorts` | Subscriber retention and churn |
| Gameplay | `/admin/analytics/gameplay/overview` | Completed rounds, players, event mix |
| Gameplay | `/admin/analytics/gameplay/rounds` | Valid, invalid, trial, and abandoned attempts |
| Gameplay | `/admin/analytics/gameplay/performance` | Score, accuracy, duration distributions |
| Gameplay | `/admin/analytics/gameplay/leaderboards` | Current/historical boards under official algorithms |
| Users | `/admin/analytics/users` | Searchable account list and scoped KPIs |
| User | `/admin/analytics/users/[userId]/overview` | Account overview and linked identities |
| User | `/admin/analytics/users/[userId]/payments` | Individual payment history |
| User | `/admin/analytics/users/[userId]/subscriptions` | Subscription history and entitlement state |
| User | `/admin/analytics/users/[userId]/gameplay` | Completed rounds and attempt review |
| User | `/admin/analytics/users/[userId]/ratings` | Per-event rating history and overall summary |
| User | `/admin/analytics/users/[userId]/rewards` | XP, streak, repairs, claims |
| User | `/admin/analytics/users/[userId]/referrals` | Referral records and commission reconciliation |
| Retention | `/admin/analytics/retention/activity` | DAU, WAU, MAU, return rates |
| Retention | `/admin/analytics/retention/cohorts` | D1/D7/D30 return cohorts |
| Campaigns | `/admin/analytics/campaigns/funnel` | Visit → login → checkout → verified payment |
| Campaigns | `/admin/analytics/campaigns/performance` | Campaign/vendor/operator comparisons |
| Campaigns | `/admin/analytics/campaigns/attribution` | Attribution completeness and ambiguous shared services |
| Content | `/admin/analytics/content/overview` | Reading, click, quiz engagement |
| Content | `/admin/analytics/content/items` | Article/category comparisons |
| Content | `/admin/analytics/content/schedule` | Published, scheduled, draft, and missed schedule records |
| Winners | `/admin/analytics/winners/daily` | Official daily records, decisions, policy versions |
| Winners | `/admin/analytics/winners/weekly` | Official weekly records and scoring explanations |
| Winners | `/admin/analytics/winners/mega` | Campaign/mega prize results where an implemented policy exists |
| Prizes | `/admin/analytics/prizes/obligations` | Planned and frozen award obligations |
| Prizes | `/admin/analytics/prizes/disbursements` | Actual payout ledger and outstanding amounts |
| Referrals | `/admin/analytics/referrals/overview` | Invites, accepted referrals, attributed buyers |
| Referrals | `/admin/analytics/referrals/commissions` | Earned, pending, confirmed, forfeited commissions |
| Rewards | `/admin/analytics/rewards/xp` | Earned, spent, outstanding XP, source breakdown |
| Rewards | `/admin/analytics/rewards/streaks` | Active streaks, milestones, repairs |
| Operations | `/admin/analytics/operations/jobs` | Scheduler outcomes and report jobs |
| Operations | `/admin/analytics/operations/webhooks` | Provider processing lag and failures |
| Operations | `/admin/analytics/operations/data-quality` | Orphans, duplicates, unknown policy/source mappings |
| Operations | `/admin/analytics/operations/events` | Internal event audit, separated from verified money |
| Exports | `/admin/analytics/exports` | Export requests, progress, downloads, saved reports |

Use navigation links for these routes. A detail dialog may be an enhancement, but the account detail must still work as a normal URL. Maintain global scope while moving between sibling reports; discard incompatible filters explicitly.

## 4. URL-backed filter contract

### 4.1 Canonical parameters

| Parameter | Example | Contract |
|---|---|---|
| `from` | `2026-10-01` | Inclusive Dhaka business date |
| `to` | `2026-10-31` | Inclusive Dhaka business date in the UI |
| `portal_id` | `15` | Fixed Quizard scope; default to 15 and reject other values. No portal selector is shown |
| `event_id` | `157` | CMS event ID, including inactive historical events |
| `event_type` | `Tournament` | Validated rule-backed gameplay type |
| `provider` | `bkash` | Supported verified payment provider |
| `currency` | `BDT` | Money reports must not sum different currencies |
| `service_group` | `Tournament` | Shared subscription/billing group when relevant |
| `campaign_id`, `vendor_id`, `operator` | identifiers | Source-backed dimensions |
| `status` | `succeeded` | Report-specific semantic status allowlist |
| `band`, `subscription` | `Thinker`, `subscribed` | User filters, applied before count and pagination |
| `q` | search text | Bounded text; exact ID/phone search supported |
| `group_by` | `day` | `hour`, `day`, `week`, `month` where supported |
| `compare` | `previous_period` | Explicit comparison method |
| `page`, `page_size` | `2`, `25` | Stable paginated lists, size capped server-side |
| `sort`, `order` | `amount`, `desc` | Whitelisted fields and directions |
| `as_of` | `2026-10-12T10:00:00+06:00` | Optional saved/export snapshot; server validates support |
| `include_test` | `false` | Admin-only inclusion; default excludes tagged synthetic data |

Example:

```text
/admin/analytics/revenue/transactions?from=2026-10-01&to=2026-10-31&portal_id=15&event_id=157&provider=bkash&currency=BDT&status=succeeded&page=1&page_size=25&sort=paid_at&order=desc
```

### 4.2 Behavior

1. The Server Component reads `searchParams`, validates them, and resolves defaults in Asia/Dhaka.
2. A shared filter schema normalizes defaults, enums, IDs, dates, and sorts for all APIs.
3. The filter bar uses a GET form with named controls and an Apply button. Date presets update the same parameters.
4. Paging, sorting, and chart drill-downs generate links preserving relevant scope.
5. Apply resets `page=1`; Back/Forward restores both controls and report results.
6. Stable canonical parameter ordering improves cache keys and saved report comparisons.
7. Invalid dates/ranges or unsupported filters produce an explanatory error, not silent ignoring.
8. Per-report metadata declares supported filters. Hide irrelevant controls rather than accepting inert parameters.
9. Unknown or unavailable source combinations display a clear coverage message.
10. Personal phone/identity searches should be shared only through authorized admin links; do not publish them in public URLs or analytics trackers.

### 4.3 Date implementation

The UI exposes inclusive dates. The backend resolves them to `[from 00:00:00, dayAfter(to) 00:00:00)` in Dhaka. For existing timestamp-without-time-zone business columns, bind these as local text/timestamps or dates; do not serialize JavaScript UTC dates into these bounds.

```sql
WHERE paid_at >= $1::text::date
  AND paid_at < ($2::text::date + 1)
```

The backend supplies `today`, `timezone`, resolved bounds, and comparison bounds. Avoid browser-local default date calculations and month-only filters without a year.

“Previous period” has exactly the same number of business days. A zero denominator produces an undefined comparison with explanatory text; it must not display infinity or a misleading 100% growth.

## 5. Shared domain definitions and metric registry

Create a backend registry for metric definitions, versions, dimensions, source availability, units, and drill-down targets. APIs compute metrics; frontend components format returned values and render charts.

Reuse existing authoritative helpers: `subscriptionAccess.ts`, subscription entitlement policy, shared daily/weekly scoring, rating policy, XP ledger, and referral summary. Extract shared services where logic is currently embedded in controllers. Do not fork those algorithms inside analytics.

| Metric | Definition/source | Important boundary |
|---|---|---|
| Registered accounts | Eligible player accounts from `auth_user` | Separate total stock from new registrations in the selected interval |
| Completed rounds | Verified, completed summary rows | Exclude initialized all-zero placeholders; a real completed zero-score round still counts |
| Invalid rounds | Submitted completed attempts marked invalid | Show separately; do not reward or rank them |
| Unique players | Canonical account identity; normalized phone fallback only when safe | Track unresolved imported identities separately |
| Today's best score | Highest score with time from the same attempt | Same date, portal, event, and tie-breaking policy as public leaderboard |
| Accuracy | Correct answers / answered or allocated questions, explicitly labelled | Never assume all quizzes have 60 questions |
| Score/time consistency | Official weekly scoring policy for that frozen window | Do not recompute historical official results using a later algorithm |
| Current rating | Latest per-event rating, with existing overall aggregation | Rating scale may remain 0–60 if that is the algorithm's contract; question count is a different denominator |
| Active streak | Consecutive qualifying activity under the shared streak policy | Stored positive `current_streak` alone is not proof of activity today |
| XP balance | Authoritative recorded reward/spend state reconciled with ledger | Imported quiz counts are not automatically recorded XP awards |
| Referral commission | Existing commission/payment records with deduplication | A referral registration is not cash payment |
| Paid subscriber | Actual effective provider entitlement | Separate free/whitelisted access from paid subscription |
| Gross collections | Sum of distinct verified successful payment facts | Not active subscriptions multiplied by current CMS price |
| Refunds | Distinct verified refund facts in the refund reporting interval | Link to original payment; partial refunds remain partial |
| Net collections | Gross collections minus verified refunds, under one declared period convention | Label as collections; it is not accounting profit |
| Prize cash paid | Actual disbursement ledger | Published/approved winner status alone does not prove money paid |
| Prize obligation | Award decisions using frozen prize policy | Distinguish scheduled maximum, awarded, approved, and paid |
| Content unique readers | Distinct visitor identity within the specified scope | Summing article/day unique counts overstates period-wide unique users |
| Renewal success rate | Successful distinct renewal payments / distinct eligible attempts | Provider retries and repeated callbacks do not inflate either side |

For historical subscription base, churn, and cohort metrics, use historical state-change facts. The latest subscription row cannot prove the subscription state on every past day. If backfill is incomplete, expose the coverage boundary and avoid fake historical precision.

## 6. Financial reporting foundations

### 6.1 Verified existing sources

The PostgreSQL database currently contains:

- `subscription_subscriptions`: latest subscription/payment fields, current amount and frequency, account/portal links, campaign attribution.
- `subscription_webhook_events`: provider event/payment/transaction references, status, received/processed timestamps, payload JSON.
- `checkout_bkashpayment`: checkout references, transaction status, amount/currency, account/event IDs.
- `report_succeededpaymenthistory`: historical successful-payment fields including amount, payment date, and references.
- `report_revenuereport` and `report_dailycharging`: legacy reporting snapshots.
- `campaign_conversions`: verified attributed payment/renewal conversions.
- `quizapp_winnerpayoutledger`: recorded disbursed amount, winner reference, event, portal, and business timestamp.

An important limitation: `subscription_webhook_events` has no dedicated immutable amount column. Amount extraction, validation, and provenance must be implemented; do not treat a current subscription amount as the exact amount of every previous renewal.

For Quizard, `campaignReports.ts` calls MySQL procedures such as `get_renew_rev_email_by_date_portal` and `postbacksp_new` with portal 15. Audit those Quizard-specific legacy source contracts and coverage before using them for reconciliation. Do not import or invoke reports for other portals.

### 6.2 Add an immutable payment fact model

Proposed `analytics_payment_facts` fields:

```text
id
provider, provider_transaction_id, provider_payment_id
source_system, source_table, source_record_key, source_event_key
user_id, portal_id  # portal_id is constrained to 15
subscription_id, subscription_request_id
subscription_rule_version_id, billed_event_id, billing_scope_id
campaign_id, vendor_id, operator
transaction_kind: first_payment | renewal | one_time | adjustment
status: pending | succeeded | failed | cancelled | unknown
amount_minor, currency
paid_at, received_at, recorded_at
amount_source, attribution_confidence, data_quality_status
```

Design requirements:

- Provider keys are text; do not assume every provider ID fits a PostgreSQL integer or JavaScript safe integer.
- Uniqueness follows the provider's documented payment identity. Repeated delivery of one payment is one payment fact.
- A payment attempt and its successive status events are related, not independent revenue items.
- Verify webhook authenticity under existing provider integration policy.
- Client Meta analytics event values never become verified revenue facts.
- Store amount in exact minor units or `NUMERIC`, not floating-point finance arithmetic.
- Store zero-price activation as activation/free access, not as positive revenue.
- Refund facts have unique provider keys, original payment references, actual amounts, and refund timestamps.
- Fee/settlement facts are separate. “Net settlement” is available only when fee/settlement data is verified; otherwise show that metric as unavailable.
- Retain source provenance for every imported financial record.
- An unknown amount remains unknown and is counted in reconciliation; no silent substitution from today's price.

### 6.3 Shared services and ambiguity

Several events can share one subscription service group, such as `Tournament`. A shared subscription payment must not be counted once for each covered event.

Use explicit checkout/rule-version attribution when available. Older service-only payments belong to a shared-service bucket unless the original event can be proven. Event-level subscriber coverage and event-attributed revenue are different reports. Explain overlaps in totals.

### 6.4 Backfill and reconciliation

1. Inventory source tables and procedure contracts with row counts and coverage dates.
2. Sample records with expected payment/renewal/refund outcomes.
3. Normalize identities and references without replacing established account ownership.
4. Match checkout, webhook, successful-payment history, and campaign conversion records representing the same transaction.
5. Deduplicate by verified provider identity; uncertain duplicates enter a review queue.
6. Retain aggregate legacy snapshots when raw transaction coverage is unavailable. Label the source and grain.
7. Reconcile daily counts/amounts by provider, currency, Quizard service, and source against existing finance reports.
8. Import in resumable batches with checkpoints, explicit validation, and an audit trail.
9. Produce a difference report before designating the new finance view authoritative.
10. Never add campaign-attributed revenue on top of payment revenue; the campaign view is a grouping of the same facts.

## 7. Structured numeric rules and prize settings

### 7.1 Keep editorial text separate from operational fields

The rule editor should have clear sections:

1. Identity and appearance.
2. Gameplay and question selection.
3. Campaign schedule.
4. Subscription billing.
5. Daily/weekly/mega prize configuration.
6. Eligibility and settlement policy.
7. Terms/editorial notes and generated preview.
8. Version history and Publish action.

Existing price, frequency, question count, duration, passing score, rounds, and round XP fields remain numeric/typed inputs. New operational values are stored in structured policy records. Markdown remains useful for explanations, but must not define the executable payout count or amount.

### 7.2 Proposed records

| Model | Purpose |
|---|---|
| `cms_rule_versions` | Immutable approved snapshot of gameplay, billing, eligibility, and rule metadata |
| `cms_prize_policies` | Versioned daily/weekly/mega policy associated with a rule version |
| `cms_prize_tiers` | Ranked bands, winner quantities, exact award values, delivery methods |
| `cms_business_policy_versions` | Versioned shared rating, referral, XP, and streak policy when currently embedded in code |
| `quiz_settlement_runs` | Frozen window, algorithm version, rule/prize versions, execution status |
| `quiz_winner_awards` | Winner reference, rank, expected award, version, payable decision |
| Existing payout ledger | Actual money paid, unchanged as the cash source |
| `analytics_policy_audit` or shared CMS audit | Before/after config, actor, reason, effective time |

Rule versions need `effective_from`, an exclusive `effective_to`, author/approver, state, and monotonic version. Prevent overlapping approved versions for the same event and scope. Published policies that have been used in payments or settlement are immutable; create a new version for changes.

### 7.3 Prize form controls

| Input | Type/example | Validation |
|---|---|---|
| Enabled | Switch | Disabled differs from a zero-value prize |
| Period | Daily / Weekly / Campaign | Weekly/business window resolved centrally |
| Award mode | Flat / Ranked tiers / Non-cash | Non-cash prize needs description, not an invented monetary amount |
| Eligible winner count | Integer `40` | Must agree with tiers and supported settlement capacity |
| Rank from / to | `1` / `40` | Positive ranges, no overlap; gaps require an intentional policy |
| Winners in tier | Derived from inclusive rank range | Do not maintain a second contradictory count |
| Amount per winner | Currency input `10.00` | Exact units, non-negative; cash prizes require a positive value |
| Currency | `BDT` | Supported currency from Quizard/provider configuration |
| Delivery | bKash cash-in / transfer / non-cash | Provider method ID plus localized label |
| Minimum qualifying days | Integer, e.g. `3` | Must agree with the existing approved weekly strategy |
| Best days considered | Integer, e.g. `3` | No greater than the window length |
| Qualification conditions | Typed policy options | Shared entitlement/valid-round rules |
| Settlement deadline | Day/time fields | Asia/Dhaka, validated business window |
| Campaign duration | Explicit days or calendar months | 180 days is not automatically the same as six calendar months |
| Notes | Markdown | Editorial explanation only |

The backend owns validation and derives totals. The frontend provides immediate preview using the backend-resolved policy payload, without a second copy of financial arithmetic.

### 7.4 Example matching the screenshot

```json
{
  "eventId": 150,
  "dailyPrize": {
    "enabled": true,
    "currency": "BDT",
    "deliveryMethod": "bkash_cash_in",
    "tiers": [
      { "rankFrom": 1, "rankTo": 40, "amountMinor": "1000" }
    ]
  }
}
```

The event ID is illustrative; resolve the screenshot's actual selected event before changing its data. `1000` minor units means BDT 10.00, not BDT 1,000.

Derived output:

- Winner count: **40**.
- Maximum configured daily cash obligation: **BDT 400.00**.
- Terms text: **“সেরা ৪০ জন পাবেন ১০ টাকা বিকাশ ক্যাশ-ইন।”**
- The daily job selects at most 40 qualifying winners under that effective policy.
- Fewer than 40 qualified players produce fewer awards; unawarded amounts do not become paid cash.
- Actual paid cash comes only from the disbursement ledger.

For the visible mega-prize fragments, store rank 2 at BDT 3,000 and rank 3 at BDT 2,000 only after confirming the full source text. Rank 1 is not visible in the supplied image; do not invent its value. The editor must support independent amounts for all configured ranks.

### 7.5 Terms and prize preview

Add a shared backend resolver returning:

```text
ruleVersionId
pricing: amountMinor, currency, frequency, billingScope
gameplay: questionCount, passingScore, durationSeconds, roundsPerDay, roundXp
schedule: startDate, endDate, durationMode, timezone
prizes: structured tiers, derived winner counts, expected budgets
terms: approved template, resolved tokens, generated prize sections
```

Both admin preview and player terms pages consume this resolver. Extend explicit tokens, for example:

```text
{{subscriptionPrice}} / {{subscriptionFrequency}} সাবস্ক্রিপশন ফি।
প্রতি রাউন্ডে {{questionCount}}টি প্রশ্ন থাকবে।
প্রতি রাউন্ডের সময় {{duration}} সেকেন্ড।
সেরা {{dailyWinnerCount}} জন পাবেন {{dailyPrizeAmount}} {{dailyPrizeDelivery}}।
```

For tiered prizes, render a generated ordered list/table rather than one ambiguous `dailyPrizeAmount`. Localize numbers, dates, currency, delivery labels, and periods using the resolved policy. Keep the approved narrative wording editable, and detect unresolved tokens before publishing.

Do not use regex substitutions to reinterpret arbitrary Bengali prose as a monetary contract. Existing `prize1/2/3` text is a migration aid: propose numeric fields, show the source beside the proposal, and require confirmation in the rule editor.

### 7.6 Historical guarantees

- Checkout stores the selected rule version and actual provider-confirmed amount.
- Recurring subscriptions retain the contracted billing policy. A price change requires the provider-supported contract change workflow; changing CMS alone is insufficient.
- Settlement freezes the rule/prize/scoring version effective for the applicable window. Mid-window policy changes must be deferred or explicitly governed.
- Historical winners retain original ranks, publication flags, approval decisions, and recorded payments.
- Existing legacy-published status-1 rows remain distinct from newly pending candidates.
- Imported payout descriptions do not prove historical cash disbursement.
- Preserve current Thursday–Wednesday weekly boundaries and existing job deadlines during this project. Reading configurable policy is not a reason to change cron timing.
- Technical default caps must not silently override a published winner count. Reject unsupported configurations before publishing.

## 8. Report content, charts, and drill-downs

| Report | Primary cards | Charts | Detail table/drill-down |
|---|---|---|---|
| Overview | Collections, paying users, completed rounds, unique players, retention | Aligned daily trend panels and period comparison | Each card opens its underlying report with the same scope |
| Revenue overview | Gross collections, refunds, net collections, first payments, renewals | Revenue line/area, first-vs-renewal stacked bars, event/shared-service mix | Transactions contributing to the chosen point/segment |
| Payment outcomes | Attempts, successes, failures, unknowns | Outcome bars and provider processing latency | Payment attempts with provider references |
| Subscriber base | Opening, active closing, additions, cancellations, expiries | Base line, changes bars, subscriber cohorts | Effective subscription/state-change records |
| Gameplay | Valid rounds, unique players, invalids, trial usage | Rounds/day, event mix, score/accuracy/duration distributions | Completed attempt and answer review when available |
| User intelligence | Registered/active/subscribed cohorts and rating distribution | Rating distribution and activity timeline | Deep-linked account details |
| Retention | DAU/WAU/MAU, D1/D7/D30, returning users | Cohort heatmap, retention curves | Cohort membership and qualifying activity |
| Campaigns | Visits, registrations, checkouts, payments, attributed collections | Ordered conversion steps and source/vendor trends | Source visits, conversions, billing facts |
| Content | Reads/clicks, scoped unique visitors, content-quiz actions | Daily engagement, category bars, publish schedule | Article and category metrics |
| Winners/prizes | Published, approved, payable, disbursed, outstanding | Award/paid bars and period comparisons | Frozen winner rank, policy explanation, cash record |
| Referrals | Invites, confirmed commissions, pending/forfeited amounts | Conversion steps and commission trends | Referral relationship and commission ledger |
| XP/streak | Earned, spent, recorded balance, qualifying streaks | XP source/spend bars, streak distribution, activity heatmap | Reward and repair entries |
| Operations | Job failures, delayed callbacks, source lag, orphan counts | Failure/latency trends and source coverage | Job run, webhook, import/reconciliation records |

Rules for visualization:

- Label units on axes and in tooltips; separate BDT, counts, seconds, percentages, and XP.
- Do not combine different quiz event rating histories into an unexplained single Elo line. Offer per-event trajectories and a documented overall summary.
- Score comparisons across different question counts need accuracy/normalized metrics alongside raw scores.
- Use line/area for trends, stacked bars for composition, histograms for distributions, and heatmaps for cohorts. Avoid decorative charts that do not answer a report question.
- Missing source coverage is a gap or “Unavailable,” not an interpolated zero. A true empty result under complete coverage is zero.
- Keep currency totals exact in cards and tables; approximate numeric chart plotting must not recalculate finance totals.
- Show prior-period amounts and denominator definitions, not only a green/red percentage.
- Every plotted point can open a filtered table and expose its reporting date.
- Distinguish live/near-live facts from refreshed daily aggregates.

## 9. UI architecture: Tailwind and shadcn

Keep the current CMS header/navigation style. Use consistent report layouts, spacing, typography, colors, and interactions rather than bringing the legacy CSS/DataTables stack into the new app.

Proposed shared components:

```text
AnalyticsShell
AnalyticsNavigation
ReportHeader
ReportFilterBar
ReportScopeBadges
MetricCard / MetricDefinitionPopover
ReportChartCard
AnalyticsDataTable
ReportPagination
SourceCoverageBanner
ComparisonBadge
ExportMenu / ExportJobStatus
ReportEmptyState / ReportErrorState / ReportSkeleton
PolicyVersionBadge / StructuredPrizeEditor / RuleDiffPreview
```

Reuse existing `Card`, `Button`, `Input`, `Badge`, `Tabs`, `Dialog`, `Sheet`, `Popover`, `Tooltip`, and `Spinner`. Add compatible `Table`, `Select`, date-range/calendar controls, `Skeleton`, `Alert`, and chart components where needed.

Use Recharts with shadcn chart containers/tooltips/legends, plus TanStack Table where it adds value for controlled server pagination and sorting. These libraries are planned additions, not existing dependencies. Keep the current Radix-based components and Tailwind version compatible; do not blindly run the latest generator and overwrite app styling or migrate Next.js as part of this work.

Accessibility requirements: keyboard-operable controls, visible focus, meaningful chart summaries, data-table equivalents, readable contrast, no color-only meaning, and predictable focus after navigation. Set explicit chart heights to avoid layout shifts.

On small screens, allow filter controls to wrap or open in a Sheet and make wide audit tables horizontally scrollable. Do not hide essential totals or truncate financial values.

## 10. Backend module design

Suggested structure:

```text
src/analytics/
  filters.ts
  reportRegistry.ts
  metricRegistry.ts
  contracts.ts
  scope.ts
  formatting.ts
  services/
    overview.ts
    revenue.ts
    subscriptions.ts
    gameplay.ts
    users.ts
    retention.ts
    campaigns.ts
    content.ts
    winners.ts
    referrals.ts
    rewards.ts
    operations.ts
  repositories/
    paymentFacts.ts
    subscriptionFacts.ts
    gameplayFacts.ts
    aggregateReadModels.ts
  adapters/
    quizardPostgres.ts
    legacyQuizardReports.ts
  exports/
    exportService.ts
    csv.ts
    xlsx.ts
    pdf.ts
```

This is a proposed organization; preserve useful current modules and split them incrementally. Controllers perform authorization, parsing, service invocation, and response serialization. Shared domain helpers remain the source of entitlement/scoring/reward rules.

The Quizard PostgreSQL and legacy Quizard source adapters advertise supported metrics, dimensions, time coverage, freshness, and failure states. A failed historical source does not take down reports backed by available Quizard facts. No other-platform adapter is planned.

## 11. Backend API contract

Use one report API family under `/api/admin/analytics`. Keep current endpoints temporarily compatible while clients migrate.

Proposed endpoints:

```text
GET  /api/admin/analytics/metadata
GET  /api/admin/analytics/overview
GET  /api/admin/analytics/revenue/overview
GET  /api/admin/analytics/revenue/transactions
GET  /api/admin/analytics/revenue/renewals
GET  /api/admin/analytics/revenue/refunds
GET  /api/admin/analytics/revenue/reconciliation
GET  /api/admin/analytics/subscriptions/overview
GET  /api/admin/analytics/subscriptions/changes
GET  /api/admin/analytics/gameplay/overview
GET  /api/admin/analytics/gameplay/rounds
GET  /api/admin/analytics/retention/cohorts
GET  /api/admin/analytics/users
GET  /api/admin/analytics/users/:id/:report
GET  /api/admin/analytics/campaigns/funnel
GET  /api/admin/analytics/content/overview
GET  /api/admin/analytics/winners/:period
GET  /api/admin/analytics/prizes/:report
GET  /api/admin/analytics/referrals/:report
GET  /api/admin/analytics/rewards/:report
GET  /api/admin/analytics/operations/:report
POST /api/admin/analytics/exports
GET  /api/admin/analytics/exports/:id
GET  /api/admin/analytics/exports/:id/download
```

Only explicitly registered report names and sort fields are allowed; `:report` is not an arbitrary SQL/table selector.

Metadata returns the fixed Quizard portal ID (15), historical Quizard event catalog, providers, currencies, campaign/vendor options, supported filters, semantic statuses, rule version references, metric definitions, and coverage.

Common response envelope:

```json
{
  "report": "revenue.overview",
  "definitionVersion": "1",
  "scope": {
    "portalId": "15",
    "eventId": "157",
    "currency": "BDT",
    "from": "2026-10-01",
    "to": "2026-10-31",
    "timezone": "Asia/Dhaka"
  },
  "asOf": "2026-10-12T10:00:00+06:00",
  "summaryScope": "filtered",
  "coverage": {
    "status": "partial",
    "source": "verified_payment_facts",
    "completeThrough": "2026-10-11",
    "warnings": ["Some historical service-only payments have no event attribution."]
  },
  "metrics": [],
  "series": [],
  "items": [],
  "pagination": {"page": 1, "pageSize": 25, "total": 0}
}
```

This envelope is an example of structure, not real data. The sample future end date is accepted only under the report's documented range policy; actual coverage must be explicit.

Money metrics include exact value/unit/currency fields. Null/unavailable metrics carry a reason. Counts, sums, and charts use the same normalized filters and stable snapshot where practical. Any global context cards are separate and explicitly labelled.

Use no-store/private behavior for browser admin responses; any shared backend cache is scoped by authorization and portal. No public CDN cache of personalized admin data.

## 12. Frontend route and data architecture

Suggested additions/refactors:

```text
src/app/admin/analytics/layout.js
src/app/admin/analytics/page.js                 # root redirect
src/app/admin/analytics/overview/page.js
src/app/admin/analytics/revenue/overview/page.js
src/app/admin/analytics/revenue/transactions/page.js
src/app/admin/analytics/users/page.js
src/app/admin/analytics/users/[userId]/ratings/page.js
...explicit pages from the route matrix...
src/components/Admin/analytics/*
src/lib/analytics/filters.js
src/lib/analytics/navigation.js
src/lib/analytics/server.js
```

Read installed Next.js documentation before coding. Use Server Components for authorized initial report reads and URL parsing. Use Client Components for charts, local draft filter interaction, and controlled tables only where needed.

The route should not fetch users, content, finance, and event logs simultaneously when the user opens one report. Load required filter metadata and the selected report. Add route-specific loading/error boundaries, bounded requests, and stale-request protection for any client requests.

Avoid reproducing report totals from a paginated table in the browser. The backend returns complete scoped totals and aggregates separately from the current page.

## 13. Read models, indexes, and aggregation

### 13.1 Proposed facts and daily aggregates

| Model | Purpose/grain |
|---|---|
| `analytics_payment_facts` | One verified financial payment/attempt identity |
| `analytics_refund_facts` | One verified refund identity |
| `analytics_subscription_state_events` | One historical state transition |
| `analytics_subscription_daily_base` | Daily base counts by stable dimensions |
| `analytics_gameplay_daily` | Date, portal, event, validity/trial classification |
| `analytics_revenue_daily` | Date, Quizard event/billing scope, provider, currency, attribution dimensions |
| `analytics_campaign_daily` | Date/campaign/vendor counts referencing deduplicated financial facts |
| `analytics_retention_cohorts` | Cohort and return-day results with definitions |
| `analytics_source_watermarks` | Source freshness and import completeness |
| `analytics_export_jobs` | Authorized export scope and execution status |
| `analytics_job_runs` | Scheduler/report/ingestion outcomes |

Do not sum daily unique users to calculate weekly or monthly unique users. Use distinct identities over the full period, deduplicated identity membership, or a verified distinct-count strategy with precision stated. The same caution applies to unique readers across articles.

### 13.2 Query/index work

Start with existing index inventory and `EXPLAIN (ANALYZE, BUFFERS)` on isolated/controlled data. Add only justified indexes, concurrently where appropriate. Candidate access paths:

- Completed plays by `(portal_id, date, event_id, user_id)` and individual `(user_id, portal_id, date)`.
- Financial facts by `(portal_id, paid_at)`, `(event_id, paid_at)`, `(provider, paid_at)` plus provider uniqueness.
- Subscription transitions by `(portal_id, effective_at, user_id)`.
- Ratings by `(user_id, portal_id, event_id, created_at DESC, id DESC)`.
- XP by `(user_id, portal_id, created_at DESC, id DESC)`.
- Content metrics by `(report_date, content_item_id)`.
- Winner history by period/event/portal/status.

Resolve normalized account identities once during controlled migration/ingestion; do not repeatedly scan all users with regex joins for every chart. Keep unresolved/ambiguous identities visible in data-quality reporting.

### 13.3 Cache and refresh

- Cache aggregated responses by normalized scope, metric version, authorization scope, and source watermark.
- Define freshness classes: current operational data, recent financial facts, and completed historical periods.
- Use single-flight refreshes for popular scopes to prevent duplicate expensive queries.
- Recompute affected dates after late payments/refunds/status changes; immutable old records do not mean aggregates are never revised.
- Document late-arrival windows and expose reconciliation adjustments.
- Move click persistence to a worker/batched ingestion path; content GETs read persisted metrics plus documented freshness.
- Keep aggregate writes idempotent and record last successful refresh.

## 14. Exports, saved reports, and delivery

CSV, XLSX, and PDF must call the same reporting service with the same normalized scope, definitions, source coverage, and as-of metadata. Export all matching records through server pagination/streaming, not just the 25 visible table rows.

- CSV: protect against spreadsheet formula injection; retain original audit values safely.
- XLSX: exact finance cells and separate metadata/definition sheet; localized display without losing machine-readable dates.
- PDF: report title, scope, source freshness, business timezone, cards/charts, and readable tables with page headers. Embed fonts supporting Bengali.
- Large exports: queued jobs with progress, retry, cancellation, expiry, and permission checks at download.
- Saved reports: report key, normalized query, title, owner, shared scope, and definition version.
- Scheduled delivery: reuse the existing campaign report worker/delivery patterns where appropriate; recipients and scheduling are configured in the CMS. Creation of this plan sends no emails.

Add a “Copy report link” action. A received link should render the same filters after the recipient authenticates and passes scope checks.

## 15. Authorization and audit

Unify analytics authorization with existing backend admin policy rather than maintaining a separate analytics-only token parser.

| Capability | Suggested permission |
|---|---|
| Business overview | `analytics.read` |
| Exact payment/refund/fee reports | `analytics.finance.read` |
| Unmasked identity and raw provider payload | Separate restricted audit permission |
| Export finance/identity datasets | `analytics.export` plus underlying report scope |
| Edit/publish billing or prize rules | Existing rule-management permission, extended for publish approval |
| Approve/disburse winners | Existing dedicated winner/payment controls; viewing reports never performs these actions |

Keep authentication out of query strings. Mask phone numbers by default in summary tables. Audit rule publication, export access, source corrections, and financial reconciliation decisions. Admin reports must not mutate reward state, settle winners, or flush unrelated business operations simply because a page was opened.

## 16. Migration and compatibility strategy

1. Keep the current pages working while new route families are introduced.
2. Add nullable/version references and new tables before enforcing constraints on old data.
3. Import structured rule proposals from existing Markdown; mark ambiguous proposals `needs_review`.
4. Publish confirmed numeric policies with explicit effective windows.
5. Freeze applicable policies when future settlements run; leave historical official records untouched.
6. Backfill financial facts and identity links in verified batches with reproducible mappings.
7. Tag synthetic test accounts/results if provenance can be established. Do not infer “test” just from zero scores or default nicknames.
8. Retain the legacy Quizard adapter for historical aggregates until Quizard replacements reconcile; enforce portal 15 on every source query.
9. Add source coverage and warning metadata to all migrated reports.
10. Redirect old CMS analytics tabs to separate URLs; keep old API aliases temporarily with documented parameter mappings.
11. Validate scheduled report outputs against interactive reports before switching delivery.
12. Retire old dashboards/report calls only after product/finance acceptance and source coverage checks.

Configuration rollback publishes another effective version. Restoring old UI or services does not justify rewriting actual payments or payout facts.

## 17. Test and verification plan

Use isolated PostgreSQL/Redis fixtures for logic and integration tests. Do not create paid transactions, XP credits, winner approvals, or gameplay test results in production while verifying reports.

### 17.1 Filter and route tests

- Every report/subtab has a direct URL.
- GET filters survive refresh, copy/open, Back/Forward, paging, and exports.
- Invalid dates, leap days, month/year boundaries, future ranges, unknown enums, and oversized IDs are handled explicitly.
- Dhaka midnight behaves correctly from browsers in other timezones.
- Quizard event/provider/date filters affect totals, charts, and detail rows consistently.
- Historical inactive events remain selectable where data exists.
- Requests for any portal other than 15 fail before source queries; imports, exports, and scheduled reports cannot include another platform.

### 17.2 Financial facts

- Repeated webhook delivery and status transitions count one payment.
- Two renewals on one subscription count two distinct payments.
- Activation/REGISTERED/free/whitelist access does not become paid revenue.
- Historical transaction amount remains unchanged after a CMS price update.
- First-payment discounts and renewals retain actual confirmed amounts.
- Refund retry, partial refund, refund after the original reporting period, and source overlap are reconciled.
- A campaign conversion referencing a payment does not duplicate gross collections.
- Unknown amount, shared-service attribution, failed adapter, and missing snapshot produce coverage warnings.
- Different currencies are never combined silently.

### 17.3 Rules and prize policy

- Flat 40 × BDT 10 resolves to 40 winners and BDT 400 maximum planned cash.
- The terms preview, player terms, winner job, and prize reports use the same version.
- Tier overlaps, invalid ranges, unsupported winner counts, missing rank amounts, and invalid money values fail validation.
- Mid-window edits do not alter frozen settlements.
- Existing provider subscriptions retain their billing contracts.
- Paid winners cannot be paid twice; publication/approval are distinct from cash disbursement.
- Imported published status-1 records are not treated as new pending decisions.

### 17.4 Player and engagement consistency

- All-zero initialized rows are excluded from completed-round metrics.
- A completed zero-correct-answer round remains a completed round.
- Invalid plays do not contribute to official ranks, rewards, or qualifying streaks.
- Public rank and personal profile rank agree, including score/time tie breaks.
- Per-event ratings remain separate; the overall rating matches shared policy.
- XP earned/spent/balance and referral XP reconcile with actual ledgers.
- Streak expiry, repairs, imported activity, and milestone claims agree across player/admin views.
- User detail histories are paginated without losing access to older records.
- Distinct daily/weekly/monthly players and unique readers do not sum duplicates.

### 17.5 UX and export verification

- All loading, empty, unavailable, partial, error, and stale states are distinguishable.
- Tables and charts are keyboard accessible and work on mobile widths.
- Long labels, large amounts, and Bengali font rendering are readable.
- Chart drill-down totals reconcile with cards and tables.
- Exported totals match the same scope and include more than the visible page when requested.
- Production frontend build passes; backend unit/integration/API suites pass.

### 17.6 Performance targets

Provisional targets to validate on a representative dataset:

- Cached summary reports: p95 below 500 ms at the API.
- Indexed common 30-day reports: p95 below 2 seconds at the API.
- First interactive page response: below 3 seconds under normal admin concurrency.
- Large audit tables use pagination; large exports are asynchronous.
- Reporting load must stay within agreed PostgreSQL/Redis budgets and not degrade quiz submission or payment webhook handling beyond an agreed measured tolerance.
- Test 25–50 concurrent admin readers on staging with server/query/pool telemetry before expanding concurrency. This is a reporting workload, not an automatic 10,000-user gameplay stress run.

Compare before/after query plans, response size, query count, cache hit rate, and aggregate freshness. Targets are acceptance goals, not measured claims about current performance.

## 18. Implementation phases and deliverables

| Phase | Work | Deliverable/gate | Planning estimate |
|---|---|---|---|
| 0 — Source audit | Legacy metric catalog, database coverage, service boundaries, money samples | Approved definitions, reconciliation baseline, source matrix | 2–3 working days |
| 1 — Report foundation | URLs, filter schema, metadata, scoped auth, shell, shared components | Bookmarkable overview/users/content routes with GET filters | 3–4 days |
| 2 — Numeric rules | Rule versions, prize tiers, editor, resolver, preview, migration review | One event demonstrated end-to-end without historical rewrites | 4–5 days |
| 3 — Finance facts | Payment/refund/state ingestion, imports, idempotency, reconciliation | Revenue/transaction/renewal reports reconciled by day | 4–6 days, dependent on source quality |
| 4 — Gameplay and rewards | Shared metrics, rating/streak/XP/referral consistency, winner/payout reports | Player/admin values reconcile under the same scope | 3–4 days |
| 5 — Growth and content | Campaigns, cohorts, unique readers, publishing reports | Growth/content reports and source coverage labels | 3–4 days |
| 6 — Exports and operations | CSV/XLSX/PDF, saved reports, jobs/webhooks/data quality | Export parity and operational drill-downs | 3–4 days |
| 7 — Release | Performance, accessibility, finance/product signoff, redirects | Staging acceptance and controlled live rollout | 2–3 days |

These estimates are a planning range for sequential work, not a delivery promise. Some phases can run in parallel. Historical Quizard finance reconciliation may require extra work. Ship validated Quizard report families incrementally; the estimates contain no other-platform implementation.

## 19. Suggested first implementation slice

The first slice should prove the architecture with a small coherent set:

1. `/admin/analytics/overview`, `/users`, and `/content/overview` as separate server-rendered routes.
2. One shared URL filter schema with date, event, portal, page, and sort parameters.
3. Metadata from the CMS catalog, including inactive historical events.
4. Shared metric definitions and coverage metadata.
5. A structured daily prize policy for one reviewed tournament: 40 winners × BDT 10.
6. Backend-resolved terms preview and player terms from that policy.
7. A read-only prize obligations report compared with actual disbursement records.
8. Payment source inventory and the first deduplicated financial fact importer.
9. Tests proving reload/share/export scope parity and no changes to historical payment amounts or winner decisions.

This slice makes the routing and central-policy model reviewable before building dozens of charts.

## 20. Engineering task checklist

### Backend

- [ ] Inventory legacy report endpoints, procedures, databases, and coverage.
- [ ] Define report/metric registry and explicit versioned calculations.
- [ ] Implement shared date/scope/filter parsing and authorized metadata.
- [ ] Refactor analytics controller logic into report services.
- [ ] Add immutable billing/refund/state facts and source identity constraints.
- [ ] Reconcile imported finance records and shared-service attribution.
- [ ] Add rule/prize version tables and canonical policy resolver.
- [ ] Make winner selection/award generation read effective numeric policy.
- [ ] Add structured terms output and compatibility fields.
- [ ] Add report read models, indexes, source watermarks, and refresh jobs.
- [ ] Add paginated user histories and shared player/admin metrics.
- [ ] Add export jobs and audited downloads.
- [ ] Add unit/integration/API/reconciliation tests and migration runbooks.

### Frontend

- [ ] Add analytics layout and explicit subtab/page URLs.
- [ ] Implement GET filter forms and navigation preserving scope.
- [ ] Use authorized catalog data for selectors and event labels.
- [ ] Add reusable shadcn-compatible charts/tables/cards/states.
- [ ] Split large analytics components into report-specific views.
- [ ] Add standalone user detail subroutes.
- [ ] Add numeric prize editor, version diff, and terms preview.
- [ ] Add export/copy-link/source-coverage actions.
- [ ] Verify responsive behavior, keyboard access, Bengali labels, and error handling.
- [ ] Run appropriate frontend tests and production build.

### Operations/data

- [ ] Verify staging/live database and Redis separation.
- [ ] Back up affected data before imports and record migration checkpoints.
- [ ] Reconcile actual payments, prizes, and refunds with source records.
- [ ] Confirm only authoritative workers perform business mutations.
- [ ] Establish alerting for late/missing source data and report jobs.
- [ ] Validate redirects and scheduled report parity before retirement of old reports.

## 21. Definition of done

The analytics redesign is ready when:

1. Every shipped report/subtab has its own working URL.
2. GET parameters are the authoritative filter state and survive navigation/reload.
3. KPIs, charts, rows, and exports reconcile under one scope and definition version.
4. Actual collections derive from verified payment facts, not current price estimates.
5. Billing and prize fields come from reviewed CMS versions; no operational amount is inferred from arbitrary prose at runtime.
6. Generated terms, winner counts, expected awards, and reporting all reference the same policy version.
7. Existing historical cash amounts and official winner/admin decisions remain intact.
8. User/gameplay/rating/streak/XP/referral views agree with shared domain policies.
9. Missing coverage and source failures are distinguishable from zero activity.
10. Required tests, build, performance checks, and financial reconciliation gates pass.
11. Live/staging rollout and rollback instructions are documented.
12. Legacy analytics retirement happens only after verified replacement coverage.

## 22. Open decisions to resolve during implementation

Use these as documented product/data decisions, not reasons to stop the current planning work:

- Which historical source is authoritative when raw payment records and legacy snapshots disagree?
- Are all first-payment/renewal/refund amounts available in raw provider payloads?
- Which historical shared subscriptions can be attributed to a specific event?
- Which mega-prize rules are actually implemented, and what is the full first-rank amount in the screenshot?
- Should price changes affect only new subscriptions, or also existing contracts through a supported provider migration?
- What roles can export exact financial or unmasked user data?
- Which fees, marketing costs, and settlements are recorded accurately enough for margin reports?
- What retention/churn definitions should finance/product approve?
- What is the approved distinction between imported activity and recorded historical XP awards?

## 23. Inspected source references

### Local backend

- `src/controllers/analyticsReportControllers.ts`
- `src/routes/analyticsReportRoute.ts`
- `src/lib/campaignReports.ts`
- `src/lib/eventCatalog.ts`
- `src/lib/subscriptionAccess.ts`
- `src/controllers/adminRuleControllers.ts`
- `src/controllers/adminControllers.ts`
- `src/jobs/dailyWinnerJob.ts`
- `src/jobs/weeklyWinnerJob.ts`
- `src/controllers/metaAnalyticsControllers.ts`
- `docs/13-admin-user-analytics.md`
- PostgreSQL information schema for billing, webhook, campaign conversion, payout, and historical revenue tables.

### Local frontend

- `src/app/admin/analytics/page.js`
- `src/components/Admin/AnalyticsStudio.jsx`
- `src/components/Admin/UserAnalyticsTab.jsx`
- `src/components/Admin/RulesStudio.js`
- `src/components/Common/RuleInformation.jsx`
- `src/lib/adminAction.js`
- `src/components/ui/*`
- `package.json` and project `AGENTS.md`.

### VPS legacy sources

- `/etc/nginx/sites-available/analytics.quizard.live`
- `/etc/nginx/sites-available/cmsanalytics`
- `/etc/systemd/system/cmsanalytics.service`
- `/home/reactjs/analytics_dashboard_quizard/src/App.jsx`
- `/home/reactjs/analytics_dashboard_quizard/src/CONSTANT/index.js`
- Quizard-related legacy finance/growth components and Redux slices only.
- `/var/www/analytics-quiz-backend/quiz_project/urls.py`
- `/var/www/analytics-quiz-backend/api/graphDataApi/urls.py` and `views.py`
- `/var/www/analytics-quiz-backend/reporting_app/urls.py`
- `/var/www/analytics-quiz-backend/apps/allReportGraph/urls.py`.

### Primary UI implementation references

The proposed chart composition follows the official [shadcn chart documentation](https://ui.shadcn.com/docs/components/chart), which uses Recharts. Table composition is informed by the official [shadcn data-table documentation](https://ui.shadcn.com/docs/components/data-table). Select compatible components for this project's current UI stack during implementation rather than treating examples as an automatic dependency-upgrade instruction.
