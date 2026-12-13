# Referral Analytics, Visual Directory & XLSX Export

## 1. Overview

The Referral Analytics module provides comprehensive administrative visibility into the Quizard affiliate and referral program. It covers:
- **Referral Relationships (`topic=overview`):** Invited player onboarding, inviter-invitee relationships, unique referral codes, bonus XP allocation, and qualifying purchases.
- **Referral Commissions (`topic=commissions`):** Transactional commission ledger combining tournament event entry purchase rewards (`quizapp_referral_event_rewards`) and subscription affiliate payments (`quizapp_referdetails`), including base prices, discounted prices, earned commissions, and subscriber eligibility states.
- **XLSX Export (`GET /api/admin/analytics/referrals/export`):** High-fidelity spreadsheet generator exporting complete matching records with styled headers, frozen top rows, text formatting (`@`) for MSISDNs and codes, and currency formatting.

---

## 2. Data Sources & Schema Invariants

### Database Tables
1. **`quizapp_referdetails` (Relationships & Subscription Commissions):**
   - `referee_id`: Referrer / inviter (`auth_user.id`)
   - `referral_user_id`: Referred player / buyer (`auth_user.id`)
   - `referred_code`: Unique referral code redeemed
   - `portal_id`: Quizard portal ID (`15`)
   - `amount`: Cash commission amount for direct subscription referrals
   - `status`: `PENDING`, `CONFIRMED`, `APPROVED`
   - `created_at`: Creation timestamp (Asia/Dhaka)

2. **`quizapp_referral_event_rewards` (Tournament Entry Commissions):**
   - `event_id`: Tournament rule ID (`cms_rules.id`)
   - `buyer_user_id`: Referred purchaser
   - `referrer_user_id`: Referrer earning the affiliate commission
   - `event_base_price`: Regular entry fee in BDT
   - `discounted_price_paid`: Discounted entry fee paid by the referred player (50% referral discount)
   - `referrer_commission_amount`: 50% commission allocated to the referrer
   - `referrer_is_subscribed`: Whether the referrer held an active subscription at the time of purchase
   - `commission_status`: `PENDING`, `SUBSCRIPTION_CREDITED`, `CONFIRMED`, `EARNED`, `FORFEITED_UNSUBSCRIBED`

3. **Profile & Payer Number Enrichment:**
   - Referrer and buyer user IDs are joined with `auth_user` and `quizapp_participantdetail` for portal 15 (preferring custom names `name_is_custom DESC NULLS LAST` and latest update).
   - Display fields include `referrer_name`, `referrer_msisdn`, `referrer_payer`, `referrer_avatar_img`, `buyer_name`, `buyer_msisdn`, and `buyer_avatar_img`.
   - **Referrer Payer Number Resolution (`referrer_payer`):** Resolved from `subscription_subscriptions` for the referrer user (`payer` column, prioritizing successful bKash subscription payments). If no subscription payment is found, falls back to the formatted mobile number (`case when ... ~ '^[0-9]{10}$' then '0' || ...`).
   - **MSISDN & Payer Formatting:** All phone and payer numbers are normalized in SQL with the standard Bangladesh leading `0` (`01XXXXXXXXX`) and formatted in Excel as text (`@`) to prevent spreadsheet tools from dropping leading zeros.

---

## 3. Analytics API Endpoints

### 3.1 Report Endpoint (`GET /api/admin/analytics/report/referrals/:topic` or `GET /api/admin/analytics/referrals/:topic`)
- **Query Parameters:**
  - `topic`: `overview` (Relationships) or `commissions` (Commissions ledger)
  - `from`: Start date in `YYYY-MM-DD` (Asia/Dhaka)
  - `to`: End date in `YYYY-MM-DD` (Asia/Dhaka)
  - `status`: Filter by status (`PENDING`, `CONFIRMED`, `SUBSCRIPTION_CREDITED`, `EARNED`, `FORFEITED`)
  - `event_id`: Filter by tournament ID
  - `q`: Search string matching referrer name, buyer name, phone number, or referral code
  - `page`: Page number (default: 1)
  - `page_size`: Rows per page (default: 25)

### 3.2 Export Endpoint (`GET /api/admin/analytics/referrals/export`)
- **Access Control:** Requires active staff/superuser token (`is_staff = true` or `is_superuser = true`). Unauthenticated or standard user tokens receive `401 Unauthorized`.
- **Query Parameters:** Supports identical filters (`topic`, `from`, `to`, `status`, `event_id`, `q`).
- **Safety Limits:** Limited to 50,000 records per export with a 20-second PostgreSQL `statement_timeout`. Exceeding limits returns `413 Payload Too Large`.
- **Content-Type:** `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`
- **Content-Disposition:** `attachment; filename="quizard-referrals-{topic}-{from}-to-{to}.xlsx"`

---

## 4. Visual Presentation & Next.js UI

The Next.js frontend integrates `ReferralsAnalyticsTab.jsx` directly inside `AnalyticsStudio.jsx`:
- **Top Metric Cards:**
  - *Overview:* Referral Relationships, Referred Players, Active Referrers, Recorded Commission.
  - *Commissions:* Total Commission, Credited / Paid, Pending Approval, Active Referrers.
- **Directory Table:**
  - Full player profile display (avatar circle with initial or custom image, name, phone pill `01...`, and user profile ID link `#<id>`).
  - **Referrer Payer Column:** Displays the referrer's verified bKash payer wallet number in a monospace pill (`01...`) matching the Winner Directory benchmark.
  - Referral code pills (`6b5fbea12437`).
  - Status badges with thematic color coding (`PENDING` in amber, `CONFIRMED`/`CREDITED` in emerald, `FORFEITED` in rose).
  - Explicit Asia/Dhaka timestamps rendered with Bengali locale (`bn-BD`).
- **Export XLSX Action:**
  - Prominent download button triggering `/api/admin/referrals/export`.
  - Proxied securely through Next.js server route preserving staff cookies.
  - Generates frozen header worksheets with formatted text columns for `id`, `referrer_msisdn`, `referrer_payer`, `referrer_id`, `buyer_msisdn`, and `buyer_id`.
