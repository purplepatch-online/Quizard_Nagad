'use server'

import { cookies, headers } from 'next/headers'
import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
const BASE = process.env.NEXT_PUBLIC_BASE_URL || 'https://cms.quizard.live'
async function request(path, options = {}, admin = false) {
 const store = await cookies()
 const token = admin ? store.get('quizard_admin_token')?.value : store.get('auth_token')?.value
 try {
  const response = await fetch(`${BASE}/api/${path}`, { ...options, cache:'no-store',
   headers:{'Content-Type':'application/json', ...(token?{Authorization:`Token ${token}`} : {}), ...options.headers} })
  const result = await response.json().catch(()=>({error:'The server returned an invalid response.'}))
  return response.ok ? result : {error:result.error || result.message || 'The request failed.',status:response.status}
 }catch{return {error:'Campaign service is unavailable. Please try again.'}}
}
export async function getCampaign(path,qcid,canonical=false) {
 const params=new URLSearchParams({path,canonical:String(canonical)})
 if(qcid)params.set('qcid',String(qcid))
 return request(`campaigns/resolve?${params}`)
}
export async function getCampaignLegal(slug){return request(`campaigns/legal/${slug}`)}
export async function loginMetaCampaignGuest(visitId) {
 const store=await cookies()
 if(!visitId||store.get('campaign_visit')?.value!==visitId)return {error:'Reopen the campaign before subscribing.'}
 const h=await headers()
 const result=await request('campaigns/meta-guest-login',{method:'POST',
  headers:{'X-Forwarded-For':h.get('x-forwarded-for')||'127.0.0.1'},
  body:JSON.stringify({visit_id:visitId,session_id:store.get('campaign_session')?.value})})
 if(result.error||!result.token)return result
 store.set('auth_token',result.token,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:60*60*24*3650})
 return result
}
export async function getMetaGuestProfile(requestId) {
 return request(`campaigns/meta-guest-profile?subscription_request_id=${encodeURIComponent(requestId)}`)
}
export async function completeMetaGuestProfile(requestId,msisdn,name) {
 const result=await request('campaigns/meta-guest-profile',{method:'POST',
  body:JSON.stringify({subscription_request_id:requestId,msisdn,name})})
 if(result.error||!result.token)return result
 const store=await cookies()
 store.set('auth_token',result.token,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:60*60*24*3650})
 return result
}
export async function beginCampaignVisit({path,qcid,canonical,params,request_id}) {
 const store=await cookies();const session=store.get('campaign_session')?.value || randomUUID()
 const h=await headers()
 const result=await request('campaigns/visits',{method:'POST',headers:{'X-Forwarded-For':h.get('x-forwarded-for') || '127.0.0.1'},
  body:JSON.stringify({path,qcid,canonical,params,request_id,session_id:session})})
 if(!result.error){
  store.set('campaign_session',session,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:90*86400})
  store.set('campaign_visit',result.visit_id,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:30*86400})
 }
 return result
}
export async function campaignAdmin(path='',method='GET',body) {
 if(!/^[a-z0-9/_-]*$/i.test(path)||!['GET','POST','PUT'].includes(method))return {error:'Unsupported campaign action.'}
 const result=await request(`admin/campaigns${path?'/'+path:''}`,{method,...(body!==undefined?{body:JSON.stringify(body)}:{})},true)
 if(!result.error&&method!=='GET')revalidatePath('/admin/campaigns')
 return result
}
