import http from 'k6/http';
import { check, sleep, fail } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const api = (__ENV.QUIZ_API_URL || 'https://dotnet.quizard.live').replace(/\/$/, '');
const users = __ENV.QUIZ_TEST_USERS_FILE ? JSON.parse(open(__ENV.QUIZ_TEST_USERS_FILE)) : [];
const vus = Number(__ENV.VUS || users.length);
const eventId = Number(__ENV.EVENT_ID || 0);
const portalId = Number(__ENV.PORTAL_ID || 15);
const allocatedTime = Number(__ENV.ALLOCATED_TIME || 180);
const questionCount = Number(__ENV.QUESTION_COUNT || 0);
const completed = new Rate('quiz_flow_completed');
const stepDuration = new Trend('quiz_step_duration', true);

if (!__ENV.ALLOW_TEST_WRITES || __ENV.ALLOW_TEST_WRITES !== 'true') {
  throw new Error('Set ALLOW_TEST_WRITES=true only for an isolated test environment. This scenario persists quiz records and awards.');
}
const apiHost = api.replace(/^https?:\/\//, '').split('/')[0].split(':')[0].toLowerCase();
if (/(^|\.)quizard\.live$/.test(apiHost)) {
  throw new Error('Refusing to submit quiz records to the production domains.');
}
if (users.length < vus) throw new Error(`Provide at least ${vus} dedicated test users in QUIZ_TEST_USERS_FILE.`);
if (users.some((user) => !user?.token || !user?.eventId || !user?.roundNumber)) {
  throw new Error('Every test user entry must include token, eventId, and roundNumber.');
}

export const options = {
  scenarios: {
    quiz_flow: { executor: 'per-vu-iterations', vus, iterations: 1, maxDuration: '30m' },
  },
  thresholds: {
    quiz_flow_completed: ['rate>0.99'],
    quiz_step_duration: ['p(95)<2000'],
  },
};

function request(method, path, token, body, name) {
  const response = method === 'GET'
    ? http.get(`${api}${path}`, { headers: { Authorization: `Token ${token}` }, tags: { name } })
    : http.post(`${api}${path}`, JSON.stringify(body), {
      headers: { Authorization: `Token ${token}`, 'Content-Type': 'application/json' }, tags: { name },
    });
  stepDuration.add(response.timings.duration, { name });
  check(response, { [`${name} succeeds`]: (r) => r.status >= 200 && r.status < 300 });
  return response;
}

export default function () {
  const user = users[__VU - 1];
  if (!user?.token || !user?.eventId || !user?.roundNumber) {
    fail(`Missing test user/token, eventId, or clean roundNumber for VU ${__VU}.`);
  }
  if (eventId && Number(user.eventId) !== eventId) fail('Every test user must use the configured EVENT_ID.');
  const currentEvent = Number(user.eventId);
  const round = Number(user.roundNumber);
  const token = user.token;
  const count = Number(user.questionCount || questionCount);
  const timeLimit = Number(user.allocatedTime || allocatedTime);

  const questionsResponse = request('GET', `/api/questions?rules=${currentEvent}&portal=${portalId}`, token, null, 'questions');
  if (questionsResponse.status !== 200) { completed.add(false); return; }
  const questions = JSON.parse(questionsResponse.body);
  if (!Array.isArray(questions) || questions.length === 0) { completed.add(false); return; }
  const expectedCount = count || questions.length;

  const start = request('POST', '/api/participant/quiz_session_start', token, {
    eventId: currentEvent, roundNumber: round, allocatedTime: timeLimit, questionCount: expectedCount,
  }, 'session_start');
  if (start.status !== 200 || JSON.parse(start.body).success !== true) { completed.add(false); return; }

  request('POST', '/api/participant/quizplay_record', token, {
    event: currentEvent, portal: portalId, round_number: round,
    question_count: expectedCount, right_count: 0, time_taken: 0,
  }, 'play_record');

  for (const [index, question] of questions.entries()) {
    const click = request('POST', '/api/participant/quizplay_click', token, {
      eventId: currentEvent, roundNumber: round, questionId: Number(question.id),
      selectedOption: 'Option1', clientElapsedSeconds: index + 1,
    }, 'answer_click');
    if (click.status < 200 || click.status >= 300) { completed.add(false); return; }
    sleep(0.25); // Stay below the default 5 clicks/second/user limit.
  }

  const submit = request('POST', '/api/participant/quizplay_result_submit', token, {
    event: currentEvent, portal: portalId, round_number: round,
    question_count: expectedCount, right_count: 0,
    time_taken: Math.min(timeLimit, Math.max(1, questions.length)),
  }, 'result_submit');
  const resultOk = submit.status === 200 && JSON.parse(submit.body).status === true;
  completed.add(resultOk);
  check(submit, { 'quiz result persisted as valid': () => resultOk });
}

export function handleSummary(data) {
  return { 'docs/performance-results/quiz-flow-summary.json': JSON.stringify(data, null, 2) };
}
