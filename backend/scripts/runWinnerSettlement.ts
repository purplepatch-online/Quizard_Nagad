import sql from '../src/db'
import {runDailyWinnerJob,getPreviousDhakaDate} from '../src/jobs/dailyWinnerJob'
import {getPreviousDhakaWeek,runWeeklyWinnerJob} from '../src/jobs/weeklyWinnerJob'

const period=process.argv[2]
const portalId=Number(process.env.QUIZARD_PORTAL_ID||15)

try{
  if(period==='daily'){
    const date=process.argv[3]||getPreviousDhakaDate()
    const result=await runDailyWinnerJob({date,portalId,autoApprove:true})
    console.log(JSON.stringify({ok:true,period,...result}))
  }else if(period==='weekly'){
    const start=process.argv[3]
    const range=start?{weekStartDate:start,weekEndDate:new Date(Date.parse(`${start}T00:00:00Z`)+6*86400000).toISOString().slice(0,10)}:getPreviousDhakaWeek()
    const result=await runWeeklyWinnerJob({...range,portalId,autoApprove:true})
    console.log(JSON.stringify({ok:true,period,...result}))
  }else{
    throw new Error('Usage: runWinnerSettlement.ts daily [YYYY-MM-DD] | weekly [YYYY-MM-DD-week-start]')
  }
}catch(error){
  console.error('[winner-settlement:failed]',error)
  process.exitCode=1
}finally{
  await sql.end()
}
