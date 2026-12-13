import sql from '../src/db'
import {readFileSync} from 'node:fs'
import {calculateQuizRating} from '../src/lib/quizRating'
try {
 await sql.unsafe(readFileSync(new URL('../migrations/20261011_imported_profile_progress.sql',import.meta.url),'utf8'))
 const plays=await sql`
 select q.*,to_char(q.created_at,'YYYY-MM-DD"T"HH24:MI:SS.US') as local_time from (
  select distinct on (user_id,portal_id,event_id,date,round_number)
    id,user_id,portal_id,event_id,date,round_number,right_count,created_at
  from quizapp_quizplaysummery q where portal_id=15 and user_id is not null and is_valid=true and question_count>0
   and not exists (select 1 from quizard_participant_rating_history h where h.user_id=q.user_id and h.portal_id=q.portal_id and h.event_id=q.event_id)
  order by user_id,portal_id,event_id,date,round_number,created_at desc,id desc
 ) q order by user_id,portal_id,event_id,created_at,id`
 const ratings=new Map<string,number>()
 const history=plays.map(p=>{
  const key=`${p.user_id}:${p.portal_id}:${p.event_id}`
  const r=calculateQuizRating(ratings.get(key)??20,Number(p.right_count));ratings.set(key,r.ratingAfter)
  return {user_id:Number(p.user_id),portal_id:Number(p.portal_id),event_id:Number(p.event_id),round_score:r.roundScore,rating_before:r.ratingBefore,rating_delta:r.ratingDelta,rating_after:r.ratingAfter,rating_band:r.ratingBand,created_at:p.local_time,source_summary_id:Number(p.id)}
 })
 let inserted=0
 for(let i=0;i<history.length;i+=2000){
  const rows=await sql.unsafe(`insert into quizard_participant_rating_history(user_id,portal_id,event_id,round_score,rating_before,rating_delta,rating_after,rating_band,created_at,source_summary_id)
   select s.* from jsonb_to_recordset($1::text::jsonb) as s(user_id int,portal_id int,event_id int,round_score int,rating_before int,rating_delta int,rating_after int,rating_band int,created_at timestamp,source_summary_id bigint)
   where not exists (select 1 from quizard_participant_rating_history h where h.user_id=s.user_id and h.portal_id=s.portal_id and h.event_id=s.event_id and h.source_summary_id is null)
   on conflict(source_summary_id) where source_summary_id is not null do nothing returning id`,[JSON.stringify(history.slice(i,i+2000))]);inserted+=rows.length
 }
 // Preserve recorded XP balances. Reconstruct only streak state from valid plays.
 const streaks=await sql`
 with days as (
  select distinct user_id,portal_id,date::date as day from quizapp_quizplaysummery
  where portal_id=15 and user_id is not null and is_valid=true and question_count>0
 ), numbered as (
  select *,day-row_number() over(partition by user_id,portal_id order by day)::int as island from days
 ), runs as (
  select user_id,portal_id,max(day) as last_day,count(*)::int as length from numbered group by user_id,portal_id,island
 ), latest as (
  select distinct on(user_id,portal_id) *,max(length) over(partition by user_id,portal_id) as longest from runs order by user_id,portal_id,last_day desc
 )
 insert into quizapp_user_streak(user_id,msisdn,portal_id,current_streak,longest_streak,last_played_date,total_xp,created_at,updated_at)
 select l.user_id,u.username,l.portal_id,case when l.last_day>=((now() at time zone 'Asia/Dhaka')::date)-1 then l.length else 0 end,
  l.longest,l.last_day,0,(now() at time zone 'Asia/Dhaka'),(now() at time zone 'Asia/Dhaka')
 from latest l join auth_user u on u.id=l.user_id
 on conflict(msisdn,portal_id) do nothing returning id`
 await sql`
 with latest as (select distinct on(user_id,event_id) user_id,event_id,rating_after from quizard_participant_rating_history where portal_id=15 order by user_id,event_id,created_at desc,id desc), summary as (
 select user_id,max(rating_after) as rating from latest group by user_id)
 update auth_user u set rating=s.rating,rating_band=case when s.rating<=19 then 'Brainy' when s.rating<=29 then 'Thinker' when s.rating<=39 then 'Specialist' when s.rating<=49 then 'Expert' when s.rating<=59 then 'Master' else 'Grandmaster' end from summary s where u.id=s.user_id`
 await sql`update quizapp_participantdetail p set rating=u.rating,rating_band=u.rating_band,
  hightest=greatest(coalesce(p.hightest,0),coalesce(h.peak,0)),updated_at=(now() at time zone 'Asia/Dhaka')
  from auth_user u,(select user_id,max(rating_after) as peak from quizard_participant_rating_history where portal_id=15 group by user_id) h
  where p.user_id=u.id and h.user_id=u.id and p.company_id=15`
 console.log(JSON.stringify({ratingRowsInserted:inserted,eventGroups:ratings.size,streakAccountsInserted:streaks.length,xpCreditsAdded:0}))
}finally{await sql.end()}
