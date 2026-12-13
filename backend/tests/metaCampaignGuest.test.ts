import { expect, test } from 'bun:test'
import { loginMetaCampaignGuest, completeMetaGuestProfile, getMetaGuestPayment } from '../src/lib/metaCampaignGuest'

const visit={id:'12345678-1234-4234-8234-123456789012',campaign_id:295,event_id:149,user_id:null,username:null}
const body={visit_id:visit.id,session_id:'12345678-1234-4234-8234-123456789013'}
test('BCS campaign guest login uses a server-generated temporary identifier and verified visit',async()=>{
 const result=await loginMetaCampaignGuest(async(parts:any,...values:any[])=>{
  if (parts.join('?').includes('select id from auth_user')) return []
  expect(parts.join('?')).toContain('v.session_id =')
  expect(values).toEqual([body.visit_id,body.session_id])
  return [visit]
 },async()=>({state:'active',rule:{id:149,status:'active'}}),async(data:any,guest:boolean)=>{
  expect(guest).toBe(true);expect(data.msisdn).toMatch(/^20\d{8}$/)
  expect(data.qcid).toBe(295);expect(data.campaign_visit_id).toBe(visit.id)
  return {token:'test-token',isNewUser:true}
 },body)
 expect(result.token).toBe('test-token')
})
test('QCID 289 BCS Meta campaign uses its own verified visit and checkout attribution',async()=>{
 const campaign={...visit,campaign_id:289}
 const result=await loginMetaCampaignGuest(async(parts:any,...values:any[])=>{
  if (parts.join('?').includes('select id from auth_user')) return []
  return [campaign]
 },async(path:string,qcid:number)=>{
  expect(path).toBe('tournament/BCS');expect(qcid).toBe(289)
  return {state:'active',rule:{id:149,status:'active'}}
 },async(data:any)=>{
  expect(data.qcid).toBe(289);expect(data.campaign_visit_id).toBe(campaign.id)
  return {token:'qcid-289-token'}
 },body)
 expect(result.token).toBe('qcid-289-token')
})
test('guest login is unavailable for other campaigns, inactive campaigns and existing real accounts',async()=>{
 const login=async()=>{throw new Error('Must not create an account')}
 for(const row of [null,{...visit,campaign_id:46},{...visit,event_id:150},{...visit,user_id:1,username:'1712345678'}]){
  await expect(loginMetaCampaignGuest(async()=>row?[row]:[],async()=>({state:'active',rule:{id:149,status:'active'}}),login,body)).rejects.toThrow()
 }
 await expect(loginMetaCampaignGuest(async()=>[visit],async()=>({state:'paused',rule:{id:149}}),login,body)).rejects.toThrow()
 await expect(loginMetaCampaignGuest(async()=>[visit],async()=>null,login,{...body,session_id:'bad'})).rejects.toThrow()
})
test('retries reuse the guest already associated with the visit',async()=>{
 const result=await loginMetaCampaignGuest(async()=>[{...visit,user_id:3,username:'2012345678'}],async()=>({state:'active',rule:{id:149,status:'active'}}),async(data:any)=>{
  expect(data.msisdn).toBe('2012345678');return {token:'same-token'}
 },body)
 expect(result.token).toBe('same-token')
})

test('profile pairing requires an owned confirmed payment and the actual payer',async()=>{
 const payment={id:42,campaign_id:295,username:'2012345678',confirmed_status:'SUCCEEDED_PAYMENT',paid_payer:'01712345678',campaign_attribution:{visit_id:visit.id}}
 for(const row of [null,{...payment,confirmed_status:null},{...payment,paid_payer:null},{...payment,username:'1712345678'}]){
  await expect(completeMetaGuestProfile(async()=>row?[row]:[],async()=>{throw Error('Must not log in')},3,{name:'Test',msisdn:'01712345678',subscription_request_id:'request'})).rejects.toThrow()
 }
 await expect(completeMetaGuestProfile(async()=>[payment],async()=>{throw Error('Must not log in')},3,{name:'Test',msisdn:'01812345678',subscription_request_id:'request'})).rejects.toThrow()
 const writes:string[]=[]
 const db:any=async(parts:any,...values:any[])=>{
  expect(parts.join('?')).toContain('s.campaign_id in (289, 295)');expect(values).toEqual([3,'request']);return [payment]
 }
 db.begin=async(fn:any)=>fn(async(parts:any)=>{
  const text=parts.join('?');writes.push(text)
  return text.includes('authtoken_token')?[{user_id:8}]:text.includes('returning id')?[{id:42}]:[]
 })
 const result=await completeMetaGuestProfile(db,async(data:any)=>{expect(data).toEqual({msisdn:'1712345678',portal:15});return{token:'paired-token'}},3,{name:' Test ',msisdn:'01712345678',subscription_request_id:'request'})
 expect(result).toEqual({token:'paired-token',msisdn:'1712345678',name:'Test'})
 expect(writes).toHaveLength(4)
 expect(writes[1]).toContain('and user_id=')
 expect(writes[2]).toContain("Asia/Dhaka")
})

test('profile prefill query preserves pending eligible guests without confusing other campaigns',async()=>{
 expect(await getMetaGuestPayment(async(parts:any)=>{expect(parts.join('?')).toContain('left join lateral');return[{username:'2012345678',confirmed_status:null}]},3,'request')).not.toBeNull()
 expect(await getMetaGuestPayment(async()=>[{username:'1712345678'}],3,'request')).toBeNull()
})
