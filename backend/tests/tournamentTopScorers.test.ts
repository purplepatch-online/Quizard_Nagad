import {test,expect} from 'bun:test'
import sql from '../src/db'
import {loadTournamentTopWinners} from '../src/controllers/leaderboardControllers'

test('cumulative top scorers include imported phone-only history once and use indexed profile identity',async()=>{
 await sql.begin(async tx=>{
  await tx.unsafe(`
   create temporary table quizapp_quizplaysummery(id int,user_id int,msisdn text,event_id int,portal_id int,right_count int,time_taken int,question_count int,is_valid boolean,created_at timestamp) on commit drop;
   create temporary table auth_user(id int,username text,rating int,rating_band text,hightest int) on commit drop;
   create temporary table quizapp_participantdetail(id int,user_id int,name text,avatar_img text,avatar_id int,rating int,rating_band text,hightest int,name_is_custom boolean,updated_at timestamp) on commit drop;
   insert into auth_user values (1,'1710000001',35,'Specialist',40),(2,'01710000002',30,'Specialist',32);
   insert into quizapp_participantdetail values (1,1,'Imported player','',1,35,'Specialist',40,true,'2026-10-12 06:00');
   insert into quizapp_quizplaysummery values
    (1,null,'8801710000001',150,15,30,10,60,true,'2025-08-01 06:00'),
    (2,1,'01710000001',150,15,20,8,60,true,'2026-10-12 06:00'),
    (3,null,'1710000002',150,15,25,9,60,true,'2025-08-02 06:00'),
    (4,1,'1710000001',150,15,1000,1,60,false,'2026-10-12 07:00'),
    (5,1,'1710000001',150,15,0,0,0,true,'2025-07-01 06:00'),
    (6,1,'1710000001',150,18,700,5,60,true,'2026-10-12 06:00'),
    (7,1,'1710000001',75,15,800,5,60,true,'2026-10-12 06:00');
  `)
  const rows=await loadTournamentTopWinners(150,15,50,true,tx as unknown as typeof sql)
  expect(rows.map(r=>[r.score,r.time_taken,r.user_rank])).toEqual([[50,18,1],[25,9,2]])
  expect(rows[0].name).toBe('Imported player')
  expect(rows[1].name).toBe('01710000002')
 })
})
