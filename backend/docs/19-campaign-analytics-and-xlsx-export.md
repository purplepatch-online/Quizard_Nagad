# Campaign Analytics, Subsequence Search & XLSX Export

## 1. Overview

The Campaign Analytics module provides complete visibility into advertising and affiliate marketing performance across portals, vendors, and acquisition funnels. It enables operators to monitor traffic, conversions, checkout initiations, confirmed subscriptions, churn, success rate, postbacks, lookback windows, and verified revenue (BDT).

### Key Features
- **Comprehensive Daily Funnel:** Tracks and correlates campaign activity grouped by Bangladesh Standard Time calendar day (`date`) and `campaign_id`.
- **Subsequence Fuzzy Search:** Matches queries like `wrdly` against `Wordly Tournament...`, `smsng` against `Samsung AdNetwork`, or campaign IDs both in server-side SQL regex (`~*`) and client-side instant filtering.
- **Vendor Filtering:** Filter by advertising networks (`campaign_adnetwork`) such as bKash, CPA LEAD, Golden Goose, Starcom, DFG, etc.
- **High-Fidelity Excel Export (`.xlsx`):** Professional spreadsheet generator matching the format of `CampaignReportExport.xlsx`, including formatted headers, frozen panes, tabular styling, and proper numeric/currency columns.
- **Interactive KPI Cards & Chart:** Real-time visual metrics for Landing Page Visitors, Clicks on Reg, Registrations, Subscriptions, Paid Subscriptions, Churn, Success Rate %, and Verified Collections (BDT).

---

## 2. Data Flow & Calculations

### Funnel Metrics & Monotonicity Invariant
The acquisition funnel enforces the strict business rule:
$$\text{Landing Page Visitors} \ge \text{Clicks on Reg} \ge \text{Registrations} \ge \text{Subscriptions} \ge \text{Paid Subscriptions}$$

1. **Landing Page Visitors (`landing_page_visitors` / `visits`):**
   Count of raw page hits in `campaign_visits` attributed to `campaign_id`.
2. **Clicks on Reg (`click_on_reg` / `visitor_sessions`):**
   Count of distinct visitor sessions (`session_id`) taking action on the landing page.
3. **Registrations (`registrations`):**
   Count of distinct users (`count(distinct coalesce(user_id::text, id::text))`) who registered through the campaign landing page (`is_registration = true`).
4. **Subscriptions (`subscriptions` / `checkouts`):**
   Count of **first-time subscription checkout initiations** attributed to the campaign:
   - **First-Time Subscriber Only:** Only counts users who had **zero prior subscriptions** before this checkout. Returning subscribers with previous checkout history on earlier dates are excluded.
   - **Campaign Attribution & Funnel Consistency:** Subscriptions must belong to users who registered through that campaign on that date (`v.is_registration = true`).
   - **Deduplication:** Multiple checkout attempts or retries by the same user within the same interval are deduplicated to a single count.
   - **Mathematical Guarantee:** Subscriptions can never exceed registrations ($\text{subscriptions} \le \text{registrations}$).
5. **Paid Subscriptions (`paid_subscriptions` / `confirmed_payments`):**
   Count of confirmed, verified non-refund payments in `analytics_payment_facts` with `status = 'succeeded'`.
6. **Churn (`churn`):**
   Count of distinct first-time subscribers whose subscription was `CANCELLED`.
7. **Success Rate (`success_rate`):**
   Conversion rate of first-time subscription initiations to verified paid subscriptions:
   $$\text{Success Rate} = \min\left(100.0, \text{round}\left(\frac{\text{paid\_subscriptions}}{\text{subscriptions}} \times 100, 1\right)\right)\%$$
8. **Postbacks (`postbacks`):**
   Count of distinct subscribers with `"isPassback" = true`.
9. **Lookback Days (`lookback_days`):**
   Configured attribution window from `campaign_campaign.lookback_days` (default 30 days).
10. **Revenue BDT (`revenue_bdt`):**
    Verified collections in BDT from `analytics_payment_facts.amount_minor / 100`.

---

## 3. Subsequence Matching Algorithm

### SQL Implementation
In `src/analytics/services/activity.ts`, search term characters are converted to a subsequence regex pattern:
```ts
const cleanQ = f.q.trim()
const subseqPattern = cleanQ.length > 0 
  ? '.*' + cleanQ.split('').map(ch => ch.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')).join('.*') + '.*' 
  : null
```
PostgreSQL matches campaign names and vendor names using case-insensitive regex:
```sql
where (k.campaign_id::text = ${cleanQ} or c.name ~* ${subseqPattern} or v.name ~* ${subseqPattern})
```

### Client-side Implementation
`quizard-nextjs-frontend/src/components/Admin/Analytics/CampaignsAnalyticsTab.jsx` implements an $O(N)$ subsequence matcher for instant responsiveness as the operator types:
```js
function isSubsequence(needle, haystack) {
  if (!needle) return true
  if (!haystack) return false
  const n = String(needle).toLowerCase().trim()
  const h = String(haystack).toLowerCase()
  let i = 0, j = 0
  while (i < n.length && j < h.length) {
    if (n[i] === h[j]) i++
    j++
  }
  return i === n.length
}
```

---

## 4. API Endpoints

### 4.1 Campaign Report Data
`GET /api/admin/analytics/report/campaigns/funnel`
- **Supported Query Parameters:**
  - `from`: `YYYY-MM-DD` (Asia/Dhaka)
  - `to`: `YYYY-MM-DD` (Asia/Dhaka)
  - `campaign_id`: ID of campaign
  - `vendor_id`: ID of ad network vendor
  - `q`: Search query (subsequence)
  - `sort`: `date`, `visits`, `registrations`, `subscriptions`, `paid_subscriptions`, `success_rate`, `revenue`
  - `order`: `desc` or `asc`
  - `page`: Page number (1-based)
  - `page_size`: Records per page (10, 25, 50, 100)

### 4.2 Excel Export
`GET /api/admin/analytics/campaigns/export`
- Streams `.xlsx` spreadsheet matching `quizard-campaigns-<from>-to-<to>.xlsx`.
- Maximum export limit: 50,000 records.
- Column structure matches Image 1 (`CampaignReportExport.xlsx`).

---

## 5. October 11 Paid Subscription Root Cause & Architecture Evolution

### 5.1 Root Cause of Zero Paid Subscriptions After October 11
1. **Legacy Django VPS Backend (`/var/www/analytics-quiz-backend/`):**
   - The legacy Django backend and its stored procedures (`postbacksp_new` in PostgreSQL, `CampaignReport` in MySQL) computed campaign paid conversions by joining exclusively on table `webhook_webhook`:
     ```sql
     JOIN webhook_webhook wh ON wh."subscriptionId" = ss."SubscriptionID" 
                            AND wh."dueDate" = ss."createdAt"::date
                            AND wh."paymentStatus" = 'SUCCEEDED_PAYMENT'
     ```
   - On **October 11, 2026 at 05:31:15 UTC**, bKash webhook routing was permanently transitioned to the Node backend.
   - The legacy `webhook_webhook` table stopped receiving records after October 11 (`max("timeStamp") = '2026-10-11T05:31:15.452Z'`).
   - All subsequent recurring and initial payment webhooks are persisted to `subscription_webhook_events`.
   - As a result, any legacy query joining on `webhook_webhook` evaluated `PaidBase`, `PaidRevenue`, and `PaidSubscription` to **0**.

2. **Node Backend (`Quizard-Backend-Node`) Payment Facts Table:**
   - In `src/analytics/services/activity.ts`, `campaignRowsQuery()` previously read payments only from the snapshot table `analytics_payment_facts`.
   - `analytics_payment_facts` was backfilled up to October 13, but the background worker `paymentFactsWorker` was disabled (`ENABLE_PAYMENT_FACTS_SYNC=false` in `.env`, and unconfigured on VPS).
   - Because `analytics_payment_facts` had zero records after October 13, all campaign metrics (`paid_subscriptions`, `revenue_bdt`, `success_rate`, and chart series) dropped to zero.

### 5.2 Resilient Live Hybrid Architecture & Cohort Funnel Monotonicity
To ensure campaign reporting is always 100% accurate, real-time, and strictly preserves the marketing conversion funnel:
1. **Cohort-Based Attribution:**
   - In a marketing funnel, metrics represent the conversion progression of visitors who arrived on date $D$:
     $$\text{Visitors} \ge \text{Click on Reg} \ge \text{Registrations} \ge \text{Subscriptions} \ge \text{Paid Subscriptions}$$
   - `Paid Subscriptions` must NEVER exceed `Subscriptions` or `Visitors`.
   - Aggregating raw daily webhooks on `ReceivedAt` incorrectly includes recurring renewals from past cohorts (users who subscribed weeks or months ago), which would falsely cause paid counts to exceed that day's visitor count.
2. **Cohort Checkout Resolution:**
   - Subscriptions initiated on date $D$ (`cohort_base`) are checked for payment completion against:
     - `subscription_subscriptions.paymentStatus = 'SUCCEEDED_PAYMENT'`
     - Live webhook confirmation in `subscription_webhook_events` matching `SubscriptionRequestId` or `SubscriptionID`
     - Verified payment facts in `analytics_payment_facts` (for historical pre-Oct-11 records)
   - Every checkout user/ID is deduplicated so `paid_subscriptions <= subscriptions <= landing_page_visitors` is mathematically guaranteed on every single row and chart datapoint.
3. **Revenue Accuracy:**
   - Verified initial collections (`revenue_bdt`) reflect the exact paid subscription amount for that cohort (e.g. 30 BDT, 40 BDT) without inflating from recurring renewals.

### 5.3 Previous Paid Subscriptions & Total Conversion Decomposition
To bridge the marketing conversion funnel with daily bKash cashflow reports:
1. **New Paid Subscriptions (`paid_subscriptions` / `new_paid_subscriptions`):**
   - Strictly first-time successful charges for users who visited and subscribed on date $D$.
   - Obey funnel monotonicity: $\text{Paid Subscriptions} \le \text{Subscriptions} \le \text{Landing Page Visitors}$.
2. **Previous Paid Subscriptions (`previous_paid_subscriptions`):**
   - Recurring renewal charges executed on date $D$ from subscribers who originally joined under this campaign on a prior date ($< D$).
3. **Total Paid Subscriptions (`total_paid_subscriptions`):**
   $$\text{Total Paid Subscriptions} = \text{New Paid Subscriptions} + \text{Previous Paid Subscriptions}$$
   - Matches the total successful transactions reported in external payment audits (e.g. `_Bkash Daily Charging Report...xlsx`).
4. **Export Integration:**
   - Both `Previous Paid Subscriptions` and `Total Paid Subscriptions` are included in the campaign table UI and the `.xlsx` spreadsheet streamed via `/api/admin/analytics/campaigns/export`.
