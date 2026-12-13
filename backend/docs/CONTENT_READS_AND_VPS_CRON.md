# Qualified article reads and scheduled publishing

## Read definition

The full `/content/[slug]` page records a read immediately when the article mounts in the browser, including visits from direct links. There is no 15-second threshold, visibility/focus requirement or Redis read session. This metric measures article page loads rather than engaged reading. Feed impressions, link prefetches and cached article GET requests do not count; the browser explicitly posts the read once mounted.

The browser normally keeps an anonymous ID in localStorage. PostgreSQL deduplicates each article + hashed browser ID + Asia/Dhaka date, so refreshing, multiple tabs and retries do not increment the total twice in one day. A new browser/device or cleared storage creates another reader. If storage is unavailable, an in-memory ID permits counting but persists only for that page runtime. Historical counts earned under the former 15-second rule remain in the same total; no migration or reset is required for this behavior change.

## Backend API

- `POST /api/v1/content/:slug/read`, JSON `{ "visitorId": "persistent-random-browser-id" }`, immediately returns `{ ok: true, counted: true|false, reportDate }`. IDs must contain 16–100 ASCII letters, numbers, underscores or hyphens. Invalid payload: 400; unknown or unpublished article: 404; database failure: 503. Successful duplicate reads return the current Bangladesh report date with `counted: false`.
- The read insert and lifetime counter increment commit in one PostgreSQL transaction. Requests carry no token or elapsed time, and counting does not depend on Redis. The old `/read/start` route returns 410 so old clients must refresh. Existing Redis read-session keys expire naturally.
- `quizard_content_reads` stores reader hash, content ID, Bangladesh date and Bangladesh creation timestamp. `quizard_content_items.read_count` stores lifetime reads. Public/admin responses expose `readCount`; cached public values may lag up to five minutes.
- The browser posts immediately with `keepalive` and retries transient failures twice at two-second intervals using the same visitor ID. Navigation cancels future retries without cancelling an already sent count request.
- Historical clicks retain their meaning. The old click route returns 410, and the authenticated manual click flush route remains available to drain old Redis deltas. No read-count cron is required.

## Deployment order

1. Install the backend schema **before** deploying queries that select `read_count`:
   ```bash
   cd /var/www/QuizardBackendLive
   /absolute/path/to/bun --env-file=.env run scripts/migrateContentReads.ts
   ```
   Use the actual environment file used by the service. This migration adds a column and table; it does not reinterpret historical clicks as reads.
2. Deploy/restart the backend and frontend so the article tracker and read endpoints are available together. Old frontend clients posting click events get 410 until refreshed.
3. Drain any historical Redis click buffer through the existing admin flush endpoint. No automatic click flush remains in web startup.
4. Install the one-shot publication cron below. New startup logs should contain neither `[content-publish:scheduler]` nor `[content-click:scheduler]`. Old `ENABLE_CONTENT_PUBLISH_SCHEDULER`, `CONTENT_PUBLISH_POLL_SECONDS`, `ENABLE_CONTENT_CLICK_SCHEDULER` and `CONTENT_CLICK_FLUSH_INTERVAL_SECONDS` settings have no effect on startup.

## VPS publication cron

### Automatic live deployment setup

`.github/workflows/deploy.yml` installs the production cron after a successful live backend health check, on pushes to `main` or manual deployments targeting `live`. Before restarting the service, it applies the idempotent article read migration using `/usr/local/bin/bun --env-file=.env run scripts/migrateContentReads.ts`.

The deployment SSH user must be root, consistent with the existing system service deployment commands. Install the VPS cron package (`cron` or `cronie`) once before the first deployment. The installer `scripts/install-live-content-cron.sh` checks the production environment file, Bun, flock, timeout and publisher executable, writes `/etc/cron.d/quizard-content-publish-live` atomically with root ownership and mode 0644, and enables the installed `cron.service` or `crond.service`. Missing prerequisites fail deployment visibly.

The cron runs every 15 minutes as root against `/var/www/QuizardBackendLive/.env`, uses `/run/lock/quizard-content-publish-live.lock` to prevent overlap, limits execution to 55 seconds, and appends output to `/var/log/quizard-content-publish-live.log`. Configure log rotation according to VPS policy. Repeated deployments replace the same file without adding duplicate jobs. Staging deployments do not install a publication cron. Remove any previously installed manual publishing crontab entry when adopting this managed job so there is one publisher owner.

Inspect the installed job with `cat /etc/cron.d/quizard-content-publish-live`, check the detected cron service with `systemctl status cron` (or `crond`), and review `/var/log/quizard-content-publish-live.log` after the next quarter-hour. Installing the cron does not invoke the publisher immediately. The workflow provisions the job on the VPS; GitHub Actions does not run a scheduled workflow every 15 minutes.

### Manual alternative

`scripts/publish-scheduled-content.sh` runs `scripts/publishScheduledContent.ts` once and exits. It publishes due drafts, preserves their scheduled Bangladesh timestamp as `published_at`, clears `scheduled_at` and invalidates backend feed/sitemap caches. Future drafts and archived content are excluded. A PostgreSQL advisory transaction lock prevents concurrent publication transactions; the update is safe to rerun. A failed run exits nonzero and the next cron run catches up. Next.js article/feed caches can add their existing revalidation delay after backend publication.

Install with the service owner (or root with the same file access). Find Bun using `command -v bun`, then use its **absolute path** in cron. Set `CONTENT_CRON_ENV_FILE` to the service's real env file; the script defaults to `<checkout>/.env`. Keep production and staging targets separate. Database credentials must target the appropriate VPS database, preferably through its local address. Cron does not fix a failed PostgreSQL connection.

Create a writable log directory and lock-file directory for the cron user. Example production crontab (replace `/absolute/path/to/bun`):

```cron
SHELL=/bin/bash
PATH=/usr/local/bin:/usr/bin:/bin
*/15 * * * * BUN_BIN=/absolute/path/to/bun CONTENT_CRON_ENV_FILE=/var/www/QuizardBackendLive/.env /usr/bin/flock -n /var/www/QuizardBackendLive/.content-publish.lock /usr/bin/timeout 55s /var/www/QuizardBackendLive/scripts/publish-scheduled-content.sh >> /var/log/quizard-content-publish.log 2>&1
```

For staging, use `/var/www/QuizardBackend` consistently, a different lock/log path, and staging credentials. If both instances share content tables, choose exactly one publication cron owner. Run the script manually once during deployment to confirm credentials and permissions; it **publishes due content**. This is an operational write, not a read-only verification. Inspect logs after the first cron run and monitor failures; do not suppress errors. Cron runs every 15 minutes (up to roughly 15 minutes of publication delay). All due checks use Asia/Dhaka SQL even if the host timezone differs.

No reading-count cron is required. Browser read completions commit immediately. Any retention policy for daily deduplication rows must preserve the current Bangladesh day; deleting historical rows also removes historical per-day reporting data, so choose an explicit retention policy before cleanup.

## Verification

`tests/contentReads.test.ts` uses the isolated `.env.test` database. It covers immediate counting without a token or elapsed time, malformed/unknown/unpublished requests, concurrency and duplicate retries, different readers, Bangladesh report dates, and safe scheduled publication. Live SELECT verification uses a READ ONLY transaction; fixture tests and migrations never run against live. Backend and frontend should deploy together so the browser stops using the retired session endpoint.
