import { beforeAll,expect,test } from 'bun:test'
import sql from '../src/db'
import { initDatabaseSchema } from '../scripts/initTestDb'
import { campaignRowsQuery } from '../src/analytics/services/activity'
import { parseReportFilters } from '../src/analytics/filters'
import { renderAnalyticsEmail } from '../src/analytics/reportEmails'
beforeAll(initDatabaseSchema)

test('campaign report uses exact in-period receipts, no guesses, and cancellation dates; email includes the requested columns',async()=>{
 const rollback=Error('rollback campaign evidence')
 try{await sql.begin(async tx=>{
  await tx.unsafe('set local search_path=pg_temp,public')
  for(const table of ['campaign_campaign','campaign_adnetwork','campaign_visits','report_activitylog','subscription_subscriptions','subscription_webhook_events','webhook_webhook','analytics_payment_facts','cms_rules']){
   await tx.unsafe(`create temporary table ${table} (like public.${table} including defaults) on commit drop`)
  }
  await tx`insert into campaign_adnetwork(id,name) values(900001,'Verified Vendor')`
  await tx`insert into campaign_campaign(id,name,service,company_id,vendor_id,lookback_days) values(900001,'New Cohort',15,15,900001,7),(900002,'Previous Cohort',15,15,900001,14)`
  await tx`insert into campaign_visits(id,session_id,campaign_id,user_id,is_registration,created_at) values(gen_random_uuid(),gen_random_uuid(),900001,900001,true,'2026-10-28')`
  await tx`insert into subscription_subscriptions(id,user_id,company_id,campaign_id,"SubscriptionID","subscriptionRequestId","serviceType",created_at,"createdAt",status,"cancelledTime") values
    (900001,900001,15,900001,1900000001,'report-new','BCS','2026-10-28','2026-10-28','CANCELLED','2026-10-29'),
    (900002,900002,15,900002,1900000002,'report-prior','BCS','2026-10-27','2026-10-27','CANCELLED','2026-10-28 12:00')`
  const payload={paymentId:1900000012,trxId:'report-prior-charge',amount:35,firstPayment:false,paymentStatus:'SUCCEEDED_PAYMENT',timeStamp:'2026-10-28T04:00:00Z'}
  for(let replay=0;replay<2;replay++)await tx`insert into subscription_webhook_events("SubscriptionRequestId","SubscriptionId","PaymentStatus","ReceivedAt","PayloadJson")
    values('report-prior',1900000002,'SUCCEEDED_PAYMENT','2026-10-28 10:00',${tx.json(JSON.stringify(payload))})`
  // Future success cannot mark yesterday's checkout paid, even with the same user/campaign.
  await tx`insert into subscription_webhook_events("SubscriptionRequestId","SubscriptionId","PaymentStatus","ReceivedAt","PayloadJson")
    values('report-new',1900000001,'SUCCEEDED_PAYMENT','2026-10-29',${tx.json({paymentId:1900000011,trxId:'future',amount:40,firstPayment:true,timeStamp:'2026-10-29T01:00:00+06:00'})})`
  // Missing amount must never become an invented 30 BDT payment.
  await tx`insert into subscription_webhook_events("SubscriptionRequestId","SubscriptionId","PaymentStatus","ReceivedAt","PayloadJson")
    values('report-new',1900000001,'SUCCEEDED_PAYMENT','2026-10-28',${tx.json({paymentId:1900000013,trxId:'unknown-amount',firstPayment:true,timeStamp:'2026-10-28T02:00:00+06:00'})})`
  const f=parseReportFilters({from:'2026-10-28',to:'2026-10-28'})
  const rows=await tx`select * from (${campaignRowsQuery(f)}) r`
  expect(rows.find(r=>String(r.campaign_id)==='900001')).toMatchObject({subscriptions:1,paid_subscriptions:0,total_paid_subscriptions:0,churn:0})
  expect(rows.find(r=>String(r.campaign_id)==='900002')).toMatchObject({subscriptions:0,previous_paid_subscriptions:1,total_paid_subscriptions:1,churn:1})
  expect(Number(rows.find(r=>String(r.campaign_id)==='900002')?.total_revenue_bdt)).toBe(35)
  const email=await renderAnalyticsEmail('campaign','2026-10-28','2026-10-28',{},tx)
  for(const header of ['Campaign Name','Vendor Name','Landing page visitor','Click on Registration','Registration','Subscription','Paid Subscriptions','Unsubscribe','Success Rate','Postback','Lookback'])expect(email.html).toContain(`>${header}</th>`)
  expect(email.html).toContain('This Email is sent from Quizard')
  expect(email.html).toContain('Previous Cohort')
  throw rollback
 })}catch(e){if(e!==rollback)throw e}
})
