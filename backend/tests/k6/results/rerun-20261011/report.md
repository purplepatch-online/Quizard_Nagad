# Quizard Hono and Frontend k6 Rerun

**Run date:** 2026-10-11 (Asia/Dhaka)  
**Targets:** `https://bin.quizard.live` and `https://dotnet.quizard.live`  
**Load generator:** local Fedora host, k6 2.2.0, 12 logical CPUs; file descriptor limit raised to 20,000 for test runs.

## Executive result

Three tests completed. The frontend and Hono read workloads crossed their latency thresholds. The 20-user gameplay journey passed all checks. The separate 500-VU spike was deferred after the 300-VU API test exceeded latency thresholds and showed connection resets. This report does not establish capacity for 500 concurrent users.

## Test results

| Scenario | Peak VUs | Requests | Iterations | RPS | Non-200 responses | p95 | p99 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Frontend | 100 | 3,450 | 690 | 47.5 | 0 (0.000%) | 1.84 s | 4.63 s |
| Hono API | 300 | 11,361 | 1,623 | 149.9 | 6 (0.053%) | 6.49 s | 11.38 s |
| Quiz journey | 20 | 260 | 20 | 1.3 | 0 (0.000%) | 876 ms | 1.14 s |
| Extreme spike (planned) | 500 | Not run | — | — | — | — | — |

Thresholds for the frontend were 2% HTTP errors, p95 < 1.5 s, and p99 < 3 s. It returned HTTP 200 for all 3,450 requests, but overall p95 was 1.84 s and p99 was 4.63 s. The largest frontend payload was the sitemap; the generator received 711 MiB during the run.

The Hono API test reached 300 VUs and generated 149.9 requests/s. It recorded 6 failed HTTP requests (0.053%) and 12 failed checks. Overall p95 was 6.49 s and p99 was 11.38 s. The content feed was the main bottleneck: p95 12.10 s, median 4.76 s. Leaderboard p95 was 236 ms in this run. The failure threshold (<1%) passed, but the 1 s p95 and 2 s p99 latency thresholds failed. k6 logged HTTP/2 GOAWAY, unexpected EOF, and connection resets during the run.

The gameplay journey used 20 unique authenticated test accounts that had no event-166 round 1 or 2 for today before the run. Each VU completed exactly one journey. All 260 checks passed; 20 quiz results were submitted. The flow therefore wrote gameplay, XP, and rating data for those test accounts under normal application behavior. The result records are retained in the database.

The 500-VU spike was not started. The API's 300-VU run had already breached its latency limits and produced upstream connection resets, meeting the plan's stop condition before a higher stress step.

## Endpoint latency

Values below come from the named k6 trend metrics. The graph shows measured p95 values for individual request paths and workflow steps.

| Test | Metric | Median | p95 | Maximum |
|---|---|---:|---:|---:|
| Frontend | `page_home_duration` | 481 ms | 4.27 s | 7.76 s |
| Frontend | `page_campaign_duration` | 290 ms | 843 ms | 3.66 s |
| Frontend | `page_story_duration` | 419 ms | 1.96 s | 6.68 s |
| Frontend | `page_sitemap_duration` | 90 ms | 694 ms | 897 ms |
| Hono API | `api_db_ping_duration` | 3 ms | 211 ms | 1.74 s |
| Hono API | `api_rules_duration` | 9 ms | 672 ms | 3.15 s |
| Hono API | `api_content_feed_duration` | 4.76 s | 12.10 s | 21.53 s |
| Hono API | `api_story_detail_duration` | 127 ms | 2.31 s | 8.94 s |
| Hono API | `api_campaign_resolve_duration` | 4 ms | 224 ms | 3.13 s |
| Hono API | `api_leaderboard_duration` | 4 ms | 236 ms | 3.44 s |
| Quiz journey | `journey_session_start_duration` | 91 ms | 113 ms | 123 ms |
| Quiz journey | `journey_option_click_duration` | 93 ms | 109 ms | 147 ms |
| Quiz journey | `journey_submit_result_duration` | 473 ms | 517 ms | 553 ms |
| Quiz journey | `journey_full_completion_duration` | 5.34 s | 5.98 s | 6.00 s |

![Endpoint p95 latency](endpoint-latency.png)

![Request throughput and HTTP errors](throughput-and-errors.png)

![Latency and throughput over time](latency-throughput-timeline.png)

## Interpretation and limits

- The selected quiz ID is passed to leaderboard requests. During the backend run the leaderboard endpoint's p95 was 236 ms; content-feed and story-detail reads dominated latency.
- The frontend load test measures HTTP response time and checks, not browser rendering, interaction latency, or client memory.
- The gameplay journey was intentionally limited to 20 one-shot VUs to avoid reusing an account's same-day round number. It is not a sustained mixed-workload capacity test.
- No remote CPU, memory, PostgreSQL pool, or Redis host telemetry was available to correlate with these measurements.
- Auth tokens and account identifiers were excluded from the report and k6 artifacts.

## Reproduction

```sh
k6 run tests/k6/frontend-load.js
k6 run tests/k6/backend-api-load.js
ONE_SHOT=true MAX_VUS=20 TEST_USERS_FILE=/secure/path/clean-test-users.json \
  k6 run tests/k6/user-journey.js
# The 500-VU stress-spike-test.js was deferred by the stop condition above.
```

Journey runner safety for this rerun is implemented in `tests/k6/user-journey.js`: `ONE_SHOT=true` uses k6's per-VU one-iteration executor, while `TEST_USERS_FILE` selects the pre-screened account pool.

## Artifacts

- `frontend-summary.json`, `backend-summary.json`, `journey-summary.json`: k6 aggregate summaries.
- `*-timeseries.jsonl`: sanitized k6 metric samples used to compute the charts.
- `endpoint-latency.png`, `throughput-and-errors.png`, `latency-throughput-timeline.png`: charts embedded above.
- `20261011-k6-performance-report.pdf`: PDF rendering of this report.
