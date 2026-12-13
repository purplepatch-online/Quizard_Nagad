import sql from '../src/db'
import { readFileSync } from 'node:fs'

export async function migratePasskey(database: any = sql) {
  const sqlContent = readFileSync(new URL('../migrations/20261028_user_passkey.sql', import.meta.url), 'utf8')
  await database.unsafe(sqlContent)
}

if (import.meta.main) {
  try {
    await migratePasskey()
    console.log('User passkey columns installed successfully.')
  } catch (error) {
    console.error('Migration failed:', error)
    process.exit(1)
  } finally {
    await sql.end()
  }
}
