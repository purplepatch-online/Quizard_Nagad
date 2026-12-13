import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'
import sql from '../src/db'
const frontend=process.env.CAMPAIGN_FRONTEND_PATH||'/home/fedora/projects/quizard-nextjs-frontend'
const legacySnapshot=new URL('./data/django-quizard-campaigns-2026-10-08.json',import.meta.url)
const client=new S3Client({endpoint:process.env.MINIO_ENDPOINT,region:process.env.MINIO_REGION||'us-east-1',forcePathStyle:true,
 credentials:{accessKeyId:process.env.MINIO_ACCESS_KEY||'',secretAccessKey:process.env.MINIO_SECRET_KEY||''}})
async function asset(file:string){
 let buffer:Buffer
 try{buffer=await readFile(`${frontend}/public/${file}`)}catch{
  const git=Bun.spawnSync(['git','show',`origin/live/next16:public/${file}`],{cwd:frontend})
  if(git.exitCode!==0)return null
  buffer=Buffer.from(git.stdout)
 }
 const ext=file.split('.').pop(),mime=ext==='mp4'?'video/mp4':ext==='png'?'image/png':ext==='webp'?'image/webp':'image/jpeg'
 const key=`campaigns/imported/${createHash('sha256').update(buffer).digest('hex')}.${ext}`
 const existing=(await sql`select url from campaign_assets where object_key=${key}`)[0]
 if(existing)return existing.url
 const bucket=process.env.MINIO_BUCKET_NAME||'quizard-images'
 await client.send(new PutObjectCommand({Bucket:bucket,Key:key,Body:buffer,ContentType:mime,CacheControl:'public, max-age=31536000, immutable'}))
 const url=`${(process.env.MINIO_PUBLIC_URL||process.env.MINIO_ENDPOINT||'https://s3.quizard.live').replace(/\/$/,'')}/${bucket}/${key}`
 await sql`insert into campaign_assets (object_key,url,mime,name,bytes) values (${key},${url},${mime},${file},${buffer.length}) on conflict do nothing`
 return url
}
let stage='schema migration'
try{
 const migration=(await readFile(new URL('../migrations/20261014_campaign_management.sql',import.meta.url),'utf8')).replace(/^BEGIN;\s*/,'').replace(/COMMIT;\s*$/,'')
 await sql.begin(tx=>tx.unsafe(migration).simple())
 stage='creative import'
 const configurations=[
  [1,34,'banners/main/ramadan.webp'],[2,34,'banners/main/ramadan.webp'],[3,150,'banners/campaign/camp3_latest.jpeg'],
  [4,75,'banners/main/sports.jpg'],[5,150,'banners/campaign/camp3_latest.jpeg'],[6,149,'banners/main/brainPower.jpg'],
  [7,34,'banners/campaign/camp7.jpeg'],[8,75,'banners/campaign/sports-camp8.jpeg'],[9,150,'banners/campaign/camp9.png'],
  [10,150,'banners/campaign/camp10.jpeg'],[11,150,'banners/campaign/camp11.jpeg']
 ] as const
 const ruleIds=new Set((await sql`select id from cms_rules where company_id=15`).map(r=>Number(r.id)))
 let count=0;let defaultLanding:any=null
 for(const [number,eventId,file] of configurations){
  if(!ruleIds.has(eventId))continue
  const path=number===1?'campaign':`campaign${number}`
  const existing=(await sql`select landing_id from campaign_aliases where path=${path}`)[0]
  if(existing){if(number===1)defaultLanding=existing.landing_id;continue}
  const image=await asset(file)||await asset('banners/campaign/camp3_latest.jpeg')
  if(!image)throw new Error('Legacy creative unavailable; seed stopped before publication.')
  const video=number===10?await asset('banners/campaign/camp10.mp4'):null
  const config={layout:video?'video':'image-login',heading:'কুইজ খেলুন, পুরস্কার জিতুন',description:'পছন্দের কুইজে অংশ নিন। খেলতে আপনার মোবাইল নম্বর দিয়ে লগইন করুন।',
   image,poster:image,video:video||'',cta:'খেলুন',rules:true,accent:'#7c3aed',title:'Quizard Campaign',metadataDescription:'কুইজ খেলুন, পুরস্কার জিতুন।',autoplay:false}
  const created=await sql.begin(async tx=>{
   const row=(await tx`insert into campaign_landings (name,config) values (${`Imported campaign ${number}`},${tx.json(config)}) returning id`)[0]
   await tx`insert into campaign_aliases(path,landing_id,event_id) values (${path},${row.id},${eventId}) on conflict do nothing`
   return row.id
  });if(number===1)defaultLanding=created;count++
 }
 if(!defaultLanding)throw new Error('Daily landing missing.')
 stage='campaign mapping'
 const campaigns=await sql`select * from campaign_campaign where service=15 and published_revision_id is null and slug is null`
 for(const campaign of campaigns){
  const config=(await sql`select config from campaign_landings where id=${defaultLanding}`)[0].config
  await sql.begin(async tx=>{
   const data={...campaign,slug:`campaign-${campaign.id}`,event_id:34,landing_id:defaultLanding,config,lookback_days:30,legacy_routes:true,start_at:null,end_at:null}
   const revision=(await tx`insert into campaign_revisions(campaign_id,data) values (${campaign.id},${tx.json(data)}) returning id`)[0]
   await tx`update campaign_campaign set slug=${data.slug},event_id=34,landing_id=${defaultLanding},published_revision_id=${revision.id},
    legacy_routes=true,lifecycle=${campaign.status==='active'?'published':'paused'} where id=${campaign.id}`
  })
 }
 stage='latest Django campaign sync'
 const snapshot=JSON.parse(await readFile(legacySnapshot,'utf8'))
 const eventById=new Map<number,number>([[288,150],[289,150],[291,150],[294,34],[295,149]])
 const tournamentLanding=Number((await sql`select landing_id from campaign_aliases where path='campaign3'`)[0]?.landing_id||0)
 if(!tournamentLanding)throw new Error('The imported tournament landing is missing.')
 const bcsLanding=await sql.begin(async tx=>{
  const alias=(await tx`select landing_id from campaign_aliases where path='tournament/BCS'`)[0]
  if(alias)return Number(alias.landing_id)
  const source=(await tx`select config from campaign_landings where id=${tournamentLanding}`)[0]
  const landing=(await tx`insert into campaign_landings(name,config) values ('Imported BCS campaign landing',${tx.json(source.config)}) returning id`)[0]
  await tx`insert into campaign_aliases(path,landing_id,event_id) values ('tournament/BCS',${landing.id},149),('campaign/tournament',${tournamentLanding},150) on conflict(path) do nothing`
  return Number(landing.id)
 })
 for(const vendor of snapshot.vendors){
  await sql`insert into campaign_adnetwork(id,name,description,click_id_name,company_id,enabled,callback_hosts,callback_enabled,created_at,updated_at)
   values(${vendor.id},${vendor.name},${vendor.description||vendor.name},${vendor.click_id_name||'click_id'},${vendor.company_id},true,'[]',false,
    (now() at time zone 'Asia/Dhaka'),(now() at time zone 'Asia/Dhaka'))
   on conflict(id) do update set name=excluded.name,description=excluded.description,click_id_name=excluded.click_id_name,updated_at=(now() at time zone 'Asia/Dhaka')`
 }
 let imported=0,refreshed=0
 for(const campaign of snapshot.campaigns){
  const existing=(await sql`select id,published_revision_id,slug,status,vendor_id,conversion_count,payout,url from campaign_campaign where id=${campaign.id}`)[0]
  if(existing){
   const changed=existing.status!==campaign.status||Number(existing.vendor_id)!==campaign.vendor_id||Number(existing.conversion_count)!==campaign.conversion_count||
    Number(existing.payout)!==Number(campaign.payout)||(existing.url||'')!==campaign.url
   await sql`update campaign_campaign set name=${campaign.name},service=${campaign.service},campaign_type=${campaign.campaign_type},status=${campaign.status},
    payout=${campaign.payout},"payoutBDT"=${campaign.payout_bdt},url=${campaign.url},conversion_count=${campaign.conversion_count},vendor_id=${campaign.vendor_id},
    lifecycle=case when ${campaign.status}='active' then lifecycle else 'paused' end,updated_at=(now() at time zone 'Asia/Dhaka') where id=${campaign.id}`
   if(changed)await sql`insert into campaign_audit(action,entity,entity_id,data) values('legacy-refresh','campaign',${campaign.id},${sql.json({source:'Django develop_m',snapshot:'2026-10-08',status:campaign.status})})`
   refreshed++
   continue
  }
  const eventId=eventById.get(campaign.id)
  if(!eventId)continue
  const landingId=eventId===149?bcsLanding:tournamentLanding
  const saved=await sql.begin(async tx=>{
   const row=(await tx`insert into campaign_campaign(id,name,service,company_id,campaign_type,status,payout,"payoutBDT",url,conversion_count,vendor_id,
    slug,event_id,landing_id,lifecycle,start_at,end_at,lookback_days,payout_currency,legacy_routes,created_at,updated_at)
    values(${campaign.id},${campaign.name},${campaign.service},15,${campaign.campaign_type},${campaign.status},${campaign.payout},${campaign.payout_bdt},${campaign.url},
    ${campaign.conversion_count},${campaign.vendor_id},${`campaign-${campaign.id}`},${eventId},${landingId},${campaign.status==='active'?'published':'paused'},
    null,null,30,'USD',false,${campaign.created_at}::timestamp,${campaign.updated_at}::timestamp) returning *`)[0]
   const config=(await tx`select config from campaign_landings where id=${landingId}`)[0].config
   const data={...row,id:campaign.id,slug:`campaign-${campaign.id}`,event_id:eventId,landing_id:landingId,config,lookback_days:30,payout_currency:'USD',legacy_routes:false}
   const revision=(await tx`insert into campaign_revisions(campaign_id,data) values(${campaign.id},${tx.json(data)}) returning id`)[0]
   await tx`update campaign_campaign set published_revision_id=${revision.id} where id=${campaign.id}`
   await tx`insert into campaign_audit(action,entity,entity_id,data) values('legacy-import','campaign',${campaign.id},${tx.json({source:'Django develop_m',snapshot:'2026-10-08'})})`
   return row
  })
  if(saved)imported++
 }
 await sql`select setval(pg_get_serial_sequence('campaign_campaign','id'),greatest((select max(id) from campaign_campaign),1000000),true)`
 await sql`select setval(pg_get_serial_sequence('campaign_adnetwork','id'),greatest((select max(id) from campaign_adnetwork),1000),true)`
 const mapped=Number((await sql`select count(*) as count from campaign_campaign where service=15 and published_revision_id is not null`)[0].count)
 console.log(`Campaign schema ready; ${count} landing aliases created, ${mapped} existing QCIDs mapped, ${imported} latest Quizard campaigns added and ${refreshed} refreshed from Django. Mail schedules remain disabled.`)
}catch(e:any){console.error('Campaign setup failed.',{stage,name:e.name,code:e.code,constraint:e.constraint,message:e.message?.replace(/password[^\n]*/ig,'[redacted]').slice(0,150)});process.exitCode=1}
finally{await sql.end();client.destroy()}
