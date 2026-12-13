import postgres from 'postgres'
import {test,expect} from 'bun:test'
import sql from '../src/db'
import {parseReportFilters} from '../src/analytics/filters'
import {normalizeReportPath} from '../src/analytics/catalog'
import {subscriptionReport} from '../src/analytics/services/activity'
import {gameplayReport,retentionReport} from '../src/analytics/services/gameplay'
import {usersReport} from '../src/analytics/services/users'
import {insertPaymentFacts,providerFact} from '../src/analytics/ingestion'
import {revenueReport} from '../src/analytics/services/revenue'

const now=new Date('2026-10-12T12:00:00+06:00')
test('section links resolve to registered reports and subscription defaults are today–today in Dhaka',()=>{
 expect(['overview','revenue','subscriptions','gameplay','retention'].map(normalizeReportPath)).toEqual(['overview','revenue/overview','subscriptions/overview','gameplay/overview','retention/activity'])
 expect(parseReportFilters({},now,1)).toMatchObject({from:'2026-10-12',to:'2026-10-12'})
 expect(parseReportFilters({from:'2026-10-05',to:'2026-10-11'},now,1)).toMatchObject({from:'2026-10-05',to:'2026-10-11'})
 expect(()=>parseReportFilters({from:'2026-10-13',to:'2026-10-12'},now,1)).toThrow()
 expect(()=>parseReportFilters({portal_id:'18'},now,1)).toThrow()
})

test('subscriptions count unique first observed payers, exclude renewals from new users, and preserve imported entitlements',async()=>{
 await sql.begin(async tx=>{
  await tx.unsafe(`
   create temporary table auth_user(id int,username text,is_staff boolean default false,is_superuser boolean default false,first_name text,rating int default 20,rating_band text default 'Thinker',date_joined timestamp,is_active boolean default true) on commit drop;
   create temporary table quizapp_participantdetail(id int,user_id int,company_id int,name text) on commit drop;
   create temporary table cms_rules(id int,company_id int,is_event boolean,events text,subscription_service_type text,subscription_price numeric,subscription_currency text,subscription_frequency text) on commit drop;
   create temporary table subscription_subscriptions(id int,user_id int,payer text,company_id int,"serviceType" text,status text,active boolean,expired boolean,created_at timestamp,amount numeric,"paymentStatus" text) on commit drop;
   create temporary table analytics_payment_facts(id int,user_id int,provider_key text,status text,kind text,paid_at timestamp,service_type text,amount_minor numeric) on commit drop;
   insert into auth_user(id,username,date_joined) values(1,'1710000001','2026-09-01'),(2,'1710000002','2026-10-12'),(3,'1710000003','2026-09-02');
   insert into cms_rules values(34,15,true,'ইসলামিক কুইজ','Daily',30,'BDT','WEEKLY'),(75,15,true,'স্পোর্টস কুইজ','Sports',40,'BDT','WEEKLY');
   insert into subscription_subscriptions values
    (1,1,'1710000001',15,'Daily','SUCCEEDED',true,false,'2026-09-01',30,'SUCCEEDED_PAYMENT'),
    (2,2,'1710000002',15,'Daily','SUCCEEDED',true,false,'2026-10-12 09:00',30,'SUCCEEDED_PAYMENT'),
    (3,2,'1710000002',15,'Sports','SUCCEEDED',true,false,'2026-10-12 10:00',40,'SUCCEEDED_PAYMENT'),
    (4,2,'1710000002',15,'Daily','PENDING',false,false,'2026-10-12 11:00',30,'PENDING'),
    (5,null,'8801710000003',15,'Daily','SUCCEEDED',false,false,'2026-09-02',30,'SUCCEEDED_PAYMENT'),
    (6,3,'1710000003',18,'Sports','SUCCEEDED',true,false,'2026-10-12',40,'SUCCEEDED_PAYMENT');
   insert into analytics_payment_facts values
    (1,1,'first-1','succeeded','first_payment','2026-09-01','Daily',3000),
    (2,1,'renewal-1','succeeded','renewal','2026-10-12 08:00','Daily',3000),
    (3,1,'renewal-2','succeeded','renewal','2026-10-12 09:00','Daily',3000),
    (4,2,'first-2','succeeded','first_payment','2026-10-12 10:00','Daily',3000),
    (5,2,'sports-2','succeeded','first_payment','2026-10-12 11:00','Sports',4000),
    (6,3,'future','succeeded','first_payment','2026-10-13 00:00','Daily',3000);
  `)
  await tx.unsafe('alter table analytics_payment_facts add column portal_id int default 15, add column verified boolean default true, add column subscription_id bigint')
  await tx.unsafe('alter table subscription_subscriptions add column "SubscriptionID" bigint, add column "subscriptionRequestId" text, add column "createdAt" timestamp')
  const f=parseReportFilters({},now,1),r=await subscriptionReport('overview',f,tx)
  const values=Object.fromEntries(r.metrics.map(m=>[m.key,m.value]))
  expect(values.active_subscribers).toBe(3)
  expect(values.total_subscriber_accounts).toBe(3)
  expect(values.new_subscribers).toBe(1)
  expect(values.repeat_payers).toBe(2)
  expect(values.new_records).toBe(3)
  expect(r.items.find(x=>x.service==='daily')?.quizzes).toContain('ইসলামিক কুইজ (Event ID 34)')
  expect(r.items.find(x=>x.service==='daily')?.current_offers).toContain('30')
  const sports=await subscriptionReport('overview',{...f,eventId:75},tx)
  expect(sports.items).toHaveLength(1)
  expect(sports.metrics.find(m=>m.key==='active_subscribers')?.value).toBe(1)
  await tx`insert into subscription_subscriptions values(7,2,'1710000002',15,'Daily','CANCELLED',true,false,'2026-10-12 12:00',30,'SUCCEEDED_PAYMENT')`
  const cancelled=await subscriptionReport('overview',f,tx)
  expect(cancelled.items.find(x=>x.service==='daily')?.active_accounts).toBe(2)
 })
})

test('provider retries deduplicate payment aliases and cannot overwrite a confirmed amount',async()=>{
 await sql.begin(async tx=>{
  await tx.unsafe(`create temporary table analytics_payment_facts(id bigserial primary key,provider text,provider_key text unique,provider_payment_id text,provider_transaction_id text,user_id bigint,portal_id int,event_id bigint,subscription_id bigint,service_type text,campaign_id bigint,rule_version_id bigint,kind text,status text,amount_minor numeric,currency char(3),paid_at timestamp,source text,source_record text,verified boolean,amount_source text,original_payment_key text,quality text) on commit drop`)
  const fact={provider:'bkash',provider_key:'bkash:payment:123',provider_payment_id:'123',provider_transaction_id:null,user_id:1,portal_id:15,event_id:34,subscription_id:1,service_type:'Daily',campaign_id:null,rule_version_id:null,kind:'unknown',status:'failed',amount_minor:null,currency:'BDT',paid_at:'2026-10-12T09:00:00',source:'webhook',source_record:'1',verified:false,amount_source:null,original_payment_key:null,quality:'unknown_amount'}
  await insertPaymentFacts([fact],tx)
  await insertPaymentFacts([{...fact,provider_key:'bkash:trx:ABC',provider_transaction_id:'ABC',status:'succeeded',amount_minor:'3000',verified:true,quality:'complete'},{...fact,provider_key:'bkash:trx:ABC',provider_transaction_id:'ABC',status:'succeeded',amount_minor:'3000',verified:true,quality:'complete'}],tx)
  expect((await tx`select count(*)::int as n from analytics_payment_facts`)[0].n).toBe(1)
  await insertPaymentFacts([{...fact,status:'succeeded',amount_minor:'9999',verified:true}],tx)
  const saved=(await tx`select status,amount_minor::text,quality from analytics_payment_facts`)[0]
  expect(saved.status).toBe('succeeded');expect(saved.amount_minor).toBe('3000');expect(saved.quality).toBe('amount_conflict')
  await insertPaymentFacts([fact],tx)
  expect((await tx`select status from analytics_payment_facts`)[0].status).toBe('succeeded')
 })
})

test('bKash subscription webhook payments are classified as subscription or renewal from firstPayment',()=>{
 const base={PayloadJson:'{"paymentId":"P1","trxId":"T1","paymentStatus":"SUCCEEDED_PAYMENT","paidAmount":"40.00"}',PaymentId:1,TransactionId:'T1',PaymentStatus:'SUCCEEDED_PAYMENT',ProcessedAt:'2026-10-12T10:00:00',subscription_id:99,user_id:7,service_type:'Weekly',event_id:34,received_local:'2026-10-12T10:00:00'}
 expect(providerFact({...base,PayloadJson:JSON.stringify({paymentId:'P1',trxId:'T1',paymentStatus:'SUCCEEDED_PAYMENT',paidAmount:'40.00',firstPayment:true})})?.kind).toBe('subscription')
 expect(providerFact({...base,PayloadJson:JSON.stringify({paymentId:'P2',trxId:'T2',paymentStatus:'SUCCEEDED_PAYMENT',paidAmount:'40.00',firstPayment:false})})?.kind).toBe('renewal')
 expect(providerFact({...base,PayloadJson:JSON.stringify({paymentId:'P3',trxId:'T3',paymentStatus:'SUCCEEDED_PAYMENT',paidAmount:'40.00'})})?.kind).toBe('unknown')
})

test('revenue sums only verified successful subscription and renewal payments in the date scope',async()=>{
 const database=postgres({...sql.options,max:1,prepare:false})
 try {
 await database.begin(async tx=>{
  await tx.unsafe(`create temporary table analytics_payment_facts(id int,provider text,provider_payment_id text,provider_transaction_id text,user_id bigint,event_id bigint,service_type text,kind text,status text,amount_minor numeric,currency char(3),paid_at timestamp,verified boolean,source text,quality text,original_payment_key text,portal_id int,campaign_id bigint,vendor_id bigint,provider_key text) on commit drop`)
  await tx.unsafe(`insert into analytics_payment_facts values
   (1,'bkash','p1','t1',1,34,'Daily','subscription','succeeded',3000,'BDT','2026-10-12 09:00',true,'webhook','complete',null,15,null,null,'k1'),
   (2,'bkash','p2','t2',2,34,'Daily','renewal','succeeded',1500,'BDT','2026-10-12 10:00',true,'webhook','complete',null,15,null,null,'k2'),
   (3,'bkash','p3','t3',3,34,'Daily','unknown','succeeded',700,'BDT','2026-10-12 11:00',true,'webhook','complete',null,15,null,null,'k3'),
   (4,'bkash','p4','t4',4,34,'Daily','one_time','succeeded',999,'BDT','2026-10-12 11:00',true,'checkout','complete',null,15,null,null,'k4'),
   (5,'bkash','p5','t5',1,34,'Daily','renewal','failed',600,'BDT','2026-10-12 11:00',true,'webhook','complete',null,15,null,null,'k5'),
   (6,'bkash','p6','t6',1,34,'Daily','refund','succeeded',500,'BDT','2026-10-12 12:00',true,'webhook','complete',null,15,null,null,'k6')`)
  await tx.unsafe('alter table analytics_payment_facts add column subscription_id bigint, add column source_record text, add column amount_source text')
  const report=await revenueReport('overview' ,parseReportFilters({from:'2026-10-12',to:'2026-10-12'},now,1),tx)
  const values=Object.fromEntries(report.metrics.map(m=>[m.key,m.value]))
  expect(values.gross).toBe('4500')
  expect(values.subscription_payments).toBe('3000')
  expect(values.renewal_payments).toBe('1500')
  expect(values.payments).toBe(2)
  expect(values.paying_users).toBe(2)
  expect(values.refunds).toBe('500')
 })
 } finally { await database.end() }
})

test('subscription summary filters exclude meaningless pagination while preserving date and quiz scope',async()=>{
 const {canonicalReportFilters,filterSupport}=await import('../src/analytics/reportService')
 const f=parseReportFilters({from:'2026-10-05',to:'2026-10-11',event_id:'75',page:'8',page_size:'100',sort:'rating',order:'asc',group_by:'month',compare:'previous_period'},now)
 const canonical=canonicalReportFilters('subscriptions/overview',f)
 expect(canonical).toMatchObject({from:'2026-10-05',to:'2026-10-11',eventId:75,compare:true,page:1,pageSize:25,sort:'date',order:'desc',groupBy:'day'})
 expect(filterSupport('subscriptions/overview')).toEqual(['from','to','event_id','compare'])
 expect(filterSupport('subscriptions/changes')).toContain('page_size')
 expect(canonicalReportFilters('revenue/transactions',f)).toBe(f)
})
