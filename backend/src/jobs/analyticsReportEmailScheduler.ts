import sql from '../db'
import { reportEmailSettings, sendAnalyticsEmail, type EmailReportType } from '../analytics/reportEmails'
export function analyticsEmailClock(now=new Date()){
 const local=new Date(now.getTime()+6*3600*1000)
 const today=local.toISOString().slice(0,10)
 local.setUTCDate(local.getUTCDate()-1)
 return {today,reportDate:local.toISOString().slice(0,10),minute:now.getUTCHours()*60+now.getUTCMinutes()+360>=1440?(now.getUTCHours()*60+now.getUTCMinutes()+360)-1440:now.getUTCHours()*60+now.getUTCMinutes()+360}
}
export async function analyticsReportEmailTick(now=new Date(),db:any=sql,send:any=sendAnalyticsEmail){
 const settings=await reportEmailSettings(db)
 const clock=analyticsEmailClock(now)
 if(!settings.enabled||clock.today<settings.start_on)return
 // Never retry stale in-flight SMTP sends: their delivery outcome is ambiguous.
 await db`update analytics_report_email_deliveries set status='unknown',error='Interrupted delivery; verify recipient delivery before resending.',updated_at=(now() at time zone 'Asia/Dhaka')
   where status in ('generating','sending') and updated_at<(now() at time zone 'Asia/Dhaka')-interval '30 minutes'`
 for(const [type,minute] of [['campaign',680],['revenue',700]] as [EmailReportType,number][]){
  if(clock.minute<minute)continue
  try{await send(type,clock.reportDate,clock.reportDate,{deliveryKey:`scheduled:${type}:${clock.today}`},db)}
  catch(e:any){console.error(`[analytics-report-email:${type}]`,e.message)}
 }
}
let running=false
export function startAnalyticsReportEmailScheduler(){
 if(process.env.ANALYTICS_REPORT_EMAIL_DRIVER==='cron'||process.env.NODE_ENV!=='production'||process.env.ENABLE_ANALYTICS_REPORT_EMAILS!=='true')return
 const tick=async()=>{
  if(running)return;running=true
  try{
   const [scope]=await sql`select current_database() as name`
   if(scope.name!=='pp_quiz_portal')return
   await analyticsReportEmailTick()
  }catch(e:any){console.error('[analytics-report-email]',e.message)}finally{running=false}
 }
 const timer=setInterval(()=>void tick(),30000);timer.unref();void tick()
 console.log('[analytics-report-email] campaign 11:20; revenue/performance 11:40 daily Asia/Dhaka; previous day')
}
