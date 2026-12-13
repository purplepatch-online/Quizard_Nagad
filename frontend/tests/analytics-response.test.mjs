import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readAnalyticsResponse } from '../src/lib/analyticsResponse.js'

test('analytics preserves JSON reports and backend validation messages', async () => {
  assert.deepEqual(await readAnalyticsResponse(Response.json({ metrics: [] })), { metrics: [] })
  assert.deepEqual(await readAnalyticsResponse(Response.json({ error: 'Choose valid dates.' }, { status: 400 })), { error: 'Choose valid dates.' })
})
test('HTML gateway errors produce a useful timeout message', async () => {
  const result = await readAnalyticsResponse(new Response('<html>Gateway Timeout</html>', { status: 504 }))
  assert.match(result.error, /shorter date range/)
  assert.doesNotMatch(result.error, /Unexpected token|<html>/)
})
test('malformed successful responses and other HTML errors are handled', async () => {
  assert.match((await readAnalyticsResponse(new Response('<html>Bad Gateway</html>', { status: 502 }))).error, /HTTP 502/)
  assert.match((await readAnalyticsResponse(new Response('<html>login</html>'))).error, /invalid response/)
})
