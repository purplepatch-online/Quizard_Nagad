import { readFileSync } from 'node:fs'
import sql from '../src/db'
export async function migrateContentReads(database: any = sql) {
  await database.unsafe(readFileSync(new URL('../migrations/20261015_content_reads.sql', import.meta.url), 'utf8'))
}
if (import.meta.main) {
  try { await migrateContentReads(); console.log('Content read schema installed.') }
  finally { await sql.end() }
}
