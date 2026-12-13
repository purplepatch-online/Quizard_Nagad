# Campaign and revenue report emails

Both Analytics tabs provide a Send Email dialog with preview, saved recipients and manual delivery. The recipient list is shared across both reports and scheduled delivery. Valid edits persist on field blur, Save recipients, closing the dialog or sending. Reopening a dialog fetches saved recipients from PostgreSQL; addresses are no longer hardcoded client defaults. Invalid or empty lists cannot overwrite saved settings. Addresses are trimmed, lowercased and deduplicated, limited to 50; header-injection values are rejected.

Automatic schedules use Asia/Dhaka and the **previous complete Bangladesh calendar day**:

- Campaign report: 11:20 AM. On October 28, report October 27.
- Revenue and user performance: 11:40 AM. On October 28, report October 27.

Manual sends and previews use the selected date range; campaign sends include the vendor/search/event filters and the entire matching dataset, independent of the table page. Revenue uses the same corrected provider/payment and quiz-result data as its API, not the legacy email procedures. Campaign uses the campaign Analytics query, including both new and previous cohort collections. The email explains that campaign cohort collections differ from the provider revenue ledger.

## API

All routes require an active staff or superuser token.

- GET `/api/admin/analytics/email-settings`: recipients, enabled, start_on, schedule times, time_zone and report_day.
- PUT the same route: `{ "recipients": ["person@example.com"] }`; saves the common list.
- POST `/api/admin/analytics/campaigns/send-email`: `{from,to,recipients,filters:{vendor_id,q,event_id}}`.
- GET `/api/admin/analytics/campaigns/preview-email?from=YYYY-MM-DD&to=YYYY-MM-DD` plus optional filters.
- Existing revenue send and preview routes remain supported. Revenue send now also saves recipients and records durable delivery state.

Success is returned only after SMTP acceptance, with messageId. Recipient changes remain saved if report rendering/SMTP later fails. Preview never sends. SMTP credentials remain server-side in the existing environment file. The default list is the five supplied Digital for Good recipients. Emails are not sent by automated tests.

## Database and migration

Run `bun run scripts/migrateReportEmails.ts` against the intended deployment database. It is idempotent and creates:

- `analytics_report_email_settings`: singleton common recipient list, enabled flag and start_on.
- `analytics_report_email_deliveries`: unique delivery key, report period/type, recipient snapshot, state, message ID, sanitized error and Bangladesh-local timestamps.

Initial start_on is the next Bangladesh day, so installing after scheduled times does not immediately send an unexpected catch-up report. Existing recipients/start_on are preserved by repeated migration. Staging and live deployment workflows both run this migration before restarting their respective backend services. Sandbox schema initialization applies the same migration.

## Scheduler and duplicate protection

`src/jobs/analyticsReportEmailScheduler.ts` is wired into backend startup. It requires `NODE_ENV=production`, `ENABLE_ANALYTICS_REPORT_EMAILS=true`, and database `pp_quiz_portal`; staging/local instances cannot start automatic deliveries. The production GitHub workflow installs `/etc/cron.d/quizard-analytics-reports-live` using `scripts/install-analytics-report-cron.sh`. Cron invokes `jobs/sendAnalyticsReports.ts` every minute with `flock`, independently of the backend HTTP service. The command checks Asia/Dhaka time internally, so VPS cron timezone cannot shift the delivery schedule. Delivery starts within the next cron poll after the scheduled minute. The installer sets `ANALYTICS_REPORT_EMAIL_DRIVER=cron` to disable the in-process timer and `ENABLE_ANALYTICS_REPORT_EMAILS=true`. Non-cron deployments can use the 30-second in-process fallback; never enable both drivers intentionally. Report generation and SMTP latency can delay actual inbox arrival.

The database claims `scheduled:{type}:{Bangladesh send day}` with a unique constraint before rendering/sending. Replicas and restarts therefore cannot send the same scheduled report twice. Manual sends receive distinct UUID keys. Sent, failed or ambiguous claims are not automatically resent that day; inspect delivery state and use a deliberate manual send after resolving the problem. A stale in-flight delivery becomes unknown after 30 minutes, rather than being blindly retried. SMTP acceptance does not prove inbox delivery. Stable Message-ID values support reconciliation.

Delivery states are generating, sending, sent, failed and unknown. No backfill of missed older days is attempted. A restart later on a due day can deliver that day's report if no claim already exists, provided start_on permits it. Scheduler generation or SMTP failures are logged; a manual resend is explicit.

There were no enabled overlapping campaign-funnel/quizard-performance/legacy-campaign schedules in the inspected live database. The previous revenue scheduler was not wired into startup and tracked sends only in process memory; the new scheduler replaces that behavior for Analytics emails.

## Verification

Sandbox tests cover validation and email injection, saved recipients, 11:19/11:20/11:39/11:40 boundaries, previous-day month/year rollover, disabled schedules, restart deduplication, recipient snapshots, ambiguous SMTP outcomes, active staff authentication and campaign HTML rendering. A fake SMTP transport is injected; no actual customer emails are sent by tests. The frontend production build validates both report dialogs and server actions.

Deployment targets: backend `/var/www/QuizardBackendLive`, database `pp_quiz_portal`, service `QuizardBackendLive.service`; staging uses `/var/www/QuizardBackend`, database `pp_quiz_portal_stage`, service `QuizardBackend.service`. Never run test fixtures in production.

The live workflow reapplies the migration, installs/enables cron (or crond), installs log rotation and restarts only `QuizardBackendLive.service`. Staging runs the migration but never installs the live email cron. Cron logs are in `/var/log/quizard-analytics-report-emails.log`, rotated daily. The CLI refuses a non-live database and does not import `src/index.ts` or start other workers. Installing the cron is idempotent.
