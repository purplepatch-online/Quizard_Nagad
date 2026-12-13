import {test,expect} from 'bun:test'
import sql from '../src/db'
import {dailyLeaderboardScoringCtes} from '../src/lib/dailyLeaderboardScoring'
import {calculateQuizRating} from '../src/lib/quizRating'

test('profile and public leaderboard pair score and time and rank per event',async()=>{
 const source=sql`select v.*,15 as portal_id from (values
  (1,1,'1710000001',34,40,30), (2,1,'01710000001',34,10,1),
  (3,2,'1710000002',34,40,20), (4,1,'1710000001',75,50,40)
 ) v(id,user_id,msisdn,event_id,right_count,time_taken)`
 const rows=await sql`with ${dailyLeaderboardScoringCtes(source)} select user_id,event_id,right_count,time_taken,user_rank from ranked order by event_id,user_rank`
 expect(rows.map(r=>[r.user_id,r.event_id,r.right_count,r.time_taken,Number(r.user_rank)])).toEqual([[2,34,40,20,1],[1,34,40,30,2],[1,75,50,40,1]])
})
test('imported ratings and new submissions share the same update rule',()=>{
 const first=calculateQuizRating(20,48)
 expect(first.ratingAfter).toBe(37)
 expect(calculateQuizRating(first.ratingAfter,45).ratingAfter).toBe(42)
 expect(calculateQuizRating(60,0).ratingAfter).toBe(24)
})
