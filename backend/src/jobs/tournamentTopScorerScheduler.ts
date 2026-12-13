import sql from '../db'
import {getRedisClient} from '../lib/quizSessionStore'
import {loadTournamentTopWinners} from '../controllers/leaderboardControllers'
import {isWinnerJobDue,runWinnerJobOnce,winnerJobKey} from './winnerSchedulerPolicy'

export async function refreshTournamentTopScorers() {
 const events=await sql`select id from cms_rules where is_event=true and company_id=15
   and lower(event_type)='tournament' and lower(status)='active'
   and (sdate is null or sdate<=(now() at time zone 'Asia/Dhaka')::date)
   and (edate is null or edate>=(now() at time zone 'Asia/Dhaka')::date)`
 const eventIds=[...new Set([150,...events.map(r=>Number(r.id))])]
 for(const id of eventIds) await loadTournamentTopWinners(id,15,50,true)
 return {eventIds}
}
let running=false
export async function tournamentTopScorerTick() {
 if(running || process.env.ENABLE_TOURNAMENT_TOP_SCORER_SCHEDULER==='false') return
 const now=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date())
 const [day,time]=now.split(' ');const [hour,minute]=time.split(':').map(Number)
 if(!isWinnerJobDue(hour,minute,Number(process.env.TOURNAMENT_TOP_SCORER_RUN_HOUR??4),Number(process.env.TOURNAMENT_TOP_SCORER_RUN_MINUTE??35))) return
 running=true
 try {
  await runWinnerJobOnce(await getRedisClient(),winnerJobKey('tournament-top:v1',day),172800,async()=>{
   console.log('[tournament-top:completed]',await refreshTournamentTopScorers())
  })
 } catch(error) {console.error('[tournament-top:failed]',error)}
 finally {running=false}
}
export function startTournamentTopScorerScheduler() {
 if(process.env.ENABLE_TOURNAMENT_TOP_SCORER_SCHEDULER==='false') return
 void tournamentTopScorerTick()
 const timer=setInterval(()=>void tournamentTopScorerTick(),30000);timer.unref()
 console.log('[tournament-top:scheduler] daily Asia/Dhaka', {hour:Number(process.env.TOURNAMENT_TOP_SCORER_RUN_HOUR??4),minute:Number(process.env.TOURNAMENT_TOP_SCORER_RUN_MINUTE??35)})
}
