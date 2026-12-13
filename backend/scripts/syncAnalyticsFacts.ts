import sql from '../src/db'
import {syncFinancialFacts} from '../src/analytics/ingestion'
import {migrateAnalytics} from './migrateAnalytics'
try{await migrateAnalytics();const records=await syncFinancialFacts(process.argv.includes('--backfill'));console.log(JSON.stringify({processedRecords:records}))}finally{await sql.end()}
