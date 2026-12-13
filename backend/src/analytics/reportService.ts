import sql from '../db'
import {getRedisClient} from '../lib/quizSessionStore'
import {createHash} from 'node:crypto'
import {reportDefinition,normalizeReportPath} from './catalog'
import {usersReport,accountRatings} from './services/users'
import {revenueReport,forecastReport} from './services/revenue'
import {gameplayReport,retentionReport} from './services/gameplay'
import {subscriptionReport,contentReport,campaignReport} from './services/activity'
import {winnersReport,prizesReport,referralsReport,rewardsReport} from './services/rewards'
import {operationsReport} from './services/operations'
import {empty,columns,metric,type ReportData} from './contracts'
import {previousFilters,type ReportFilters} from './filters'
export const filterSupport=(path:string)=>{
 const domain=path.split('/')[0];const base=['from','to','group_by','compare','page','page_size','sort','order','portal_id','as_of','include_test']
 if(domain==='revenue')return [...base,'event_id','campaign_id','vendor_id','provider','status','q','currency']
 if(domain==='users')return [...base,'q','band','subscription','event_id']
 if(domain==='campaigns')return [...base,'event_id','campaign_id','vendor_id','q']
 if(domain==='content')return [...base,'q','category','status']
 if(domain==='gameplay')return [...base,'event_id','status']
 if(path==='subscriptions/overview'||path==='subscriptions')return ['from','to','event_id','compare']
 if(domain==='subscriptions')return [...base,'event_id','status']
 if(domain==='rewards')return [...base,'q']
 if(domain==='referrals')return [...base,'event_id','status','q']
 if(domain==='winners'||domain==='prizes')return [...base,'event_id','status',...(domain==='winners'?['q']:[])]
 if(domain==='retention')return [...base,'event_id']
 if(domain==='operations')return [...base,'q']
 return [...base,'event_id']
}
async function run(path:string,f:ReportFilters,database:any=sql):Promise<ReportData>{
 const def=reportDefinition(path);if(!def)throw new Error('Report not found.')
 if(def.userId){f={...f,userId:def.userId};const exists=(await database`select id from auth_user where id=${def.userId} and is_staff=false and is_superuser=false and exists(select 1 from quizapp_participantdetail where user_id=auth_user.id and company_id=15)`)[0];if(!exists)throw new Error('Quizard player not found.');switch(def.userReport){case 'overview':return usersReport(f,database);case 'payments':return revenueReport('transactions',f,database);case 'subscriptions':return subscriptionReport('overview',f,database);case 'gameplay':return gameplayReport('rounds',f,database);case 'ratings':return accountRatings(f,database);case 'rewards':return rewardsReport('xp',f,database);case 'referrals':return referralsReport('overview',f,database)}}
 const [section,topic='overview']=path.split('/')
 switch(section){
 case 'users':return usersReport(f,database)
 // The daily KPI package performs several broad, historical stock queries.
 // Keep the interactive revenue report focused on the selected range and load
 // the daily package through its dedicated endpoint when requested by the UI.
 case 'revenue':return topic==='forecast'?forecastReport(f,database):revenueReport(topic,f,database,false)
 case 'gameplay':return gameplayReport(topic,f,database)
 case 'retention':return retentionReport(topic,f,database)
 case 'subscriptions':return subscriptionReport(topic,f,database)
 case 'content':return contentReport(topic,f,database)
 case 'campaigns':return campaignReport(topic,f,database)
 case 'winners':return winnersReport(topic,f,database)
 case 'prizes':return prizesReport(topic,f,database)
 case 'referrals':return referralsReport(topic,f,database)
 case 'rewards':return rewardsReport(topic,f,database)
 case 'operations':return operationsReport(topic,f,database)
 case 'overview':{
  const [users,games,money]=await Promise.all([usersReport({...f,pageSize:1},database),gameplayReport('overview',{...f,pageSize:1},database),revenueReport('overview',{...f,pageSize:1},database,false)])
  return {...empty('Quizard accounts, verified gameplay and payment facts'),metrics:[...users.metrics.filter(m=>['total_users','new_users','new_subscribers','active_players'].includes(m.key)),...money.metrics.filter(m=>['gross','net','unresolved'].includes(m.key)),...games.metrics.filter(m=>['valid','accuracy'].includes(m.key))],series:games.series.map((r:any)=>({...r,value:r.secondary,secondary:r.value})),extra:{registrationSeries:users.series},items:[],columns:[],warnings:money.warnings.concat(users.warnings)}
 }
 case 'exports':return {...empty('saved report and export history'),columns:columns('id','report','format','state','created_at'),items:[],total:0}
 default:throw new Error('Report not found.')
 }
}
 async function buildReportResult(path:string,f:ReportFilters,userId:number,database:any=sql,noCache=false){
 path=normalizeReportPath(path)
 const def=reportDefinition(path);if(!def)throw new Error('Report not found.')
 const cacheScope=def.userId?`user:${def.userId}`:'portal:15'
 const key='quizard:analytics:v13:'+cacheScope+':'+createHash('sha256').update(JSON.stringify([path,f])).digest('hex')
 if(database===sql&&!noCache)try{const value=await (await getRedisClient()).get(key);if(value)return JSON.parse(value)}catch{}
 const readReport=async(filters:ReportFilters)=>database===sql
  ? database.begin('read only',async(tx:any)=>{await tx`set local statement_timeout='20s'`;return run(path,filters,tx)})
  : run(path,filters,database)
 const data=await readReport(f)
 if(f.compare){const previous=await readReport(previousFilters(f));for(const m of data.metrics){const before=previous.metrics.find(p=>p.key===m.key);m.change=before?.value!=null&&Number(before.value)!==0&&m.value!=null?(Number(m.value)-Number(before.value))/Math.abs(Number(before.value))*100:null}}
 const watermarks=await database`select source,status,to_char(last_success_at,'YYYY-MM-DD"T"HH24:MI:SS') as refreshed_at,first_date::text,last_date::text,message from analytics_source_watermarks order by source`
 const report={report:path,title:def.title,description:def.description,definitionVersion:'1',scope:{...f,portalId:15,timezone:'Asia/Dhaka'},asOf:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date()).replace(' ','T')+'+06:00',summaryScope:'filtered; stock metrics are identified explicitly',coverage:{status:data.warnings.length?'partial':'available',source:data.source,watermarks,warnings:data.warnings},metrics:data.metrics,series:data.series,items:data.items,columns:data.columns,pagination:{page:f.page,pageSize:f.pageSize,total:data.total},extra:data.extra}
 const isHistorical=Date.parse(f.to)<Date.now()-86400000
 const ttl=isHistorical?1800:((Date.parse(f.to)-Date.parse(f.from))/86400000>31?600:180)
 if(database===sql&&!noCache)try{await (await getRedisClient()).set(key,JSON.stringify(report),{EX:ttl})}catch{}
 return report
}

// Deduplicate concurrent requests within this process; authorization stays in the controller.
const pendingReports=new Map<string,Promise<any>>()
export function canonicalReportFilters(path:string,f:ReportFilters):ReportFilters {
 return normalizeReportPath(path)==='subscriptions/overview'
  ? {...f,page:1,pageSize:25,sort:'date',order:'desc',groupBy:'day',status:null,includeTest:false,asOf:f.to+'T23:59:59+06:00'} : f
}
export async function buildReport(path:string,f:ReportFilters,userId:number,database:any=sql,noCache=false){
 path=normalizeReportPath(path);f=canonicalReportFilters(path,f)
 const def=reportDefinition(path)
 if(database!==sql||noCache)return buildReportResult(path,f,userId,database,noCache)
 const pendingKey=(def?.userId?`user:${def.userId}`:'portal:15')+':'+path+':'+JSON.stringify(f)
 const existing=pendingReports.get(pendingKey);if(existing)return existing
 const work=buildReportResult(path,f,userId,database,noCache)
 pendingReports.set(pendingKey,work)
 try{return await work}finally{pendingReports.delete(pendingKey)}
}
