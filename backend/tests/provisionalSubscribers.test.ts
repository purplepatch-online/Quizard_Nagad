import {beforeAll,expect,test} from 'bun:test'
import sql from '../src/db'
import {initDatabaseSchema} from '../scripts/initTestDb'
import {subscriptionCtes,provisionalSubscriberCount} from '../src/analytics/subscriptions'
import {parseReportFilters} from '../src/analytics/filters'
beforeAll(async()=>{await initDatabaseSchema()})

test('provisional users are distinct registered users without positive agreement payments by range end',async()=>{
 await sql.begin(async tx=>{
  const prefix=`provisional-${Date.now()}`
  const ids:number[]=[]
  const subs:any[]=[]
  for(let i=0;i<11;i++){
   const [u]=await tx`insert into auth_user(username) values(${prefix+'-'+i}) returning id`
   ids.push(u.id)
   const [s]=await tx`insert into subscription_subscriptions(user_id,company_id,"serviceType",status,active,expired,created_at,"SubscriptionID","subscriptionRequestId",amount,"createdAt")
    values(${u.id},${i===8?18:15},'Daily',${i===5?'PENDING':i===6?'CANCELLED':i===1?'SUCCEEDED':'REGISTERED'},true,${i===9},'2038-01-02 09:00',${1980000000+i},${prefix+'-'+i},30,${i===10?'2037-12-01':null}) returning id`
   subs.push(s)
  }
  // One user with two unpaid agreements must still count once.
  await tx`insert into subscription_subscriptions(user_id,company_id,"serviceType",status,active,expired,created_at,"SubscriptionID",amount)
    values(${ids[0]},15,'Sports','REGISTERED',true,false,'2038-01-02 10:00',1980000011,30)`
  for(const [i,amount,status,at] of [[1,30,'FAILED_PAYMENT','2038-01-02T04:00:00Z'],[2,30,'SUCCEEDED_PAYMENT','2038-01-02T04:00:00Z'],[7,0,'SUCCEEDED_PAYMENT','2038-01-02T04:00:00Z'],[0,30,'SUCCEEDED_PAYMENT','2038-01-02T20:00:00Z']] as const){
   await tx`insert into subscription_webhook_events("SubscriptionId","SubscriptionRequestId","PaymentStatus","ReceivedAt","PayloadJson")
    values(${1980000000+i},${prefix+'-'+i},${status},'2038-01-03',${tx.json({amount,paymentStatus:status,timeStamp:at})})`
  }
  await tx`insert into webhook_webhook("subscriptionId",amount,"paymentStatus","timeStamp") values(1980000003,30,'SUCCEEDED_PAYMENT','2038-01-02 12:00')`
  await tx`insert into analytics_payment_facts(provider,provider_key,portal_id,subscription_id,kind,status,amount_minor,currency,paid_at,verified,source,source_record)
   values('bkash',${prefix},15,${subs[4].id},'subscription','succeeded',3000,'BDT','2038-01-02 12:00',true,'test',${prefix})`
  const f=parseReportFilters({from:'2038-01-02',to:'2038-01-02'},new Date('2038-01-03T12:00:00+06:00'))
  const [r]=await tx`with ${subscriptionCtes()} select (${provisionalSubscriberCount(f)}) as count`
  expect(r.count).toBe(3) // users 0, 1 and 7; future Dhaka payment does not change the earlier day.
  const [single]=await tx`with ${subscriptionCtes()} select (${provisionalSubscriberCount({...f,userId:ids[2]})}) as count`
  expect(single.count).toBe(0)
  const [sports]=await tx`with ${subscriptionCtes()} select (${provisionalSubscriberCount({...f,eventId:75})}) as count`
  expect(sports.count).toBe(1)
  const [outside]=await tx`with ${subscriptionCtes()} select (${provisionalSubscriberCount({...f,from:'2038-01-01',to:'2038-01-01'})}) as count`
  expect(outside.count).toBe(0)
  await tx`delete from analytics_payment_facts where provider_key=${prefix}`
  await tx`delete from subscription_webhook_events where "SubscriptionRequestId" like ${prefix+'%'}`
  await tx`delete from webhook_webhook where "subscriptionId"=1980000003`
  await tx`delete from subscription_subscriptions where user_id=any(${ids})`
  await tx`delete from auth_user where id=any(${ids})`
 })
})
