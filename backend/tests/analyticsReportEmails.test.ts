import { beforeAll, expect, test } from 'bun:test'
import sql from '../src/db'
import { app } from '../src/index'
import { initDatabaseSchema } from '../scripts/initTestDb'
import { migrateReportEmails } from '../scripts/migrateReportEmails'
import { reportEmailSettings, saveReportRecipients, sendAnalyticsEmail, validateReportRecipients, renderAnalyticsEmail } from '../src/analytics/reportEmails'
import { analyticsEmailClock, analyticsReportEmailTick } from '../src/jobs/analyticsReportEmailScheduler'
beforeAll(initDatabaseSchema)

test('recipient validation rejects empty/malformed/header-injection values and deduplicates',()=>{
 expect(validateReportRecipients([' A@Example.com ','a@example.com','b@example.com'])).toEqual(['a@example.com','b@example.com'])
 for(const value of [[],['bad'],['x@example.com\r\nBcc: victim@example.com'],['a@example.com,b@example.com'],[null],Array(51).fill('x@example.com')])expect(()=>validateReportRecipients(value)).toThrow()
})

test('Bangladesh scheduler derives the previous calendar day across month/year boundaries',()=>{
 expect(analyticsEmailClock(new Date('2026-12-31T18:01:00Z'))).toMatchObject({today:'2027-01-01',reportDate:'2026-12-31',minute:1})
 expect(analyticsEmailClock(new Date('2026-10-28T05:20:00Z'))).toMatchObject({today:'2026-10-28',reportDate:'2026-10-27',minute:680})
})

test('saved recipients persist, automatic sends respect due times and deduplicate across restarts',async()=>{
 const rollback=Error('rollback email fixtures')
 try{await sql.begin(async tx=>{
  await tx.unsafe('set local search_path=pg_temp,public')
  await tx.unsafe('create temporary table analytics_report_email_settings (like public.analytics_report_email_settings including defaults including constraints) on commit drop')
  await tx.unsafe('alter table analytics_report_email_settings add primary key(id)')
  await tx.unsafe('create temporary table analytics_report_email_deliveries (like public.analytics_report_email_deliveries including defaults including constraints) on commit drop')
  await tx.unsafe('alter table analytics_report_email_deliveries add unique(delivery_key)')
  await migrateReportEmails(tx)
  await saveReportRecipients(['saved@example.com'],tx)
  expect((await reportEmailSettings(tx)).recipients).toEqual(['saved@example.com'])
  await tx`update analytics_report_email_settings set start_on='2026-10-28' where id=1`
  const sent:any[]=[]
  const transport={sendMail:async(message:any)=>{sent.push(message);return{messageId:message.messageId}},close(){}}
  const render=async(type:string,from:string,to:string)=>({subject:`${type} ${from} ${to}`,html:'<p>Test</p>',text:'Test'})
  const send=(type:any,from:string,to:string,options:any,db:any)=>sendAnalyticsEmail(type,from,to,{...options,transport,render},db)
  await analyticsReportEmailTick(new Date('2026-10-28T05:19:00Z'),tx,send)
  expect(sent).toHaveLength(0)
  await analyticsReportEmailTick(new Date('2026-10-28T05:20:00Z'),tx,send)
  expect(sent).toHaveLength(1)
  expect(sent[0].subject).toBe('campaign 2026-10-27 2026-10-27')
  expect(sent[0].to).toEqual(['saved@example.com'])
  await analyticsReportEmailTick(new Date('2026-10-28T05:39:00Z'),tx,send)
  expect(sent).toHaveLength(1)
  await analyticsReportEmailTick(new Date('2026-10-28T05:40:00Z'),tx,send)
  expect(sent).toHaveLength(2)
  expect(sent[1].subject).toBe('revenue 2026-10-27 2026-10-27')
  await analyticsReportEmailTick(new Date('2026-10-28T08:40:00Z'),tx,send)
  expect(sent).toHaveLength(2)
  await sendAnalyticsEmail('campaign','2026-10-27','2026-10-27',{deliveryKey:'manual-concurrent',transport,render,recipients:['new@example.com']},tx)
  expect((await reportEmailSettings(tx)).recipients).toEqual(['new@example.com'])
  // An ambiguous SMTP outcome remains blocked on subsequent scheduler attempts.
  const uncertain={sendMail:async()=>{throw Error('timeout after SMTP DATA')},close(){}}
  await expect(sendAnalyticsEmail('campaign','2026-10-27','2026-10-27',{deliveryKey:'uncertain',transport:uncertain,render},tx)).rejects.toThrow()
  expect((await tx`select status from analytics_report_email_deliveries where delivery_key='uncertain'`)[0].status).toBe('unknown')
  const before=sent.length
  await sendAnalyticsEmail('campaign','2026-10-27','2026-10-27',{deliveryKey:'uncertain',transport,render},tx)
  expect(sent.length).toBe(before)
  await tx`update analytics_report_email_settings set enabled=false where id=1`
  await analyticsReportEmailTick(new Date('2026-10-29T05:50:00Z'),tx,send)
  expect(sent.length).toBe(before)
  throw rollback
 })}catch(error){if(error!==rollback)throw error}
})

test('email routes require staff authentication and campaign preview renders the complete matching report',async()=>{
 for(const [path,method] of [['email-settings','GET'],['email-settings','PUT'],['campaigns/send-email','POST'],['campaigns/preview-email','GET']] as const){
  const response=await app.request(`/api/admin/analytics/${path}`,{method})
  expect(response.status).toBe(401)
 }
 const [admin]=await sql`select t.key from authtoken_token t join auth_user u on u.id=t.user_id where u.is_staff or u.is_superuser limit 1`
 const headers={Authorization:`Token ${admin.key}`,'Content-Type':'application/json'}
 const response=await app.request('/api/admin/analytics/email-settings',{headers})
 expect(response.status).toBe(200)
 expect((await response.json()).schedules).toEqual({campaign:'11:20',revenue:'11:40'})
 expect((await app.request('/api/admin/analytics/email-settings',{method:'PUT',headers,body:JSON.stringify({recipients:['bad']})})).status).toBe(400)
 const preview=await renderAnalyticsEmail('campaign','2026-10-27','2026-10-27',{},sql)
 expect(preview.html).toContain('Quizard Daily Campaign Report')
 expect(preview.subject).toContain('2026-10-27')
})
