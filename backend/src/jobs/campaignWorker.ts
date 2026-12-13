import nodemailer from 'nodemailer'
import { lookup } from 'node:dns/promises'
import { request } from 'node:https'
import { BlockList } from 'node:net'
import sql from '../db'
import { enqueueReport, renderReport } from '../lib/campaignReports'
import { claimGenericCampaignCallback } from '../lib/campaignCallbackQueue'
const blocked = new BlockList()
for(const [address,bits] of [['0.0.0.0',8],['10.0.0.0',8],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.168.0.0',16],['192.0.0.0',24],['224.0.0.0',4],['240.0.0.0',4]] as const)blocked.addSubnet(address,bits,'ipv4')
blocked.addAddress('::1','ipv6');blocked.addAddress('::','ipv6');blocked.addSubnet('fc00::',7,'ipv6');blocked.addSubnet('fe80::',10,'ipv6');blocked.addSubnet('ff00::',8,'ipv6')
export async function safeCallback(url:string,hosts:string[]){
 const u=new URL(url)
 if(u.protocol!=='https:'||u.username||u.password||(u.port&&u.port!=='443')||!hosts.includes(u.hostname))throw new Error('Callback host is not approved.')
 const addresses=await lookup(u.hostname,{all:true})
 if(!addresses.length||addresses.some(a=>a.address.includes('::ffff:')||blocked.check(a.address,a.family===4?'ipv4':'ipv6')))throw new Error('Callback destination is not public.')
 const resolved=addresses[0]
 return new Promise<void>((resolve,reject)=>{
  const req=request(u,{method:'GET',timeout:10000,lookup:(_host,_opts,cb:any)=>cb(null,resolved.address,resolved.family)},res=>{
   res.resume();res.on('end',()=>res.statusCode&&res.statusCode>=200&&res.statusCode<300?resolve():reject(new Error('Callback returned a non-success status.')))
  })
  req.on('error',()=>reject(new Error('Callback connection failed.')));req.on('timeout',()=>req.destroy(new Error('Callback timed out.')));req.end()
 })
}
let running=false
export async function campaignWorkerTick(){
 if(running)return;running=true
 try{
  // Delivery interrupted after acceptance has an unknown outcome; never blindly retry it.
  await sql`update campaign_report_runs set status='unknown',error='Delivery interrupted; reconcile the provider result before resending.'
   where status='sending' and updated_at<(now() at time zone 'Asia/Dhaka')-interval '10 minutes'`
  await sql`update campaign_callback_jobs set status='unknown',error='Delivery interrupted; verify vendor receipt before retrying.'
   where status='sending' and updated_at<(now() at time zone 'Asia/Dhaka')-interval '10 minutes'`
  if(process.env.ENABLE_CAMPAIGN_MAIL_SCHEDULER==='true'){
   const clock=(await sql`select to_char((now() at time zone 'Asia/Dhaka')-interval '1 day','YYYY-MM-DD') as day,
    extract(hour from (now() at time zone 'Asia/Dhaka'))::int as hour,extract(minute from (now() at time zone 'Asia/Dhaka'))::int as minute`)[0]
   const schedules=await sql`select s.*,g.emails from campaign_report_schedules s join campaign_recipient_groups g on g.id=s.recipient_group_id
    where s.enabled=true and (s.hour<${clock.hour} or (s.hour=${clock.hour} and s.minute<=${clock.minute}))`
   for(const schedule of schedules){
    const key=`schedule:${schedule.id}:${clock.day}`
    if((await sql`select id from campaign_report_runs where job_key=${key}`).length)continue
    // Holding the advisory lock through rendering prevents duplicate query/render work on replicas.
    await sql.begin(async tx=>{
     const locked=(await tx`select pg_try_advisory_xact_lock(hashtext(${key})) as ok`)[0]
     if(!locked.ok||(await tx`select id from campaign_report_runs where job_key=${key}`).length)return
     try{await enqueueReport(await renderReport(schedule.report_type,clock.day,schedule.campaign_id?Number(schedule.campaign_id):null),schedule.emails,key,null,tx)}
     catch {
      await tx`insert into campaign_report_runs (job_key,report_type,campaign_id,period,subject,dataset,html,text_body,recipients,status,error)
       values (${key},${schedule.report_type},${schedule.campaign_id},${clock.day}::date,${schedule.name},'{}','', '',${tx.json(schedule.emails)},'failed','Report source unavailable. Generate a preview before rescheduling.') on conflict do nothing`
     }
    })
   }
  }
  const run=await sql.begin(async tx=>{
   const row=(await tx`select * from campaign_report_runs where status='queued' order by id for update skip locked limit 1`)[0]
   if(row)await tx`update campaign_report_runs set status='sending',updated_at=(now() at time zone 'Asia/Dhaka') where id=${row.id}`
   return row
  })
  if(run){
   if(!process.env.EMAIL_HOST||!process.env.EMAIL_HOST_USER||!process.env.EMAIL_HOST_PASSWORD){
    await sql`update campaign_report_runs set status='failed',error='SMTP credentials are not configured.',updated_at=(now() at time zone 'Asia/Dhaka') where id=${run.id}`
   }else{
    const transport=nodemailer.createTransport({host:process.env.EMAIL_HOST,port:Number(process.env.EMAIL_PORT||587),secure:process.env.EMAIL_USE_SSL?.toLowerCase()==='true',
     requireTLS:process.env.EMAIL_USE_TLS?.toLowerCase()==='true',auth:{user:process.env.EMAIL_HOST_USER,pass:process.env.EMAIL_HOST_PASSWORD},
     connectionTimeout:10000,socketTimeout:20000,greetingTimeout:10000})
    try{
     const sent=await transport.sendMail({from:process.env.EMAIL_HOST_USER,to:run.recipients,subject:run.subject,html:run.html,text:run.text_body,
      messageId:`<quizard-report-${run.id}@quizard.live>`})
     await sql`update campaign_report_runs set status='sent',provider_id=${sent.messageId},updated_at=(now() at time zone 'Asia/Dhaka') where id=${run.id}`
    }catch(e:any){
     const known=['EAUTH','EENVELOPE','ECONNECTION','EDNS'].includes(e.code)
     await sql`update campaign_report_runs set status=${known?'failed':'unknown'},error=${known?'SMTP rejected the delivery. Check credentials and recipients.':'SMTP outcome is unknown. Verify delivery before resending.'},updated_at=(now() at time zone 'Asia/Dhaka') where id=${run.id}`
    }finally{transport.close()}
   }
  }
  const callback=await claimGenericCampaignCallback(sql)
  if(callback){
   try{await safeCallback(callback.url,callback.callback_hosts);await sql`update campaign_callback_jobs set status='sent',error=null,updated_at=(now() at time zone 'Asia/Dhaka') where id=${callback.id}`}
   catch(e:any){await sql`update campaign_callback_jobs set status='unknown',error=${e.message},updated_at=(now() at time zone 'Asia/Dhaka') where id=${callback.id}`}
  }
 }finally{running=false}
}
export function startCampaignWorker(){
 if(process.env.ENABLE_CAMPAIGN_WORKER==='false')return
 const timer=setInterval(()=>void campaignWorkerTick().catch(()=>console.error('[campaign-worker] unable to process pending jobs')),30000)
 timer.unref()
}
