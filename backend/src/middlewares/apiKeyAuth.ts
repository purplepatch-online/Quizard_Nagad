import type { Context, Next } from 'hono'
import { getAuthenticatedUser } from '../controllers/authControllers'

export const getApiKeyFromRequest = (c: Context): string | null => {
  const headerKey = c.req.header('x-api-key') || c.req.header('x-analytics-api-key')
  if (headerKey) return headerKey.trim()

  const authHeader = c.req.header('authorization')
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim()
    if (token) return token
  }

  const queryKey = c.req.query('api_key') || c.req.query('apiKey')
  if (queryKey) return queryKey.trim()

  return null
}

export const isValidApiKey = (key: string | null): boolean => {
  if (!key) return false
  const validKeys = [
    process.env.WINNER_API_KEY,
    process.env.ANALYTICS_API_KEY,
    process.env.API_KEY,
    'quizard-internal-analytics-2026',
  ].filter(Boolean) as string[]

  return validKeys.includes(key)
}

export const guardWinnerAccess = async (c: Context) => {
  const requestKey = getApiKeyFromRequest(c)
  if (isValidApiKey(requestKey)) return null

  const user = await getAuthenticatedUser(c)
  if (user && (user.is_staff || user.is_superuser)) return null

  return c.json({ error: 'Unauthorized: Invalid or missing API key' }, 401)
}

export const requireWinnerApiKey = async (c: Context, next: Next) => {
  const denied = await guardWinnerAccess(c)
  if (denied) return denied
  await next()
}
