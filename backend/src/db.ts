import postgres, { type Sql } from 'postgres'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const adoConnectionStringToUrl = (value: string) => {
  if (/^postgres(?:ql)?:\/\//i.test(value)) return value

  const values = new Map<string, string>()
  for (const part of value.split(';')) {
    const separator = part.indexOf('=')
    if (separator < 0) continue
    values.set(part.slice(0, separator).trim().toLowerCase(), part.slice(separator + 1).trim())
  }

  const host = values.get('host')
  const database = values.get('database')
  const username = values.get('username') ?? values.get('user id')
  const password = values.get('password')
  if (!host || !database || !username || password === undefined) return value

  const port = values.get('port') ?? '5432'
  return `postgres://${encodeURIComponent(username)}:${encodeURIComponent(password)}@${host}:${port}/${encodeURIComponent(database)}`
}

export const isProductionDatabaseUrl = (value: string): boolean => {
  try {
    const formatted = adoConnectionStringToUrl(value)
    const parsed = new URL(formatted)
    const host = parsed.hostname.toLowerCase()
    const dbName = decodeURIComponent(parsed.pathname.replace(/^\//, '')).toLowerCase()

    // Explicit staging/testing databases are NEVER considered production
    if (dbName === 'pp_quiz_portal_stage' || dbName === 'quizard_test_sandbox') return false

    // Live production domain is always production
    if (host === 'cms.quizard.live') return true
    if (host === 'quizard-live-postgres' && dbName === 'pp_quiz_portal') return true

    // On VPS host or dotnet domain, pp_quiz_portal is strictly live production
    if ((host === '103.174.50.155' || host === 'dotnet.quizard.live') && dbName === 'pp_quiz_portal') return true
    if (host === '103.174.50.155' && dbName !== 'pp_quiz_portal_stage') return true

    return false
  } catch {
    if (value.includes('pp_quiz_portal_stage')) return false
    return value.includes('103.174.50.155') || value.includes('cms.quizard.live')
  }
}

export const isTestEnvironment = (): boolean => {
  if (process.env.NODE_ENV === 'test' || process.env.BUN_ENV === 'test') return true
  if (typeof Bun !== 'undefined') {
    if (process.argv.includes('test')) return true
    if (typeof (globalThis as any).describe === 'function' && typeof (globalThis as any).test === 'function') return true
  }
  return false
}

const loadFileTestEnvUrl = (): string | undefined => {
  const envTestPath = join(process.cwd(), '.env.test')
  if (existsSync(envTestPath)) {
    try {
      const content = readFileSync(envTestPath, 'utf8')
      for (const line of content.split('\n')) {
        const trimmed = line.trim()
        if (trimmed.startsWith('#') || !trimmed.includes('=')) continue
        const [k, ...v] = trimmed.split('=')
        const key = k.trim()
        const val = v.join('=').trim().replace(/^["']|["']$/g, '')
        if (key === 'TEST_DATABASE_URL' && val) return val
        if (key === 'DATABASE_URL' && val) return val
      }
    } catch {
      // ignore read error
    }
  }
  return undefined
}

const resolveDatabaseUrl = (): string => {
  if (isTestEnvironment()) {
    // 1. Explicit TEST_DATABASE_URL environment variable
    if (process.env.TEST_DATABASE_URL) {
      const formatted = adoConnectionStringToUrl(process.env.TEST_DATABASE_URL)
      if (isProductionDatabaseUrl(formatted)) {
        throw new Error(
          '🚨 FATAL PRODUCTION SAFETY ERROR: TEST_DATABASE_URL points to production host (103.174.50.155)! ' +
          'Tests are strictly forbidden from connecting to production.'
        )
      }
      return formatted
    }

    // 2. Explicit non-production DATABASE_URL (e.g. GitHub Actions Postgres service container)
    if (process.env.DATABASE_URL) {
      const formatted = adoConnectionStringToUrl(process.env.DATABASE_URL)
      if (!isProductionDatabaseUrl(formatted)) {
        return formatted
      }
    }

    // 3. Fallback to local sandbox from .env.test
    const fileTestUrl = loadFileTestEnvUrl()
    if (fileTestUrl) {
      const formatted = adoConnectionStringToUrl(fileTestUrl)
      if (isProductionDatabaseUrl(formatted)) {
        throw new Error(
          '🚨 FATAL PRODUCTION SAFETY ERROR: .env.test points to production host (103.174.50.155)! ' +
          'Tests are strictly forbidden from connecting to production.'
        )
      }
      return formatted
    }

    // 4. In test mode without sandbox, if DATABASE_URL is production or missing, block immediately
    if (process.env.DATABASE_URL && isProductionDatabaseUrl(process.env.DATABASE_URL)) {
      throw new Error(
        '🚨 FATAL PRODUCTION SAFETY ERROR: Test execution attempted against production database (103.174.50.155)! ' +
        'Tests are strictly forbidden from connecting to or modifying the production database. ' +
        'In GitHub Actions, use the service container postgres. Locally, configure .env.test.'
      )
    }
  }

  const configuredUrl = process.env.DATABASE_URL
  const url = configuredUrl ? adoConnectionStringToUrl(configuredUrl) : undefined

  if (!url) {
    throw new Error('DATABASE_URL is not set')
  }

  if (isTestEnvironment() && isProductionDatabaseUrl(url)) {
    throw new Error(
      '🚨 FATAL PRODUCTION SAFETY ERROR: Test execution attempted against production database (103.174.50.155)! ' +
      'Tests are strictly forbidden from connecting to or modifying the production database.'
    )
  }

  return url
}

const url = resolveDatabaseUrl()

const sql: Sql = postgres(url, {
  max: Number(process.env.DB_POOL_SIZE ?? 10),
  idle_timeout: 20,
  connect_timeout: 10,
  onnotice: (notice) => {
    // IF NOT EXISTS deliberately encounters existing indexes; this is routine.
    if (notice.code !== '42P07') console.info('[postgres:notice]', notice.message)
  },
})

export default sql
