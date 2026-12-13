import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';
import { SharedArray } from 'k6/data';

const tokens = new SharedArray('active_subscribers', function () {
  return JSON.parse(open('./test-tokens.json'));
});

// Custom Stress Metrics
export const spikeErrors = new Rate('spike_errors');
export const honoDuration = new Trend('spike_hono_api_duration');
export const nextjsDuration = new Trend('spike_nextjs_duration');
export const dbContentionTrend = new Trend('spike_db_ping_duration');
export const successfulRequests = new Counter('spike_successful_requests');

const BACKEND_URL = __ENV.API_URL || 'https://dotnet.quizard.live';
const FRONTEND_URL = __ENV.FRONTEND_URL || 'https://bin.quizard.live';

export const options = {
  stages: [
    { duration: '10s', target: 50 },   // Warm-up ramp: 50 VUs
    { duration: '15s', target: 250 },  // Steep spike: 250 VUs
    { duration: '20s', target: 500 },  // Peak stress: 500 VUs
    { duration: '15s', target: 150 },  // Step-down recovery: 150 VUs
    { duration: '10s', target: 0 },    // Cool-down
  ],
  thresholds: {
    'http_req_duration': ['p(95)<2500', 'p(99)<5000'], // Under 500 VU stress, 95% under 2.5s
    'spike_errors': ['rate<0.05'],                     // Under 5% errors acceptable during extreme spike
    'http_req_failed': ['rate<0.05'],
  },
  userAgent: 'k6-quizard-spike-stress-tester/1.0',
};

const JSON_HEADERS = {
  'Accept': 'application/json',
  'Content-Type': 'application/json',
};

export default function () {
  const vuId = __VU;
  const user = tokens[(vuId - 1) % tokens.length];
  const authHeaders = {
    'Authorization': `Token ${user.token}`,
    'Accept': 'application/json',
    'Content-Type': 'application/json',
  };

  // 1. Next.js SSR / Static Campaign Page (Mixed weight: 30%)
  const dice = Math.random();
  if (dice < 0.3) {
    const nextRes = http.get(`${FRONTEND_URL}/campaign3?qcid=289`, {
      headers: { 'Accept': 'text/html' },
    });
    nextjsDuration.add(nextRes.timings.duration);
    const ok = check(nextRes, {
      'Next.js 200 OK': (r) => r.status === 200,
    });
    spikeErrors.add(!ok);
    if (ok) successfulRequests.add(1);
  } else if (dice < 0.6) {
    // 2. High-Frequency Hono Read (Campaign Resolve & Rules: 30%)
    const resolveRes = http.get(`${BACKEND_URL}/api/campaigns/resolve?path=campaign3&qcid=289`, {
      headers: JSON_HEADERS,
    });
    honoDuration.add(resolveRes.timings.duration);
    const ok = check(resolveRes, {
      'Hono resolve 200 OK': (r) => r.status === 200,
    });
    spikeErrors.add(!ok);
    if (ok) successfulRequests.add(1);

    const rulesRes = http.get(`${BACKEND_URL}/api/rules`, {
      headers: JSON_HEADERS,
    });
    honoDuration.add(rulesRes.timings.duration);
    check(rulesRes, {
      'Hono rules 200 OK': (r) => r.status === 200,
    });
  } else if (dice < 0.85) {
    // 3. Authenticated DB read (Profile & Summary: 25%)
    const profRes = http.get(`${BACKEND_URL}/api/participantProfile`, {
      headers: authHeaders,
    });
    honoDuration.add(profRes.timings.duration);
    const ok = check(profRes, {
      'Hono auth profile 200 OK': (r) => r.status === 200,
    });
    spikeErrors.add(!ok);
    if (ok) successfulRequests.add(1);

    const summaryRes = http.get(`${BACKEND_URL}/api/profileSummeryOneApi`, {
      headers: authHeaders,
    });
    honoDuration.add(summaryRes.timings.duration);
    check(summaryRes, {
      'Hono summary 200 OK': (r) => r.status === 200,
    });
  } else {
    // 4. DB Pool Stress & Content/Leaderboard (15%)
    const dbRes = http.get(`${BACKEND_URL}/health/db`, {
      headers: JSON_HEADERS,
    });
    dbContentionTrend.add(dbRes.timings.duration);
    const ok = check(dbRes, {
      'DB health pool OK': (r) => r.status === 200 && r.json('ok') === true,
    });
    spikeErrors.add(!ok);
    if (ok) successfulRequests.add(1);

    const leadRes = http.get(`${BACKEND_URL}/api/leaderboard?event_id=166&limit=10`, {
      headers: JSON_HEADERS,
    });
    honoDuration.add(leadRes.timings.duration);
    check(leadRes, {
      'Leaderboard 200 OK': (r) => r.status === 200,
    });
  }

  // Realistic user pacing between 100ms and 400ms under load
  sleep(Math.random() * 0.3 + 0.1);
}
