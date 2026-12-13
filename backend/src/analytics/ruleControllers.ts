import type {Context} from 'hono'
import sql from '../db'
import {requireAdmin} from '../lib/requestAuth'
import {validateRule} from '../controllers/adminRuleControllers'
import {validatePrizes,resolvedRule} from './rules'
import {dhakaDay,validDay} from './filters'
import {invalidateEventCatalog} from '../lib/eventCatalog'
export async function previewPrizes(c:Context){const a=await requireAdmin(c);if(!a.user)return c.json({error:'Admin access required'},a.status);try{const p=validatePrizes((await c.req.json()).prizePolicy);return c.json(resolvedRule({prize_policy:p}))}catch(e:any){return c.json({error:e.message},400)}}
export async function ruleVersions(c:Context){const a=await requireAdmin(c);if(!a.user)return c.json({error:'Admin access required'},a.status);const id=Number(c.req.param('id'));if(!Number.isSafeInteger(id)||id<1)return c.json({error:'Invalid rule.'},400);return c.json(await sql`select id::text,event_id::text,version,snapshot,prize_policy,state,to_char(effective_from,'YYYY-MM-DD"T"HH24:MI:SS') as effective_from,to_char(effective_to,'YYYY-MM-DD"T"HH24:MI:SS') as effective_to,to_char(created_at,'YYYY-MM-DD"T"HH24:MI:SS') as created_at from cms_rule_versions where event_id=${id} and portal_id=15 order by version desc`)}
export async function saveRuleVersion(c:Context){const a=await requireAdmin(c);if(!a.user)return c.json({error:'Admin access required'},a.status);try{
 const id=Number(c.req.param('id')),body=await c.req.json(),date=String(body.effectiveFrom||dhakaDay())
 if(!Number.isSafeInteger(id)||id<1||!validDay(date)||date<dhakaDay())throw new Error('Choose a rule and an effective date no earlier than today.')
 const result=await sql.begin(async tx=>{
  await tx`select pg_advisory_xact_lock(hashtext(${`rule-version:${id}`}))`
  const current=(await tx`select *,to_char(sdate,'YYYY-MM-DD') as sdate,to_char(edate,'YYYY-MM-DD') as edate from cms_rules where id=${id} and company_id=15 and is_event=true for update`)[0]
  if(!current)throw new Error('Quizard rule not found.')
  const changes=validateRule(body.rule||body,current),snapshot=Object.fromEntries(changes.map(x=>[x.column,x.value]));snapshot.category=JSON.parse(snapshot.category||'[]')
  const prizes=validatePrizes(body.prizePolicy||{}),publish=body.publish===true
  // Weekly prize changes begin on Thursday; never alter a running weekly window.
  if(publish&&prizes.weekly?.enabled&&new Date(date+'T12:00:00Z').getUTCDay()!==4)throw new Error('A weekly prize policy must take effect on a Thursday.')
  let versions=await tx`select * from cms_rule_versions where event_id=${id} order by version desc`
  if(!versions.length){const base=Object.fromEntries(validateRule({},current).map(x=>[x.column,x.value]));base.category=JSON.parse(base.category||'[]');await tx`insert into cms_rule_versions(event_id,version,snapshot,prize_policy,state,effective_from,created_by,published_by,published_at) values(${id},1,${tx.json(base)},${tx.json(current.prize_policy||{})},'published','1900-01-01'::timestamp,${a.user!.id},${a.user!.id},(now() at time zone 'Asia/Dhaka'))`;versions=await tx`select * from cms_rule_versions where event_id=${id} order by version desc`}
  const number=Number(versions[0].version)+1
  if(publish){const latest=versions.find(v=>v.state==='published');if(latest&&String(latest.effective_from).slice(0,10)>=date&&Number(latest.version)>1)throw new Error('A published policy already covers this date. Choose a later effective date.');await tx`update cms_rule_versions set effective_to=${date}::text::date,state='superseded' where event_id=${id} and state='published' and effective_to is null`}
  const row=(await tx`insert into cms_rule_versions(event_id,version,snapshot,prize_policy,state,effective_from,created_by,published_by,published_at) values(${id},${number},${tx.json(snapshot)},${tx.json(prizes)},${publish?'published':'draft'},${date}::text::date,${a.user!.id},${publish?a.user!.id:null},case when ${publish} then (now() at time zone 'Asia/Dhaka') else null end) returning id::text,version,state`)[0]
  await tx`insert into analytics_rule_audit(event_id,version_id,actor_id,action,details) values(${id},${row.id},${a.user!.id},${publish?'publish':'draft'},${tx.json({effectiveFrom:date})})`
  return row
 })
 await activateRuleVersions();return c.json({success:true,...result},201)
}catch(e:any){return c.json({error:e.message||'Could not publish policy.'},400)}}
export async function activateRuleVersions(){
 const due=await sql`select v.* from cms_rule_versions v join cms_rules r on r.id=v.event_id where v.state='published' and v.effective_from<=(now() at time zone 'Asia/Dhaka') and (v.effective_to is null or v.effective_to>(now() at time zone 'Asia/Dhaka')) and r.current_rule_version_id is distinct from v.id`
 for(const v of due)await sql.begin(async tx=>{
  await tx`select pg_advisory_xact_lock(hashtext(${`rule-version:${v.event_id}`}))`
  const fields=Object.entries(v.snapshot).filter(([key])=>['events','event_type','round','question_set','passing_score','allocated_time','round_xp','banner_url','status','language','sdate','edate','leaderboardDuration','termsConditions','prize1','prize2','prize3','category','theme','subscription_price','subscription_currency','subscription_frequency','subscription_service_type'].includes(key))
  const values=fields.map(([k,val])=>k==='category'?JSON.stringify(val):val)
  const assignments=fields.map(([k],i)=>`"${k}"=$${i+1}${k==='category'?'::text::jsonb':['sdate','edate'].includes(k)?'::text::date':''}`).join(',')
  await tx.unsafe(`update cms_rules set ${assignments},prize_policy=$${values.length+1}::text::jsonb,current_rule_version_id=$${values.length+2}::bigint,updated_at=(now() at time zone 'Asia/Dhaka') where id=$${values.length+3} and current_rule_version_id is distinct from $${values.length+2}::bigint`,[...values,JSON.stringify(v.prize_policy),v.id,v.event_id])
 });if(due.length)invalidateEventCatalog();return due.length
}
