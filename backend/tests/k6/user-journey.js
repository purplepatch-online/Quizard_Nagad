import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';
import { SharedArray } from 'k6/data';

// Load real authenticated subscriber tokens
const tokens = new SharedArray('active_subscribers', function () {
  return JSON.parse(open(__ENV.TEST_USERS_FILE || './test-tokens.json'));
});

// Custom Metrics
export const journeyErrorRate = new Rate('journey_errors');
export const sessionStartDuration = new Trend('journey_session_start_duration');
export const optionClickDuration = new Trend('journey_option_click_duration');
export const submitResultDuration = new Trend('journey_submit_result_duration');
export const fullJourneyDuration = new Trend('journey_full_completion_duration');
export const completedQuizzes = new Counter('journey_completed_quizzes');

const BACKEND_URL = __ENV.API_URL || 'https://dotnet.quizard.live';
const FRONTEND_URL = __ENV.FRONTEND_URL || 'https://bin.quizard.live';
const MAX_VUS = Math.max(1, Number(__ENV.MAX_VUS || 100));
const journeyThresholds = {
  'http_req_duration': ['p(95)<1500', 'p(99)<3000'],
  'journey_errors': ['rate<0.05'],
  'journey_option_click_duration': ['p(95)<300'],
};

const stagedOptions = {
  stages: [
    { duration: '15s', target: Math.min(20, MAX_VUS) },
    { duration: '30s', target: Math.min(50, MAX_VUS) },
    { duration: '30s', target: MAX_VUS },
    { duration: '15s', target: 0 },   // Cool-down
  ],
  thresholds: journeyThresholds,
  userAgent: 'k6-quizard-journey-tester/1.0',
};

const oneShotOptions = {
  scenarios: {
    one_journey_per_account: {
      executor: 'per-vu-iterations',
      vus: MAX_VUS,
      iterations: 1,
      maxDuration: '3m',
    },
  },
  thresholds: journeyThresholds,
  userAgent: 'k6-quizard-journey-tester/1.0',
};

export const options = __ENV.ONE_SHOT === 'true' ? oneShotOptions : stagedOptions;

export default function () {
  const journeyStartTime = Date.now();
  // Distribute tokens among VUs
  const user = tokens[(__VU - 1) % tokens.length];
  const authHeaders = {
    'Authorization': `Token ${user.token}`,
    'Accept': 'application/json',
    'Content-Type': 'application/json',
  };
  const roundNumber = (__ITER % 2) + 1;
  const eventId = 166; // Active tournament event

  // STEP 1: Landing Page & Campaign Resolution
  group('1. Campaign Landing & Discovery', function () {
    const pageRes = http.get(`${FRONTEND_URL}/campaign3?qcid=289`, {
      headers: { 'Accept': 'text/html' },
    });
    check(pageRes, {
      'frontend landing loaded': (r) => r.status === 200,
    });

    const resolveRes = http.get(`${BACKEND_URL}/api/campaigns/resolve?path=campaign3&qcid=289`, {
      headers: { 'Accept': 'application/json' },
    });
    check(resolveRes, {
      'campaign resolved': (r) => r.status === 200,
    });
  });
  sleep(Math.random() * 0.5 + 0.2);

  // STEP 2: Authenticated Profile & Rules Inspection
  group('2. Profile & Event Catalog', function () {
    const profileRes = http.get(`${BACKEND_URL}/api/participantProfile`, {
      headers: authHeaders,
    });
    const profileOk = check(profileRes, {
      'profile loaded': (r) => r.status === 200,
    });
    journeyErrorRate.add(!profileOk);

    const rulesRes = http.get(`${BACKEND_URL}/api/rules`, {
      headers: authHeaders,
    });
    check(rulesRes, {
      'rules loaded': (r) => r.status === 200,
    });
  });
  sleep(Math.random() * 0.5 + 0.2);

  // STEP 3: Question Fetching
  let questions = [];
  group('3. Question Loading', function () {
    const qRes = http.get(`${BACKEND_URL}/api/questions?rules=${eventId}&trial=true`, {
      headers: authHeaders,
    });
    const qOk = check(qRes, {
      'questions retrieved': (r) => r.status === 200,
    });
    journeyErrorRate.add(!qOk);

    try {
      questions = JSON.parse(qRes.body);
    } catch {
      questions = [];
    }
  });

  if (!questions || !Array.isArray(questions) || questions.length === 0) {
    journeyErrorRate.add(1);
    return;
  }
  sleep(Math.random() * 0.5 + 0.2);

  // STEP 4: Start Redis Quiz Session
  let sessionStarted = false;
  group('4. Quiz Session Start (Redis)', function () {
    const startPayload = JSON.stringify({
      eventId: eventId,
      roundNumber: roundNumber,
      allocatedTime: 180,
      questionCount: Math.min(questions.length, 5),
    });
    const startRes = http.post(`${BACKEND_URL}/api/participant/quiz_session_start`, startPayload, {
      headers: authHeaders,
    });
    sessionStartDuration.add(startRes.timings.duration);

    sessionStarted = check(startRes, {
      'session started': (r) => r.status === 200 && r.json('success') === true,
    });
    journeyErrorRate.add(!sessionStarted);
  });

  if (!sessionStarted) {
    return;
  }

  // STEP 5: Interactive Quiz Clicks (Simulate answering questions)
  const questionsToAnswer = questions.slice(0, 3); // Answer 3 questions
  let correctCount = 0;
  let elapsedSeconds = 1;

  group('5. Option Clicks (Real-time Redis Scoring)', function () {
    for (let i = 0; i < questionsToAnswer.length; i++) {
      const q = questionsToAnswer[i];
      // Simulate think time between 500ms and 1200ms
      sleep(Math.random() * 0.7 + 0.5);
      elapsedSeconds += Math.floor(Math.random() * 2 + 1);

      // Pick option (alternate correct and arbitrary)
      const selectedOption = i % 2 === 0 ? (q.answer || 'option1') : 'option2';
      const clickPayload = JSON.stringify({
        eventId: eventId,
        roundNumber: roundNumber,
        questionId: Number(q.id),
        selectedOption: selectedOption,
        clientElapsedSeconds: elapsedSeconds,
      });

      const clickRes = http.post(`${BACKEND_URL}/api/participant/quizplay_click`, clickPayload, {
        headers: authHeaders,
      });
      optionClickDuration.add(clickRes.timings.duration);

      const clickOk = check(clickRes, {
        'click recorded': (r) => r.status === 200 && r.json('success') === true,
      });
      journeyErrorRate.add(!clickOk);

      if (clickRes.status === 200) {
        try {
          if (clickRes.json('isCorrect') === true) correctCount++;
        } catch {}
      }
    }
  });

  // STEP 6: Quiz Session State Check
  group('6. Session State Verification', function () {
    const stateRes = http.get(`${BACKEND_URL}/api/participant/quiz_session_state?eventId=${eventId}&roundNumber=${roundNumber}`, {
      headers: authHeaders,
    });
    check(stateRes, {
      'state active': (r) => r.status === 200 && r.json('status') === 'ACTIVE',
    });
  });

  // STEP 7: Submit Quiz Result (PostgreSQL Finalization + XP Ledger)
  group('7. Result Submission & XP Finalization', function () {
    const submitPayload = JSON.stringify({
      event: eventId,
      round_number: roundNumber,
      portal: 15,
      right_count: correctCount,
      time_taken: elapsedSeconds,
      question_count: questionsToAnswer.length,
    });

    const submitRes = http.post(`${BACKEND_URL}/api/participant/quizplay_result_submit`, submitPayload, {
      headers: authHeaders,
    });
    submitResultDuration.add(submitRes.timings.duration);

    const submitOk = check(submitRes, {
      'result finalized or limit recognized': (r) => (r.status === 200 && r.json('status') === true) || (r.status === 400 && r.body && r.body.includes('Extra round')),
    });
    journeyErrorRate.add(!submitOk);
    if (submitOk) {
      completedQuizzes.add(1);
    }
  });

  // STEP 8: Post-quiz Profile Summary & Leaderboard
  group('8. Summary & Leaderboard Check', function () {
    const summaryRes = http.get(`${BACKEND_URL}/api/profileSummeryOneApi`, {
      headers: authHeaders,
    });
    check(summaryRes, {
      'summary loaded': (r) => r.status === 200,
    });

    const leadRes = http.get(`${BACKEND_URL}/api/leaderboard?event_id=${eventId}&limit=10`, {
      headers: authHeaders,
    });
    check(leadRes, {
      'leaderboard loaded': (r) => r.status === 200,
    });
  });

  fullJourneyDuration.add(Date.now() - journeyStartTime);
  sleep(Math.random() * 1.5 + 0.5);
}
