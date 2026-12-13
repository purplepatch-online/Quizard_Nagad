import { beforeAll, expect, test } from 'bun:test'
import ExcelJS from 'exceljs'
import sql from '../src/db'
import { initDatabaseSchema } from '../scripts/initTestDb'
import { getDailyRevenueReport, renderDailyRevenueEmailHtml } from '../src/analytics/services/dailyRevenue'
import { createDailyRevenueWorkbook } from '../src/analytics/revenueExport'

beforeAll(initDatabaseSchema)

test('daily report rejects reversed ranges rather than returning misleading zeros', async () => {
  await expect(getDailyRevenueReport('2041-01-03', null, sql, 15, '2041-01-01')).rejects.toThrow('Invalid Bangladesh report date')
})

test('daily report joins independent daily activity and payments, including string-encoded callbacks and shared services', async () => {
  const rollback = new Error('rollback daily revenue fixtures')
  try {
    await sql.begin(async tx => {
      await tx.unsafe('set local search_path=pg_temp,public')
      for (const table of ['auth_user','cms_rules','quizapp_quizplaysummery','subscription_subscriptions',
        'webhook_webhook','subscription_webhook_events','analytics_payment_facts','quizapp_referdetails','quizapp_redeemdetails']) {
        await tx.unsafe(`create temporary table ${table} (like public.${table} including defaults) on commit drop`)
      }
      await tx`insert into auth_user (id,username,is_staff,is_superuser,date_joined) values
        (800001,'1710000001',false,false,'2041-01-01'),(800002,'1710000002',false,false,'2041-01-02')`
      await tx`insert into cms_rules (id,company_id,events,subscription_service_type,is_event,status) values
        (800001,15,'Quiz A','Shared',true,'active'),(800002,15,'Quiz B','Shared',true,'active'),
        (800003,15,'Activity Only','Other',true,'inactive')`
      await tx`insert into quizapp_quizplaysummery (user_id,msisdn,event_id,portal_id,date,is_valid,question_count,right_count,time_taken) values
        (800001,'01710000001',800001,15,'2041-01-01',true,10,4,10),
        (800001,'8801710000001',800002,15,'2041-01-01',true,10,6,20),
        (800002,'01710000002',800002,15,'2041-01-01',true,10,8,30),
        (800002,'01710000002',800002,15,'2041-01-01',false,10,10,10),
        (800002,'01710000002',800003,15,'2041-01-02',true,10,5,15),
        (800001,'01710000001',800001,15,'2041-01-02',true,20,18,40),
        (800002,'01710000002',800003,18,'2041-01-02',true,10,10,1)`
      await tx`insert into subscription_subscriptions (id,user_id,company_id,"SubscriptionID","subscriptionRequestId","serviceType",campaign_id,"createdAt",created_at,status,"cancelledTime") values
        (800001,800001,15,1800000001,'daily-accuracy-1','Shared',1,'2041-01-01','2041-01-01','CANCELLED','2041-01-02'),
        (800002,800002,15,1800000002,'daily-accuracy-2','Shared',2,'2041-01-01','2041-01-01','ACTIVE',null)`
      await tx`insert into quizapp_referdetails (referee_id,referral_user_id,portal_id,created_at) values (800002,800001,15,'2040-12-31'),(800001,800002,15,'2041-01-02')`
      // Duplicate legacy/new referral links must not double referral growth.
      await tx`insert into quizapp_redeemdetails (referee_id,referral_user_id,portal_id,created_at) values (800001,800002,15,'2041-01-02')`
      // A delayed UTC callback is Jan 1 in Bangladesh; duplicate provider evidence must count once.
      await tx`insert into webhook_webhook ("subscriptionRequestId","subscriptionId","paymentId","trxId",amount,"firstPayment","paymentStatus","timeStamp")
        values ('daily-accuracy-1',1800000001,1800000011,'daily-accuracy-t1',20,false,'SUCCEEDED_PAYMENT','2041-01-01 00:30')`
      for (const p of [
        {request:'daily-accuracy-1',sub:1800000001,id:1800000011,trx:'daily-accuracy-t1',amount:20,first:false,status:'SUCCEEDED_PAYMENT',time:'2040-12-31T18:30:00Z'},
        {request:'daily-accuracy-1',sub:1800000001,id:1800000012,trx:'daily-accuracy-t2',amount:30,first:false,status:'SUCCEEDED_PAYMENT',time:'2041-01-02T10:00:00+06:00'},
        {request:'daily-accuracy-2',sub:1800000002,id:1800000013,trx:'daily-accuracy-t3',amount:15,first:true,status:'SUCCEEDED_PAYMENT',time:'2041-01-02T11:00:00+06:00'},
        {request:'daily-accuracy-1',sub:1800000001,id:1800000014,trx:'daily-accuracy-t4',amount:99,first:false,status:'FAILED_PAYMENT',time:'2041-01-02T11:00:00+06:00'},
      ]) {
        const payload=JSON.stringify({subscriptionRequestId:p.request,subscriptionId:p.sub,paymentId:p.id,trxId:p.trx,amount:p.amount,firstPayment:p.first,paymentStatus:p.status,timeStamp:p.time})
        // Models the JSON-string root found in the actual newer callbacks.
        await tx`insert into subscription_webhook_events ("SubscriptionRequestId","SubscriptionId","PaymentId","TransactionId","PaymentStatus","ReceivedAt","PayloadJson")
          values (${p.request},${p.sub},${p.id},${p.trx},${p.status},'2041-01-03',${tx.json(payload)})`
      }
      const report=await getDailyRevenueReport('2041-01-01',null,tx,15,'2041-01-02')
      expect(report.services).toHaveLength(3)
      expect(report.kpis).toMatchObject({revenue_bdt:65,total_charging:3,subscribed_user:2,renewal_charging:1,renew_failed_payment:1,registered_user:2})
      expect(report.services.find(r=>r.date==='2041-01-01')).toMatchObject({service_type:'Shared',active_players:2,completed_rounds:3,
        correct_answers:18,total_questions:30,accuracy_pct:60,average_score:6,average_round_seconds:20,
        revenue:20,new_paid_subscriptions:1,current_campaign_new_paid_subscriptions:1,referral_new_paid_subscriptions:1})
      expect(report.services.find(r=>r.date==='2041-01-02' && r.service_type==='Shared')).toMatchObject({active_players:1,revenue:45,
        new_paid_subscriptions:1,previous_campaign_new_paid_subscriptions:1,renewal_charging:1,referral_new_paid_subscriptions:1,referral_growth:1,cancellations:1,exposed_agreements:2,unsubscribe_rate_pct:50})
      expect(report.services.find(r=>r.service_type==='Other')).toMatchObject({active_players:1,completed_rounds:1,revenue:0,accuracy_pct:50})
      expect(report.kpis.subscribe_churn).toBe(1)
      expect(report.kpis.subscribe_churn).toBe(report.services.reduce((n,r)=>n+(r.cancellations||0),0))
      expect(renderDailyRevenueEmailHtml(report)).toContain('<th>Unsubscribe Count</th>')
      const accumulated=report.accumulated_services!
      expect(accumulated).toHaveLength(2)
      expect(accumulated.find(r=>r.service_type==='Shared')).toMatchObject({date:'2041-01-01 to 2041-01-02',
        active_players:2,active_player_days:3,completed_rounds:4,total_charging:3,revenue:65,accuracy_pct:72,average_score:9,average_round_seconds:25,referral_growth:1,unsubscribe_rate_pct:50})
      expect(accumulated.find(r=>r.service_type==='Other')).toMatchObject({active_players:1,completed_rounds:1,revenue:0})
      const filtered=await getDailyRevenueReport('2041-01-01',800003,tx,15,'2041-01-02')
      expect(filtered.kpis.revenue_bdt).toBe(0)
      expect(filtered.services).toHaveLength(1)
      const bytes=await createDailyRevenueWorkbook(report.services,{from:'2041-01-01',to:'2041-01-02',portal:15,portalName:'Quizard'})
      const workbook=new ExcelJS.Workbook()
      await workbook.xlsx.load(Buffer.from(bytes))
      const sheet=workbook.worksheets[0]!
      expect(sheet.rowCount).toBe(7)
      const headers=sheet.getRow(4).values as any[]
      const scoreColumn=headers.indexOf('Average Score')
      const dateColumn=headers.indexOf('Date')
      const values=sheet.getRow(7)
      expect(values.getCell(dateColumn).value).toBe('2041-01-01')
      expect(values.getCell(scoreColumn).value).toBe(6)
      // A prior successful receipt outside the selected range means this is not a new paid agreement,
      // even if a provider flags a later payment as first. Cash totals must remain unchanged.
      const [earlier] = await tx`insert into webhook_webhook ("subscriptionRequestId","subscriptionId","paymentId","trxId",amount,"firstPayment","paymentStatus","timeStamp")
        values ('daily-accuracy-1',1800000001,1800000099,'daily-accuracy-earlier',20,true,'SUCCEEDED_PAYMENT','2040-12-31 10:00') returning id`
      const withHistory=await getDailyRevenueReport('2041-01-01',null,tx,15,'2041-01-02')
      expect(withHistory.kpis).toMatchObject({subscribed_user:1,renewal_charging:2,total_charging:3,revenue_bdt:65})
      await tx`delete from webhook_webhook where id=${earlier.id}`
      const accumulatedBytes=await createDailyRevenueWorkbook(accumulated,{from:'2041-01-01',to:'2041-01-02',portal:15,portalName:'Quizard'})
      const accumulatedWorkbook=new ExcelJS.Workbook()
      await accumulatedWorkbook.xlsx.load(Buffer.from(accumulatedBytes))
      const accumulatedSheet=accumulatedWorkbook.worksheets[0]!
      expect(accumulatedSheet.rowCount).toBe(6)
      expect(accumulatedSheet.getRow(5).getCell(1).value).toBe('2041-01-01 to 2041-01-02')
      // Missing subscription cancellation dates fall back to cancellation callbacks, deduplicated.
      // Historical undated cancellations and initialized checkout IDs must not inflate the exposed base.
      await tx`update subscription_subscriptions set "cancelledTime"=null where id=800001`
      await tx`insert into subscription_subscriptions (id,user_id,company_id,"SubscriptionID","subscriptionRequestId","serviceType",created_at,status)
        values (800004,800004,15,1800000004,'daily-accuracy-unfinished','Shared','2041-01-01','INITIALIZED'),
          (800005,800005,15,1800000005,'daily-accuracy-undated','Shared','2041-01-01','CANCELLED')`
      for (let replay=0; replay<2; replay++) await tx`insert into subscription_webhook_events ("SubscriptionRequestId","SubscriptionId","SubscriptionStatus","ReceivedAt","PayloadJson")
        values ('daily-accuracy-1',1800000001,'CANCELLED','2041-01-02',${tx.json({subscriptionStatus:'CANCELLED'})})`
      const cancellationFallback=await getDailyRevenueReport('2041-01-01',null,tx,15,'2041-01-02')
      expect(cancellationFallback.services.find(r=>r.date==='2041-01-02' && r.service_type==='Shared')).toMatchObject({cancellations:1,exposed_agreements:2,unsubscribe_rate_pct:50})
      expect(cancellationFallback.accumulated_services?.find(r=>r.service_type==='Shared')).toMatchObject({unsubscribe_rate_pct:50,referral_growth:1})
      // Changing only attribution never changes confirmed cash or whether the agreement is newly paid.
      await tx`update subscription_subscriptions set campaign_id=null where id=800002`
      const organic=await getDailyRevenueReport('2041-01-01',null,tx,15,'2041-01-02')
      expect(organic.services.find(r=>r.date==='2041-01-02' && r.service_type==='Shared')).toMatchObject({new_paid_subscriptions:1,organic_new_paid_subscriptions:1,previous_campaign_new_paid_subscriptions:0})
      expect(organic.kpis.revenue_bdt).toBe(65)
      throw rollback
    })
  } catch (error) {
    if (error!==rollback) throw error
  }
})
