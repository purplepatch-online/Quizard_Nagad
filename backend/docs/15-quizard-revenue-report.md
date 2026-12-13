# Quizard Daily Revenue & Performance Report

## Current revenue SQL

Revenue now uses the shared, read-only provider evidence relation from `src/analytics/paymentSource.ts`. See [Revenue provider SQL and endpoints](REVENUE_PROVIDER_SQL.md) for the authoritative contract and verification SQL. CMS prices never replace actual transaction amounts, and shared billing services are not split between events.

## Overview

The daily revenue and user performance reporting system provides:
1. **16 Standard KPIs** matching the Quizard business reporting standard (`analytics.quizard.live` parity).
2. **Per-Service Performance Breakdown** detailing active players, new paid subscriptions across campaigns (Current, Previous, Organic), and provider-confirmed revenue in BDT. Unsubscribe rate and referral growth are currently returned as zero until reliable service-level source data is available; they are not estimated by splitting totals.
3. **Automated & Manual Daily Email Reports** sent to the business stakeholder distribution list (`ayon@digitalforgood.net`, `tangina@digitalforgood.net`, `zakir@digitalforgood.net`, `azmain@digitalforgood.net`, `mafijul@digitalforgood.net`) via Gmail SMTP.
4. **Interactive CMS Studio Tab** in `quizard-nextjs-frontend` with date selection, instant email triggering, email preview, 16 KPI cards, and full transaction records.

---

## 16 Performance Indicators (Formulas & Data Sources)

All metrics strictly follow Bangladesh Standard Time (`Asia/Dhaka`, UTC+06:00) calendar days.

| # | Metric | Key | Formula / Data Source |
|---|---|---|---|
| 1 | **Registered User** | `registered_user` | New non-staff `auth_user` signups where `date_joined::date = target_date` (already Bangladesh local) |
| 2 | **Subscribed User** | `subscribed_user` | New paid subscription charges on target date in the deduplicated provider evidence relation where `verified=true` and `kind = 'subscription' and status = 'succeeded' and portal_id = 15` |
| 3 | **Renewal Charging** | `renewal_charging` | Renewal charges on target date in the deduplicated provider evidence relation where `verified=true` and `kind = 'renewal' and status = 'succeeded' and portal_id = 15` |
| 4 | **Total Charging** | `total_charging` | Sum of successful subscription + renewal charges: `subscribed_user + renewal_charging` |
| 5 | **Total Succeed Payment** | `total_succeed_payment` | Verified successful subscription and renewal payments in the provider evidence relation |
| 6 | **Failed Payment** | `failed_payment` | Failed initial subscription payment attempts on target date (`kind = 'subscription' and status = 'failed'`) |
| 7 | **Renew Failed Payment** | `renew_failed_payment` | Failed renewal attempts on target date (`kind = 'renewal' and status = 'failed'`) |
| 8 | **Registered Base** | `registered_base` | Cumulative registered non-staff user count up to and including target date (`date_joined <= target_date`) |
| 9 | **Subscribe Base** | `subscribe_base` | Active subscriber pool at end of target date (`closing_base` or current active non-expired subscriptions) |
| 10 | **Opening Base** | `opening_base` | Active subscribers before start of target date (`created_at < target_date and active = true and expired = false`) |
| 11 | **Closing Base** | `closing_base` | `max(0, opening_base + subscribed_user - subscribe_churn)` |
| 12 | **Registered Churn** | `registered_churn` | Inactive accounts churned on target date (`is_active = false`) |
| 13 | **Subscribe Churn** | `subscribe_churn` | Cancelled subscription webhook events on target date (`subscription_webhook_events` with status `CANCELLED`) |
| 14 | **Registered Subscription %** | `registered_subscription_pct` | Conversion rate: `(subscribed_user / registered_user) * 100` (0 if no registrations) |
| 15 | **Subscribed User %** | `subscribed_user_pct` | Active subscription density: `(subscribed_user / subscribe_base) * 100` |
| 16 | **Registered Churn %** | `registered_churn_pct` | Registered churn rate: `(registered_churn / registered_base) * 100` |

---

## Service Performance Breakdown Table

Each observed Quizard billing service is represented once, without allocation among CMS events:
- **Date**: Dhaka report date formatted as `DD Mon YYYY` (e.g. `12 Oct 2026`).
- **Service**: Billing service identifier (e.g. `Daily`, `Tournament`).
- **Active Players**: Distinct active users playing on target date in `quizapp_quizplaysummery` (`is_valid = true`).
- **New Paid Subscriptions**: Succeeded subscription charges partitioned for this service.
- **Current Campaign**: Subscriptions attributed to an active campaign (`campaign_campaign.status = 'active'`).
- **Previous Campaign**: Subscriptions attributed to an older/ended campaign.
- **Organic**: Subscriptions without campaign UTM attribution (`campaign_id is null`).
- **Revenue (BDT)**: Sum of successful subscription and renewal payments (`amount_minor / 100`).
- **Unsubscribe Rate %**: Currently zero; cancellation events are not reliably attributable to a billing service.
- **Referral Growth**: Currently zero; referral joins are not yet reliably attributed to a billing service.

---

## Daily Revenue Email & Scheduler

### Email Template
- Exact HTML layout matching the business standard email (`Quizard Daily Revenue & User Performance Report`).
- Includes styled header banner, summary metric pill, responsive table, and email footer.
- Rendered via `renderDailyRevenueEmailHtml(report)` in `src/analytics/services/dailyRevenue.ts`.

### Automatic email scheduling disabled

The email scheduler is not started by the web server. Manual authenticated send and preview endpoints remain available.

### Legacy snapshots

GET reports no longer write `report_dailycharging`. Its historical fabricated denomination buckets and duplicate rows are not an authoritative cash source. The new report SQL reads provider records and supplemental payment facts directly. A separate, scoped reconciliation is required if external legacy consumers need those old rows repaired.

---

## API Endpoints

### 1. Get Daily Revenue Report
- **URL**: `GET /api/admin/analytics/revenue/daily?[date=YYYY-MM-DD][&from=YYYY-MM-DD][&to=YYYY-MM-DD][&portal=15|18|20][&event_id=ID]`
- **Alias**: `GET /api/admin/analytics/daily-revenue`
- **Auth**: Staff token required (`Authorization: Token <token>`)
- **Parameters**:
  - `date`: Single date (Bangladesh local `YYYY-MM-DD`). Defaults to current/yesterday Dhaka date.
  - `from` & `to`: Optional date range for multi-day revenue rollups.
  - `portal`: Portal identifier: `15` (Quizard), `18` (Wordly), `20` (App in App). Defaults to `15`.
- **Response**:
```json
{
  "date": "2026-10-12",
  "formatted_date": "12 Oct 2026",
  "portal_id": 15,
  "portal_name": "Quizard",
  "kpis": {
    "registered_user": 0,
    "subscribed_user": 1,
    "renewal_charging": 1,
    "total_charging": 2,
    "total_succeed_payment": 2,
    "failed_payment": 0,
    "renew_failed_payment": 0,
    "registered_base": 64888,
    "subscribe_base": 14037,
    "opening_base": 14036,
    "closing_base": 14037,
    "registered_churn": 0,
    "subscribe_churn": 0,
    "registered_subscription_pct": 0,
    "subscribed_user_pct": 0.01,
    "registered_churn_pct": 0,
    "revenue_bdt": 70
  },
  "services": [
    {
      "date": "2026-10-12",
      "formatted_date": "12 Oct 2026",
      "service": "Wordly_Daily",
      "active_players": 142,
      "new_paid_subscriptions": 25,
      "current_campaign_new_paid_subscriptions": 10,
      "previous_campaign_new_paid_subscriptions": 5,
      "organic_new_paid_subscriptions": 8,
      "referral_new_paid_subscriptions": 2,
      "revenue_bdt": 75,
      "unsubscribe_rate": 0,
      "referral_growth": 0
    }
  ]
}
```

### 2. Export Daily Revenue Report to Excel (.xlsx)
- **URL**: `GET /api/admin/analytics/revenue/export?[date=YYYY-MM-DD][&from=YYYY-MM-DD][&to=YYYY-MM-DD][&portal=15|18|20]`
- **Alias**: `GET /api/admin/analytics/daily-revenue/export`
- **Auth**: Staff token required
- **Response**: Formatted binary Excel workbook (`application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`) containing the 11-column Daily Revenue & User Performance Breakdown, complete with brand header banner, numeric cell formats, and totals.

### 3. Get Revenue Verify Details Report
- **URL**: `GET /api/admin/analytics/revenue/verify-details?[date=YYYY-MM-DD][&from=YYYY-MM-DD][&to=YYYY-MM-DD][&portal=15|18|20][&page=1][&limit=25][&q=searchTerm]`
- **Auth**: Staff token required
- **Source**: Directly queries `public.getm_revenue_verify_details_by_date(from, to, portal)` joining `webhook_webhook` and `subscription_subscriptions`.
- **Response**:
```json
{
  "from": "2026-10-12",
  "to": "2026-10-12",
  "portal_id": 15,
  "portal_name": "Quizard",
  "total": 1250,
  "page": 1,
  "limit": 25,
  "totalPages": 50,
  "rows": [
    {
      "msisdn": "017XXXXXXXX",
      "campaign_name": "Wordly Campaign 1",
      "company_id": "CMP100",
      "campaign_id": "CMP-1234",
      "payer": "017XXXXXXXX",
      "service_type": "Daily",
      "subscription_date": "2026-10-12 14:32:00",
      "trx_id": "TRX9928374",
      "first_payment_date": "2026-10-12 14:32:00",
      "referral": "REF882",
      "refer_date": "2026-10-11 10:15:00"
    }
  ]
}
```

### 4. Export Revenue Verify Details to Excel (.xlsx)
- **URL**: `GET /api/admin/analytics/revenue/verify-details/export?[date=YYYY-MM-DD][&from=YYYY-MM-DD][&to=YYYY-MM-DD][&portal=15|18|20][&q=searchTerm]`
- **Auth**: Staff token required
- **Response**: Formatted binary Excel workbook (`application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`) with all 11 subscriber verification fields, text formatting for MSISDNs and transaction IDs, and Bangladesh Standard Time timestamps.

### 5. Send Daily Revenue Report Email
- **URL**: `POST /api/admin/analytics/revenue/send-email`
- **Alias**: `POST /api/admin/analytics/daily-revenue/send-email`
- **Auth**: Staff token required
- **Body**:
```json
{
  "date": "2026-10-12",
  "from": "2026-10-12",
  "to": "2026-10-12",
  "portal": 15,
  "recipients": ["ayon@digitalforgood.net"]
}
```
- **Response**: `{ "success": true, "messageId": "<...>", "report": {...} }`

### 6. Preview Daily Revenue Email HTML
- **URL**: `GET /api/admin/analytics/revenue/preview-email?[date=YYYY-MM-DD][&from=YYYY-MM-DD][&to=YYYY-MM-DD][&portal=15|18|20]`
- **Alias**: `GET /api/admin/analytics/daily-revenue/preview-email`
- **Auth**: Staff token required
- **Response**: HTML document with `Content-Type: text/html; charset=utf-8`
