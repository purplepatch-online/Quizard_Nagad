import sql from '../src/db'
import { analyticsReportEmailTick } from '../src/jobs/analyticsReportEmailScheduler'

// Run from the production backend directory so Bun loads that deployment's .env.
// This command never starts HTTP, quiz, campaign-callback or other background workers.
try {
 if(process.env.NODE_ENV!=='production'||process.env.ENABLE_ANALYTICS_REPORT_EMAILS!=='true'){
  console.log('[analytics-email:cron] automatic mail disabled')
 }else{
  const [scope]=await sql`select current_database() as name`
  if(scope.name!=='pp_quiz_portal')throw Error('Automatic report email requires the live database.')
  await analyticsReportEmailTick()
 }
}catch(error:any){
 console.error('[analytics-email:cron]',error.message)
 process.exitCode=1
}finally{await sql.end()}
