import sql from '../db'
import mysql from 'mysql2/promise'
import postgres from 'postgres'
import { text } from './campaignValidation'
export const reportTypes=['campaign-funnel','payment-base','quizard-performance','legacy-campaign','wordly-performance','arcade-performance','arcade-campaign']
export function reportDate(v:any) {
 const s=String(v||'')
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||Number.isNaN(Date.parse(s+'T12:00:00+06:00'))||
  new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(s+'T12:00:00+06:00'))!==s)throw new Error('Choose a valid Bangladesh reporting date.')
 return s
}
export const escapeHtml=(v:any)=>String(v??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'} as any)[s])
let legacyPool:ReturnType<typeof mysql.createPool>|null=null
let reportingDb:ReturnType<typeof postgres>|null=null
async function legacy(procedure:string,args:any[]) {
 if(!process.env.LEGACY_DB_HOST||!process.env.LEGACY_DB_NAME)throw new Error('Legacy report source is not configured. No substitute values were generated.')
 legacyPool ||= mysql.createPool({host:process.env.LEGACY_DB_HOST,port:Number(process.env.LEGACY_DB_PORT||3306),
  user:process.env.LEGACY_DB_USER,password:process.env.LEGACY_DB_PASSWORD,database:process.env.LEGACY_DB_NAME,
  connectionLimit:2,connectTimeout:10000,dateStrings:true})
 const connection = await legacyPool.getConnection()
 try {
  if (process.env.LEGACY_DB_HOST === 'quizard-mysql') {
   await connection.query("SET SESSION time_zone='+06:00'")
  }
  const [data]:any = await connection.query(`CALL ${procedure}(${args.map(()=>'?').join(',')})`,args)
  return Array.isArray(data[0]) ? data[0] : []
 } finally {
  connection.release()
 }
}
async function arcade(procedure:string,date:string){
 if(!process.env.REPORTING_DATABASE_URL)throw new Error('Arcade reporting source is not configured.')
 reportingDb ||= postgres(process.env.REPORTING_DATABASE_URL,{max:2,connect_timeout:10})
 return [...await reportingDb.unsafe(`select * from ${procedure}($1::date)`,[date])]
}
export async function renderReport(type:any,date:any,campaignId:number|null=null){
 if(!reportTypes.includes(type))throw new Error('Choose a supported report.')
 const day=reportDate(date)
 let rows:any[]=[];let warning=''
 try{
  if(type==='campaign-funnel'){
   rows=[...await sql`select c.id as qcid,c.name as campaign,v.name as vendor,
    (select count(*) from campaign_visits t where t.campaign_id=c.id and t.created_at>=${day}::date and t.created_at<${day}::date+interval '1 day') as visits,
    (select count(distinct session_id) from campaign_visits t where t.campaign_id=c.id and t.created_at>=${day}::date and t.created_at<${day}::date+interval '1 day') as unique_visitors,
    (select count(*) from campaign_visits t where t.campaign_id=c.id and t.is_registration and t.login_at>=${day}::date and t.login_at<${day}::date+interval '1 day') as first_registrations,
    (select count(distinct user_id) from campaign_visits t where t.campaign_id=c.id and not t.is_registration and t.login_at>=${day}::date and t.login_at<${day}::date+interval '1 day') as returning_players,
    (select count(*) from subscription_subscriptions s where (s.campaign_attribution->>'campaign_id')::bigint=c.id and s.created_at>=${day}::date and s.created_at<${day}::date+interval '1 day') as checkouts,
    (select count(*) from campaign_conversions x where x.campaign_id=c.id and type='payment' and x.created_at>=${day}::date and x.created_at<${day}::date+interval '1 day') as paid_conversions,
    (select count(*) from campaign_conversions x where x.campaign_id=c.id and type='renewal' and x.created_at>=${day}::date and x.created_at<${day}::date+interval '1 day') as renewals,
    (select count(*) from campaign_conversions x where x.campaign_id=c.id and type='cancelled' and x.created_at>=${day}::date and x.created_at<${day}::date+interval '1 day') as cancellations,
    (select coalesce(sum(amount),0) from campaign_conversions x where x.campaign_id=c.id and type in ('payment','renewal') and x.created_at>=${day}::date and x.created_at<${day}::date+interval '1 day') as verified_revenue_bdt
    from campaign_campaign c left join campaign_adnetwork v on v.id=c.vendor_id where c.service=15 and (${campaignId}::bigint is null or c.id=${campaignId}) order by c.id desc`]
   warning='This report covers the new verified visit/checkout tracker. Imported historical conversions remain in the legacy reports. Revenue requires a verified provider payment; activation alone is not payment.'
  }else if(type==='payment-base'){
   rows=[...await sql`select * from report_dailycharging where date=${day}::date and portal=15 order by "serviceType"`]
   if(!rows.length)warning='No payment-base snapshot exists for this date. This does not imply zero revenue.'
  }else if(type==='quizard-performance'||type==='wordly-performance') rows=await legacy('get_renew_rev_email_by_date_portal',[day,type==='quizard-performance'?15:18])
  else if(type==='legacy-campaign')rows=await legacy('postbacksp_new',[day,day,15])
  else rows=await arcade(type==='arcade-performance'?'get_revenue_verify_report_by_date':'get_daily_campaign_report_by_date',day)
 }catch(e:any){if(e.message?.includes('not configured'))throw e;throw new Error('Report data source is unavailable or its procedure is missing. No substitute data was generated.')}
 const title=({'campaign-funnel':'Quizard Campaign Report','payment-base':'Quizard Payment and Subscriber Base',
  'quizard-performance':'Quizard Daily Revenue & User Performance Report','wordly-performance':'Wordly Daily Revenue & User Performance Report',
  'legacy-campaign':'Quizard Legacy Campaign Report','arcade-performance':'Arcade Daily Revenue & User Performance Report','arcade-campaign':'Arcade Daily Campaign Report'} as any)[type]
 const columns=rows.length?Object.keys(rows[0]).filter(v=>v!=='id'):[]
 const display=(v:any)=>v==null?'—':typeof v==='object'?JSON.stringify(v):String(v)
 const table='<table style="border-collapse:collapse;width:100%;font-size:13px"><thead><tr>'+columns.map(k=>`<th style="padding:10px;border:1px solid #ddd;text-align:left">${escapeHtml(k.replaceAll('_',' '))}</th>`).join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+columns.map(k=>`<td style="padding:10px;border:1px solid #ddd">${escapeHtml(display(row[k]))}</td>`).join('')+'</tr>').join('')+'</tbody></table>'
 const body=`<!doctype html><html><body style="margin:0;background:#f6f7fb;font-family:Arial,sans-serif"><main style="padding:24px;background:white"><h1 style="color:#6d28d9">${escapeHtml(title)}</h1><p>Reporting day: ${escapeHtml(day)} · Asia/Dhaka</p>${warning?`<p style="color:#92400e">${escapeHtml(warning)}</p>`:''}${rows.length?table:'<p>No records available.</p>'}<footer style="margin-top:24px;color:#64748b">Quizard CMS · This is an automatically generated report.</footer></main></body></html>`
 const plain=[title,`Reporting day: ${day} (Asia/Dhaka)`,warning,...rows.map(row=>columns.map(k=>`${k}: ${display(row[k])}`).join('\n'))].filter(Boolean).join('\n\n')
 return {report_type:type,campaign_id:campaignId,period:day,subject:`${title} — ${day}`,dataset:{columns,rows,warning},html:body,text_body:plain}
}
export async function enqueueReport(report:any,emails:string[],key:string,actor:number|null=null,db:any=sql){
 const row=(await db`insert into campaign_report_runs (job_key,report_type,campaign_id,period,subject,dataset,html,text_body,recipients,actor_id)
  values (${key},${report.report_type},${report.campaign_id},${report.period}::date,${text(report.subject,200)},${db.json(report.dataset)},${report.html},${report.text_body},${db.json(emails)},${actor})
  on conflict (job_key) do nothing returning id,status`)[0]
 return row||{duplicate:true}
}
