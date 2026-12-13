import { beforeAll, expect, test } from 'bun:test'
import sql from '../src/db'
import { initDatabaseSchema } from '../scripts/initTestDb'
import { revenueReport } from '../src/analytics/services/revenue'
import { getDailyRevenueReport } from '../src/analytics/services/dailyRevenue'
import { parseReportFilters } from '../src/analytics/filters'
import { providerFact } from '../src/analytics/ingestion'
import { buildReport } from '../src/analytics/reportService'

beforeAll(async () => { await initDatabaseSchema() })

test('provider first-payment flag overrides a late webhook and contradictory date hints', () => {
  const row={id:1,subscription_id:1,subscription_created_date:'2026-10-08',received_local:'2026-10-09T10:00:00',due_date_local:'2026-10-08'}
  expect(providerFact({...row,PayloadJson:JSON.stringify({paymentId:'1',firstPayment:true,amount:40,paymentStatus:'SUCCEEDED_PAYMENT'})})?.kind).toBe('subscription')
  expect(providerFact({...row,PayloadJson:JSON.stringify({paymentId:'1',firstPayment:false,amount:40,paymentStatus:'SUCCEEDED_PAYMENT'})})?.kind).toBe('renewal')
})

test('provider amounts, initial charges, deduplication and Dhaka dates drive revenue without snapshot writes', async () => {
  await sql.begin(async tx => {
    const prefix=`evidence-${Date.now()}`
    const [sub]=await tx`insert into subscription_subscriptions (company_id,"SubscriptionID","subscriptionRequestId","serviceType",amount,"createdAt",created_at,campaign_attribution)
      values (15,1990000000,${prefix},'Tournament',40,'2037-01-01','2037-01-01',${tx.json({event_id:150})}) returning id`
    await tx`insert into webhook_webhook ("subscriptionRequestId","subscriptionId","paymentId","trxId",amount,"firstPayment","paymentStatus","timeStamp","dueDate")
      values (${prefix},1990000000,1990000001,${prefix+'-first'},40,true,'SUCCEEDED_PAYMENT','2037-01-01 00:00','2037-01-01')`
    for (const [paymentId,trxId,amount,firstPayment,status,timeStamp] of [
      [1990000001,prefix+'-first',40,true,'SUCCEEDED_PAYMENT','2036-12-31T18:00:00Z'],
      [1990000002,prefix+'-renew',30,false,'SUCCEEDED_PAYMENT','2037-01-01T02:00:00Z'],
      [1990000003,prefix+'-failed',40,false,'FAILED_PAYMENT','2037-01-01T03:00:00Z'],
      [1990000004,prefix+'-unknown',12,null,'SUCCEEDED_PAYMENT','2037-01-01T04:00:00Z'],
    ]) {
      await tx`insert into subscription_webhook_events ("SubscriptionRequestId","SubscriptionId","PaymentStatus","ReceivedAt","PayloadJson")
        values (${prefix},1990000000,${status},'2037-01-01 10:00',${tx.json({paymentId,trxId,amount,firstPayment,paymentStatus:status,timeStamp})})`
    }
    // A stale cached ledger entry must not override the source amount or kind.
    await tx`insert into analytics_payment_facts (provider,provider_key,provider_payment_id,provider_transaction_id,portal_id,subscription_id,event_id,service_type,kind,status,amount_minor,paid_at,source,source_record,verified)
      values ('bkash',${prefix},'1990000001',${prefix+'-first'},15,${sub.id},150,'Tournament','renewal','succeeded',3000,'2037-01-01 00:00','test',${prefix},true)`
    const f=parseReportFilters({from:'2037-01-01',to:'2037-01-01',q:prefix,event_id:'150'},new Date('2037-01-02T12:00:00+06:00'))
    const report=await revenueReport('overview',f,tx)
    const m=Object.fromEntries(report.metrics.map(x=>[x.key,x.value]))
    expect(m.gross).toBe('7000');expect(m.subscription_payments).toBe('4000');expect(m.renewal_payments).toBe('3000')
    expect(m.payments).toBe(2);expect(m.unclassified_payments).toBe('1200');expect(m.unresolved).toBe(1)
    expect(report.extra?.paymentAmounts).toHaveLength(2)
    expect(report.extra?.eventRevenue).toHaveLength(1)
    expect(report.extra?.eventRevenue[0]).toMatchObject({event_id:150, payments:2, subscription_minor:'4000', renewal_minor:'3000', revenue_minor:'7000'})
    expect(report.series[0].date).toBe('2037-01-01')
    const fastReport=await buildReport('revenue/overview',f,1,tx,true)
    expect(fastReport.metrics.find(m=>m.key==='gross')?.value).toBe('7000')
    expect(fastReport.extra?.daily).toBeNull()
    // Conflicting successful amounts must be reconciled, never chosen arbitrarily.
    for (const amount of [30,40]) await tx`insert into subscription_webhook_events ("SubscriptionRequestId","SubscriptionId","PaymentStatus","ReceivedAt","PayloadJson")
      values (${prefix},1990000000,'SUCCEEDED_PAYMENT','2037-01-01 12:00',${tx.json({paymentId:1990000005,trxId:prefix+'-conflict',amount,firstPayment:false,paymentStatus:'SUCCEEDED_PAYMENT',timeStamp:'2037-01-01T06:00:00Z'})})`
    // This UTC timestamp is tomorrow in Bangladesh and must not enter today's sum.
    await tx`insert into subscription_webhook_events ("SubscriptionRequestId","SubscriptionId","PaymentStatus","ReceivedAt","PayloadJson")
      values (${prefix},1990000000,'SUCCEEDED_PAYMENT','2037-01-02 02:30',${tx.json({paymentId:1990000006,trxId:prefix+'-tomorrow',amount:40,firstPayment:true,paymentStatus:'SUCCEEDED_PAYMENT',timeStamp:'2037-01-01T20:30:00Z'})})`
    const checked=await revenueReport('overview',f,tx)
    expect(checked.metrics.find(m=>m.key==='gross')?.value).toBe('7000')
    expect(checked.metrics.find(m=>m.key==='unresolved')?.value).toBe(2)
    expect(checked.items.find((r:any)=>r.provider_transaction_id===prefix+'-conflict')?.quality).toBe('amount_conflict')
    const gaza=await revenueReport('overview',{...f,eventId:157},tx)
    expect(gaza.metrics.find(m=>m.key==='gross')?.value).toBe('0')
    await tx.unsafe('create temporary table report_dailycharging(id int) on commit drop')
    const [before]=await tx`select count(*) n from report_dailycharging`
    const daily=await getDailyRevenueReport('2037-01-01',150,tx)
    const [after]=await tx`select count(*) n from report_dailycharging`
    expect(daily.kpis.revenue_bdt).toBe(70)
    expect(daily.services.find(s=>s.service_type==='Tournament')?.revenue).toBe(70)
    expect(daily.services.some(s=>s.service_name.includes('গাজা'))).toBe(false)
    expect(after.n).toBe(before.n)
    await tx`delete from analytics_payment_facts where source='test' and source_record=${prefix}`
    await tx`delete from subscription_webhook_events where "SubscriptionRequestId"=${prefix}`
    await tx`delete from webhook_webhook where "subscriptionRequestId"=${prefix}`
    await tx`delete from subscription_subscriptions where id=${sub.id}`
  })
})
