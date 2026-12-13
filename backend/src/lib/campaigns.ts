import { randomUUID } from 'node:crypto'
import sql from '../db'
import { getEventCatalog } from './eventCatalog'
import { campaignEventId, subscriptionServicePath, campaignState, positiveId, text, uuid } from './campaignValidation'
import { starcomCampaign, starcomClick } from './starcom'
import { ggPostbackCampaign, ggFirstPaymentConversion } from './ggPostback'

export async function audit(db:any, actor:number|null, action:string, entity:string, id:number|null, data:any = {}) {
 await db`insert into campaign_audit (actor_id,action,entity,entity_id,data) values (${actor},${action},${entity},${id},${db.json(data)})`
}
export async function resolveLanding(path:string, qcid:unknown, canonical = false, database:any=sql, catalog:any=getEventCatalog) {
 let campaign:any = null
 if (qcid != null && qcid !== '' && !positiveId(qcid)) throw new Error('Invalid campaign ID.')
 if (qcid) campaign = (await database`select c.id,c.lifecycle,c.published_revision_id,r.data from campaign_campaign c
  left join campaign_revisions r on r.id=c.published_revision_id where c.id=${Number(qcid)} and c.service=15`)[0]
 else if (canonical) campaign = (await database`select c.id,c.lifecycle,c.published_revision_id,r.data from campaign_campaign c
  left join campaign_revisions r on r.id=c.published_revision_id where c.service=15 and r.data->>'slug'=${path} order by c.id limit 1`)[0]
 if (qcid || canonical) {
  if (!campaign?.data || campaign.lifecycle === 'archived' || campaign.lifecycle === 'draft' || campaign.lifecycle === 'paused') return null
  if (canonical && path !== campaign.data.slug) throw new Error('Campaign URL and QCID do not match.')
  const data = campaign.data
  const isTournament = !canonical && (path.startsWith('tournament/') || path.startsWith('tournaments/'))
  const normalizedPath = path.startsWith('tournament/') ? `tournaments/${path.slice(11)}` : path
  if(isTournament && data.url_mode!=='subscription-service' && normalizedPath!=='tournaments/BCS')return null
  if(data.url_mode==='subscription-service' && !canonical && normalizedPath!==subscriptionServicePath(data.subscription_service_type))throw Error('Campaign URL does not match its published subscription service.')
  const alias = data.legacy_routes && !canonical ? (await database`select a.event_id,l.config from campaign_aliases a join campaign_landings l on l.id=a.landing_id where a.path=${path} or a.path=${normalizedPath}`)[0] : null
  if (alias) { data.config=alias.config;data.event_id=alias.event_id }
  data.event_id = data.url_mode==='subscription-service' ? Number(data.event_id) : campaignEventId(campaign.id, data.event_id, normalizedPath)
  const rule = (await catalog()).find(v=>v.id===Number(data.event_id))
  return { id:Number(campaign.id), revision_id:Number(campaign.published_revision_id), name:data.name,slug:data.slug,
   config:data.config, event_id:Number(data.event_id), rule, state:campaignState({...data,lifecycle:campaign.lifecycle}),
   start_at:data.start_at,end_at:data.end_at,lookback_days:data.lookback_days,legacy_routes:data.legacy_routes === true }
 }
 const alias = (await database`select a.event_id,l.config,l.name from campaign_aliases a join campaign_landings l on l.id=a.landing_id where a.path=${path}`)[0]
 if (!alias) return null
 return { id:null,revision_id:null,name:alias.name,config:alias.config,event_id:Number(alias.event_id),
  rule:(await catalog()).find(v=>v.id===Number(alias.event_id)),state:'active',slug:null }
}
export async function createVisit(body:any) {
 const resolved = await resolveLanding(text(body.path,200), body.qcid, body.canonical === true)
 if (!resolved || resolved.state !== 'active') throw new Error('Campaign is not currently available.')
 const sessionId = uuid(body.session_id) ? body.session_id : randomUUID()
 const id = uuid(body.request_id) ? body.request_id : randomUUID()
 const vendor = resolved.id ? (await sql`select v.click_id_name from campaign_campaign c
  join campaign_revisions r on r.id=c.published_revision_id
  join campaign_adnetwork v on v.id=(r.data->>'vendor_id')::bigint where c.id=${resolved.id}`)[0] : null
 const source:any = {}
 for (const key of ['utm_source','utm_medium','utm_campaign','source','fbclid','ttclid','rdt_cid']) {
  if (body.params?.[key]) source[key]=text(body.params[key],300)
 }
 const starcom = starcomCampaign(resolved.id) && starcomClick(body.params?.click_id) ? body.params.click_id : null
 if (starcom) source.starcom_click_id = starcom
 const click = starcom || (vendor && body.params?.[vendor.click_id_name] ? text(body.params[vendor.click_id_name],300) : null)
 const inserted = await sql`insert into campaign_visits (id,session_id,campaign_id,revision_id,source,click_id,event_id)
  values (${id},${sessionId},${resolved.id},${resolved.revision_id},${sql.json(source)},${click},${resolved.event_id})
  on conflict (id) do nothing returning id`
 if (!inserted.length) {
  const same = (await sql`select id from campaign_visits where id=${id} and session_id=${sessionId} and campaign_id is not distinct from ${resolved.id}`)[0]
  if (!same) throw new Error('Invalid visit token.')
 }
 if (starcom) {
  try {
   await sql`insert into starcom_clicks(qcid, click_id, clicked_at)
    select campaign_id, ${starcom}, created_at from campaign_visits where id=${id}
    on conflict (qcid, click_id) do nothing`
  } catch { console.error('[starcom] first click could not be recorded') }
 }
 return { visit_id:id, session_id:sessionId, campaign_id:resolved.id }
}
export async function associateVisit(visitId:any, userId:number, isNew = false) {
 if (!uuid(visitId)) return
 await sql`update campaign_visits set user_id=${userId},login_at=coalesce(login_at,(now() at time zone 'Asia/Dhaka')),
  is_registration=is_registration or ${isNew}
  where id=${visitId} and (user_id is null or user_id=${userId})`
}
export async function checkoutAttribution(body:any, userId:number, eventId:number, associate = true) {
 if (!body.campaign_visit_id) {
  if (body.qcid) throw new Error('Reopen the campaign link before subscribing so its attribution can be verified.')
  return null
 }
 if (!uuid(body.campaign_visit_id)) throw new Error('Invalid campaign visit.')
 const visit = (await sql`select v.*,c.lifecycle,r.data from campaign_visits v
  left join campaign_campaign c on c.id=v.campaign_id left join campaign_revisions r on r.id=v.revision_id
  where v.id=${body.campaign_visit_id} and (v.user_id is null or v.user_id=${userId})`)[0]
 if (!visit || Number(visit.event_id)!==eventId) throw new Error('Campaign visit does not match this quiz.')
 // An organic visit clears prior browser acquisition state. No stale sessionStorage fallback.
 if (!visit.campaign_id) return null
 if (body.qcid && Number(body.qcid)!==Number(visit.campaign_id)) throw new Error('Campaign identifiers disagree.')
 const current = (await resolveLanding('', visit.campaign_id))
 if (!current || current.state!=='active' || (!current.legacy_routes && current.event_id!==eventId)) throw new Error('Campaign is no longer eligible for checkout.')
 const fresh = (await sql`select id from campaign_visits where id=${visit.id} and created_at >=
  (now() at time zone 'Asia/Dhaka') - (${Number(current.lookback_days)} * interval '1 day')`)[0]
 if (!fresh) throw new Error('Campaign attribution has expired. Open the campaign link again.')
 if (associate) await associateVisit(visit.id,userId)
 const first = (await sql`select campaign_id,id from campaign_visits where session_id=${visit.session_id}
  and campaign_id is not null order by created_at,id limit 1`)[0]
 return { campaign_id:Number(visit.campaign_id), visit_id:visit.id, revision_id:Number(visit.revision_id),click_id:visit.click_id,
  vendor_id:visit.data.vendor_id, first_campaign_id:first ? Number(first.campaign_id):null,
  policy:'latest-qualified-touch-v1',lookback_days:Number(current.lookback_days),source:visit.source }
}

// Called only after a server-to-provider check, or a secret-authenticated provider webhook.
export async function campaignConversion(transaction:any, payload:any, verified:boolean, db:any=sql, env:Record<string,string|undefined>=process.env): Promise<void> {
 // Allowlisted QCIDs (GG_POSTBACK_CAMPAIGN_IDS, default empty) use the first-payment path in ggPostback.ts.
 const gg=ggPostbackCampaign(transaction.campaign_attribution?.campaign_id,env)
 if ((!verified && !gg) || !transaction.campaign_attribution) return
 if(db===sql) {
  await sql.begin(tx=>campaignConversion(transaction,payload,verified,tx,env))
  return
 }
 if (gg) { await ggFirstPaymentConversion(transaction,payload,db); return }
 await db`select id from subscription_subscriptions where id=${transaction.id} for update`
 const a=transaction.campaign_attribution
 const paymentSuccess=['SUCCEEDED_PAYMENT','SUCCEEDED','SUCCESS','PAID'].includes(String(payload.paymentStatus||'').toUpperCase())
 const cancelled=['CANCELLED','CANCELED','UNREGISTERED'].includes(String(payload.subscriptionStatus||payload.status||'').toUpperCase())
 const identity=payload.paymentId || payload.trxId || payload.transactionId
 if ((!paymentSuccess || !identity) && !cancelled) return
 const key = cancelled ? `cancel:${transaction.id}` : `payment:${transaction.id}:${identity}`
 const earlier = (await db`select id from campaign_conversions where subscription_id=${transaction.id} and type in ('payment','renewal') limit 1`)[0]
 const type = cancelled ? 'cancelled' : earlier ? 'renewal' : 'payment'
 const converted=(await db`insert into campaign_conversions (provider_key,subscription_id,campaign_id,visit_id,type,amount)
  values (${key},${transaction.id},${a.campaign_id},${a.visit_id},${type},${cancelled?null:Number(payload.amount ?? transaction.amount)})
  on conflict (provider_key) do nothing returning id`)[0]
 if (!converted || type !== 'payment') return
 await db`update campaign_campaign set conversion_count=coalesce(conversion_count,0)+1 where id=${a.campaign_id}`
 // Starcom QCIDs use only the signed POST queue, regardless of the CMS vendor switch.
 if (starcomCampaign(a.campaign_id)) return
 const vendor=(await db`select * from campaign_adnetwork where id=${a.vendor_id || null} and enabled=true and callback_enabled=true`)[0]
 if (vendor?.passback_url && a.click_id) {
  const url=vendor.passback_url.replaceAll('{click_id}',encodeURIComponent(a.click_id)).replaceAll('{transaction_id}',encodeURIComponent(String(identity)))
  await db`insert into campaign_callback_jobs (conversion_id,vendor_id,url) values (${converted.id},${vendor.id},${url}) on conflict do nothing`
 }
}
