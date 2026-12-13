import type { Context } from 'hono'
import { getAuthenticatedUser } from '../controllers/authControllers'

export const requireUser = async (c: Context) => getAuthenticatedUser(c)

export const requireAdmin = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return { user: null, status: 401 as const }
  if (!user.is_staff && !user.is_superuser) return { user: null, status: 403 as const }
  return { user, status: 200 as const }
}

export const limitParam = (value: string | undefined, fallback: number, max = 100) => {
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? Math.min(n, max) : fallback
}
