import sql from '../db'
import nodemailer from 'nodemailer'
import { randomUUID } from 'node:crypto'
import { campaignRowsQuery } from './services/activity'
import { parseReportFilters, validDay } from './filters'
import { getDailyRevenueReport, renderDailyRevenueEmailHtml, formatReportDate } from './services/dailyRevenue'
import { escapeHtml } from '../lib/campaignReports'
export type EmailReportType='campaign'|'revenue'
export function validateReportRecipients(value: unknown): string[] {
 if(!Array.isArray(value)||!value.length||value.length>50)throw Error('Enter between 1 and 50 recipient email addresses.')
 const emails=value.map(v=>{if(typeof v!=='string')throw Error('Invalid recipient email.');return v.trim().toLowerCase()})
 if(emails.some(v=>v.length>254||!/^([^\s<>@,;]+)@([^\s<>@,;]+)\.[^\s<>@,;]+$/.test(v)))throw Error('Enter valid recipient email addresses.')
 return [...new Set(emails)]
}
export async function reportEmailSettings(db:any=sql){
 const [row]=await db`select recipients,enabled,start_on::text from analytics_report_email_settings where id=1`
 if(!row)throw Error('Report email settings migration is required.')
 return {...row,schedules:{campaign:'11:20',revenue:'11:40'},time_zone:'Asia/Dhaka',report_day:'previous_day'}
}
export async function saveReportRecipients(value:unknown,db:any=sql){
 const recipients=validateReportRecipients(value)
 await db`update analytics_report_email_settings set recipients=${db.json(recipients)},updated_at=(now() at time zone 'Asia/Dhaka') where id=1`
 return recipients
}
export function validateReportPeriod(from:string,to:string){
 if(!validDay(from)||!validDay(to)||from>to)throw Error('Choose a valid report date range.')
}
export async function renderAnalyticsEmail(type:EmailReportType,from:string,to:string,filters:any={},db:any=sql){
 validateReportPeriod(from,to)
 const period=from===to?from:`${from} to ${to}`
 if(type==='revenue'){
  const r=await getDailyRevenueReport(from,filters.event_id?Number(filters.event_id):null,db,15,to)
  return {subject:`Quizard Daily Revenue & User Performance Report — ${period}`,html:renderDailyRevenueEmailHtml(r),text:`Quizard revenue and performance (${period}, Asia/Dhaka)\nRevenue BDT ${r.kpis.revenue_bdt}\n`+r.services.map(s=>`${s.date} ${s.service_name}: new paid ${s.new_paid_subscriptions}, unsubscribe count ${s.cancellations ?? 0}, revenue BDT ${s.revenue}`).join('\n')}
 }
 const f=parseReportFilters({...filters,from,to})
 // Full matching dataset, independent of the current table page.
 const rows=await db`select * from (${campaignRowsQuery(f)}) r order by date desc,campaign_id nulls last`
 const columns=[['date','Date'],['campaign_name','Campaign Name'],['vendor_name','Vendor Name'],['landing_page_visitors','Landing page visitor'],['click_on_reg','Click on Registration'],['registrations','Registration'],['subscriptions','Subscription'],['total_paid_subscriptions','Paid Subscriptions'],['churn','Unsubscribe'],['success_rate','Success Rate'],['postbacks','Postback'],['lookback_days','Lookback']]
 const display=(row:any,key:string)=>key==='date'?formatReportDate(row.date):key==='success_rate'?`${Number(row[key]||0).toFixed(1)}%`:row[key]
 const table='<table style="border-collapse:collapse;width:100%;font-size:13px"><thead><tr>'+columns.map(([,label])=>`<th style="padding:12px 8px;border:1px solid #ddd;background:#f2f2f2;text-align:center">${label}</th>`).join('')+'</tr></thead><tbody>'+rows.map((r:any,i:number)=>`<tr style="background:${i%2?'#fff':'#f2f2f2'}">`+columns.map(([key])=>`<td style="padding:12px 8px;border:1px solid #ddd;text-align:center">${escapeHtml(display(r,key))}</td>`).join('')+'</tr>').join('')+'</tbody></table>'
 const title=`Quizard Daily Campaign Report — ${period}`
 const note='Paid Subscriptions includes paid agreements from new and prior cohorts, supported by verified receipts in the reporting period. Success Rate is paid new-cohort checkouts / new-cohort subscriptions. Unsubscribe counts dated cancellations. Click on Registration currently measures unique visit sessions; separate button-click tracking is not available.'
 return {subject:title,html:`<!doctype html><html><body style="margin:0;background:#f5f5f5;font-family:Arial,sans-serif"><main style="margin:auto;background:white;max-width:1400px"><header style="padding:42px 20px;text-align:center;background:#eaa8c8;color:white"><h1>This Email is sent from Quizard</h1><h2>Quizard Daily Campaign Report</h2></header><section style="padding:20px"><p>Reporting period: ${escapeHtml(period)} · Asia/Dhaka</p>${rows.length?table:'<p>No records for this period.</p>'}<p style="font-size:11px;color:#64748b">${escapeHtml(note)}</p></section><footer style="padding:14px;text-align:center;background:#f2f2f2;font-size:11px">THIS IS AN AUTO GENERATED EMAIL. PLEASE DO NOT REPLY.</footer></main></body></html>`,text:title+'\nAsia/Dhaka\n'+rows.map((r:any)=>columns.map(([key,label])=>`${label}: ${display(r,key)??''}`).join(' | ')).join('\n')+'\n'+note}
}
export async function sendAnalyticsEmail(type:EmailReportType,from:string,to:string,options:any={},db:any=sql){
 validateReportPeriod(from,to)
 const recipients=options.recipients ? await saveReportRecipients(options.recipients,db) : validateReportRecipients((await reportEmailSettings(db)).recipients)
 const key=options.deliveryKey||`manual:${type}:${randomUUID()}`
 const [delivery]=await db`insert into analytics_report_email_deliveries(delivery_key,report_type,from_date,to_date,recipients,status)
 values (${key},${type},${from}::date,${to}::date,${db.json(recipients)},'generating') on conflict(delivery_key) do nothing returning id`
 if(!delivery)return {success:true,duplicate:true}
 let sending=false
 let transport:any
 try{
  const report=await (options.render||renderAnalyticsEmail)(type,from,to,options.filters||{},db)
  if(!options.transport&&(!process.env.EMAIL_HOST||!process.env.EMAIL_HOST_USER||!process.env.EMAIL_HOST_PASSWORD))throw Error('SMTP credentials are not configured.')
  transport=options.transport||nodemailer.createTransport({host:process.env.EMAIL_HOST,port:Number(process.env.EMAIL_PORT||587),secure:process.env.EMAIL_USE_SSL?.toLowerCase()==='true',requireTLS:process.env.EMAIL_USE_TLS?.toLowerCase()==='true',auth:{user:process.env.EMAIL_HOST_USER,pass:process.env.EMAIL_HOST_PASSWORD},connectionTimeout:10000,socketTimeout:20000,greetingTimeout:10000})
  const messageId=`<quizard-analytics-${delivery.id}@quizard.live>`
  await db`update analytics_report_email_deliveries set status='sending',message_id=${messageId},updated_at=(now() at time zone 'Asia/Dhaka') where id=${delivery.id}`
  sending=true
  const result=await transport.sendMail({from:process.env.EMAIL_HOST_USER,to:recipients,subject:report.subject,html:report.html,text:report.text,messageId})
  await db`update analytics_report_email_deliveries set status='sent',message_id=${result.messageId||messageId},updated_at=(now() at time zone 'Asia/Dhaka') where id=${delivery.id}`
  return {success:true,messageId:result.messageId||messageId}
 }catch(error:any){
  const known=!sending||['EAUTH','EENVELOPE','ECONNECTION','EDNS'].includes(error.code)
  await db`update analytics_report_email_deliveries set status=${known?'failed':'unknown'},error=${known?'Report generation or SMTP delivery failed. Check server logs.':'SMTP outcome unknown; verify delivery before resending.'},updated_at=(now() at time zone 'Asia/Dhaka') where id=${delivery.id}`
  throw error
 }finally{transport?.close?.()}
}
