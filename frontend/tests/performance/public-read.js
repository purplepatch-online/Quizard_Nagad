import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';

const api = (__ENV.QUIZ_API_URL || 'https://dotnet.quizard.live').replace(/\/$/, '');
const site = (__ENV.QUIZ_SITE_URL || 'https://bin.quizard.live').replace(/\/$/, '');
const vus = Number(__ENV.VUS || 10);
const duration = __ENV.DURATION || '30s';

const frontendDuration = new Trend('frontend_duration', true);
const apiDuration = new Trend('api_duration', true);
const requests = new Counter('scenario_requests');

export const options = {
  scenarios: {
    public_read: { executor: 'constant-vus', vus, duration },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
    http_req_duration: ['p(95)<2000'],
  },
};

function get(url, name, trend) {
  const response = http.get(url, { tags: { name } });
  requests.add(1, { name });
  trend.add(response.timings.duration, { name });
  const ok = check(response, {
    [`${name} returns HTTP 200`]: (r) => r.status === 200,
    [`${name} responds with a body`]: (r) => r.body && r.body.length > 0,
  });
  return response;
}

export default function () {
  get(`${site}/`, 'frontend_home', frontendDuration);
  get(`${site}/terms`, 'frontend_terms', frontendDuration);
  get(`${api}/`, 'hono_health', apiDuration);

  const daily = get(`${api}/api/leaderboard?portal=15&event_id=75&limit=10`, 'leaderboard_daily', apiDuration);
  check(daily, { 'daily leaderboard returns JSON': (r) => {
    try { JSON.parse(r.body); return true; } catch { return false; }
  } });

  const weekly = get(`${api}/api/money/getWeeklyLeaderboardData?portal=15&event_id=149&limit=100`, 'leaderboard_weekly', apiDuration);
  check(weekly, { 'weekly leaderboard returns JSON': (r) => {
    try { JSON.parse(r.body); return true; } catch { return false; }
  } });

  sleep(1);
}

export function handleSummary(data) {
  return {
    'docs/performance-results/public-read-summary.json': JSON.stringify(data, null, 2),
  };
}
