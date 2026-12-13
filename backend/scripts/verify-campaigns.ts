// Uses uniquely named temporary campaign/visit records. Financial assertions
// run inside a transaction which is deliberately rolled back. No provider calls.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import sql from '../src/db'
import route from '../src/routes/campaignRoute'
import {createVisit,checkoutAttribution,campaignConversion,resolveLanding} from '../src/lib/campaigns'
import {renderReport} from '../src/lib/campaignReports'
const ids:number[]=[],visits:string[]=[];let landingId:number|null=null
const prefix=`uat-${randomUUID()}`
try{
 const unauthorized=await route.request('/admin/campaigns')
 assert.equal(unauthorized.status,401)
 assert.equal((await route.request('/admin/campaigns/reports/preview',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,401)
 const rule=(await sql`select id from cms_rules where company_id=15 and is_event=true and status='active' order by id limit 1`)[0]
 const user=(await sql`select id from auth_user where is_staff=true and is_active=true limit 1`)[0]
 assert(rule&&user,'An event and staff fixture are required.')
 const asset=(await sql`select url from campaign_assets where mime like 'image/%' limit 1`)[0]
 const config={layout:'image-login',heading:'Original heading',image:asset.url,cta:'Play',accent:'#7c3aed'}
 const landing=(await sql`insert into campaign_landings(name,config) values (${prefix},${sql.json(config)}) returning id`)[0];landingId=Number(landing.id)
 for(let n=0;n<2;n++){
  const c=(await sql`insert into campaign_campaign(name,slug,service,company_id,campaign_type,status,conversion_count,event_id,landing_id,lifecycle)
   values (${prefix+'-'+n},${prefix+'-'+n},15,15,'UAT','active',0,${rule.id},${landing.id},'published') returning id`)[0]
  ids.push(Number(c.id))
  const data={slug:prefix+'-'+n,name:prefix,event_id:Number(rule.id),config,lookback_days:30,vendor_id:null}
  const revision=(await sql`insert into campaign_revisions(campaign_id,data) values (${c.id},${sql.json(data)}) returning id`)[0]
  await sql`update campaign_campaign set published_revision_id=${revision.id} where id=${c.id}`
 }
 await sql`update campaign_landings set config=${sql.json({...config,heading:'Unpublished draft'})} where id=${landing.id}`
 assert.equal((await resolveLanding(prefix+'-0',null,true))?.config.heading,'Original heading','Draft leaked into publication')
 const session=randomUUID()
 for(const id of ids){const v=await createVisit({path:prefix+'-'+ids.indexOf(id),qcid:id,canonical:true,session_id:session,request_id:randomUUID(),params:{utm_source:prefix}});visits.push(v.visit_id)}
 const b=await checkoutAttribution({campaign_visit_id:visits[1],qcid:ids[1]},Number(user.id),Number(rule.id))
 assert.equal(b?.campaign_id,ids[1]);assert.equal(b?.first_campaign_id,ids[0])
 await assert.rejects(checkoutAttribution({campaign_visit_id:visits[1],qcid:ids[0]},Number(user.id),Number(rule.id)))
 await assert.rejects(checkoutAttribution({campaign_visit_id:visits[1]},Number(user.id),99999999))
 await sql`update campaign_visits set created_at=(now() at time zone 'Asia/Dhaka')-interval '31 days' where id=${visits[0]}`
 await assert.rejects(checkoutAttribution({campaign_visit_id:visits[0]},Number(user.id),Number(rule.id)))
 const organic=await createVisit({path:'campaign',session_id:session,request_id:randomUUID(),params:{utm_source:prefix}});visits.push(organic.visit_id)
 assert.equal(await checkoutAttribution({campaign_visit_id:organic.visit_id},Number(user.id),34),null)
 const sentinel=new Error('ROLLBACK_UAT')
 try{
  await sql.begin(async tx=>{
   const t=(await tx`insert into subscription_subscriptions(user_id,company_id,"serviceType",status,amount,campaign_attribution)
    values (${user.id},15,'UAT','PENDING',10,${tx.json(b)}) returning *`)[0]
   await campaignConversion(t,{paymentId:prefix,paymentStatus:'SUCCEEDED_PAYMENT',amount:10},false,tx)
   assert.equal((await tx`select count(*)::int as n from campaign_conversions where subscription_id=${t.id}`)[0].n,0)
   await campaignConversion(t,{paymentId:prefix,paymentStatus:'SUCCEEDED_PAYMENT',amount:10},true,tx)
   await campaignConversion(t,{paymentId:prefix,paymentStatus:'SUCCEEDED_PAYMENT',amount:10},true,tx)
   await campaignConversion(t,{paymentId:prefix+'-renew',paymentStatus:'SUCCEEDED_PAYMENT',amount:10},true,tx)
   const counts=await tx`select type,count(*)::int as n from campaign_conversions where subscription_id=${t.id} group by type`
   assert.equal(counts.find(v=>v.type==='payment')?.n,1);assert.equal(counts.find(v=>v.type==='renewal')?.n,1)
   throw sentinel
  })
 }catch(e){if(e!==sentinel)throw e}
 assert.equal((await sql`select count(*)::int as n from campaign_conversions where campaign_id=${ids[1]}`)[0].n,0)
 const report=await renderReport('campaign-funnel',new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),ids[1])
 assert(report.html.includes('Quizard Campaign Report'));assert(report.text_body.includes('Returning')||report.text_body.includes('returning_players'))
 assert.equal(report.dataset.rows.length,1)
 console.log('PASS: staff protection, frozen publication, A→B attribution, organic clearing, expiry, verified payment deduplication, renewal counting and report preview. No deliveries or provider requests.')
}catch(e:any){console.error('Campaign verification failed:',e.message);process.exitCode=1}
finally{
 if(visits.length)await sql`delete from campaign_visits where id=any(${sql.array(visits,2950)})`
 if(ids.length){await sql`update campaign_campaign set published_revision_id=null where id=any(${sql.array(ids,20)})`;await sql`delete from campaign_revisions where campaign_id=any(${sql.array(ids,20)})`;await sql`delete from campaign_campaign where id=any(${sql.array(ids,20)})`}
 if(landingId)await sql`delete from campaign_landings where id=${landingId}`
 await sql.end()
}
