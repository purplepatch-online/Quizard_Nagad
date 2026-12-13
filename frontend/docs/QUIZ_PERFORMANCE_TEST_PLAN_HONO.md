# Quizard Performance Test Plan: Next.js + Hono

## Goal

Measure whether the current Next.js site and Quizard Hono API can support 10,000 concurrent quiz users under a realistic workload. Test the frontend and API as one user journey, then isolate API, PostgreSQL, and Redis bottlenecks. The 10,000 user target and latency thresholds below are provisional until the product and infrastructure owners approve them.

## System under test

- **Frontend:** Next.js production build. The deployment script builds with `NEXT_PUBLIC_BASE_URL=https://dotnet.quizard.live`; use the matching API base for the test build so browser requests exercise Hono.
- **API:** Hono running on Bun, normally port 5001. It exposes JSON endpoints and logs each request to stdout.
- **Database:** PostgreSQL through the `postgres` client. `DB_POOL_SIZE` defaults to 10 connections per backend process.
- **Session and answer cache:** Redis. Quiz sessions and answer-click state live in Redis; session TTL defaults to 180 seconds. The per-user/event answer-click limit defaults to 5 clicks per second.
- **Realtime:** The current quiz flow uses HTTP requests and Redis state. There is no SignalR or WebSocket route in the Hono API, so omit the SignalR section of the source plan.

## Safety and test data

Run load, spike, stress, and soak tests against an isolated QA/staging deployment with its own PostgreSQL database and Redis instance. Do not send synthetic quiz submissions to production: submissions persist scores, XP, rating history, streaks, and quiz history. Do not use real OTP or payment flows during load tests.

Create enough dedicated test accounts with valid auth tokens and active test subscriptions for the selected event. Give each virtual user its own account and token; use a dedicated active event with approved questions. Record the starting database and Redis state, and clean up only the test data after capturing results. Set the event’s configured `question_set`, `allocated_time`, and `round` values to the intended test case.

Confirm the Hono deployment has `DATABASE_URL`, `REDIS_URL` (or `REDIS_CONNECTION_STRING`), `DB_POOL_SIZE`, and sufficient Redis/PostgreSQL capacity. Start with a small baseline, watch system and dependency health continuously, and stop ramping at the first sustained error, timeout, or resource limit. Generate load from a separate machine so the load generator does not become the bottleneck.

## Core API paths

All paths below are relative to `NEXT_PUBLIC_BASE_URL`. Use `Authorization: Token <test-token>` for authenticated calls. Existing frontend calls use these routes:

| User action | Hono endpoint | Notes |
|---|---|---|
| Validate a test token | `GET /api/me` | Authentication and PostgreSQL read; do not repeatedly log in each iteration. |
| Load quiz questions | `GET /api/questions?rules=<eventId>&portal=<portalId>` | Returns configured event questions; this query includes randomized question selection. |
| Start a round | `POST /api/participant/quiz_session_start` | Body includes `eventId`, `roundNumber`, `allocatedTime`, `questionCount`. Creates per-user round state in Redis. |
| Record an answer | `POST /api/participant/quizplay_click` | Body includes `eventId`, `roundNumber`, `questionId`, `selectedOption`, and `clientElapsedSeconds`. Exercises Redis, answer cache, and fallback PostgreSQL answer lookup. Limit each virtual user to the configured click rate. |
| Read active session | `GET /api/participant/quiz_session_state?eventId=<id>&roundNumber=<n>` | Optional session-state check used for recovery and consistency scenarios. |
| Record play-start/round metadata | `POST /api/participant/quizplay_record` | The frontend sends this after starting the round. Use the same request behavior as the browser flow. |
| Submit completed round | `POST /api/participant/quizplay_result_submit` | Finalizes score from Redis session clicks and writes quiz results and related records. Use unique test users/rounds; retries may exercise idempotency. |
| Public leaderboard | `GET /api/leaderboard?portal=<id>&event_id=<id>&limit=<10|100>` | Exercises live ranking queries. |
| Weekly leaderboard | `GET /api/money/getWeeklyLeaderboardData?portal=<id>&event_id=<id>` | Exercises weekly ranking query. |
| Current user leaderboard | `GET /api/participantLeaderboard?portal=<id>&event_id=<id>` | Authenticated, user-specific leaderboard path. |

Use the real frontend to confirm the production bundle points to the QA Hono URL and to measure page render, timer behavior, navigation, and browser memory. Use k6 for repeatable protocol-level load; do not assume an HTTP-only test measures browser rendering.

## Workload model

Build a k6 journey that uses a pool of independent test users. A realistic virtual user should:

1. Validate its token once, then load the quiz page and question set.
2. Start a Redis-backed round session.
3. Submit answers at a human-like pace, below the per-user rate limit. Choose options from test fixtures so correctness is deterministic.
4. Submit the round once, then read leaderboard and result data.
5. Pause between rounds and leaderboard refreshes to model user think time.

The executable public read-only test is `tests/performance/public-read.js`. Example baseline command:

```sh
VUS=10 DURATION=30s k6 run \
  --out json=docs/performance-results/public-read-timeseries.json \
  tests/performance/public-read.js
```

The write-enabled round journey is `tests/performance/quiz-flow.js`. Use it only with a staging Hono instance, a disposable QA database/Redis, and one dedicated test account per VU. Create a local JSON file outside source control with entries like `[{"token":"<test-token>","eventId":9001,"roundNumber":1,"questionCount":10,"allocatedTime":60}]`, then run `ALLOW_TEST_WRITES=true QUIZ_API_URL=http://127.0.0.1:5001 QUIZ_TEST_USERS_FILE=/secure/path/test-users.json VUS=1 k6 run tests/performance/quiz-flow.js`. Each entry’s event must have `roundNumber` available for that account on the current Bangladesh date. This journey loads questions, which creates a quiz summary, records answer clicks, submits a result, and awards the test account according to normal rules. The script blocks Quizard production domains and requires the explicit `ALLOW_TEST_WRITES=true` opt-in.

Run separate focused scenarios for question retrieval, answer clicks, round completion, and leaderboard reads. Add a mixed scenario with provisional traffic weights of 55% answering, 15% question/session setup, 10% round completion, and 20% leaderboard/result reads; refine these from production request telemetry before treating the scenario as representative. Keep per-user operation ordering realistic. A single global burst test should separately synchronize one request per user.

## Test phases

| Phase | Load | Duration | Purpose |
|---|---:|---:|---|
| Smoke | 5–10 users | 5 min | Validate credentials, event setup, request payloads, and data cleanup. |
| Baseline | 50–100 users | 15 min | Establish latency and resource baselines per endpoint. |
| Ramp | 100 → 1,000 → 2,500 → 5,000 → 7,500 → 10,000 | 10–15 min per step | Find the first capacity knee; pause and inspect metrics at each step. |
| Target load | 10,000 active users | 30 min, then 2–4 hours | Verify sustained mixed-workload behavior and soak stability. |
| Synchronized bursts | Up to 10,000 requests | Short, isolated runs | Burst round starts, one answer click per user, round submissions, and leaderboard reads independently. Avoid synchronizing all answer clicks repeatedly; that is unlike normal play and can trigger rate limits. |
| Spike | 1,000 → 10,000 users | Ramp in 1–2 min; hold 10 min | Measure queueing, errors, and recovery after returning to 1,000. |
| Stress/breakpoint | Increase beyond 10,000 in controlled steps | Stop at agreed safety limit | Identify maximum sustainable capacity and failure mode. |
| Dependency recovery | Normal small load | Inject one failure at a time | In staging, test Redis interruption/recovery and PostgreSQL unavailability/recovery; check errors, session integrity, and return to baseline. |

Do not combine the first 10,000-user test with simultaneous 10,000-round completion. Run focused bursts after the mixed target test has a stable baseline. Test 12,500+ only after database, Redis, host, and load-generator headroom is confirmed.

## Measurements

Capture per endpoint and per scenario:

- Active virtual users, completed journeys, request rate, and requests per journey.
- P50/P90/P95/P99/max latency, timeouts, HTTP status counts, and failed checks.
- Quiz-specific correctness: accepted clicks, rate-limited clicks, duplicate clicks, completed rounds, persisted scores, and retry/idempotency results.
- Hono/Bun process CPU, RSS, heap, event-loop delay/utilization, open file descriptors, request log volume, and process restarts. Use host/systemd metrics; .NET GC/thread-pool counters do not apply.
- PostgreSQL CPU, memory, connections versus configured pool size, active/idle connections, query latency, slow statements (`pg_stat_statements`), locks, deadlocks, transaction time, and I/O.
- Redis command latency/rate, connected clients, memory, evictions, CPU, errors, session key counts, and cache hit/miss behavior.
- Host CPU, RAM/swap, disk I/O, network throughput, and load-generator CPU/network.
- Browser page load, question rendering, navigation/timer responsiveness, JS errors, network waterfalls, and browser memory using a small browser-based sample at baseline and target load.

Separate warm-cache and cold-cache runs. Question retrieval warms answer keys in Redis, so report both the first cold request and steady-state requests.

## Initial pass criteria

Use these as starting targets, then get product/infrastructure approval before claiming capacity:

- Hold 10,000 concurrent virtual users for the agreed target duration with fewer than 1% unexpected request failures.
- P95 under 500 ms and P99 under 1 second for ordinary API requests; question retrieval P95 under 500 ms; answer click and result submission P95 under 500 ms; leaderboard P95 under 1 second.
- No sustained HTTP 5xx, unexpected timeouts, connection-pool exhaustion, deadlocks, duplicate final records, lost accepted clicks, or incorrect server-calculated scores.
- PostgreSQL and Redis remain within agreed CPU, memory, connection, and latency headroom; backend process memory stabilizes during soak rather than growing continuously.
- After spike or dependency recovery, latency, error rate, and resource use return near baseline within an agreed recovery window.

Report both the provisional targets and the actual infrastructure ceiling. Do not mark the site ready for 10,000 users based on virtual-user count alone: the generated RPS, journey completion rate, and realistic think time must also be reported.

## Execution order and deliverables

1. Document the QA URLs, build-time `NEXT_PUBLIC_BASE_URL`, Bun version, backend process count, host sizing, PostgreSQL sizing/pool limit, Redis sizing, event configuration, and test-user count.
2. Validate the smoke journey and confirm test-only persistence/cleanup.
3. Run baseline, then the staged ramp and target mixed workload.
4. Run isolated bursts, spike, soak, breakpoint, and dependency-recovery scenarios.
5. Repeat after each optimization using the same user mix and test dataset.

Deliver k6 scripts and configuration, test build/version, exact VU and RPS profile, API-wise latency/error report, infrastructure and database/Redis graphs, correctness/consistency results, bottlenecks, and before/after comparisons. Capture any deviation from the test plan.

## Measured run: production read-only baseline and ramp
> Run date: 2026-10-11 (Asia/Dhaka). Target: `https://bin.quizard.live` and `https://dotnet.quizard.live`. These runs requested only public pages, health, and read-only leaderboard endpoints. No authenticated quiz submissions were made.

The 25 VU stage increased weekly leaderboard p95 latency to roughly 2.7 seconds, so the live ramp was stopped at 25 VUs. This is a low-load diagnostic result, **not** evidence that the site supports the 10,000-user target.

### Run summary

| Stage | VUs | Duration | Iterations | Requests | RPS | Non-200 responses |
|---|---:|---:|---:|---:|---:|---:|
| 10 VUs, 30 seconds | 10 | 30s | 129 | 645 | 19.9 | 0 |
| 25 VUs, 60 seconds | 25 | 60s | 455 | 2275 | 35.8 | 0 |

### Per-endpoint latency

Values are computed from individual k6 `http_req_duration` samples. `p95` uses nearest-rank percentile.

| Endpoint | 10 VU avg | 10 VU p95 | 25 VU avg | 25 VU p95 |
|---|---:|---:|---:|---:|
| `frontend_home` | 122 ms | 485 ms | 89 ms | 282 ms |
| `frontend_terms` | 69 ms | 137 ms | 548 ms | 1580 ms |
| `hono_health` | 7 ms | 18 ms | 4 ms | 13 ms |
| `leaderboard_daily` | 153 ms | 1091 ms | 145 ms | 1153 ms |
| `leaderboard_weekly` | 1096 ms | 1277 ms | 1602 ms | 2723 ms |

### Charts

**Endpoint average and p95 latency.** The bar length represents p95; labels include the average.

![Endpoint latency chart](performance-results/endpoint-latency.svg)

**Latency over time.** Each point is a 10-second bucket p95 across requests in that interval.

![Latency over time chart](performance-results/latency-over-time.svg)

**Request throughput.** The chart shows completed HTTP requests per second in 10-second buckets.

![Request throughput chart](performance-results/request-rate.svg)

### Findings and limits

- All observed requests in these runs returned HTTP 200 and the JSON checks passed.
- The weekly leaderboard was the slowest route: p95 increased from about 1.3 seconds at 10 VUs to about 2.7 seconds at 25 VUs. That misses the plan’s initial 1 second leaderboard target and is the first optimization target.
- Frontend page requests were faster than leaderboard calls in these runs. Browser rendering, user input responsiveness, and client-side JS execution were not measured by k6 HTTP requests.
- The production ramp stopped at 25 VUs after the weekly leaderboard latency crossed 2 seconds. Do not run higher production load until this route and server/database telemetry have been reviewed.
- Authenticated gameplay flow, simultaneous answer submissions, result persistence, database/Redis saturation, soak, spike, and recovery remain unmeasured. The separate authenticated API burst is reported below. The included write-enabled quiz script requires dedicated staging users and refuses the known production Quizard domains.
- k6 summary threshold status is inconsistent with the individual samples in the 25 VU export. The exit status was 99 and endpoint samples show p95 above 2 seconds; this report uses raw k6 time-series samples for the chart and endpoint calculations.

## Whitelisted authenticated burst: 10,000 VUs

> Run date: 2026-10-11 (Asia/Dhaka). This one-shot test uses the active auth token associated with an entry in the Hono backend's `WHITELISTED_SUBSCRIBERS` environment setting. The phone number and token are intentionally excluded from this report and all generated artifacts.

This uses `GET /api/me`, which validates the token with a PostgreSQL read and does not create quiz sessions or write scores. Each VU sends one request. All VUs share the same whitelisted account, so this measures a synchronized burst of authenticated requests; it does not represent 10,000 distinct accounts or a sustained gameplay workload.

### Run results

| VUs | Requests per VU | Total requests | HTTP 200 | HTTP 500 | RPS | p50 | p90 | p95 | p99 | Max |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 10,000 | 1 | 10,000 | 1,791 (17.91%) | 8,209 (82.09%) | 2,081.7 | 309 ms | 1,900 ms | 2,329 ms | 3,631 ms | 4,325 ms |

### Charts

![10,000 VU authenticated request latency percentiles](performance-results/whitelist-10k-latency.svg)

![10,000 VU authenticated request throughput over time](performance-results/whitelist-10k-throughput.svg)

The 10,000 VUs completed in approximately 4.8 seconds, but 8,209 requests returned HTTP 500. The single authenticated check immediately after the burst returned HTTP 200, indicating the endpoint recovered for a subsequent request. The burst therefore **failed** and demonstrates that the current production setup did not handle this synchronized authenticated load. This is an abrupt one-shot burst with one shared account, not a sustained 10,000-user gameplay test. The response bodies were not retained; backend logs and PostgreSQL telemetry are needed to identify the cause of the 500 responses.

### Reproduction

Create a mode-600 token file outside source control from an active test account selected through `WHITELISTED_SUBSCRIBERS`, then run:

```sh
ulimit -n 20000
VUS=10000 ITERATIONS=1 TEST_TOKEN_FILE=/secure/path/token.txt \
  k6 run --out json=docs/performance-results/whitelist-10k-timeseries.json \
  tests/performance/whitelist-auth-burst.js
```

The generated summary and raw request samples contain metrics only; the auth header is not written to either artifact.

### Raw artifacts

- [10,000 VU k6 summary](performance-results/whitelist-10k-summary.json)
- [10,000 VU request samples](performance-results/whitelist-10k-timeseries.json)

### Raw artifacts

- [10 VU k6 summary](performance-results/baseline-10vu-summary.json)
- [25 VU k6 summary](performance-results/step-25vu-summary.json)
- [10 VU time-series samples](performance-results/baseline-10vu-timeseries.json)
- [25 VU time-series samples](performance-results/step-25vu-timeseries.json)

