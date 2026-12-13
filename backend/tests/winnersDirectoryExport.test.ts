import {beforeAll,expect,test} from 'bun:test'
import {Hono} from 'hono'
import ExcelJS from 'exceljs'
import sql from '../src/db'
import analyticsRoute from '../src/routes/analyticsReportRoute'
import {initDatabaseSchema} from '../scripts/initTestDb'
import {winnersReport} from '../src/analytics/services/rewards'
import {parseReportFilters} from '../src/analytics/filters'
import {createWinnerWorkbook} from '../src/analytics/winnerExport'
const app=new Hono().route('/api',analyticsRoute)
beforeAll(async()=>{await initDatabaseSchema()})

test('winner directory enriches names once, preserves payer and zero scores, and shares export filters',async()=>{
 await sql.begin(async tx=>{
  const prefix=`directory-${Date.now()}`
  const [user]=await tx`insert into auth_user(username,first_name) values(${prefix},'Account name') returning id`
  const accountPhone='17'+String(user.id).padStart(8,'0')
  const [rule]=await tx`insert into cms_rules(events,company_id,is_event,subscription_service_type) values('বিশেষ টুর্নামেন্ট',15,true,'DirectoryTest') returning id`
  await tx`insert into quizapp_participantdetail(user_id,company_id,name,name_is_custom,updated_at) values
    (${user.id},15,'Old name',false,'2040-01-01'),(${user.id},15,'Selected player',true,'2040-01-02'),(${user.id},18,'Other portal name',true,'2040-01-03')`
  const [subscription]=await tx`insert into subscription_subscriptions(user_id,payer,"paymentStatus",status,"serviceType",company_id)
   values(${user.id},'01812345678','SUCCEEDED_PAYMENT','SUCCEEDED','DirectoryTest',15) returning id`
  const paymentSubscriptionId=810000+Number(subscription.id)
  await tx`update subscription_subscriptions set "SubscriptionID"=${paymentSubscriptionId} where id=${subscription.id}`
  const [paymentWebhook]=await tx`insert into webhook_webhook("subscriptionId","paymentStatus","dueDate",payer)
   values(${paymentSubscriptionId},'SUCCEEDED_PAYMENT','2040-01-28','01812345678') returning id`
  await tx`insert into analytics_payment_facts(provider,provider_key,user_id,portal_id,subscription_id,service_type,kind,status,amount_minor,currency,paid_at,source,source_record,verified,quality)
   values('bkash',${`winner-test-${prefix}`},${user.id},15,${subscription.id},'DirectoryTest','renewal','succeeded',1000,'BDT','2040-02-01','test','winner-test',true,'complete')`
  await tx`insert into quizapp_dailywinnerhistorytemp(user_id,event_id,portal_id,date,msisdn,payer,service_type,serial_no,right_count,time_taken,status) values
   (${user.id},${rule.id},15,'2040-02-01',${accountPhone},'01712345678','DirectoryTest',1,0,0,2),
   (${user.id},${rule.id},15,'2040-02-01',${accountPhone},'01712345678','DirectoryTest',2,40,120,-1),
   (${user.id},${rule.id},18,'2040-02-01',${accountPhone},'01712345678','DirectoryTest',1,60,60,2)`
  const filters=parseReportFilters({from:'2040-02-01',to:'2040-02-01',event_id:String(rule.id),page_size:'1'},new Date('2040-02-02T12:00:00+06:00'))
  const report=await winnersReport('daily',filters,tx)
  expect(report.total).toBe(2);expect(report.items).toHaveLength(1)
  expect(report.items[0]).toMatchObject({quiz_name:'বিশেষ টুর্নামেন্ট',player_name:'Selected player',payer:'01812345678',msisdn:accountPhone,score:0,time_taken:0})
  expect((await winnersReport('daily',{...filters,status:'disqualified'},tx)).total).toBe(1)
  expect((await winnersReport('daily',{...filters,q:'Selected player'},tx)).total).toBe(2)
  expect((await winnersReport('daily',{...filters,q:'Other portal name'},tx)).total).toBe(0)
  await tx`insert into quizapp_weeklywinnerhistorytemp(user_id,event_id,portal_id,week_start_date,week_end_date,msisdn,payer,serial_no,right_count,time_taken,status)
   values(${user.id},${rule.id},15,'2040-01-28','2040-02-03',${accountPhone},'N/A',1,45,500,2)`
  const weekly=await winnersReport('weekly',filters,tx)
  expect(weekly.items[0]).toMatchObject({period_start:'2040-01-28',period_end:'2040-02-03',player_name:'Selected player',payer:'01812345678'})
  const file=await createWinnerWorkbook('weekly',weekly.items,filters)
  const workbook=new ExcelJS.Workbook();await workbook.xlsx.load(Buffer.from(file))
  const sheet=workbook.worksheets[0]
  expect(sheet.views[0].ySplit).toBe(4)
  const headers=sheet.getRow(4).values as string[]
  expect(sheet.getCell(5,headers.indexOf('Payer')).value).toBe('01812345678')
  expect(sheet.getCell(5,headers.indexOf('Payer')).numFmt).toBe('@')
  expect(sheet.getCell(5,headers.indexOf('Week End Date')).value).toBe('2040-02-03')

  // Weekly winner eligibility requires a successful payment due within the seven-day lookback.
  await tx`update webhook_webhook set "dueDate"='2040-01-20' where id=${paymentWebhook.id}`
  expect((await winnersReport('weekly',filters,tx)).total).toBe(0)
  await tx`update webhook_webhook set "dueDate"='2040-01-28' where id=${paymentWebhook.id}`

  // Verify payer resolves even when subscription lifecycle status is CANCELLED (e.g. cancelled auto-renewal)
  await tx`update subscription_subscriptions set status='CANCELLED' where user_id=${user.id} and "serviceType"='DirectoryTest'`
  const weeklyCancelled=await winnersReport('weekly',filters,tx)
  expect(weeklyCancelled.items[0]).toMatchObject({player_name:'Selected player',payer:'01812345678'})

  // Verify payer does NOT resolve if paymentStatus is not SUCCEEDED_PAYMENT, even if status is 'SUCCEEDED'
  await tx`update subscription_subscriptions set status='SUCCEEDED', "paymentStatus"='FAILED_PAYMENT' where user_id=${user.id} and "serviceType"='DirectoryTest'`
  await tx`update webhook_webhook set "paymentStatus"='FAILED_PAYMENT' where id=${paymentWebhook.id}`
  const weeklyFailedPay=await winnersReport('weekly',filters,tx)
  expect(weeklyFailedPay.total).toBe(0)

  // Verify payer resolves when paymentStatus is SUCCEEDED_PAYMENT regardless of status being null or something else
  await tx`update subscription_subscriptions set status=null, "paymentStatus"='SUCCEEDED_PAYMENT' where user_id=${user.id} and "serviceType"='DirectoryTest'`
  await tx`update webhook_webhook set "paymentStatus"='SUCCEEDED_PAYMENT' where id=${paymentWebhook.id}`
  const weeklyNullStatus=await winnersReport('weekly',filters,tx)
  expect(weeklyNullStatus.items[0]).toMatchObject({player_name:'Selected player',payer:'01812345678'})
  await tx`update analytics_payment_facts set verified=false where subscription_id=${subscription.id}`
  const weeklyUnverified=await winnersReport('weekly',filters,tx)
  expect(weeklyUnverified.items[0].payer).toBe('01812345678')
  expect(weeklyUnverified.items[0].payer_source).toBe('bkash_webhook')
  await tx`update analytics_payment_facts set verified=true where subscription_id=${subscription.id}`
  await tx`delete from analytics_payment_facts where subscription_id=${subscription.id}`
  // Raw provider evidence works before analytics ingestion and after a failed renewal.
  await tx`update subscription_subscriptions set payer=null,status='CANCELLED',"paymentStatus"='FAILED_PAYMENT',"subscriptionRequestId"=${prefix} where id=${subscription.id}`
  const raw=await winnersReport('daily',filters,tx)
  expect(raw.items[0]).toMatchObject({payer:'01812345678',payer_source:'bkash_webhook'})
  // The actual bKash payer can differ from the account/initial subscription number.
  const [modern]=await tx`insert into subscription_webhook_events("SubscriptionRequestId","SubscriptionId","PaymentStatus","DueDate","ReceivedAt","PayloadJson")
    values (${prefix},${paymentSubscriptionId},'SUCCEEDED_PAYMENT','2040-02-01','2040-02-01',${tx.json({payer:'+8801912345678',amount:10})}) returning id`
  const provider=await winnersReport('daily',filters,tx)
  expect(provider.items[0]).toMatchObject({payer:'01912345678',payer_source:'subscription_webhook'})
  expect((await winnersReport('daily',{...filters,q:'01912345678'},tx)).total).toBe(2)
  // Preserve the captured winner payer when external evidence has aged out.
  await tx`delete from subscription_webhook_events where id=${modern.id}`
  await tx`update webhook_webhook set payer='N/A' where id=${paymentWebhook.id}`
  const history=await winnersReport('daily',filters,tx)
  expect(history.items[0]).toMatchObject({payer:'01712345678',payer_source:'winner_history'})
  await tx`update quizapp_dailywinnerhistorytemp set payer='N/A' where event_id=${rule.id}`
  expect((await winnersReport('daily',filters,tx)).items[0].payer).toBeNull()
  // An imported paid subscription linked by payer still supplies its recorded number.
  await tx`update subscription_subscriptions set user_id=null,payer=${'880'+accountPhone},status='SUCCEEDED',"paymentStatus"=null where id=${subscription.id}`
  expect((await winnersReport('daily',filters,tx)).items[0]).toMatchObject({payer:'0'+accountPhone,payer_source:'paid_subscription'})

  await tx`delete from quizapp_weeklywinnerhistorytemp where event_id=${rule.id}`
  await tx`delete from quizapp_dailywinnerhistorytemp where event_id=${rule.id}`
  await tx`delete from webhook_webhook where id=${paymentWebhook.id}`
  await tx`delete from subscription_subscriptions where user_id=${user.id} and "serviceType"='DirectoryTest' and company_id=15`
  await tx`delete from quizapp_participantdetail where user_id=${user.id}`
  await tx`delete from cms_rules where id=${rule.id}`
  await tx`delete from auth_user where id=${user.id}`
 })
})

test('XLSX endpoint is staff-only and exports all filtered winners beyond the visible page',async()=>{
 expect((await app.request('/api/admin/analytics/winners/export')).status).toBe(401)
 const prefix=`export-${Date.now()}`,token=crypto.randomUUID().replaceAll('-','').padEnd(40,'a')
 const [staff]=await sql`insert into auth_user(username,is_staff,is_active) values(${prefix},true,true) returning id`
 await sql`insert into authtoken_token(key,user_id) values(${token},${staff.id})`
 const [rule]=await sql`insert into cms_rules(events,company_id,is_event) values('Export Quiz',15,true) returning id`
 try{
  for(let n=1;n<=3;n++)await sql`insert into quizapp_dailywinnerhistorytemp(event_id,portal_id,date,payer,msisdn,serial_no,right_count,time_taken,status)
   values(${rule.id},15,'2040-02-01','01712345678','1712345678',${n},40,120,2)`
  const headers={Authorization:`Token ${token}`}
  // The endpoint rejects future report dates; use today's fixture date for its real parser.
  await sql`update quizapp_dailywinnerhistorytemp set date=(now() at time zone 'Asia/Dhaka')::date where event_id=${rule.id}`
  const [d]=await sql`select (now() at time zone 'Asia/Dhaka')::date::text as day`
  const response=await app.request(`/api/admin/analytics/winners/export?period=daily&from=${d.day}&to=${d.day}&event_id=${rule.id}&page_size=1`,{headers})
  expect(response.status).toBe(200)
  expect(response.headers.get('Content-Type')).toContain('spreadsheetml')
  expect(response.headers.get('Cache-Control')).toBe('private, no-store')
  const workbook=new ExcelJS.Workbook();await workbook.xlsx.load(Buffer.from(await response.arrayBuffer()))
  expect(workbook.worksheets[0].rowCount).toBe(7) // title, range, spacer, header, three winners
  expect((await app.request('/api/admin/analytics/winners/export?period=invalid',{headers})).status).toBe(400)
  await sql`update auth_user set is_staff=false,is_superuser=false where id=${staff.id}`
  expect((await app.request('/api/admin/analytics/winners/export',{headers})).status).toBe(401)
 }finally{
  await sql`delete from quizapp_dailywinnerhistorytemp where event_id=${rule.id}`
  await sql`delete from cms_rules where id=${rule.id}`
  await sql`delete from authtoken_token where user_id=${staff.id}`
  await sql`delete from auth_user where id=${staff.id}`
 }
})

test('winner workbook keeps formula-like player names as text and permits empty results',async()=>{
 const f=parseReportFilters({from:'2040-02-01',to:'2040-02-01'},new Date('2040-02-02T12:00:00+06:00'))
 const bytes=await createWinnerWorkbook('daily',[{id:'1',player_name:'=1+1',payer:'00123456789',msisdn:'01712345678',score:0,time_taken:0,status:1,date:'2040-02-01'}],f)
 const workbook=new ExcelJS.Workbook();await workbook.xlsx.load(Buffer.from(bytes))
 const sheet=workbook.worksheets[0],headers=sheet.getRow(4).values as string[]
 const name=sheet.getCell(5,headers.indexOf('Player Name'))
 expect(name.type).toBe(ExcelJS.ValueType.String)
 expect(name.value).toBe('=1+1')
 expect(sheet.getCell(5,headers.indexOf('Payer')).value).toBe('00123456789')
 const empty=new ExcelJS.Workbook();await empty.xlsx.load(Buffer.from(await createWinnerWorkbook('daily',[],f)))
 expect(empty.worksheets[0].getRow(4).getCell(1).value).toBe('ID')
})
