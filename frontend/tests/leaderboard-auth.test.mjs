import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

async function loadService(file, mocks) {
  const context = vm.createContext({ console, AbortController });
  const module = new vm.SourceTextModule(await readFile(new URL(file, import.meta.url), 'utf8'), { context });
  await module.link((specifier) => {
    const values = mocks[specifier];
    if (!values) throw new Error('Missing mock: ' + specifier);
    return new vm.SyntheticModule(Object.keys(values), function () {
      for (const [key, value] of Object.entries(values)) this.setExport(key, value);
    }, { context });
  });
  await module.evaluate();
  return module.namespace;
}

test('rating services skip anonymous requests and preserve authenticated headers and cancellation', async () => {
  const calls = [];
  const client = {
    get: async (...args) => {
      calls.push(args);
      if (args[1]?.signal?.aborted) {
        const err = new Error('canceled');
        err.name = 'CanceledError';
        err.code = 'ERR_CANCELED';
        throw err;
      }
      return { data: { currentRating: 12 } };
    },
    isCancel: (err) => err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError',
  };
  const service = await loadService('../src/services/fetchRatingHistory.js', {
    '@/lib/clientFetch': { default: client },
    '../context/DataContext.js': { baseUrl: 'https://example.test' },
    '../config/quizConfig': { PORTAL_ID: { DEFAULT: 15 } },
  });
  assert.equal(await service.fetchEventRatingHistory(null, 34), null);
  assert.equal(await service.fetchYearlyRatingHistory('', 34), null);
  const empty = await service.fetchAllEventRatings(null, [{ id: 'daily', eventId: 34 }]);
  assert.equal(Object.keys(empty.ratings).length, 0);
  assert.equal(calls.length, 0);
  const controller = new AbortController();
  await service.fetchEventRatingHistory('valid', 34, 15, 2026, 0, controller.signal);
  assert.match(calls[0][0], /month=1$/);
  assert.equal(calls[0][1].headers.Authorization, 'Token valid');
  assert.equal(calls[0][1].signal, controller.signal);
  controller.abort();
  const canceled = await service.fetchAllEventRatings('valid', [{ id: 'daily', eventId: 34 }], 15, 2026, null, controller.signal);
  assert.equal(canceled.maxCurrentRating, 0);
  assert.equal(Object.keys(canceled.ratings).length, 0);
});

test('anonymous leaderboard uses public endpoint; expired tokens fall back; cancellation does not retry', async () => {
  const calls = [];
  let failure;
  const axios = {
    get: async (url) => {
      calls.push(url);
      if (url.includes('participantLeaderboard') && failure) throw failure;
      return { data: [{ score: 10 }] };
    },
    isCancel: err => err.code === 'ERR_CANCELED',
  };
  const service = await loadService('../src/services/fetchLeaderboardByLeaderboarName.js', {
    axios: { default: axios },
    '../context/DataContext.js': { baseUrl: 'https://example.test', portal: 15 },
    '../assets/constant': { EVENT_ID: { DAILY_EVENT: 34 } },
    './transformDataFormat': Object.fromEntries(['transformQuizardWinnerLeaderboardDataArray', 'transformTournamentTopDataArray', 'transformWeeklyLeaderboardDataArray', 'transformWinnerlistDataArray'].map(key => [key, () => []])),
  });
  assert.equal((await service.fetchCombinedLeaderboard('leaderboard_daily', null)).current_user, null);
  assert.equal(calls.length, 1);
  assert.match(calls[0], /\/api\/leaderboard\?/);
  failure = { response: { status: 401 } };
  await service.fetchCombinedLeaderboard('leaderboard_daily', 'expired');
  assert.equal(calls.length, 3);
  failure = { code: 'ERR_CANCELED' };
  await assert.rejects(service.fetchCombinedLeaderboard('leaderboard_daily', 'valid'), err => err === failure);
  assert.equal(calls.length, 4);
});
