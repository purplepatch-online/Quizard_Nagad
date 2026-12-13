import { expect, test } from 'bun:test'
import { createStarcomRoute } from '../src/routes/starcomRoute'

test('attribution route requires authentication and uses the authenticated internal user', async () => {
  let called = false
  const anonymous = createStarcomRoute(async () => null, async () => { called = true; return null })
  expect((await anonymous.request('/starcom/attribution/', { method: 'POST' })).status).toBe(401)
  expect(called).toBe(false)
  const route = createStarcomRoute(async () => ({ id: 3 }) as any, async (userId, body) => {
    expect(userId).toBe(3)
    expect(body.starcom_click_id).toBe('exact-click')
    return { qcid: 9001 } as any
  })
  const response = await route.request('/starcom/attribution/', { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user_id: 999, starcom_qcid: '9001', starcom_click_id: 'exact-click' }) })
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ captured: true })
})

test('unknown source or unavailable optional storage is not treated as captured', async () => {
  const route = createStarcomRoute(async () => ({ id: 3 }) as any, async () => null)
  const response = await route.request('/starcom/attribution', { method: 'POST', body: '{}' })
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ captured: false })
})
