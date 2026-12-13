import {test, expect} from 'bun:test'
import sql from '../src/db'
import {app} from '../src/index'
import {initDatabaseSchema} from '../scripts/initTestDb'
import {getRedisClient,startQuizSession,recordQuizClick,removeQuizSession} from '../src/lib/quizSessionStore'

test('a server timeout commits partial answers once; early completion stays uncounted', async () => {
  const redisUrl=new URL(process.env.REDIS_URL || 'redis://127.0.0.1:6379')
  if(!['localhost','127.0.0.1','::1'].includes(redisUrl.hostname)) throw new Error('Quiz integration tests require local sandbox Redis')
  await initDatabaseSchema()
  const username='19'+String(Date.now()).slice(-8)
  const user=(await sql`insert into auth_user(username,password,first_name,is_staff,is_superuser,is_active,rating,rating_band,date_joined)
    values(${username},'mock','Timeout Test',false,false,true,30,'Specialist',(now() at time zone 'Asia/Dhaka')) returning id`)[0]
  const userId=Number(user.id),token='timeout_'+Date.now()
  await sql`insert into authtoken_token(key,user_id)values(${token},${userId})`
  await sql`insert into subscription_subscriptions(user_id,company_id,"serviceType",status,active,expired,"paymentStatus")
    values(${userId},15,'Daily','SUCCEEDED',true,false,'SUCCEEDED_PAYMENT')`
  const client=await getRedisClient()
  try {
    await startQuizSession(userId,34,1,180,60)
    await recordQuizClick(userId,34,1,{questionId:1,selectedOption:'Option1',clientElapsedSeconds:1},true)
    const submit=()=>app.request('/api/participant/quizplay_result_submit', {method:'POST',headers:{Authorization:`Token ${token}`,'Content-Type':'application/json'},body:JSON.stringify({event:34,portal:15,round_number:1,right_count:60,time_taken:180,question_count:60})})
    expect((await submit()).status).toBe(409)
    expect(Number((await sql`select count(*)::int as count from quizapp_quizplaysummery where user_id=${userId} and is_valid=true`)[0].count)).toBe(0)
    await client.hSet(`quizard:session:${userId}:34:1`,'started_at',new Date(Date.now()-181000).toISOString())
    const response=await submit()
    expect(response.status).toBe(200)
    const data:any=await response.json()
    expect(data.right_count).toBe(1)
    expect(data.question_count).toBe(60)
    const repeated=await submit()
    expect(repeated.status).toBe(200)
    expect(Number((await sql`select count(*)::int as count from quizapp_quizplaysummery where user_id=${userId} and is_valid=true`)[0].count)).toBe(1)
    expect(Number((await sql`select count(*)::int as count from quizapp_xp_ledger where user_id=${userId} and source_event='quiz_completion'`)[0].count)).toBe(1)
  } finally {
    await removeQuizSession(userId,34,1)
    await sql`delete from quizapp_quizanswerreview where user_id=${userId}`
    await sql`delete from quizard_participant_rating_history where user_id=${userId}`
    await sql`delete from quizapp_xp_ledger where user_id=${userId}`
    await sql`delete from quizapp_user_streak where user_id=${userId}`
    await sql`delete from quizapp_quizplaysummery where user_id=${userId}`
    await sql`delete from quizapp_participantdetail where user_id=${userId}`
    await sql`delete from subscription_subscriptions where user_id=${userId}`
    await sql`delete from authtoken_token where user_id=${userId}`
    await sql`delete from auth_user where id=${userId}`
  }
},15000)
