import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Rate, Trend } from 'k6/metrics';

export const errorRate = new Rate('api_errors');
export const dbPingTrend = new Trend('api_db_ping_duration');
export const rulesTrend = new Trend('api_rules_duration');
export const contentFeedTrend = new Trend('api_content_feed_duration');
export const storyDetailTrend = new Trend('api_story_detail_duration');
export const campaignResolveTrend = new Trend('api_campaign_resolve_duration');
export const leaderboardTrend = new Trend('api_leaderboard_duration');

const BASE_URL = __ENV.API_URL || 'https://dotnet.quizard.live';

export const options = {
  stages: [
    { duration: '10s', target: 50 },   // Warm-up ramp
    { duration: '20s', target: 150 },  // Sustained concurrency
    { duration: '15s', target: 300 },  // High concurrency peak
    { duration: '15s', target: 300 },  // Sustained peak
    { duration: '10s', target: 0 },    // Cool-down
  ],
  thresholds: {
    'http_req_duration': ['p(95)<1000', 'p(99)<2000'], // 95% of API requests < 1s
    'api_errors': ['rate<0.01'],                      // Error rate < 1%
    'http_req_failed': ['rate<0.01'],                 // Failed HTTP requests < 1%
  },
  userAgent: 'k6-hono-api-tester/1.0',
};

const JSON_HEADERS = {
  'Accept': 'application/json',
  'Content-Type': 'application/json',
};

export default function () {
  // 1. Health & Database connection pool check
  group('Health & DB Ping', function () {
    const res = http.get(`${BASE_URL}/health/db`, { headers: JSON_HEADERS });
    const success = check(res, {
      'db ping status is 200': (r) => r.status === 200,
      'db ping returns ok': (r) => {
        try { return JSON.parse(r.body).ok === true; } catch { return false; }
      },
    });
    errorRate.add(!success);
    dbPingTrend.add(res.timings.duration);
  });
  sleep(Math.random() * 0.3 + 0.1);

  // 2. Tournament & Rules Catalog (High-frequency read)
  group('Rules Catalog', function () {
    const res = http.get(`${BASE_URL}/api/rules`, { headers: JSON_HEADERS });
    const success = check(res, {
      'rules status is 200': (r) => r.status === 200,
      'rules returns array': (r) => {
        try { return Array.isArray(JSON.parse(r.body)) && JSON.parse(r.body).length > 0; } catch { return false; }
      },
    });
    errorRate.add(!success);
    rulesTrend.add(res.timings.duration);
  });
  sleep(Math.random() * 0.3 + 0.1);

  // 3. Content Story Feed Pagination
  group('Content Feed', function () {
    const res = http.get(`${BASE_URL}/api/v1/content?limit=10`, { headers: JSON_HEADERS });
    const success = check(res, {
      'content feed status is 200': (r) => r.status === 200,
      'content feed has items': (r) => {
        try { return Array.isArray(JSON.parse(r.body).items); } catch { return false; }
      },
    });
    errorRate.add(!success);
    contentFeedTrend.add(res.timings.duration);
  });
  sleep(Math.random() * 0.3 + 0.1);

  // 4. Single Story with Interactive Quizzes
  group('Story Detail with Quizzes', function () {
    const res = http.get(`${BASE_URL}/api/v1/content/016-cyrus-the-great-persian-rule-jewish-return`, { headers: JSON_HEADERS });
    const success = check(res, {
      'story detail status is 200': (r) => r.status === 200,
      'story detail has title': (r) => {
        try { return Boolean(JSON.parse(r.body).title); } catch { return false; }
      },
    });
    errorRate.add(!success);
    storyDetailTrend.add(res.timings.duration);
  });
  sleep(Math.random() * 0.3 + 0.1);

  // 5. Campaign Landing Resolution (Legacy + QCID)
  group('Campaign Resolver (QCID 289)', function () {
    const res = http.get(`${BASE_URL}/api/campaigns/resolve?path=campaign3&qcid=289`, { headers: JSON_HEADERS });
    const success = check(res, {
      'campaign resolve status is 200': (r) => r.status === 200,
      'campaign resolve has id': (r) => {
        try { return JSON.parse(r.body).id === 289; } catch { return false; }
      },
    });
    errorRate.add(!success);
    campaignResolveTrend.add(res.timings.duration);
  });
  sleep(Math.random() * 0.3 + 0.1);

  // 6. Canonical Campaign Resolution (Slug + QCID)
  group('Canonical Campaign Resolver (QCID 282)', function () {
    const res = http.get(`${BASE_URL}/api/campaigns/resolve?path=campaign-282&qcid=282&canonical=true`, { headers: JSON_HEADERS });
    const success = check(res, {
      'canonical resolve status is 200': (r) => r.status === 200,
      'canonical resolve has id': (r) => {
        try { return JSON.parse(r.body).id === 282; } catch { return false; }
      },
    });
    errorRate.add(!success);
    campaignResolveTrend.add(res.timings.duration);
  });
  sleep(Math.random() * 0.3 + 0.1);

  // 7. Tournament Leaderboard
  group('Leaderboard Query', function () {
    const res = http.get(`${BASE_URL}/api/leaderboard?event_id=166&limit=20`, { headers: JSON_HEADERS });
    const success = check(res, {
      'leaderboard status is 200': (r) => r.status === 200,
    });
    errorRate.add(!success);
    leaderboardTrend.add(res.timings.duration);
  });
  sleep(Math.random() * 0.5 + 0.2);
}
