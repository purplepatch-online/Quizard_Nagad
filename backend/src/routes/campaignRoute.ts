import { Hono } from 'hono'
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'
import { randomUUID } from 'node:crypto'
import sql from '../db'
import { requireAdmin } from '../lib/requestAuth'
import { getAuthenticatedUser, loginWithMsisdn } from '../controllers/authControllers'
import { loginMetaCampaignGuest, getMetaGuestPayment, completeMetaGuestProfile } from '../lib/metaCampaignGuest'
import { normalizedAdPhone } from '../lib/adEvents'
import { getEventCatalog } from '../lib/eventCatalog'
import { audit, associateVisit, createVisit, resolveLanding } from '../lib/campaigns'
import { allocateUniqueCampaignSlug, subscriptionServicePath, campaignInput, campaignSlugFromName, landingConfig, positiveId, recipients, text, uuid } from '../lib/campaignValidation'
import { renderReport, enqueueReport, reportTypes } from '../lib/campaignReports'

const route = new Hono<{Variables:{admin:any}}>()
route.use('*',async(c,next)=>{
 await next()
 // postgres.js interprets naive DB timestamps as UTC Dates. Restore their
 // original wall-clock strings in this API; consumers parse them as Dhaka.
 if(c.res.headers.get('content-type')?.includes('application/json')){
  const normalize=(value:any):any=>{
   if(Array.isArray(value))return value.map(normalize)
   if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>
    [k,['created_at','updated_at','login_at'].includes(k)&&typeof v==='string'?v.replace(/Z$/,''):normalize(v)]))
   return value
  }
  const value=await c.res.clone().json()
  c.res=new Response(JSON.stringify(normalize(value)),{status:c.res.status,headers:c.res.headers})
 }
})
route.onError((error,c)=>{
 console.error('[campaign]',{message:error.message.slice(0,300)})
 return c.json({error:'Campaign operation could not be completed. Check the configuration and try again.'},500)
})
const attempts=new Map<string,{time:number,count:number}>()
route.get('/campaigns/resolve',async c=>{
 try { const result=await resolveLanding(c.req.query('path')||'campaign',c.req.query('qcid'),c.req.query('canonical')==='true')
  return result ? c.json(result) : c.json({error:'Campaign unavailable'},404)
 } catch(e:any) {return c.json({error:e.message},400)}
})
route.get('/campaigns/legal/:slug',async c=>{
 const row=(await sql`select slug,title,published_markdown as markdown from campaign_legal_documents where slug=${c.req.param('slug')} and published_markdown<>''`)[0]
 return row?c.json(row):c.json({error:'Use the existing legal document.'},404)
})
route.post('/campaigns/visits',async c=>{
 const ip=c.req.header('x-forwarded-for')?.split(',')[0]||'local'
 const now=Date.now(); const previous=attempts.get(ip)
 const v=previous && now-previous.time<60000 ? previous:{time:now,count:0};v.count++;attempts.set(ip,v)
 if(attempts.size>10000)for(const [key,value] of attempts)if(now-value.time>60000)attempts.delete(key)
 if(v.count>60)return c.json({error:'Please try again shortly.'},429)
 try{return c.json(await createVisit(await c.req.json()),201)}catch(e:any){return c.json({error:e.message},400)}
})
route.post('/campaigns/visits/:id/login',async c=>{
 const user=await getAuthenticatedUser(c);if(!user)return c.json({error:'Unauthorized'},401)
 if(!uuid(c.req.param('id')))return c.json({error:'Invalid visit'},400)
 await associateVisit(c.req.param('id'),user.id)
 return c.json({ok:true})
})
route.post('/campaigns/meta-guest-login',async c=>{
 const key=`guest:${c.req.header('x-forwarded-for')?.split(',')[0]||'local'}`
 const now=Date.now(),previous=attempts.get(key)
 const value=previous&&now-previous.time<60000?previous:{time:now,count:0}
 value.count++;attempts.set(key,value)
 if(attempts.size>10000)for(const [id,item] of attempts)if(now-item.time>60000)attempts.delete(id)
 if(value.count>20)return c.json({error:'Please try again shortly.'},429)
 try{return c.json(await loginMetaCampaignGuest(sql,resolveLanding,loginWithMsisdn,await c.req.json()))}
 catch(error:any){return c.json({error:error.message},400)}
})
route.get('/campaigns/meta-guest-profile',async c=>{
 const user=await getAuthenticatedUser(c);if(!user)return c.json({error:'Unauthorized'},401)
 const payment=await getMetaGuestPayment(sql,user.id,c.req.query('subscription_request_id')||'')
 return payment?c.json({requiresProfile:true,msisdn:normalizedAdPhone(payment.paid_payer).slice(3)}):c.json({requiresProfile:false})
})
route.post('/campaigns/meta-guest-profile',async c=>{
 const user=await getAuthenticatedUser(c);if(!user)return c.json({error:'Unauthorized'},401)
 try{return c.json(await completeMetaGuestProfile(sql,loginWithMsisdn,user.id,await c.req.json()))}
 catch(error:any){return c.json({error:error.message},400)}
})
route.use('/admin/campaigns',async(c,next)=>{
 const auth=await requireAdmin(c);if(auth.status!==200)return c.json({error:'Staff access required.'},auth.status)
 c.set('admin',auth.user);await next()
})
route.use('/admin/campaigns/*',async(c,next)=>{
 const auth=await requireAdmin(c);if(auth.status!==200)return c.json({error:'Staff access required.'},auth.status)
 c.set('admin',auth.user);await next()
})
route.get('/admin/campaigns',async c=>{
 const [campaigns,landings,vendors,assets,groups,schedules,runs,history,rules,legal,callbacks]=await Promise.all([
  sql`select c.*,to_char(start_at,'YYYY-MM-DD"T"HH24:MI') as start_at,to_char(end_at,'YYYY-MM-DD"T"HH24:MI') as end_at,
    (select data->>'url_mode' from campaign_revisions where id=c.published_revision_id) as published_url_mode,
    (select data->>'subscription_service_type' from campaign_revisions where id=c.published_revision_id) as published_subscription_service_type
   from campaign_campaign c where service=15 order by id desc limit 1000`,
  sql`select * from campaign_landings order by id desc`,sql`select * from campaign_adnetwork order by id desc`,
  sql`select * from campaign_assets order by id desc limit 100`,sql`select * from campaign_recipient_groups order by id desc`,
  sql`select * from campaign_report_schedules order by id desc`,
  sql`select id,report_type,period,subject,status,error,provider_id,recipients,created_at from campaign_report_runs order by id desc limit 100`,
  sql`select a.*,u.username as actor from campaign_audit a left join auth_user u on u.id=a.actor_id order by a.id desc limit 100`,getEventCatalog(),
  sql`select * from campaign_legal_documents order by slug`,
  sql`select j.id,j.status,j.attempts,j.error,j.updated_at,j.conversion_id,v.name as vendor from campaign_callback_jobs j join campaign_adnetwork v on v.id=j.vendor_id order by j.id desc limit 100`
 ])
 return c.json({campaigns,landings,vendors,assets,groups,schedules,runs,history,rules,reportTypes,legal,callbacks,
  mailReady:Boolean(process.env.EMAIL_HOST&&process.env.EMAIL_HOST_USER&&process.env.EMAIL_HOST_PASSWORD),mailSchedulerEnabled:process.env.ENABLE_CAMPAIGN_MAIL_SCHEDULER==='true'})
})
async function save(c:any,create:boolean){
 let input:any
 try{input=campaignInput(await c.req.json())}catch(e:any){return c.json({error:e.message},400)}
 const rule=(await getEventCatalog()).find(r=>r.id===input.event_id)
 if(!rule)return c.json({error:'Choose a Quizard event.'},400)
 if(input.url_mode==='subscription-service'){try{subscriptionServicePath(rule.subscription_service_type)}catch(e:any){return c.json({error:e.message},400)}}
 const landing=(await sql`select id from campaign_landings where id=${input.landing_id}`)[0]
 const vendor=input.vendor_id ? (await sql`select id from campaign_adnetwork where id=${input.vendor_id} and enabled=true`)[0] : true
 if(!landing||!vendor)return c.json({error:'Invalid landing or vendor.'},400)
 const id=positiveId(c.req.param('id'))
 if(!create&&!id)return c.json({error:'Invalid ID'},400)
 try {
  const saved=await sql.begin(async tx=>{
   const before=create?null:(await tx`select * from campaign_campaign where id=${id} and service=15 for update`)[0]
   if(!create&&!before)throw new Error('Campaign not found')
   // Serialize assignment so simultaneous saves receive distinct canonical URLs.
   await tx`select pg_advisory_xact_lock(hashtext('quizard-campaign-slugs'))`
   const baseSlug=input.slug||(!create&&before.slug?before.slug:campaignSlugFromName(input.name))
   const slug=await allocateUniqueCampaignSlug(baseSlug,async candidate=>Boolean((await tx`select id from campaign_campaign where slug=${candidate} and id<>${create?0:id} limit 1`)[0]))
   campaignInput({...input,slug})
   const row=create?(await tx`insert into campaign_campaign
    (name,slug,url_mode,service,company_id,campaign_type,status,payout,"payoutBDT",conversion_count,event_id,landing_id,vendor_id,start_at,end_at,lookback_days,payout_currency,lifecycle,created_at,updated_at)
    values (${input.name},${slug},${input.url_mode},15,15,${input.campaign_type},'inactive',${input.payout},null,0,${input.event_id},${input.landing_id},${input.vendor_id},
     ${input.start_at}::text::timestamp,${input.end_at}::text::timestamp,${input.lookback_days},${input.payout_currency},'draft',(now() at time zone 'Asia/Dhaka'),(now() at time zone 'Asia/Dhaka')) returning id`)[0]:
    (await tx`update campaign_campaign set name=${input.name},slug=${slug},url_mode=${input.url_mode},campaign_type=${input.campaign_type},payout=${input.payout},payout_currency=${input.payout_currency},
     event_id=${input.event_id},landing_id=${input.landing_id},vendor_id=${input.vendor_id},start_at=${input.start_at}::text::timestamp,end_at=${input.end_at}::text::timestamp,
     lookback_days=${input.lookback_days},updated_at=(now() at time zone 'Asia/Dhaka') where id=${id} returning id`)[0]
   await audit(tx,c.get('admin').id,create?'create':'edit','campaign',Number(row.id),{before,after:{...input,slug}})
   return {...row,slug}
  });return c.json(saved,create?201:200)
 }catch(e:any){return c.json({error:e.code==='23505'?'That slug was claimed by another save. Save again to receive a unique URL.':e.message},400)}
}
route.post('/admin/campaigns',c=>save(c,true))
route.put('/admin/campaigns/:id',c=>save(c,false))
route.get('/admin/campaigns/:id/preview',async c=>{
 const row=(await sql`select c.*,to_char(start_at,'YYYY-MM-DD"T"HH24:MI') as start_at,to_char(end_at,'YYYY-MM-DD"T"HH24:MI') as end_at,
  l.config from campaign_campaign c join campaign_landings l on l.id=c.landing_id where c.id=${positiveId(c.req.param('id'))} and c.service=15`)[0]
 if(!row)return c.json({error:'Campaign not found'},404)
 return c.json({...row,rule:(await getEventCatalog()).find(r=>r.id===Number(row.event_id)),state:'active'})
})
route.post('/admin/campaigns/:id/publish',async c=>{
 try{
  const body=await c.req.json().catch(()=>({}))
  const row=await sql.begin(async tx=>{
   const draft=(await tx`select c.*,to_char(start_at,'YYYY-MM-DD"T"HH24:MI') as start_at,to_char(end_at,'YYYY-MM-DD"T"HH24:MI') as end_at,
    l.config from campaign_campaign c join campaign_landings l on l.id=c.landing_id where c.id=${positiveId(c.req.param('id'))} and c.service=15 for update of c`)[0]
   if(!draft)throw new Error('Assign a landing before publishing.')
   campaignInput(draft); landingConfig(draft.config)
   if(draft.config.layout==='video'?!draft.config.video:!draft.config.image)throw new Error('Upload the landing creative before publishing.')
   const rule=(await getEventCatalog()).find(r=>r.id===Number(draft.event_id))
   if(draft.url_mode==='subscription-service')subscriptionServicePath(rule?.subscription_service_type)
   const old=body.restore_revision_id?(await tx`select data from campaign_revisions where id=${positiveId(body.restore_revision_id)} and campaign_id=${draft.id}`)[0]:null
   if(body.restore_revision_id&&!old)throw new Error('Revision not found.')
   const revision=(await tx`insert into campaign_revisions (campaign_id,data,actor_id) values (${draft.id},${tx.json(old?.data || {...draft,subscription_service_type:rule?.subscription_service_type,legacy_routes:false})},${c.get('admin').id}) returning id`)[0]
   await tx`update campaign_campaign set published_revision_id=${revision.id},lifecycle='published',status='active',legacy_routes=${old?.data?.legacy_routes === true},updated_at=(now() at time zone 'Asia/Dhaka') where id=${draft.id}`
   await audit(tx,c.get('admin').id,old?'restore':'publish','campaign',Number(draft.id),{revision_id:revision.id})
   return revision
  });return c.json(row)
 }catch(e:any){return c.json({error:e.message},400)}
})
route.get('/admin/campaigns/:id/revisions',async c=>c.json(await sql`select id,data,created_at from campaign_revisions where campaign_id=${positiveId(c.req.param('id'))} order by id desc`))
route.post('/admin/campaigns/:id/status',async c=>{
 const body=await c.req.json()
 if(!['paused','archived','published'].includes(body.status))return c.json({error:'Invalid status'},400)
 const result=await sql.begin(async tx=>{
  const row=(await tx`update campaign_campaign set lifecycle=${body.status},status=${body.status==='published'?'active':'inactive'},updated_at=(now() at time zone 'Asia/Dhaka')
   where id=${positiveId(c.req.param('id'))} and service=15 and (published_revision_id is not null or ${body.status==='archived'}) returning id`)[0]
  if(row)await audit(tx,c.get('admin').id,body.status,'campaign',Number(row.id))
  return row
 });return result?c.json(result):c.json({error:'Publish a revision first.'},400)
})
route.post('/admin/campaigns/landings',async c=>{
 const body=await c.req.json()
 try{
  const config=landingConfig(body.config),name=text(body.name,200);if(!name)throw new Error('Landing name required.')
  const row=await sql.begin(async tx=>{
   const result=positiveId(body.id)?(await tx`update campaign_landings set name=${name},config=${tx.json(config)},updated_at=(now() at time zone 'Asia/Dhaka') where id=${Number(body.id)} returning id`)[0]:
    (await tx`insert into campaign_landings (name,config) values (${name},${tx.json(config)}) returning id`)[0]
   if(!result)throw new Error('Landing not found')
   await audit(tx,c.get('admin').id,'save','landing',Number(result.id),{name,config});return result
  });return c.json(row)
 }catch(e:any){return c.json({error:e.message},400)}
})
route.post('/admin/campaigns/legal',async c=>{
 const b=await c.req.json()
 if(!['terms','privacy-policy'].includes(b.slug)||!text(b.title,200)||typeof b.markdown!=='string'||b.markdown.length>100000)return c.json({error:'Invalid legal document.'},400)
 if(b.publish&&!b.markdown.trim())return c.json({error:'Add the approved legal text before publishing.'},400)
 await sql.begin(async tx=>{
  await tx`update campaign_legal_documents set title=${text(b.title,200)},draft_markdown=${b.markdown},
   published_markdown=case when ${b.publish===true} then ${b.markdown} else published_markdown end,updated_at=(now() at time zone 'Asia/Dhaka') where slug=${b.slug}`
  await audit(tx,c.get('admin').id,b.publish?'publish':'save','legal',null,{slug:b.slug,markdown:b.markdown})
 });return c.json({ok:true})
})
route.post('/admin/campaigns/vendors',async c=>{
 const body=await c.req.json()
 try{
  const name=text(body.name,200),click=text(body.click_id_name||'click_id',50),url=text(body.passback_url,2000)
  const hosts=String(body.callback_hosts||'').split(',').map((v:string)=>v.trim().toLowerCase()).filter(Boolean)
  if(!name||!/^\w+$/.test(click)||hosts.some(v=>! /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(v)))throw new Error('Invalid vendor name, click field or callback hosts.')
  if(url){const parsed=new URL(url.replaceAll('{click_id}','example').replaceAll('{transaction_id}','example'))
   if(parsed.protocol!=='https:'||!hosts.includes(parsed.hostname)||parsed.username||parsed.password)throw new Error('Callback must use HTTPS and an approved hostname.')}
  if(body.callback_enabled&&!url)throw new Error('Callback URL required.')
  const row=await sql.begin(async tx=>{
   const result=positiveId(body.id)?(await tx`update campaign_adnetwork set name=${name},click_id_name=${click},passback_url=${url||null},enabled=${body.enabled!==false},
    callback_enabled=${body.callback_enabled===true},callback_hosts=${tx.json(hosts)},updated_at=(now() at time zone 'Asia/Dhaka') where id=${Number(body.id)} returning id`)[0]:
    (await tx`insert into campaign_adnetwork (name,description,company_id,click_id_name,passback_url,callback_hosts,callback_enabled,enabled,created_at,updated_at)
     values (${name},'',15,${click},${url||null},${tx.json(hosts)},${body.callback_enabled===true},${body.enabled!==false},(now() at time zone 'Asia/Dhaka'),(now() at time zone 'Asia/Dhaka')) returning id`)[0]
   if(!result)throw new Error('Vendor not found')
   await audit(tx,c.get('admin').id,'save','vendor',Number(result.id),{name,click,hosts,callback_enabled:body.callback_enabled});return result
  });return c.json(row)
 }catch(e:any){return c.json({error:e.message},400)}
})
route.post('/admin/campaigns/assets',async c=>{
 const data=await c.req.parseBody();const file=data.file
 if(!(file instanceof File)||file.size<1||file.size>50*1024*1024)return c.json({error:'Choose an image or video up to 50 MB.'},400)
 const bytes=Buffer.from(await file.arrayBuffer()),header=bytes.subarray(0,16)
 const mime=header.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'image/png':
  header[0]===255&&header[1]===216&&header[2]===255?'image/jpeg':
  header.toString('ascii',0,4)==='RIFF'&&header.toString('ascii',8,12)==='WEBP'?'image/webp':
  header.toString('ascii',4,8)==='ftyp'?'video/mp4':null
 if(!mime)return c.json({error:'Use a valid JPG, PNG, WEBP or MP4 file.'},400)
 const ext=({'image/png':'png','image/jpeg':'jpg','image/webp':'webp','video/mp4':'mp4'} as any)[mime]
 if(!process.env.MINIO_ACCESS_KEY||!process.env.MINIO_SECRET_KEY)return c.json({error:'MinIO is not configured.'},503)
 const client=new S3Client({endpoint:process.env.MINIO_ENDPOINT,region:process.env.MINIO_REGION||'us-east-1',forcePathStyle:true,
  credentials:{accessKeyId:process.env.MINIO_ACCESS_KEY,secretAccessKey:process.env.MINIO_SECRET_KEY}})
 const key=`campaigns/${randomUUID()}.${ext}`,bucket=process.env.MINIO_BUCKET_NAME||'quizard-images'
 await client.send(new PutObjectCommand({Bucket:bucket,Key:key,Body:bytes,ContentType:mime,CacheControl:'public, max-age=31536000, immutable'}))
 const url=`${(process.env.MINIO_PUBLIC_URL||process.env.MINIO_ENDPOINT||'https://s3.quizard.live').replace(/\/$/,'')}/${bucket}/${key}`
 const result=(await sql`insert into campaign_assets (object_key,url,mime,name,bytes,actor_id) values (${key},${url},${mime},${text(file.name,200)},${file.size},${c.get('admin').id}) returning *`)[0]
 await audit(sql,c.get('admin').id,'upload','asset',Number(result.id),{key,mime})
 return c.json(result,201)
})
route.post('/admin/campaigns/groups',async c=>{
 try{
  const body=await c.req.json(),emails=recipients(body.emails),name=text(body.name,100)
  if(!name)throw new Error('Name required')
  const row=positiveId(body.id)?(await sql`update campaign_recipient_groups set name=${name},emails=${sql.json(emails)},updated_at=(now() at time zone 'Asia/Dhaka') where id=${Number(body.id)} returning id`)[0]:
   (await sql`insert into campaign_recipient_groups(name,emails) values (${name},${sql.json(emails)}) returning id`)[0]
  if(!row)throw new Error('Group not found')
  await audit(sql,c.get('admin').id,'save','recipient-group',Number(row.id),{name,emails});return c.json(row)
 }catch(e:any){return c.json({error:e.message},400)}
})
route.post('/admin/campaigns/schedules',async c=>{
 const b=await c.req.json();const hour=Number(b.hour),minute=Number(b.minute)
 if(!text(b.name)||!reportTypes.includes(b.report_type)||!positiveId(b.recipient_group_id)||!Number.isInteger(hour)||hour<0||hour>23||!Number.isInteger(minute)||minute<0||minute>59)return c.json({error:'Invalid report schedule.'},400)
 const group=(await sql`select id from campaign_recipient_groups where id=${Number(b.recipient_group_id)}`)[0]
 if(!group)return c.json({error:'Recipient group not found'},400)
 const row=positiveId(b.id)?(await sql`update campaign_report_schedules set name=${text(b.name,100)},report_type=${b.report_type},campaign_id=${positiveId(b.campaign_id)},
  recipient_group_id=${group.id},hour=${hour},minute=${minute},enabled=${b.enabled===true},updated_at=(now() at time zone 'Asia/Dhaka') where id=${Number(b.id)} returning id`)[0]:
  (await sql`insert into campaign_report_schedules (name,report_type,campaign_id,recipient_group_id,hour,minute,enabled)
   values (${text(b.name,100)},${b.report_type},${positiveId(b.campaign_id)},${group.id},${hour},${minute},${b.enabled===true}) returning id`)[0]
 if(!row)return c.json({error:'Schedule not found'},404)
 await audit(sql,c.get('admin').id,'save','schedule',Number(row.id),b);return c.json(row)
})
route.post('/admin/campaigns/reports/preview',async c=>{
 try{const b=await c.req.json();return c.json(await renderReport(b.report_type,b.date,positiveId(b.campaign_id)))}catch(e:any){return c.json({error:e.message},400)}
})
route.post('/admin/campaigns/reports/send',async c=>{
 try{
  const b=await c.req.json();if(b.confirm!==true)throw new Error('Confirm the displayed recipients before sending.')
  const report=await renderReport(b.report_type,b.date,positiveId(b.campaign_id))
  const row=await enqueueReport(report,recipients(b.emails),`manual:${randomUUID()}`,c.get('admin').id)
  await audit(sql,c.get('admin').id,'queue','report',Number(row.id),{date:b.date,type:b.report_type,recipients:b.emails})
  return c.json(row,202)
 }catch(e:any){return c.json({error:e.message},400)}
})
route.get('/admin/campaigns/reports/runs/:id',async c=>{
 const row=(await sql`select * from campaign_report_runs where id=${positiveId(c.req.param('id'))}`)[0]
 return row?c.json(row):c.json({error:'Report not found'},404)
})
export default route
