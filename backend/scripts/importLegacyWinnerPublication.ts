import mysql from 'mysql2/promise'
import { readFileSync } from 'node:fs'
import sql from '../src/db'
import { getPreviousDhakaDate } from '../src/jobs/dailyWinnerJob'
import { getPreviousDhakaWeek } from '../src/jobs/weeklyWinnerJob'

// Source Django exposed frozen records with status=1. Match the source record
// exactly before marking it public; never approve newly calculated candidates.
const source = await mysql.createConnection({host:process.env.LEGACY_DB_HOST,
 port:Number(process.env.LEGACY_DB_PORT || 3306), user:process.env.LEGACY_DB_USER,
 password:process.env.LEGACY_DB_PASSWORD, database:process.env.LEGACY_DB_NAME,
 dateStrings:true, connectTimeout:10000})
try {
 await sql.unsafe(readFileSync(new URL('../migrations/20261011_legacy_winner_publication.sql',import.meta.url),'utf8'))
 for (const weekly of [false,true]) {
  const table=weekly?'quizapp_weeklywinnerhistorytemp':'quizapp_dailywinnerhistorytemp'
  const dateColumn=weekly?'week_start_date':'date'
  const cutoffColumn=weekly?'week_end_date':'date'
  const cutoff=weekly?getPreviousDhakaWeek().weekEndDate:getPreviousDhakaDate()
  const [rows] = await source.query(`select id,msisdn,event_id,portal_id,serial_no,right_count,time_taken,${dateColumn} as period from ${table} where status=1 and portal_id=15 and event_id in (34,75,149,150) and ${cutoffColumn}<=?`,[cutoff])
  const records=rows as any[]
  const result=await sql.begin(async tx=>{
   return tx.unsafe(`with source as (select * from jsonb_to_recordset($1::text::jsonb) as s(id bigint,msisdn text,event_id int,portal_id int,serial_no int,right_count int,time_taken int,period date)), marked as (
    update ${table} h set legacy_published=true from source s
    where h.id=s.id and h.msisdn=s.msisdn and h.event_id=s.event_id and h.portal_id=s.portal_id
     and h.serial_no is not distinct from s.serial_no and h.right_count is not distinct from s.right_count and h.time_taken is not distinct from s.time_taken
     and h.${dateColumn}=s.period and h.status=1 and h.legacy_published=false returning h.id)
    select count(*)::int as marked from marked`,[JSON.stringify(records)])
  })
  console.log(JSON.stringify({table,sourceRecords:records.length,newlyMarked:result[0].marked}))
 }
} finally {await source.end();await sql.end()}
