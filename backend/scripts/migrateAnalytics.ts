import sql from '../src/db'
import {readFileSync} from 'node:fs'
export async function migrateAnalytics(database:any=sql){await database.unsafe(readFileSync(new URL('../migrations/20261015_unified_quizard_analytics.sql',import.meta.url),'utf8'))}
if(import.meta.main){try{await migrateAnalytics();console.log('Quizard analytics schema installed.')}finally{await sql.end()}}
