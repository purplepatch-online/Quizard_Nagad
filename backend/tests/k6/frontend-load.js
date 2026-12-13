import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Rate, Trend } from 'k6/metrics';

// Custom metrics for Next.js Frontend observability
export const errorRate = new Rate('frontend_errors');
export const homeDuration = new Trend('page_home_duration');
export const campaignDuration = new Trend('page_campaign_duration');
export const storyDuration = new Trend('page_story_duration');
export const sitemapDuration = new Trend('page_sitemap_duration');

const BASE_URL = __ENV.FRONTEND_URL || 'https://bin.quizard.live';

export const options = {
  stages: [
    { duration: '10s', target: 20 },  // Warm-up ramp
    { duration: '20s', target: 50 },  // Sustained load
    { duration: '15s', target: 100 }, // Peak load
    { duration: '15s', target: 100 }, // Sustained peak
    { duration: '10s', target: 0 },   // Cool-down
  ],
  thresholds: {
    'http_req_duration': ['p(95)<1500', 'p(99)<3000'], // 95% of requests under 1.5s
    'frontend_errors': ['rate<0.02'],                  // Error rate < 2%
    'http_req_failed': ['rate<0.02'],                  // Failed requests < 2%
  },
  userAgent: 'k6-load-testing-quizard/1.0',
};

const HEADERS = {
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9,bn-BD;q=0.8',
};

export default function () {
  // 1. Home Page Feed
  group('Home Page', function () {
    const res = http.get(`${BASE_URL}/`, { headers: HEADERS });
    const success = check(res, {
      'home status is 200': (r) => r.status === 200,
      'home body has HTML': (r) => r.body && r.body.length > 500,
    });
    errorRate.add(!success);
    homeDuration.add(res.timings.duration);
  });
  sleep(Math.random() * 0.8 + 0.2);

  // 2. Campaign Landing Page (QCID 289)
  group('Campaign 289 Landing', function () {
    const res = http.get(`${BASE_URL}/campaign3?qcid=289`, { headers: HEADERS });
    const success = check(res, {
      'campaign3 status is 200': (r) => r.status === 200,
      'campaign3 body has content': (r) => r.body && r.body.includes('খেলুন'),
    });
    errorRate.add(!success);
    campaignDuration.add(res.timings.duration);
  });
  sleep(Math.random() * 0.8 + 0.2);

  // 3. Canonical Campaign Landing (campaign-282)
  group('Canonical Campaign 282', function () {
    const res = http.get(`${BASE_URL}/campaign/campaign-282?qcid=282`, { headers: HEADERS });
    const success = check(res, {
      'canonical campaign status is 200': (r) => r.status === 200,
      'canonical campaign has content': (r) => r.body && r.body.length > 500,
    });
    errorRate.add(!success);
    campaignDuration.add(res.timings.duration);
  });
  sleep(Math.random() * 0.8 + 0.2);

  // 4. Story Detail Page with Interactive Quizzes
  group('Story Detail Page', function () {
    const res = http.get(`${BASE_URL}/content/016-cyrus-the-great-persian-rule-jewish-return`, { headers: HEADERS });
    const success = check(res, {
      'story status is 200': (r) => r.status === 200,
      'story body contains quiz or text': (r) => r.body && (r.body.includes('কুইজ') || r.body.includes('পারস্য')),
    });
    errorRate.add(!success);
    storyDuration.add(res.timings.duration);
  });
  sleep(Math.random() * 0.8 + 0.2);

  // 5. XML Sitemap
  group('XML Sitemap Discovery', function () {
    const res = http.get(`${BASE_URL}/sitemap.xml`, { headers: { 'Accept': 'application/xml,text/xml' } });
    const success = check(res, {
      'sitemap status is 200': (r) => r.status === 200,
      'sitemap contains urlset': (r) => r.body && r.body.includes('<urlset'),
    });
    errorRate.add(!success);
    sitemapDuration.add(res.timings.duration);
  });
  sleep(Math.random() * 1.0 + 0.5);
}
