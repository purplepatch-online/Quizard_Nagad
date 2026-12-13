import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';

const api = (__ENV.QUIZ_API_URL || 'https://dotnet.quizard.live').replace(/\/$/, '');
const tokenPath = __ENV.TEST_TOKEN_FILE;
if (!tokenPath) throw new Error('Set TEST_TOKEN_FILE to a protected file containing the test auth token');

const token = open(tokenPath).trim();
if (!token) throw new Error('TEST_TOKEN_FILE is empty');

const vus = Number(__ENV.VUS || 10000);
const iterations = Number(__ENV.ITERATIONS || 1);
const responses = new Counter('authenticated_me_responses');

export const options = {
  scenarios: {
    whitelist_auth_burst: {
      executor: 'per-vu-iterations',
      vus,
      iterations,
      maxDuration: __ENV.MAX_DURATION || '5m',
      gracefulStop: '30s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
};

export default function () {
  const response = http.get(`${api}/api/me`, {
    headers: { Authorization: `Token ${token}` },
    tags: { name: 'authenticated_me' },
    timeout: '60s',
  });
  responses.add(1);
  check(response, {
    'authenticated profile responds 200': (r) => r.status === 200,
    'response contains an authenticated user': (r) => {
      try { return Boolean(JSON.parse(r.body)?.user); } catch { return false; }
    },
  });
}

export function handleSummary(data) {
  return {
    'docs/performance-results/whitelist-10k-summary.json': JSON.stringify(data, null, 2),
  };
}
