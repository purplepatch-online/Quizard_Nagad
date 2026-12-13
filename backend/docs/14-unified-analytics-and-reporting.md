# 14. Unified Analytics & Reporting Engine

This guide documents the multi-domain analytics architecture, data ingestion engine, API contracts, Bangladesh Standard Time rules, and shadcn/ui frontend workspace in **Quizard-Backend-Node** and **quizard-nextjs-frontend**.

---

## 1. Architectural Overview

The Unified Analytics Engine provides a single, high-fidelity administrative analytics portal strictly scoped to **Quizard Portal 15**. It consolidates previously fragmented reports across:

1. **Executive Overview**: High-level platform KPIs (Active Accounts, New Signups, Gross Collections, Net Cash, Round Accuracy, Valid Round Volume).
2. **Revenue & Payments**: Financial facts, reconciliations, bKash transactional ledgers, refund tracking, and paying user metrics.
3. **Subscriptions & Cohorts**: Entitlement lifecycle events, subscriber churn, repeat payer ratios, and active service breakdowns.
4. **Gameplay & Integrity**: Completed quiz sessions, valid vs. invalid rounds, average duration, accuracy percentage, and difficulty breakdown.
5. **Player Retention**: Daily Active Users (DAU), rolling 7-day Weekly Active Users (WAU), DAU/WAU stickiness ratios.
6. **Winners & Prize Settlements**: Frozen winner distributions, cash vs. non-cash awards, bKash disbursement reconciliation, and payout ledgers.
7. **Content & Reading Engagement**: Article page loads counted once per browser/article/Bangladesh day, distinct readers across the selected range, and category breakdowns. Content overview reads `quizard_content_reads`; the retired click-rollup table is not used for current page-load analytics.
8. **User Intelligence**: In-depth player directory, rating trajectories, XP audit ledgers, and participant profiles.

Winner directory payer numbers are resolved only from `subscription_subscriptions.payer` values linked to the same user and subscription by a successful, verified `bkash` payment fact (`status='succeeded'`, positive amount, non-refund). Bangladesh mobile formats are normalized to `01XXXXXXXXX`. Winner-history `payer` and account `msisdn` values are never used as a fallback; when no qualifying bKash fact exists, the payer field is null and the UI displays “Not recorded.”

---

## 2. Bangladesh Standard Time (BST) Rules

In strict compliance with project invariants:
- **Timezone**: All business day rollups, date slicing, and grouping use **Asia/Dhaka** (`UTC+06:00`).
- **PostgreSQL Expressions**: Grouping queries use `date_trunc('day', timestamp at time zone 'Asia/Dhaka')` and `now() at time zone 'Asia/Dhaka'`.
- **Date Presets**: `7D`, `14D`, and `30D` presets calculate Dhaka calendar boundaries.
- **API Formatting**: Timestamps returned to clients include explicit ISO 8601 Dhaka offsets (`+06:00`), ensuring frontend UI renders local Bangladesh times with `bn-BD` localization.

---

## 3. Database Schema & Fact Tables

Migration: `migrations/20261015_unified_quizard_analytics.sql`

```sql
-- 1. Analytics Payment Facts (immutable payment audit records)
CREATE TABLE IF NOT EXISTS analytics_payment_facts (
  id BIGSERIAL PRIMARY KEY,
  portal_id INTEGER NOT NULL DEFAULT 15,
  source TEXT NOT NULL,
  source_record TEXT NOT NULL,
  provider_key TEXT UNIQUE,
  user_id BIGINT,
  event_id BIGINT,
  campaign_id BIGINT,
  vendor_id BIGINT,
  kind TEXT NOT NULL DEFAULT 'charge',
  provider TEXT NOT NULL,
  status TEXT NOT NULL,
  amount_minor BIGINT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'BDT',
  paid_at TIMESTAMP WITHOUT TIME ZONE,
  created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka'),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

-- 2. Analytics Subscription State Events
CREATE TABLE IF NOT EXISTS analytics_subscription_state_events (
  id BIGSERIAL PRIMARY KEY,
  portal_id INTEGER NOT NULL DEFAULT 15,
  user_id BIGINT,
  service_type TEXT NOT NULL,
  event_type TEXT NOT NULL,
  status TEXT NOT NULL,
  occurred_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

-- 3. Structured CMS Rule Versions
CREATE TABLE IF NOT EXISTS cms_rule_versions (
  id BIGSERIAL PRIMARY KEY,
  event_id BIGINT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  state TEXT NOT NULL DEFAULT 'draft',
  effective_from TIMESTAMP WITHOUT TIME ZONE NOT NULL,
  effective_to TIMESTAMP WITHOUT TIME ZONE,
  prize_policy JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (now() at time zone 'Asia/Dhaka')
);

-- 4. Source Watermarks (ETL pipeline tracking)
CREATE TABLE IF NOT EXISTS analytics_source_watermarks (
  source TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'idle',
  last_success_at TIMESTAMP WITHOUT TIME ZONE,
  first_date DATE,
  last_date DATE,
  message TEXT
);
```

---

## 4. API Endpoints

All admin endpoints require an active staff or superuser token (`Authorization: Token <key>`).

### Metadata
- `GET /api/admin/analytics/metadata`
  - Returns registered reports, filter options, active event catalog, supported currencies, and rating bands.

### Unified Domain Reports
- `GET /api/admin/analytics/overview` — Platform overview KPI cards and activity series.
- `GET /api/admin/analytics/revenue/:topic` — Financial metrics (`overview`, `transactions`, `forecast`).
- `GET /api/admin/analytics/gameplay/:topic` — Round accuracy and volume (`overview`, `rounds`, `questions`).
- `GET /api/admin/analytics/retention/:topic` — DAU, WAU, stickiness (`activity`, `cohorts`).
- `GET /api/admin/analytics/subscriptions/:topic` — Active subscribers and cohorts (`overview`, `churn`).
- `GET /api/admin/analytics/winners/:topic` — Award audits and settlement ledgers (`overview`, `payouts`).
- `GET /api/admin/analytics/users/:id/:report` — Individual player deep dive (`overview`, `payments`, `gameplay`, `ratings`, `rewards`).

### Filter Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `from` | string | 7 days ago | Range start date (`YYYY-MM-DD`, Asia/Dhaka) |
| `to` | string | today | Range end date (`YYYY-MM-DD`, Asia/Dhaka) |
| `event_id` | integer | null | Scopes metrics to a tournament or daily quiz |
| `group_by` | string | `day` | Time series grouping (`day`, `week`, `month`) |
| `compare` | boolean | `false` | Computes percentage change against preceding window |
| `page` | integer | `1` | Pagination page number |
| `page_size` | integer | `20` | Items per page (max 100) |

---

## 5. Frontend Analytics Studio Architecture

The analytics frontend (`quizard-nextjs-frontend`) is located at `/admin/analytics` and built using **shadcn/ui**, **Tailwind CSS**, and **Recharts**:

1. **`AnalyticsStudio.jsx`**: Main shell handling tab navigation, URL query parameter synchronization (`?section=revenue&from=...`), and state preservation.
2. **`AnalyticsFilterBar.jsx`**: Quick range presets (`7D`, `14D`, `30D`), tournament dropdown selector, Bangladesh Standard Time badge, and refresh actions.
3. **`MetricCard.jsx`**: Claymorphism card presenting formatted values (`BDT`, %, integer, seconds), theme accents, and comparison trend badges.
4. **`AnalyticsChartCard.jsx`**: Responsive Recharts wrapper (`AreaChart`, `BarChart`, `LineChart`) with custom tooltips and local Dhaka time formatting.
5. **Domain Tabs**:
   - `UnifiedOverviewTab.jsx`
   - `RevenueAnalyticsTab.jsx`
   - `GameplayAnalyticsTab.jsx`
   - `SubscriptionsAnalyticsTab.jsx`
   - `RetentionAnalyticsTab.jsx`
   - `WinnersAnalyticsTab.jsx`
   - Preserves existing `ContentAnalyticsTab` and `UserAnalyticsTab`.

---

## 6. Performance Optimization & Caching Lifecycle

To guarantee instant response times across all 15 administrative analytics tabs:

### 1. Redis Caching & Request Coalescing (`reportService.ts`)
- **Portal-Scoped Cache Keys**: Reports shared across staff members use portal-wide keys (`portal:15:<path>:<filters_hash>`). User-specific drilldown reports retain individual user scoping.
- **Adaptive TTLs**:
  - **180 seconds** (3 minutes) for live or current-day reporting windows.
  - **1,800 seconds** (30 minutes) for historical date ranges (`to < today`).
  - **600 seconds** (10 minutes) for long-span historical queries (> 31 days).
- **In-Flight Deduplication**: Concurrent requests across multiple staff members for the identical path and filter set share an in-memory `pendingReports` Promise, eliminating thundering-herd database pressure.

### 2. Campaign Funnel Pre-Aggregation (`activity.ts`)
- Previously, `campaignReport('funnel')` executed 6 correlated scalar subqueries per campaign across 1,600+ campaign rows, totaling 9,600+ subqueries and 19.2s load time.
- Rewritten into 3 pre-aggregated CTEs (`visits`, `checkouts`, `payments`) joined on `campaign_id`. Query execution dropped from **19,253 ms to 96.98 ms (199x speedup)**.

### 3. Streamlined Subscription CTEs (`subscriptions.ts`)
- `subscriptionCtes()` avoids full sequential scans and phone-regex extraction across 285k `auth_user` records by only resolving unlinked phone lookups when `subscription_subscriptions.user_id` is null (which is 0% of rows in production).
- Reduces uncached subscription cohort and active subscriber query execution by over 60%.

### 4. Database Index Invariants (`migrations/20261019_analytics_and_ad_indexes.sql`)
1. `idx_sub_webhook_req_id` ON `subscription_webhook_events ("SubscriptionRequestId")`: Eliminates 93s full-table worker scan in ad-conversion recovery.
2. `idx_sub_webhook_sub_id` ON `subscription_webhook_events ("SubscriptionId")`: Accelerates provisional subscriber webhook joins.
3. `idx_sub_ad_tracking_id` ON `subscription_subscriptions (id) WHERE ((request_data ->> 'ad_tracking_version') = '1')`: Fast partial index for ad-tracking lookups.
4. `idx_campaign_service_id` ON `campaign_campaign (service, id DESC)`: Accelerates campaign list and funnel filtering.
5. `idx_sub_portal_user` ON `subscription_subscriptions (company_id, user_id, id DESC)`: Optimizes latest active subscriber mapping per user.
6. `idx_webhook_req_id` ON `webhook_webhook ("subscriptionRequestId")`: Fast webhook agreement matching.
7. `idx_webhook_timestamp` ON `webhook_webhook ("timeStamp") WHERE (amount > 0)`: Accelerates financial date slicing on 4.7M rows.

### 5. Frontend Metadata Caching (`adminAction.js`)
- `getAnalyticsMetadata()` caches metadata responses in-memory for 5 minutes. Switching between tabs in `/admin/analytics` retrieves navigation descriptors instantly without redundant HTTP hops.
