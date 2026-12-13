'use client'

import { useActionState, useContext, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, CalendarDays, Clock, HelpCircle, Loader2, ShieldCheck } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { dataContext } from '@/context/DataContext'
import Navbar from '@/components/Navbar/Navbar'
import Sidebar from '@/components/Sidebar/Sidebar'
import RuleInformation from '@/components/Common/RuleInformation'
import { login, verifyOtp, resendOtp } from '@/lib/auth'
import ArcadeCodeInput, { clock } from '@/components/Arcade/ArcadeCodeInput'
import { beginCampaignVisit, loginMetaCampaignGuest } from '@/lib/campaignAction'
import { fetchSubscriptionUrlByEventId } from '@/services/fetchSubscriptionUrlByEventId'
import trackFBEvent from '@/helper/metaPixelEvent'
import trackTikTokEvent from '@/helper/tiktokPixelEvent'
import trackSnapEvent from '@/helper/snapPixelEvent'

const number=value=>new Intl.NumberFormat('bn-BD').format(Number(value||0))
function LoginForm({visit,finish,preview=false}){
 const [state,action,pending]=useActionState(login,{success:false,message:''})
 const [verifyState,verifyAction,verifyPending]=useActionState(verifyOtp,{success:false,message:''})
 const [otp,setOtp]=useState('')
 const [step,setStep]=useState('phone')
 const [wait,setWait]=useState(0)
 const [notice,setNotice]=useState('')
 const otpForm=useRef(null)
 const handled=useRef(false)

 useEffect(()=>{
  if(state.requiresOtp&&!state.success){setStep('otp');setWait(Number(state.resendAfter)||30)}
 },[state.requiresOtp,state.success])

 useEffect(()=>{
  if(verifyState.success&&!handled.current&&!preview){
   handled.current=true
   finish(verifyState)
  }
 },[verifyState,finish,preview])

 useEffect(()=>{
  if(state.success&&!state.requiresOtp&&!handled.current&&!preview){
   handled.current=true
   finish(state)
  }
 },[state,finish,preview])

 useEffect(()=>{
  if(step!=='otp'||wait<=0)return
  const t=setTimeout(()=>setWait(w=>Math.max(0,w-1)),1000)
  return()=>clearTimeout(t)
 },[step,wait])

 if(step==='otp'){
  return <form ref={otpForm} action={preview?undefined:verifyAction} onSubmit={preview?e=>e.preventDefault():undefined} className="space-y-3">
   <input type="hidden" name="msisdn" value={state.msisdn||''}/>
   <input type="hidden" name="token" value={state.token||''}/>
   <div className="space-y-1">
    <div className="flex items-center justify-between">
     <label htmlFor="campaign-otp" className="block text-sm font-semibold text-slate-700">OTP কোড</label>
     <button type="button" onClick={()=>setStep('phone')} className="text-xs text-violet-700 underline">নম্বর পরিবর্তন</button>
    </div>
    <p className="text-xs text-slate-500">আমরা {state.displayMsisdn||state.msisdn} নম্বরে ৬ সংখ্যার OTP পাঠিয়েছি।</p>
    <ArcadeCodeInput id="campaign-otp" value={otp} onChange={setOtp} disabled={verifyPending}
     onComplete={()=>{if(!preview)setTimeout(()=>otpForm.current?.requestSubmit(),0)}}
     error={Boolean(verifyState.message&&!verifyState.success)}/>
   </div>
   {(verifyState.message||state.message)&&!verifyState.success&&<p role="alert" className="text-sm text-rose-700">{verifyState.message||state.message}</p>}
   <button type="submit" disabled={preview||verifyPending||otp.length!==6} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--campaign-accent)] px-5 py-3 font-bold text-white shadow-lg shadow-violet-200 transition hover:bg-violet-700 disabled:opacity-50">
    {verifyPending?<Loader2 className="animate-spin" size={18}/>:<ArrowRight size={18}/>} যাচাই করুন
   </button>
   <button type="button" className="arc-ghost" disabled={preview||wait>0} onClick={async()=>{const res=await resendOtp({msisdn:state.msisdn});setNotice(res.message||'');if(res.success){setOtp('');setWait(Number(res.resendAfter)||30)}else if(res.retryAfter)setWait(Number(res.retryAfter))}}>
    {wait>0?`Resend code ${clock(wait)}`:'Resend code'}
   </button>
   {notice&&<p className="text-xs text-slate-500">{notice}</p>}
  </form>
 }

 return <form action={preview?undefined:action} onSubmit={preview?e=>e.preventDefault():undefined} className="space-y-3">
  <input type="hidden" name="campaign_visit_id" value={visit||''}/>
  <label className="block text-sm font-semibold text-slate-700">মোবাইল নম্বর
   <input name="msisdn" type="tel" inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" required pattern="(?:\+88|88)?01[3-9][0-9]{8}"
    className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-base outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"/>
  </label>
  {state.message&&!state.success&&<p role="alert" className="text-sm text-rose-700">{state.message}</p>}
  <button type="submit" disabled={preview||pending||!visit} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--campaign-accent)] px-5 py-3 font-bold text-white shadow-lg shadow-violet-200 transition hover:bg-violet-700 disabled:opacity-50">
   {pending?<Loader2 className="animate-spin" size={18}/>:<ArrowRight size={18}/>} লগইন করুন
  </button>
  <p className="text-xs leading-relaxed text-slate-500">অংশ নেওয়ার আগে <Link href="/terms" className="text-violet-700 underline">শর্তাবলি</Link> এবং <Link href="/privacy-policy" className="text-violet-700 underline">প্রাইভেসি পলিসি</Link> পড়ুন।</p>
 </form>
}

export default function CampaignLanding({campaign,path='campaign',qcid=null,canonical=false,query={},preview=false,previewState='visitor',year,offer=null,metaAd=null}){
 const {token,playerData,setPlayerData,setToken,showLoginModal,setShowLoginModal}=useContext(dataContext)
 const [drawer,setDrawer]=useState(false),[visit,setVisit]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const router=useRouter(),requestId=useRef(null)
 const checkoutInFlight=useRef(false)
 const config=campaign?.config||{},rule=campaign?.rule
 const active=Boolean(campaign&&!campaign.error&&campaign.state==='active'&&rule)
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
 const eventAvailable=active&&(!offer?.eventId||Number(rule.id)===offer.eventId)&&rule.status==='active'&&(!rule.sdate||rule.sdate<=today)&&(!rule.edate||rule.edate>=today)
 const loggedIn=preview?previewState!=='visitor':Boolean(token&&playerData?.id)
 const metaView=useRef(null)
 useEffect(()=>{
  if(!metaAd||preview||!eventAvailable||metaView.current===`${path}:${qcid}`)return
  const properties={content_ids:[String(rule.id)],content_name:rule.subscription_service_type||'BCS',content_type:'product',value:Number(rule.subscription_price),currency:rule.subscription_currency||'BDT'}
  let timer
  const send=(attempt=0)=>{
   if(trackFBEvent('ViewContent',properties)){metaView.current=`${path}:${qcid}`;return}
   if(attempt<20)timer=setTimeout(()=>send(attempt+1),250)
  }
  send()
  return()=>clearTimeout(timer)
 },[metaAd?.image,preview,eventAvailable,path,qcid,rule?.id])
 const [showOfferLogin,setShowOfferLogin]=useState(false)
 useEffect(()=>{
  if(!offer||preview)return
  const timer=setTimeout(()=>setShowOfferLogin(true),offer.loginRevealDelayMs)
  return()=>clearTimeout(timer)
 },[offer?.loginRevealDelayMs,preview])
 useEffect(()=>{
  if(preview||!active)return
  let current=true
  requestId.current ||= crypto.randomUUID()
  // Clear the prior touch before recording the new route, including organic landings.
  sessionStorage.removeItem('campaign_visit_id');sessionStorage.removeItem('cid')
  beginCampaignVisit({path,qcid,canonical,params:query,request_id:requestId.current}).then(result=>{
   if(!current)return
   if(result.error){setError('ক্যাম্পেইন লোড করা যায়নি। আবার চেষ্টা করুন।');return}
   setVisit(result.visit_id);sessionStorage.setItem('campaign_visit_id',result.visit_id)
   if(result.campaign_id)sessionStorage.setItem('cid',String(result.campaign_id))
  })
  return()=>{current=false}
 },[path,qcid,canonical,preview,active])
 async function continueToQuiz(authToken=token){
  if(preview||!eventAvailable||checkoutInFlight.current)return
  if(metaAd&&Number(rule.id)!==metaAd.eventId){setError('ক্যাম্পেইনের কুইজ সেটিংস সঠিক নয়।');return}
  if(metaAd)trackFBEvent('AddToCart',{content_ids:[String(rule.id)],content_name:rule.subscription_service_type||'BCS',content_type:'product',value:Number(rule.subscription_price),currency:rule.subscription_currency||'BDT'})
  trackTikTokEvent('AddToCart', { content_ids: [String(rule.id)], content_name: rule.name, content_type: 'product' })
  trackSnapEvent('ADD_CART', { item_ids: [String(rule.id)], item_category: 'quiz' })
  if(!authToken&&!metaAd){setShowLoginModal(true);return}
  if(!visit){setError('ক্যাম্পেইন প্রস্তুত হচ্ছে। একটু পর আবার চেষ্টা করুন।');return}
  checkoutInFlight.current=true
  setBusy(true);setError('')
  try{
   if(metaAd){
    const guest=await loginMetaCampaignGuest(visit)
    if(guest.error||!guest.token)throw new Error('Guest login unavailable')
    authToken=guest.token
    localStorage.setItem('AuthToken',guest.token);localStorage.setItem('user_msisdn',guest.msisdn)
    setToken(guest.token);setPlayerData(guest)
    trackFBEvent('Lead',{content_name:'BCS'})
    trackTikTokEvent('Lead',{description:'BCS'})
   }
   const response=await fetchSubscriptionUrlByEventId(authToken,Number(rule.id),rule.subscription_service_type,visit)
   if(response.isSubscribe)router.push(`/quiz?eventId=${rule.id}`)
   else if(response.redirectURL)window.location.assign(response.redirectURL)
   else throw new Error('Checkout unavailable')
  }catch{setError('খেলা শুরু করা যায়নি। একটু পর আবার চেষ্টা করুন।')}finally{checkoutInFlight.current=false;setBusy(false)}
 }
 function finishLogin(result){
  trackFBEvent('Lead');trackTikTokEvent('Lead')
  if(result.isNewUser){trackFBEvent('CompleteRegistration',{method:'msisdn'});trackTikTokEvent('CompleteRegistration')}
  localStorage.setItem('AuthToken',result.token);localStorage.setItem('user_msisdn',result.msisdn)
  setToken(result.token);setPlayerData(result.playerData);setShowLoginModal(false)
  void continueToQuiz(result.token)
 }
 const media=metaAd?.image||(config.layout==='video'?config.poster:config.image)
 const optimized=media?.startsWith('/')||media?.startsWith('https://s3.quizard.live/')
 if(offer&&!preview)return <main className="relative mx-auto min-h-dvh w-full max-w-[480px] overflow-hidden bg-[#06136b]" style={{'--campaign-accent':'#7c3aed'}}>
  <Image src={offer.image} alt="নগদ অফার: কুইজ টুর্নামেন্ট খেলুন, Samsung Galaxy M56 জিতুন" width={offer.width||720} height={offer.height||1280} sizes="(max-width: 480px) 100vw, 480px" priority className={offer.height===1080?'block h-auto min-h-dvh w-full object-contain':'block h-dvh w-full object-fill'}/>
  {!showOfferLogin&&<button type="button" aria-label="কুইজ খেলতে লগইন করুন" onClick={()=>setShowOfferLogin(true)} className="absolute inset-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-white"/>}
  {showOfferLogin&&<section aria-label="কুইজ টুর্নামেন্টে অংশ নিন" className="absolute inset-x-0 bottom-0 max-h-[75dvh] overflow-y-auto px-3 pb-[max(8%,env(safe-area-inset-bottom))]">
   <div className="rounded-2xl border border-violet-100 bg-white/95 p-4 shadow-xl backdrop-blur-sm">
    {!campaign||campaign.error?<><p role="alert" className="text-sm text-rose-700">ক্যাম্পেইন লোড করা যায়নি। আবার চেষ্টা করুন।</p><button type="button" onClick={()=>window.location.reload()} className="mt-3 rounded-xl bg-violet-700 px-4 py-2 font-bold text-white">আবার চেষ্টা করুন</button></>:
     !eventAvailable?<p className="text-sm text-amber-900">এই অফারের সাবস্ক্রিপশন এখন উপলভ্য নয়।</p>:
     offer.eventId||!loggedIn?<LoginForm visit={visit} finish={finishLogin}/>:
     <button type="button" onClick={()=>continueToQuiz()} disabled={busy||!visit} className="w-full rounded-xl bg-violet-700 px-5 py-3 font-bold text-white disabled:opacity-50">{busy?'অপেক্ষা করুন…':'এখনই খেলুন'}</button>}
    {error&&<p role="alert" className="mt-2 text-sm text-rose-700">{error}</p>}
    {eventAvailable&&rule?.subscription_price>0&&<p className="mt-2 text-center text-xs text-slate-600">সাবস্ক্রিপশন ফি: {number(offer.price??rule.subscription_price)} টাকা / {({WEEKLY:'সপ্তাহ',DAILY:'দিন',MONTHLY:'মাস',YEARLY:'বছর'})[rule.subscription_frequency]||rule.subscription_frequency}</p>}
   </div>
  </section>}
 </main>
 return <div style={{'--campaign-accent':config.accent||'#7c3aed'}} className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-gradient-to-b from-violet-50 via-white to-slate-50 text-slate-900">
  <header className="sticky top-0 z-40"><Navbar setShowSidebar={setDrawer}/></header>
  {!preview&&<Sidebar props={{showSidebar:drawer,setShowSidebar:setDrawer}}/>}
  <main className="flex-1 space-y-5 px-4 py-5">
   {preview&&<p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">Draft preview · Actions and tracking are disabled</p>}
   {!campaign||campaign.error?<section className="rounded-3xl bg-white p-8 text-center shadow-sm"><h1 className="text-xl font-bold">ক্যাম্পেইনটি পাওয়া যায়নি</h1><p className="mt-3 text-sm text-slate-600">চলমান কুইজগুলো দেখতে হোমে ফিরে যান।</p><Link href="/" className="mt-5 inline-block text-violet-700 underline">হোমে ফিরুন</Link></section>:<>
    {media&&<div className="overflow-hidden rounded-3xl border border-violet-100 bg-white shadow-sm">
     {metaAd&&!preview?<button type="button" onClick={()=>continueToQuiz()} disabled={!eventAvailable||busy||!visit} aria-label="মাইন্ড মাস্টার্স BCS কুইজে সাবস্ক্রাইব করুন" className="block w-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-violet-500 disabled:cursor-wait"><Image src={media} alt="মাইন্ড মাস্টার্স: BCS, চাকরি ও বৃত্তি প্রস্তুতি—এখনই খেলুন" width={1080} height={1080} sizes="(max-width: 430px) 100vw, 398px" priority className="h-auto w-full object-contain"/></button>:
      config.layout==='video'&&config.video?<video src={config.video} poster={config.poster} controls playsInline muted={config.autoplay} autoPlay={config.autoplay&&!preview} preload="metadata" className="h-auto w-full"/>:
      <Image src={media} alt={config.heading||campaign.name} width={800} height={800} sizes="(max-width: 430px) 100vw, 398px" priority unoptimized={!optimized} className="h-auto w-full object-contain"/>}
    </div>}
    <section className="space-y-4 rounded-3xl border border-violet-100 bg-white p-5 shadow-sm">
     <h1 className="text-2xl font-extrabold leading-relaxed text-violet-950">{config.heading||campaign.name}</h1>
     {config.description&&<p className="whitespace-pre-line text-sm leading-7 text-slate-600">{config.description}</p>}
     {rule&&<div className="flex flex-wrap gap-2 text-xs font-semibold text-violet-800">
      <span className="flex items-center gap-1 rounded-full bg-violet-50 px-3 py-2"><Clock size={14}/>{number(rule.allocated_time)} সেকেন্ড</span>
      <span className="flex items-center gap-1 rounded-full bg-violet-50 px-3 py-2"><HelpCircle size={14}/>{number(rule.question_set)}টি প্রশ্ন</span>
      <span className="rounded-full bg-amber-50 px-3 py-2 text-amber-800">{number(rule.round_xp)} XP / রাউন্ড</span>
     </div>}
     {campaign.state!=='active'?<p className="flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900"><CalendarDays size={16}/>{campaign.state==='upcoming'?'ক্যাম্পেইনটি শিগগিরই শুরু হবে।':'এই ক্যাম্পেইনের সময়সীমা শেষ হয়েছে।'}</p>:
      !eventAvailable?<p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">এই কুইজটি এখন খেলার জন্য উপলভ্য নয়।</p>:
      config.layout==='image-login'&&!loggedIn&&!metaAd?<LoginForm visit={visit} finish={finishLogin} preview={preview}/>:
      <button onClick={()=>continueToQuiz()} disabled={preview||busy||!visit} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--campaign-accent)] px-5 py-3 font-bold text-white shadow-lg shadow-violet-200 hover:bg-violet-700 disabled:opacity-50">
       {busy?<Loader2 size={18} className="animate-spin"/>:<ArrowRight size={18}/>} {config.cta||'খেলুন'}
      </button>}
     {rule?.subscription_price>0&&<p className="text-center text-xs text-slate-500">সাবস্ক্রিপশন ফি: {new Intl.NumberFormat('bn-BD',{style:'currency',currency:rule.subscription_currency||'BDT'}).format(Number(rule.subscription_price))} / {({WEEKLY:'সপ্তাহ',DAILY:'দিন',MONTHLY:'মাস',YEARLY:'বছর'})[rule.subscription_frequency]||rule.subscription_frequency}</p>}
     {error&&<p role="alert" className="text-sm text-rose-700">{error}</p>}
    </section>
    {config.rules!==false&&rule&&<section className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm"><h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-violet-900"><ShieldCheck size={20}/> পুরস্কার ও নিয়মাবলি</h2><RuleInformation rule={rule}/></section>}
   </>}
  </main>
  <footer className="space-y-3 border-t border-slate-200 bg-white px-4 py-6 text-center text-xs text-slate-500">
   <div className="flex justify-center gap-5 text-sm font-semibold text-violet-700"><Link href="/privacy-policy">প্রাইভেসি পলিসি</Link><Link href="/terms">শর্তাবলি</Link></div>
   <p>© {year} Quizard. All rights reserved.</p>
  </footer>
  {!preview&&<Dialog open={showLoginModal} onOpenChange={setShowLoginModal}><DialogContent style={{'--campaign-accent':config.accent||'#7c3aed'}} className="max-w-[400px] rounded-3xl"><DialogHeader><DialogTitle>খেলতে লগইন করুন</DialogTitle></DialogHeader><LoginForm visit={visit} finish={finishLogin}/></DialogContent></Dialog>}
 </div>
}
