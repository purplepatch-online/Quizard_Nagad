# Revenue analytics loading performance

## Page request flow

The Admin revenue page server-renders `revenue/overview` using the unified analytics report endpoint. The report includes verified payment totals, a date series, payment rows, and event/service aggregates for the selected Bangladesh date range. Previously, this same request also generated the daily performance package. That package scans user and subscription history to calculate base and churn KPIs, even though those numbers are shown in a separate lower section of the page.

## Fast initial render

The revenue overview no longer calculates the daily package. Its daily summary is fetched from the existing daily report endpoint only when the daily section approaches the viewport. Choosing another report date requests that date directly and does not refresh the main revenue report. This lets the main report render before the separate broad daily calculations run, and avoids those calculations for admins who never scroll to the section.

The main revenue report response remains scoped by the selected date range and keeps the same metrics and filters. Redis continues to cache identical report requests and deduplicate simultaneous requests in the backend process.

Unified revenue reports return `extra.daily: null`. The daily section calls `GET /api/admin/analytics/revenue/daily?date=YYYY-MM-DD&event_id=...` after admin authentication. It defaults to the range's end date, preserving the original page's day selection. The optional event identifier limits the daily report to one tournament. Daily request failures appear inside that section and do not replace the main revenue report. The frontend bounds the daily request to 25 seconds and hides daily totals until data arrives.

## Database indexes

Migration `20261025_revenue_report_indexes.sql` adds concurrent indexes for provider webhook timestamps and the analytics payment fact date range. Apply it to staging first, measure the report with representative data, then schedule production separately. The migration uses `CREATE INDEX CONCURRENTLY` and must run outside a transaction.

## Validation

The revenue provider evidence suite checks that the unified report path keeps revenue totals while deferring the daily package. Run `bun test` with the repository's isolated test database configuration. Never point analytics tests at the live database.

The full suite also uses isolated upcoming and ongoing tournament fixtures relative to the current Asia/Dhaka date. They are deleted after the entitlement tests, avoiding failures when a fixed calendar start date passes.
