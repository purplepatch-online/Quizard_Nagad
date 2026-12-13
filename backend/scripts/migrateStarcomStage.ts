import sql from '../src/db'
import { readFile } from 'node:fs/promises'

try {
  const [database] = await sql`select current_database() as name`
  if (database.name !== 'pp_quiz_portal_stage') {
    throw new Error('Stopped: connection is not the staging database.')
  }
  const migration = await readFile(new URL('../migrations/20261017_starcom_tracking.sql', import.meta.url), 'utf8')
  const connection = await sql.reserve()
  try {
    await connection.unsafe(migration).simple()
  } catch (error) {
    await connection`rollback`.catch(() => {})
    throw error
  } finally {
    connection.release()
  }
  console.log('Starcom staging migration completed.')
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Starcom staging migration failed.')
  process.exitCode = 1
} finally {
  await sql.end()
}
