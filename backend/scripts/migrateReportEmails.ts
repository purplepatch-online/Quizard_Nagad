import sql from '../src/db'
import { readFile } from 'node:fs/promises'
export async function migrateReportEmails(db: any=sql) {
 await db.unsafe(await readFile(new URL('../migrations/20261028_analytics_report_email.sql',import.meta.url),'utf8'))
}
if(import.meta.main){await migrateReportEmails(); console.log('[report-email] migration applied');await sql.end()}
