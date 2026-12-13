import {beforeAll,expect,test} from 'bun:test'
import sql from '../src/db'
import {initDatabaseSchema} from '../scripts/initTestDb'
import {winnersReport} from '../src/analytics/services/rewards'
import {parseReportFilters} from '../src/analytics/filters'

beforeAll(async()=>{await initDatabaseSchema()})

test('weekly winners report accurately calculates week-over-week deviation, repeat rates, and top recurring winners',async()=>{
 await sql.begin(async tx=>{
  const prefix=`deviation-${Date.now()}`
  const [userA]=await tx`insert into auth_user(username,first_name) values(${prefix + '-a'},'Player Alpha') returning id`
  const [userB]=await tx`insert into auth_user(username,first_name) values(${prefix + '-b'},'Player Beta') returning id`
  const [userC]=await tx`insert into auth_user(username,first_name) values(${prefix + '-c'},'Player Gamma') returning id`
  const [rule]=await tx`insert into cms_rules(events,company_id,is_event,subscription_service_type) values('Deviation Quiz',15,true,'DevTest') returning id`

  await tx`insert into quizapp_participantdetail(user_id,company_id,name,name_is_custom,updated_at) values
    (${userA.id},15,'Alpha Name',true,'2040-01-01'),
    (${userB.id},15,'Beta Name',true,'2040-01-01'),
    (${userC.id},15,'Gamma Name',true,'2040-01-01')`

  const successfulWeeklyPayments=[
    {user:userA,number:'01700000001',periods:['2040-05-01','2040-05-08']},
    {user:userB,number:'01700000002',periods:['2040-05-01']},
    {user:userC,number:'01700000003',periods:['2040-05-08']},
  ]
  const paymentSubscriptionIds:number[]=[]
  for(const entry of successfulWeeklyPayments){
    const subscriptionId=700000+Number(entry.user.id)
    paymentSubscriptionIds.push(subscriptionId)
    await tx`insert into subscription_subscriptions(user_id,"SubscriptionID",payer,"paymentStatus","serviceType",company_id)
      values(${entry.user.id},${subscriptionId},${entry.number},'SUCCEEDED_PAYMENT','DevTest',15)`
    for(const dueDate of entry.periods)await tx`insert into webhook_webhook("subscriptionId","paymentStatus","dueDate",payer)
      values(${subscriptionId},'SUCCEEDED_PAYMENT',${dueDate}::date,${entry.number})`
  }

  // Week 1: 2040-05-01 to 2040-05-07 (User A and User B win)
  await tx`insert into quizapp_weeklywinnerhistorytemp(user_id,event_id,portal_id,week_start_date,week_end_date,msisdn,payer,serial_no,right_count,time_taken,status) values
    (${userA.id},${rule.id},15,'2040-05-01','2040-05-07','01700000001','01700000001',1,10,60,2),
    (${userB.id},${rule.id},15,'2040-05-01','2040-05-07','01700000002','01700000002',2,9,70,2)`

  // Week 2: 2040-05-08 to 2040-05-14 (User A repeats, User C is new)
  await tx`insert into quizapp_weeklywinnerhistorytemp(user_id,event_id,portal_id,week_start_date,week_end_date,msisdn,payer,serial_no,right_count,time_taken,status) values
    (${userA.id},${rule.id},15,'2040-05-08','2040-05-14','01700000001','01700000001',1,10,55,2),
    (${userC.id},${rule.id},15,'2040-05-08','2040-05-14','01700000003','01700000003',2,9,65,2)`

  const filters=parseReportFilters({from:'2040-05-01',to:'2040-05-15',event_id:String(rule.id)},new Date('2040-05-16T12:00:00+06:00'))
  const report=await winnersReport('weekly',filters,tx)

  // Verify series batches
  expect(report.series).toHaveLength(2)

  // Week 1 has no previous week in data, so both are considered new
  const week1=report.series.find((s:any)=>s.date==='2040-05-01')
  expect(week1).toBeDefined()
  expect(week1.total_unique).toBe(2)
  expect(week1.value).toBe(2) // 2 new
  expect(week1.secondary).toBe(0) // 0 repeat

  // Week 2: User A repeated, User C is new -> 50% deviation
  const week2=report.series.find((s:any)=>s.date==='2040-05-08')
  expect(week2).toBeDefined()
  expect(week2.total_unique).toBe(2)
  expect(week2.value).toBe(1) // 1 new (User C)
  expect(week2.secondary).toBe(1) // 1 repeat (User A)
  expect(week2.deviation_pct).toBe(50)
  expect(week2.repeat_pct).toBe(50)
  expect(week2.first_time_ever).toBe(1) // User C

  // Verify extra summary
  expect(report.extra).toBeDefined()
  expect(report.extra.totalUniqueWinners).toBe(3) // Users A, B, C
  expect(report.extra.totalAwards).toBe(4) // 2 in W1 + 2 in W2
  expect(report.extra.topRepeaters[0]).toMatchObject({
    player_name: 'Alpha Name',
    weeks_won: 2,
    total_awards: 2
  })

  // Verify deviation metrics exist
  const devMetric=report.metrics.find(m=>m.key==='deviation_rate')
  const repMetric=report.metrics.find(m=>m.key==='repeat_rate')
  const uniqMetric=report.metrics.find(m=>m.key==='unique_winners')
  expect(devMetric).toBeDefined()
  expect(devMetric?.unit).toBe('percent')
  expect(repMetric).toBeDefined()
  expect(uniqMetric?.value).toBe(3)

  // Clean up
  await tx`delete from quizapp_weeklywinnerhistorytemp where event_id=${rule.id}`
  for(const subscriptionId of paymentSubscriptionIds){
    await tx`delete from webhook_webhook where "subscriptionId"=${subscriptionId}`
    await tx`delete from subscription_subscriptions where "SubscriptionID"=${subscriptionId}`
  }
  await tx`delete from quizapp_participantdetail where user_id in (${userA.id},${userB.id},${userC.id})`
  await tx`delete from cms_rules where id=${rule.id}`
  await tx`delete from auth_user where id in (${userA.id},${userB.id},${userC.id})`
 })
})
