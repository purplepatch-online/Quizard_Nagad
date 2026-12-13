import sql from '../src/db'
import { readFile } from 'node:fs/promises'
export async function migrateCampaignServiceUrls(db:any=sql){await db.unsafe(await readFile(new URL('../migrations/20261028_campaign_service_url.sql',import.meta.url),'utf8'))}
if(import.meta.main){await migrateCampaignServiceUrls();console.log('[campaign-service-url] migration applied');await sql.end()}
