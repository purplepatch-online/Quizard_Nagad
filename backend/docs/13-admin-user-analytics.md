# Admin user analytics

`/admin/analytics` has Content Analytics and User Analytics subsections. The Next.js page resolves initial data on the server; subsequent filters and detail requests use authenticated server actions in `adminAction.js`. No sample records are used.

## API and authorization

- `GET /api/admin/analytics/users`: global player KPIs and a filtered, paginated list.
- `GET /api/admin/analytics/users/:id`: profile, subscriptions, rating trajectory, play metrics, recent 25 rounds, and complete XP ledger.

An active staff or superuser token is required. Missing or ordinary-player tokens return 401. Invalid filter parameters or IDs return 400; nonexistent detail IDs return 404. The analytics events/content endpoints also enforce staff access.

List parameters: `page` (positive integer), `limit` (1–100), `search` (phone, nickname/name or ID), `band` (all or one of the six rating bands), `subscription` (all/subscribed/unsubscribed), `sort_by` (rating/streak/xp/joined), and `sort_order` (asc/desc). Subscription filtering happens in SQL before counting and pagination; results have stable ID ordering for ties. Numeric phone searches outside PostgreSQL integer range remain text searches.

## Database sources and rules

Player KPIs exclude staff, superusers, and inactive accounts. Summary cards are global, independent of list filters. Conversion is subscribed players divided by total players. Average rating comes from `auth_user.rating`; active streak count means a stored `current_streak > 0`.

The list uses `auth_user`, the latest `quizapp_participantdetail` for portal 15 (avatar, name, peak rating), `quizapp_user_streak`, subscription records and `quizapp_quizplaysummery`. Rating bands are Brainy 0–19, Thinker 20–29, Specialist 30–39, Expert 40–49, Master 50–59, Grandmaster 60.

Subscriptions match user ID or a normalized phone payer on imported records without a user ID. The latest meaningful provider state per portal/service determines entitlement, ignoring pending/initialized attempts. SUCCESS/SUCCEEDED qualifies unless explicitly expired; REGISTERED/ACTIVE requires active=true. Terminal states including cancellation deny entitlement even if an imported active flag remains true. If a mandate has status = 'SUCCEEDED' but paymentStatus = 'FAILED_PAYMENT' and zero successful payments have occurred (insufficient balance at checkout), the subscription status is reported as FAILED_PAYMENT in the admin breakdown and winner prize eligibility is strictly denied, while matching Django gameplay access so the player can still participate in the quiz. For recurring subscriptions whose renewal attempt failed, the subscription is reported as EXPIRED once 8 days have elapsed since the last successful payment. Dates and payment history are verified against actual webhook events (`subscription_webhook_events` and `webhook_webhook`).

Detail histories are scoped to portal 15. Subscription history, rating history (`quizard_participant_rating_history`), and XP transactions (`quizapp_xp_ledger`) are complete; playing history shows the newest 25 rounds. Subscriptions detail includes accurate status ('SUCCEEDED', 'FAILED_PAYMENT', 'EXPIRED', 'INITIALIZED', 'CANCELLED'), `startDate` (first successful payment date or explicit startDate), `expiryDate` (last successful payment date + 7 days for paid recurring subs; null for unpaid failed mandates), `lastPaymentDate` (exact date of the most recent successful debit), `totalPaidCount` (number of verified successful charges), and `createdAt`. Play aggregates include valid and invalid attempts, with validity shown in the table. XP transactions expose stored source, amount, and balance_after. Ratings are displayed as recorded; analytics does not recalculate them or change adaptive selection. The graph traverses all portal rating records chronologically and includes event, score, delta and band in point tooltips; it combines event histories in one trajectory.

## Time and UI

Naive database timestamps retain their Bangladesh-local text via `to_char`; the frontend appends +06:00 when parsing and formats with bn-BD in Asia/Dhaka. This page writes no business timestamps.

The Tailwind/shadcn dialog provides focus trapping, Escape dismissal and scroll containment. The header exposes avatar, identity, joined date, verification and referral code. Server errors are shown rather than silently appearing as empty results. Request versions prevent older list responses or dismissed detail requests from overwriting the current view.

## Verification

`tests/userAnalytics.test.ts` covers authentication, ordinary-player denial, validation, search/band filtering, pagination with subscription filters, imported payer records, cancellation, missing users, detail aggregates, full XP history and preserved timestamps. Frontend `tests/user-analytics.test.mjs` covers late dialog responses, Bangladesh date display and visible request errors. Run backend `bun test`, frontend Node VM tests, and `npm run build` against isolated test services.

Complete histories are currently returned in one detail response, which can be large for long-lived accounts. Future server pagination should preserve access to every record instead of silently truncating audits.

## Large imported datasets and request handling

The list endpoint uses one PostgreSQL statement: normalized player accounts and meaningful subscription records are materialized, imported payer-only subscriptions are mapped through a join, and the latest state per user/service is reduced before aggregation. Participant profiles use one latest-row selection per user. A materialized player snapshot supplies global KPIs, the filtered count, and the ordered page; the database does not rescan subscriptions for every player or run the full report three times. A subsequent play-aggregate query touches only the selected user IDs. All entitlement and Bangladesh timestamp rules remain the same.

The backend idle timeout is 60 seconds, allowing slower database reports to complete without Bun's default 10-second connection closure. The frontend reuses successful server-rendered analytics on initial mount instead of requesting the same report again. Initial failures show unavailable KPI values and an explicit failed-data state. Manual refresh and filter changes fetch new records; transport failures show a retry message and log only the error code on the server.

Regression checks also cover duplicate participant profiles, pending subscription attempts, skipped duplicate mount fetches, and unavailable metrics on initial failures.
