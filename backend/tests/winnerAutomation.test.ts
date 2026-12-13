import { expect, test } from 'bun:test'
import type { Sql } from 'postgres'
import sql from '../src/db'
import { runDailyWinnerJob } from '../src/jobs/dailyWinnerJob'
import { runWeeklyWinnerJob } from '../src/jobs/weeklyWinnerJob'
import { isWinnerJobDue, runWinnerJobOnce } from '../src/jobs/winnerSchedulerPolicy'

test('daily and weekly automatic publication preserves admin decisions and is idempotent', async () => {
  // All job queries are executed on this transaction's temporary fixtures.
  await sql.begin(async tx => {
    await tx.unsafe(`
      create temporary table cms_rules (
        id bigint, question_set varchar, allocated_time int
      ) on commit drop;
      insert into cms_rules values (34, '60', 180);
      create temporary table quizapp_quizplaysummery (
        id int, user_id int, msisdn text, event_id int, portal_id int, category text,
        right_count int, time_taken int, created_at timestamp, date date,
        is_valid boolean, payer text, "serviceType" text
      ) on commit drop;
      create temporary table subscription_subscriptions (
        id int, user_id int, payer text, "paymentStatus" text, updated_at timestamp
      ) on commit drop;
      create temporary table quizapp_dailywinnerhistorytemp (
        id bigint generated always as identity, msisdn text, payer text, event_id int,
        service_type text, category text, right_count int, time_taken int, serial_no int,
        user_id int, subscription_id int, webhook_id int, date date, status int,
        created_at timestamp, updated_at timestamp, portal_id int, legacy_published boolean default false
      ) on commit drop;
      create temporary table quizapp_weeklywinnerhistorytemp (
        id bigint generated always as identity, msisdn text, payer text, event_id int,
        service_type text, category text, right_count int, time_taken int, serial_no int,
        user_id int, status int, week_start_date date, week_end_date date,
        portal_id int, created_at timestamp, legacy_published boolean default false
      ) on commit drop;
      insert into quizapp_quizplaysummery values
        (1,1,'1710000001',34,15,'40',44,60,'2026-10-06 12:00','2026-10-06',true,null,'Daily'),
        (2,2,'1710000002',34,15,'40',44,50,'2026-10-06 12:01','2026-10-06',true,null,'Daily'),
        (3,3,'1710000003',34,15,'40',59,10,'2026-10-06 12:02','2026-10-06',true,null,'Daily'),
        (4,2,'1710000002',34,15,'40',10,30,'2026-10-06 12:03','2026-10-06',true,null,'Daily');
      insert into subscription_subscriptions values
        (1,1,'1710000001','SUCCEEDED_PAYMENT','2026-10-05 12:00'),
        (2,2,'1710000002','SUCCEEDED_PAYMENT','2026-10-05 12:00'),
        (3,3,'1710000003','SUCCEEDED_PAYMENT','2026-10-05 12:00');
      insert into quizapp_dailywinnerhistorytemp (msisdn,user_id,event_id,portal_id,date,status)
        values ('1710000003',3,34,15,'2026-10-06',-1);
      insert into quizapp_weeklywinnerhistorytemp (msisdn,user_id,event_id,portal_id,week_start_date,week_end_date,status)
        values ('1710000003',3,34,15,'2026-10-01','2026-10-07',0);
    `)
    const database = { begin: (work: any) => tx.savepoint(work) } as unknown as Pick<Sql, 'begin'>
    const daily = { date: '2026-10-06', eventIds: [34], portalId: 15, limit: 2 }
    await runDailyWinnerJob(daily, database)
    const preview = await tx`select user_id, right_count, serial_no, status from quizapp_dailywinnerhistorytemp where status=1 order by serial_no`
    expect(preview.map(row => [row.user_id, row.right_count, row.serial_no, row.status])).toEqual([[2,44,1,1],[1,44,2,1]])
    const preserved = (await tx`update quizapp_dailywinnerhistorytemp set status=3 where user_id=1 returning id`)[0].id
    await runDailyWinnerJob({ ...daily, autoApprove: true }, database)
    await runDailyWinnerJob({ ...daily, autoApprove: true }, database)
    const published = await tx`select id,user_id,status from quizapp_dailywinnerhistorytemp order by user_id`
    expect(published.map(row => [row.user_id,row.status])).toEqual([[1,3],[2,2],[3,-1]])
    expect(published[0].id).toBe(preserved)

    // Weekly qualification requires three distinct days. Add them after daily assertions.
    await tx`
      insert into quizapp_quizplaysummery
        (id,user_id,msisdn,event_id,portal_id,category,right_count,time_taken,created_at,date,is_valid,payer,"serviceType")
      select q.id + day.days_ago * 10, q.user_id, q.msisdn, q.event_id, q.portal_id,
             q.category, q.right_count, q.time_taken,
             q.created_at - day.days_ago * interval '1 day', q.date - day.days_ago,
             q.is_valid, q.payer, q."serviceType"
      from quizapp_quizplaysummery q
      cross join (values (1), (2)) as day(days_ago)
      where q.id in (1, 2, 3)
    `
    const weekly = { weekStartDate: '2026-10-01', weekEndDate: '2026-10-07', eventIds: [34], portalId: 15, limit: 2 }
    await runWeeklyWinnerJob(weekly, database)
    expect((await tx`select user_id from quizapp_weeklywinnerhistorytemp where status=1 order by serial_no`).map(row=>row.user_id)).toEqual([2,1])
    await tx`update quizapp_weeklywinnerhistorytemp set status=2 where user_id=1`
    await runWeeklyWinnerJob({ ...weekly, autoApprove: true }, database)
    await runWeeklyWinnerJob({ ...weekly, autoApprove: true }, database)
    expect((await tx`select user_id,status from quizapp_weeklywinnerhistorytemp order by user_id`).map(row=>[row.user_id,row.status])).toEqual([[1,2],[2,2],[3,0]])
    // Imported public winners retain their original status and ranking after
    // scheduler retries; they must never be deleted as new pending candidates.
    const legacyDaily = (await tx`insert into quizapp_dailywinnerhistorytemp
      (msisdn,user_id,event_id,portal_id,date,status,serial_no,legacy_published)
      values ('1710000004',4,34,15,'2026-10-06',1,4,true) returning id`)[0].id
    const legacyWeekly = (await tx`insert into quizapp_weeklywinnerhistorytemp
      (msisdn,user_id,event_id,portal_id,week_start_date,week_end_date,status,serial_no,legacy_published)
      values ('1710000004',4,34,15,'2026-10-01','2026-10-07',1,4,true) returning id`)[0].id
    await runDailyWinnerJob({...daily,autoApprove:true},database)
    await runWeeklyWinnerJob({...weekly,autoApprove:true},database)
    expect((await tx`select id,status,serial_no from quizapp_dailywinnerhistorytemp where id=${legacyDaily}`)
      .map(r=>[r.id,r.status,r.serial_no])).toEqual([[legacyDaily,1,4]])
    expect((await tx`select id,status,serial_no from quizapp_weeklywinnerhistorytemp where id=${legacyWeekly}`)
      .map(r=>[r.id,r.status,r.serial_no])).toEqual([[legacyWeekly,1,4]])

  })
})

class MemoryRedis {
  values = new Map<string,string>()
  async get(key: string) { return this.values.get(key) ?? null }
  async set(key: string, value: string, options: { NX?: boolean; EX: number }) {
    if (options.NX && this.values.has(key)) return null
    this.values.set(key,value)
    return 'OK'
  }
  async eval(_script: string, options: { keys: string[]; arguments: string[] }) {
    if (this.values.get(options.keys[0]) === options.arguments[0]) this.values.delete(options.keys[0])
    return 1
  }
}

test('failed jobs release their lease and can retry; successful periods run once', async () => {
  const redis = new MemoryRedis()
  await expect(runWinnerJobOnce(redis,'daily',86400,async()=>{throw new Error('database unavailable')})).rejects.toThrow('database unavailable')
  expect(redis.values.size).toBe(0)
  let runs=0
  expect(await runWinnerJobOnce(redis,'daily',86400,async()=>{runs++})).toBe(true)
  expect(await runWinnerJobOnce(redis,'daily',86400,async()=>{runs++})).toBe(false)
  expect(runs).toBe(1)
})

test('concurrent scheduler instances do not publish the same period twice', async () => {
  const redis=new MemoryRedis()
  let release!: () => void
  const gate = new Promise<void>(resolve=>{release=resolve})
  let runs=0
  const first=runWinnerJobOnce(redis,'weekly',86400,async()=>{runs++;await gate})
  await new Promise(resolve=>setTimeout(resolve,0))
  expect(await runWinnerJobOnce(redis,'weekly',86400,async()=>{runs++})).toBe(false)
  release()
  expect(await first).toBe(true)
  expect(runs).toBe(1)
})

test('scheduler catches up after its Dhaka deadline and rejects invalid settings', () => {
  expect(isWinnerJobDue(4,29,4,30)).toBe(false)
  expect(isWinnerJobDue(4,30,4,30)).toBe(true)
  expect(isWinnerJobDue(13,0,4,30)).toBe(true)
  expect(isWinnerJobDue(23,0,25,30)).toBe(false)
})
