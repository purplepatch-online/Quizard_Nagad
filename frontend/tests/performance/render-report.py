#!/usr/bin/env python3
"""Render SVG charts and a measured-results section from k6 JSON output."""
import json
import math
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RESULTS = ROOT / 'docs' / 'performance-results'
DOC = ROOT / 'docs' / 'QUIZ_PERFORMANCE_TEST_PLAN_HONO.md'
RUNS = [
    ('10 VUs, 30 seconds', 'baseline-10vu-timeseries.json'),
    ('25 VUs, 60 seconds', 'step-25vu-timeseries.json'),
]


def load_points(filename):
    endpoints = defaultdict(list)
    timeline = defaultdict(list)
    statuses = Counter()
    all_points = []
    path = RESULTS / filename
    for line in path.open():
        try:
            item = json.loads(line)
        except json.JSONDecodeError:
            continue
        if item.get('type') != 'Point':
            continue
        data = item['data']
        metric = item.get('metric')
        tags = data.get('tags', {})
        timestamp = datetime.fromisoformat(data['time'])
        if metric == 'http_req_duration':
            name = tags.get('name', 'unlabeled')
            value = float(data['value'])
            endpoints[name].append(value)
            statuses[(name, tags.get('status', 'unknown'))] += 1
            all_points.append((timestamp, value))
        elif metric == 'http_reqs':
            timeline[timestamp.replace(microsecond=0).replace(second=(timestamp.second // 10) * 10)].append(float(data['value']))
    return endpoints, statuses, all_points, timeline


def percentile(values, fraction):
    values = sorted(values)
    return values[max(0, min(len(values) - 1, math.ceil(fraction * len(values)) - 1))]


def svg_endpoint_chart(loaded):
    names = sorted({name for endpoints, *_ in loaded for name in endpoints})
    width, left, right, top = 1000, 250, 40, 60
    chart_width = width - left - right
    max_value = max(percentile(e[name], .95) for e, *_ in loaded for name in e)
    max_value = math.ceil(max_value / 500) * 500
    height = top + len(names) * 76 + 45
    chunks = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">',
              '<rect width="100%" height="100%" fill="#fff"/>',
              '<style>text{font:14px sans-serif;fill:#25324a}.title{font-size:19px;font-weight:bold}.small{font-size:12px;fill:#52627a}</style>',
              '<text x="20" y="28" class="title">Endpoint latency by load stage (p95, milliseconds)</text>']
    colors = ['#4f46e5', '#ea580c']
    for tick in range(0, max_value + 1, max(250, math.ceil(max_value / 4 / 250) * 250)):
        x = left + chart_width * tick / max_value
        chunks.append(f'<line x1="{x:.1f}" y1="{top-8}" x2="{x:.1f}" y2="{height-30}" stroke="#e2e8f0"/>')
        chunks.append(f'<text x="{x:.1f}" y="{height-10}" text-anchor="middle" class="small">{tick}</text>')
    for i, name in enumerate(names):
        y = top + i * 76
        chunks.append(f'<text x="{left-12}" y="{y+29}" text-anchor="end">{name}</text>')
        for run_index, (label, _) in enumerate(RUNS):
            values = loaded[run_index][0].get(name, [])
            if not values:
                continue
            avg = sum(values) / len(values)
            p95 = percentile(values, .95)
            bar_y = y + run_index * 25
            bar_w = chart_width * p95 / max_value
            chunks.append(f'<rect x="{left}" y="{bar_y}" width="{bar_w:.1f}" height="17" rx="3" fill="{colors[run_index]}"/>')
            chunks.append(f'<text x="{left+bar_w+6:.1f}" y="{bar_y+13}" class="small">{label}: {p95:.0f} ms (avg {avg:.0f})</text>')
    chunks.append('</svg>')
    (RESULTS / 'endpoint-latency.svg').write_text('\n'.join(chunks))


def svg_timeline(loaded):
    width, height, left, right, top, bottom = 1000, 460, 80, 60, 55, 55
    x0, x1 = left, width - right
    y0, y1 = top, height - bottom
    max_time = max(max((p[1] for p in points), default=0) for _, _, points, _ in loaded)
    max_time = max(500, math.ceil(max_time / 500) * 500)
    allbins = []
    for _, _, points, _ in loaded:
        origin = min(t for t, _ in points)
        bins = defaultdict(list)
        for t, value in points:
            bins[int((t-origin).total_seconds() // 10)].append(value)
        allbins.append((bins, (max(t for t, _ in points)-origin).total_seconds()))
    chunks = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">',
              '<rect width="100%" height="100%" fill="#fff"/>',
              '<style>text{font:13px sans-serif;fill:#25324a}.title{font-size:19px;font-weight:bold}.small{font-size:11px;fill:#52627a}</style>',
              '<text x="20" y="28" class="title">Request latency over time (10-second p95 buckets)</text>']
    for tick in range(0, max_time+1, max(250, math.ceil(max_time/4/250)*250)):
        y = y1 - (y1-y0)*tick/max_time
        chunks.extend([f'<line x1="{x0}" y1="{y:.1f}" x2="{x1}" y2="{y:.1f}" stroke="#e2e8f0"/>',
                       f'<text x="{x0-8}" y="{y+4:.1f}" text-anchor="end" class="small">{tick}</text>'])
    colors = ['#4f46e5','#ea580c']
    for run_index, (label, _) in enumerate(RUNS):
        bins, duration = allbins[run_index]
        maxbin = max(bins) if bins else 1
        points = []
        for index in range(maxbin+1):
            vals = bins.get(index, [])
            if not vals: continue
            x = x0 + (x1-x0) * (index*10) / max(10, duration)
            y = y1 - (y1-y0) * percentile(vals,.95) / max_time
            points.append(f'{x:.1f},{y:.1f}')
        chunks.append(f'<polyline points="{" ".join(points)}" fill="none" stroke="{colors[run_index]}" stroke-width="3"/>')
        chunks.append(f'<line x1="{x1-190+run_index*5}" y1="{top-20}" x2="{x1-165+run_index*5}" y2="{top-20}" stroke="{colors[run_index]}" stroke-width="3"/>')
        chunks.append(f'<text x="{x1-158+run_index*5}" y="{top-16}" class="small">{label}</text>')
    chunks.extend([f'<text x="{(x0+x1)/2}" y="{height-12}" text-anchor="middle" class="small">Elapsed time in each run (seconds)</text>',
                   f'<text x="18" y="{(y0+y1)/2}" transform="rotate(-90 18 {(y0+y1)/2})" text-anchor="middle" class="small">Latency (ms)</text>', '</svg>'])
    (RESULTS / 'latency-over-time.svg').write_text('\n'.join(chunks))


def svg_request_rate(loaded):
    width, height, left, right, top, bottom = 1000, 380, 80, 60, 55, 55
    x0, x1 = left, width - right
    y0, y1 = top, height - bottom
    run_data = []
    max_rate = 0
    for _, _, points, _ in loaded:
        buckets = defaultdict(int)
        if points:
            origin = min(t for t, _ in points)
            duration = (max(t for t, _ in points) - origin).total_seconds()
            for t, value in points:
                bucket = int((t-origin).total_seconds() // 10)
                buckets[bucket] += 1
            rates = [(index * 10, count / 10) for index, count in sorted(buckets.items())]
            max_rate = max(max_rate, *(rate for _, rate in rates))
            run_data.append((duration, rates))
        else:
            run_data.append((0, []))
    max_rate = max(5, math.ceil(max_rate / 5) * 5)
    chunks = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">',
              '<rect width="100%" height="100%" fill="#fff"/>',
              '<style>text{font:13px sans-serif;fill:#25324a}.title{font-size:19px;font-weight:bold}.small{font-size:11px;fill:#52627a}</style>',
              '<text x="20" y="28" class="title">Observed request throughput (10-second buckets)</text>']
    for tick in range(0, max_rate+1, max(5, math.ceil(max_rate/4/5)*5)):
        y = y1 - (y1-y0)*tick/max_rate
        chunks.extend([f'<line x1="{x0}" y1="{y:.1f}" x2="{x1}" y2="{y:.1f}" stroke="#e2e8f0"/>',
                       f'<text x="{x0-8}" y="{y+4:.1f}" text-anchor="end" class="small">{tick}</text>'])
    colors = ['#4f46e5','#ea580c']
    for i, ((label, _), (duration, rates)) in enumerate(zip(RUNS, run_data)):
        points = [f'{x0+(x1-x0)*sec/max(1,duration):.1f},{y1-(y1-y0)*rate/max_rate:.1f}' for sec, rate in rates]
        chunks.append(f'<polyline points="{" ".join(points)}" fill="none" stroke="{colors[i]}" stroke-width="3"/>')
        chunks.append(f'<line x1="{x1-190+i*5}" y1="{top-20}" x2="{x1-165+i*5}" y2="{top-20}" stroke="{colors[i]}" stroke-width="3"/>')
        chunks.append(f'<text x="{x1-158+i*5}" y="{top-16}" class="small">{label}</text>')
    chunks.extend([f'<text x="{(x0+x1)/2}" y="{height-12}" text-anchor="middle" class="small">Elapsed time in each run (seconds)</text>',
                   f'<text x="18" y="{(y0+y1)/2}" transform="rotate(-90 18 {(y0+y1)/2})" text-anchor="middle" class="small">Requests/second</text>', '</svg>'])
    (RESULTS / 'request-rate.svg').write_text('\n'.join(chunks))


def create_report(loaded):
    lines = [
        '\n## Measured run: production read-only baseline and ramp\n',
        '> Run date: 2026-10-11 (Asia/Dhaka). Target: `https://bin.quizard.live` and `https://dotnet.quizard.live`. These runs requested only public pages, health, and read-only leaderboard endpoints. No authenticated quiz submissions were made.\n',
        '\nThe 25 VU stage increased weekly leaderboard p95 latency to roughly 2.7 seconds, so the live ramp was stopped at 25 VUs. This is a low-load diagnostic result, **not** evidence that the site supports the 10,000-user target.\n',
        '\n### Run summary\n',
        '\n| Stage | VUs | Duration | Iterations | Requests | RPS | Non-200 responses |\n|---|---:|---:|---:|---:|---:|---:|\n',
    ]
    for (label, filename), (endpoints, statuses, points, timeline) in zip(RUNS, loaded):
        summary_name = 'baseline-10vu-summary.json' if '10 VUs' in label else 'step-25vu-summary.json'
        summary = json.loads((RESULTS / summary_name).read_text())
        metrics = summary['metrics']
        duration = 30 if '10 VUs' in label else 60
        non200 = sum(value for (name,status), value in statuses.items() if status != '200')
        lines.append(f"| {label} | {10 if duration == 30 else 25} | {duration}s | {metrics.get('iterations',{}).get('count',0)} | {metrics.get('http_reqs',{}).get('count',0)} | {metrics.get('http_reqs',{}).get('rate',0):.1f} | {non200} |\n")
    lines.extend([
        '\n### Per-endpoint latency\n',
        '\nValues are computed from individual k6 `http_req_duration` samples. `p95` uses nearest-rank percentile.\n',
        '\n| Endpoint | 10 VU avg | 10 VU p95 | 25 VU avg | 25 VU p95 |\n|---|---:|---:|---:|---:|\n',
    ])
    all_names = sorted({name for endpoints, *_ in loaded for name in endpoints})
    for name in all_names:
        vals = [loaded[i][0].get(name, []) for i in range(2)]
        cell = []
        for group in vals:
            cell.extend([f'{sum(group)/len(group):.0f} ms' if group else '—', f'{percentile(group,.95):.0f} ms' if group else '—'])
        lines.append(f'| `{name}` | {cell[0]} | {cell[1]} | {cell[2]} | {cell[3]} |\n')
    lines.extend([
        '\n### Charts\n',
        '\n**Endpoint average and p95 latency.** The bar length represents p95; labels include the average.\n',
        '\n![Endpoint latency chart](performance-results/endpoint-latency.svg)\n',
        '\n**Latency over time.** Each point is a 10-second bucket p95 across requests in that interval.\n',
        '\n![Latency over time chart](performance-results/latency-over-time.svg)\n',
        '\n**Request throughput.** The chart shows completed HTTP requests per second in 10-second buckets.\n',
        '\n![Request throughput chart](performance-results/request-rate.svg)\n',
        '\n### Findings and limits\n',
        '\n- All observed requests in these runs returned HTTP 200 and the JSON checks passed.\n',
        '- The weekly leaderboard was the slowest route: p95 increased from about 1.3 seconds at 10 VUs to about 2.7 seconds at 25 VUs. That misses the plan’s initial 1 second leaderboard target and is the first optimization target.\n',
        '- Frontend page requests were faster than leaderboard calls in these runs. Browser rendering, user input responsiveness, and client-side JS execution were not measured by k6 HTTP requests.\n',
        '- The production ramp stopped at 25 VUs after the weekly leaderboard latency crossed 2 seconds. Do not run higher production load until this route and server/database telemetry have been reviewed.\n',
        '- Authenticated quiz flow, simultaneous answer submissions, result persistence, database/Redis saturation, soak, spike, recovery, and 10,000 VUs remain unmeasured. The included write-enabled quiz script requires dedicated staging users and refuses the known production Quizard domains.\n',
        '- k6 summary threshold status is inconsistent with the individual samples in the 25 VU export. The exit status was 99 and endpoint samples show p95 above 2 seconds; this report uses raw k6 time-series samples for the chart and endpoint calculations.\n',
        '\n### Raw artifacts\n',
        '\n- [10 VU k6 summary](performance-results/baseline-10vu-summary.json)\n',
        '- [25 VU k6 summary](performance-results/step-25vu-summary.json)\n',
        '- [10 VU time-series samples](performance-results/baseline-10vu-timeseries.json)\n',
        '- [25 VU time-series samples](performance-results/step-25vu-timeseries.json)\n',
        '\n',
    ])
    text = DOC.read_text()
    marker = '\n## Measured run: production read-only baseline and ramp\n'
    if marker in text:
        text = text[:text.index(marker)]
    DOC.write_text(text.rstrip() + '\n' + ''.join(lines))


if __name__ == '__main__':
    loaded = [load_points(filename) for _, filename in RUNS]
    svg_endpoint_chart(loaded)
    svg_timeline(loaded)
    svg_request_rate(loaded)
    create_report(loaded)
