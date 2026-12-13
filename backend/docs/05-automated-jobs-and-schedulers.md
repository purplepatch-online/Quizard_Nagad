# Automated Jobs & Background Schedulers

## 1. Overview

Daily and weekly winner settlements run from VPS cron through `scripts/runWinnerSettlement.ts`. `scripts/install-winner-cron.sh` disables the corresponding in-process schedulers before installing one job owner per environment. Article publication remains a separate VPS cron task.

---

## 2. Daily Winner Automation (`dailyWinnerJob.ts`)

- **Schedule:** Runs every day at **04:30 AM Asia/Dhaka**.
- **Settlement Target:** Settles the preceding calendar day (`yesterday`).
- **Target Table:** `quizapp_dailywinnerhistorytemp`
- **Kanaan theke Gaza prizes only:** Top 50 qualifying players receive a frozen BDT 10 award each (BDT 500 maximum per day). Other events retain their existing daily winner behavior without this prize policy.

### Rules & Safeguards
1. **Automatic Approval:** Ranked candidates are marked as approved (`status = 2`) so they immediately appear on the public winners board.
2. **Preservation of Human Decisions:** Disqualifications (`status = 4`), manual overrides, and already disbursed payments (`status = 3`) are strictly preserved across reruns.
3. **Startup Catch-Up:** If the server is restarted after 04:30 AM, the scheduler detects if yesterday's settlement ran. If missing, it immediately executes settlement.
4. **Disbursement Safety:** Approving a winner creates the audited record; it does **not** transfer money automatically.

---

## 3. Weekly Winner Automation (`weeklyWinnerJob.ts`)

- **Schedule:** Runs every **Thursday at 05:30 AM Asia/Dhaka**.
- **Settlement Target:** Evaluates the 7-day tournament period from **Thursday 00:00:00 to Wednesday 23:59:59**.
- **Target Table:** `quizapp_weeklywinnerhistorytemp`
- **Kanaan theke Gaza prizes only:** Three highest-ranked players, three highest-ranked first-time weekly winners, and four random remaining eligible players receive BDT 30 each (BDT 300 maximum per week). Other weekly events retain their existing ranked winner selection.

### Execution Workflow
1. Extracts user daily best rounds for the 7 dates in the window.
2. Applies the Best-3 Daily Rounds Benchmark with Standard Deviation adjustments and the CMS passing score.
3. Requires a successful subscription payment covering that same Thursday–Wednesday window and at least 3 distinct played days.
4. Selects the top 3 by score, then the top 3 score-ranked players who have never won a recorded weekly prize for that event, then 4 remaining players by a seeded random draw. Groups do not overlap.
5. The random seed, category, category rank, payment/rule snapshot, and BDT 30 obligation are frozen in the settlement/award records. Retries use the same seed and preserve existing approved/disbursed records.
6. Winner creation records an obligation only; cash transfer is recorded separately in the payout ledger.

## 4. VPS winner cron

`scripts/runWinnerSettlement.ts daily` settles the previous Bangladesh day. `scripts/runWinnerSettlement.ts weekly` settles the previous complete Thursday–Wednesday window. The installer creates 04:30 daily and 05:30 Thursday jobs in `Asia/Dhaka`, uses `flock` against overlapping executions, writes per-period logs under the backend directory, and disables in-process daily/weekly schedulers in that instance's `.env`. Deploy workflows run the idempotent prize-schema migration, install the correct staging/live cron, and restart the matching backend service. Staging and live use separate paths and locks.

Manual replay examples (after loading the selected environment):

```bash
bun --env-file=.env run scripts/runWinnerSettlement.ts daily 2026-10-18
bun --env-file=.env run scripts/runWinnerSettlement.ts weekly 2026-10-08
```

## 5. Concurrency & Deployment Namespaces (`winnerSchedulerPolicy.ts`)

Winner job lease and completion keys are prefixed with `WINNER_JOB_NAMESPACE`, for example:

- Live: `WINNER_JOB_NAMESPACE=live`
- Staging: `WINNER_JOB_NAMESPACE=staging`

Daily, weekly, and tournament-top-scoring jobs therefore use separate Redis keys even when both deployments share a Redis server. Within one namespace, an expiring Redis lease prevents concurrent runs, and a completion marker suppresses duplicate successful runs for that period. A failed run releases its lease so a later poll can retry it.

Set the namespace in each deployment's `.env` file. Do not use the same namespace for staging and live.

---

## 6. Content Publication through VPS Cron

`scripts/publish-scheduled-content.sh` runs the one-shot `contentPublisher.ts` operation once per minute through VPS cron. Due drafts in `quizard_content_items` become published using their scheduled Bangladesh timestamps. The command clears backend caches and uses a PostgreSQL advisory transaction lock. It is safe to rerun; future drafts and archived items remain excluded. Neither publishing nor click-flush polling starts with the web server.

Article reads commit directly on page load and need no scheduled flush. See [Content reads and VPS cron](CONTENT_READS_AND_VPS_CRON.md) for migration/deployment instructions, cron configuration, locks and logs.

## Revenue email scheduling disabled

The backend does not start the daily revenue email scheduler. Server startup and restarts do not schedule or trigger revenue report emails, in development or production. Revenue report APIs continue to operate independently.

`Started server: http://localhost:5001` is Bun's normal server startup message. PostgreSQL notice `42P07` means an index already exists and `CREATE INDEX IF NOT EXISTS` skipped recreating it. The database client suppresses these expected notices.


## Payment facts: automatic scheduling removed

Backend startup does not invoke the payment-facts worker. It does not ingest the recent payment window at startup or every five minutes. `syncFinancialFacts()` remains available as an explicit ingestion operation. Winner report APIs query quiz and subscription tables directly and do not require this worker. Revenue report APIs that read `analytics_payment_facts` need a separate explicit ingestion operation to see new provider transactions; disabling the worker does not make those APIs synchronize automatically.

Winner report APIs use the shared `winnerSubscription()` query: successful provider payment or renewal for the linked subscription or matching user, portal and CMS quiz service, with a due date in the Django seven-day play eligibility window. Status, active and expired flags are not checked; a payment for another quiz does not qualify. Whitelist exclusion comes only from `WHITELISTED_SUBSCRIBERS`.
