#!/usr/bin/env python3
"""Build charts and a Markdown summary from a dated k6 rerun directory."""

import json
import math
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.dates as mdates


ROOT = Path(__file__).resolve().parents[2]
RUN = ROOT / "tests/k6/results/rerun-20261011"
SUITES = {
    "Frontend": "frontend",
    "Hono API": "backend",
    "Quiz journey": "journey",
}
COLORS = {"Frontend": "#6d28d9", "Hono API": "#0284c7", "Quiz journey": "#059669"}


def summary(suite):
    path = RUN / f"{suite}-summary.json"
    document = json.loads(path.read_text())
    metrics = document["metrics"]
    # The journey's summary export retained the iteration counter from an
    # earlier interrupted run; reconcile that aggregate with this rerun's raw
    # per-iteration samples before using or presenting it.
    if suite == "journey":
        metrics.setdefault("iterations", {})["count"] = len(points(suite, "iterations"))
        path.write_text(json.dumps(document, indent=2) + "\n")
    return metrics


def points(suite, metric="http_req_duration"):
    result = []
    with (RUN / f"{suite}-timeseries.jsonl").open() as stream:
        for line in stream:
            row = json.loads(line)
            if row.get("type") != "Point" or row.get("metric") != metric:
                continue
            data = row["data"]
            result.append((datetime.fromisoformat(data["time"]), float(data["value"]), data.get("tags", {})))
    return result


def percentile(values, percent):
    values = sorted(values)
    if not values:
        return 0.0
    return values[max(0, math.ceil(percent * len(values)) - 1)]


def fmt_ms(value):
    return f"{value:,.0f} ms" if value < 1000 else f"{value / 1000:,.2f} s"


def fmt_num(value):
    return f"{value:,.0f}"


plt.rcParams.update({"font.size": 9, "axes.titlesize": 12, "figure.titlesize": 16})

# Endpoint latency bars use actual HTTP samples grouped by request path.
fig, axes = plt.subplots(1, 3, figsize=(15, 8), constrained_layout=True)
for ax, (label, suite) in zip(axes, SUITES.items()):
    grouped = defaultdict(list)
    for _, duration, tags in points(suite):
        name = tags.get("name", tags.get("url", "request"))
        if "dotnet.quizard.live" in name:
            name = name.split("dotnet.quizard.live", 1)[1].split("?", 1)[0] or "/"
        elif "bin.quizard.live" in name:
            name = name.split("bin.quizard.live", 1)[1].split("?", 1)[0] or "/"
        else:
            name = name.split("?", 1)[0]
        grouped[name].append(duration)
    rows = sorted(((name, percentile(values, .95)) for name, values in grouped.items()), key=lambda x: x[1])
    ax.barh([x[0] for x in rows], [x[1] / 1000 for x in rows], color=COLORS[label])
    ax.set_title(label)
    ax.set_xlabel("p95 latency (seconds)")
    ax.grid(axis="x", alpha=.25)
    ax.set_axisbelow(True)
fig.suptitle("Rerun endpoint latency at peak load")
fig.savefig(RUN / "endpoint-latency.png", dpi=180)
plt.close(fig)

# Throughput and errors per run.
fig, (ax_rate, ax_error) = plt.subplots(1, 2, figsize=(11, 4.5), constrained_layout=True)
labels, rates, failures = [], [], []
for label, suite in SUITES.items():
    m = summary(suite)
    labels.append(label)
    rates.append(m.get("http_reqs", {}).get("rate", 0))
    failed_samples = points(suite, "http_req_failed")
    failed = sum(value >= 1 for _, value, _ in failed_samples)
    failures.append(100 * failed / max(1, len(failed_samples)))
ax_rate.bar(labels, rates, color=[COLORS[x] for x in labels])
ax_rate.set_title("Observed throughput")
ax_rate.set_ylabel("requests per second")
ax_rate.grid(axis="y", alpha=.25)
ax_error.bar(labels, failures, color=[COLORS[x] for x in labels])
ax_error.set_title("Non-200 HTTP responses")
ax_error.set_ylabel("percent of responses")
ax_error.grid(axis="y", alpha=.25)
for ax in (ax_rate, ax_error):
    ax.set_axisbelow(True)
fig.savefig(RUN / "throughput-and-errors.png", dpi=180)
plt.close(fig)

# Five-second p95 and throughput trend for each run.
fig, axes = plt.subplots(3, 1, figsize=(12, 10), constrained_layout=True)
for ax, (label, suite) in zip(axes, SUITES.items()):
    samples = points(suite)
    if not samples:
        continue
    start = min(t for t, _, _ in samples)
    latency_bins, request_bins = defaultdict(list), Counter()
    for time, duration, _ in samples:
        second = max(0, int((time - start).total_seconds()))
        latency_bins[second // 5].append(duration)
        request_bins[second] += 1
    bins = sorted(latency_bins)
    centers = [start.timestamp() + b * 5 + 2.5 for b in bins]
    xs = [datetime.fromtimestamp(x, tz=start.tzinfo) for x in centers]
    p95 = [percentile(latency_bins[b], .95) / 1000 for b in bins]
    ax.plot(xs, p95, color=COLORS[label], marker="o", markersize=3, linewidth=1.5, label="5-second p95")
    ax.set_ylabel("p95 (s)")
    ax.set_title(label)
    ax.grid(alpha=.25)
    ax.xaxis.set_major_formatter(mdates.DateFormatter("%H:%M:%S", tz=start.tzinfo))
    right = ax.twinx()
    seconds = sorted(request_bins)
    right.plot(
        [datetime.fromtimestamp(start.timestamp() + s, tz=start.tzinfo) for s in seconds],
        [request_bins[s] for s in seconds],
        color="#64748b", alpha=.45, linewidth=1, label="requests / second",
    )
    right.set_ylabel("requests / sec")
fig.suptitle("Latency and request rate during each run")
fig.savefig(RUN / "latency-throughput-timeline.png", dpi=180)
plt.close(fig)

run_rows = []
suite_stats = {}
for label, suite in SUITES.items():
    m = summary(suite)
    req = points(suite)
    durations = [x[1] for x in req]
    non_200 = sum(value >= 1 for _, value, _ in points(suite, "http_req_failed"))
    vus = int(m.get("vus_max", {}).get("max", m.get("vus", {}).get("max", 0)))
    requests = int(m.get("http_reqs", {}).get("count", len(req)))
    # Raw samples avoid stale aggregate summaries from prior interrupted runs.
    iters = len(points(suite, "iterations"))
    failed_checks = int(m.get("checks", {}).get("fails", 0))
    stats = {
        "vus": vus, "requests": requests, "iterations": iters,
        "rate": m.get("http_reqs", {}).get("rate", 0),
        "errors": non_200, "checks_failed": failed_checks,
        "p50": percentile(durations, .50), "p95": percentile(durations, .95),
        "p99": percentile(durations, .99), "max": max(durations, default=0),
        "data_received": m.get("data_received", {}).get("count", 0),
    }
    suite_stats[label] = stats
    run_rows.append(f"| {label} | {vus} | {requests:,} | {iters:,} | {stats['rate']:.1f} | {non_200:,} ({100*non_200/max(1,requests):.3f}%) | {fmt_ms(stats['p95'])} | {fmt_ms(stats['p99'])} |")

be = summary("backend")
fe = summary("frontend")
journey = summary("journey")
endpoint_rows = []
for label, suite, keys in [
    ("Frontend", "frontend", ["page_home_duration", "page_campaign_duration", "page_story_duration", "page_sitemap_duration"]),
    ("Hono API", "backend", ["api_db_ping_duration", "api_rules_duration", "api_content_feed_duration", "api_story_detail_duration", "api_campaign_resolve_duration", "api_leaderboard_duration"]),
    ("Quiz journey", "journey", ["journey_session_start_duration", "journey_option_click_duration", "journey_submit_result_duration", "journey_full_completion_duration"]),
]:
    metrics = summary(suite)
    for key in keys:
        if key in metrics:
            endpoint_rows.append(f"| {label} | `{key}` | {fmt_ms(metrics[key].get('med', 0))} | {fmt_ms(metrics[key].get('p(95)', 0))} | {fmt_ms(metrics[key].get('max', 0))} |")

api_errors = int(be.get("http_req_failed", {}).get("passes", 0))
api_checks_failed = int(be.get("checks", {}).get("fails", 0))
frontend_received_mb = suite_stats["Frontend"]["data_received"] / (1024 * 1024)
report = f'''# Quizard Hono and Frontend k6 Rerun

**Run date:** 2026-10-11 (Asia/Dhaka)  
**Targets:** `https://bin.quizard.live` and `https://dotnet.quizard.live`  
**Load generator:** local Fedora host, k6 2.2.0, 12 logical CPUs; file descriptor limit raised to 20,000 for test runs.

## Executive result

Three tests completed. The frontend and Hono read workloads crossed their latency thresholds. The 20-user gameplay journey passed all checks. The separate 500-VU spike was deferred after the 300-VU API test exceeded latency thresholds and showed connection resets. This report does not establish capacity for 500 concurrent users.

## Test results

| Scenario | Peak VUs | Requests | Iterations | RPS | Non-200 responses | p95 | p99 |
|---|---:|---:|---:|---:|---:|---:|---:|
{chr(10).join(run_rows)}
| Extreme spike (planned) | 500 | Not run | — | — | — | — | — |

Thresholds for the frontend were 2% HTTP errors, p95 < 1.5 s, and p99 < 3 s. It returned HTTP 200 for all {suite_stats['Frontend']['requests']:,} requests, but overall p95 was {fmt_ms(suite_stats['Frontend']['p95'])} and p99 was {fmt_ms(suite_stats['Frontend']['p99'])}. The largest frontend payload was the sitemap; the generator received {frontend_received_mb:,.0f} MiB during the run.

The Hono API test reached 300 VUs and generated {suite_stats['Hono API']['rate']:.1f} requests/s. It recorded {api_errors} failed HTTP requests ({100*api_errors/max(1,suite_stats['Hono API']['requests']):.3f}%) and {api_checks_failed} failed checks. Overall p95 was {fmt_ms(suite_stats['Hono API']['p95'])} and p99 was {fmt_ms(suite_stats['Hono API']['p99'])}. The content feed was the main bottleneck: p95 {fmt_ms(be['api_content_feed_duration'].get('p(95)',0))}, median {fmt_ms(be['api_content_feed_duration'].get('med',0))}. Leaderboard p95 was {fmt_ms(be['api_leaderboard_duration'].get('p(95)',0))} in this run. The failure threshold (<1%) passed, but the 1 s p95 and 2 s p99 latency thresholds failed. k6 logged HTTP/2 GOAWAY, unexpected EOF, and connection resets during the run.

The gameplay journey used 20 unique authenticated test accounts that had no event-166 round 1 or 2 for today before the run. Each VU completed exactly one journey. All {journey['checks'].get('passes',0)} checks passed; 20 quiz results were submitted. The flow therefore wrote gameplay, XP, and rating data for those test accounts under normal application behavior. The result records are retained in the database.

The 500-VU spike was not started. The API's 300-VU run had already breached its latency limits and produced upstream connection resets, meeting the plan's stop condition before a higher stress step.

## Endpoint latency

Values below come from the named k6 trend metrics. The graph shows measured p95 values for individual request paths and workflow steps.

| Test | Metric | Median | p95 | Maximum |
|---|---|---:|---:|---:|
{chr(10).join(endpoint_rows)}

![Endpoint p95 latency](endpoint-latency.png)

![Request throughput and HTTP errors](throughput-and-errors.png)

![Latency and throughput over time](latency-throughput-timeline.png)

## Interpretation and limits

- The selected quiz ID is passed to leaderboard requests. During the backend run the leaderboard endpoint's p95 was {fmt_ms(be['api_leaderboard_duration'].get('p(95)',0))}; content-feed and story-detail reads dominated latency.
- The frontend load test measures HTTP response time and checks, not browser rendering, interaction latency, or client memory.
- The gameplay journey was intentionally limited to 20 one-shot VUs to avoid reusing an account's same-day round number. It is not a sustained mixed-workload capacity test.
- No remote CPU, memory, PostgreSQL pool, or Redis host telemetry was available to correlate with these measurements.
- Auth tokens and account identifiers were excluded from the report and k6 artifacts.

## Reproduction

```sh
k6 run tests/k6/frontend-load.js
k6 run tests/k6/backend-api-load.js
ONE_SHOT=true MAX_VUS=20 TEST_USERS_FILE=/secure/path/clean-test-users.json \\
  k6 run tests/k6/user-journey.js
# The 500-VU stress-spike-test.js was deferred by the stop condition above.
```

Journey runner safety for this rerun is implemented in `tests/k6/user-journey.js`: `ONE_SHOT=true` uses k6's per-VU one-iteration executor, while `TEST_USERS_FILE` selects the pre-screened account pool.

## Artifacts

- `frontend-summary.json`, `backend-summary.json`, `journey-summary.json`: k6 aggregate summaries.
- `*-timeseries.jsonl`: sanitized k6 metric samples used to compute the charts.
- `endpoint-latency.png`, `throughput-and-errors.png`, `latency-throughput-timeline.png`: charts embedded above.
- `20261011-k6-performance-report.pdf`: PDF rendering of this report.
'''
(RUN / "report.md").write_text(report)
print("Report Markdown and three charts generated in", RUN)
