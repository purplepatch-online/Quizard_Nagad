'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronDown, Plus, Copy, Eye, Upload, Save, Send, Pause, Archive, RefreshCw, Download, Megaphone } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { campaignAdmin } from '@/lib/campaignAction'
import CampaignLanding from '@/components/Campaign/CampaignLanding'
import MarkdownInstructions from '@/components/Common/MarkdownInstructions'
import { campaignPublicPath, slugifyCampaignName } from '@/lib/campaignSlug'

import { cn } from '@/lib/utils'

const input = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100 placeholder:text-slate-400'
const baseButton = 'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed select-none'
const button = `${baseButton} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 hover:border-slate-300 shadow-xs active:bg-slate-100`
const primary = `${baseButton} border border-violet-600 bg-violet-600 text-white hover:bg-violet-700 active:bg-violet-800 shadow-sm shadow-violet-600/25`
const secondary = `${baseButton} border border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100 hover:border-violet-300`
const destructive = `${baseButton} border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 hover:border-rose-300`
const panel = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm'
const defaultConfig = { layout: 'image-login', heading: 'কুইজ খেলুন, পুরস্কার জিতুন', description: '', image: '', video: '', poster: '', cta: 'খেলুন', accent: '#7c3aed', rules: true, autoplay: false, title: '', metadataDescription: '' }
const dhakaDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const timestamp = s => s ? new Intl.DateTimeFormat('bn-BD', { timeZone: 'Asia/Dhaka', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(String(s).replace(/Z$/, '') + '+06:00')) : '—'

function Field({ label, children }) {
  return <label className="block space-y-1.5 text-xs font-bold text-slate-600"><span>{label}</span>{children}</label>
}

function Select({ value, onChange, options = [], placeholder, className = '' }) {
  return (
    <div className="relative w-full">
      <select
        className={cn(
          input,
          'cursor-pointer appearance-none pr-9 font-medium text-slate-800 bg-white shadow-2xs',
          className
        )}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
      >
        {placeholder && <option value="" className="text-slate-400 bg-white">{placeholder}</option>}
        {options.map((opt) => {
          const id = typeof opt === 'object' ? opt.id : opt
          const label = typeof opt === 'object'
            ? (opt.label || opt.name || opt.events || opt.title || String(opt.id))
            : String(opt)
          return (
            <option key={String(id)} value={id} className="text-slate-800 bg-white py-1.5 font-medium">
              {label}
            </option>
          )
        })}
      </select>
      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400">
        <ChevronDown size={15} />
      </div>
    </div>
  )
}

function Status({ value }) {
  const s = String(value || '').toLowerCase()
  const styles = {
    published: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    active: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    draft: 'bg-amber-50 text-amber-700 border-amber-200/80',
    paused: 'bg-slate-100 text-slate-600 border-slate-200/80',
    archived: 'bg-rose-50 text-rose-700 border-rose-200/80',
    sent: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    failed: 'bg-rose-50 text-rose-700 border-rose-200/80',
    sending: 'bg-sky-50 text-sky-700 border-sky-200/80',
    queued: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
    unknown: 'bg-amber-50 text-amber-700 border-amber-200/80',
  }[s] || 'bg-violet-50 text-violet-700 border-violet-200/80'

  return (
    <span className={cn('inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border uppercase tracking-wider', styles)}>
      {value}
    </span>
  )
}
export default function CampaignStudio({initialData}){
 const [data,setData]=useState(initialData),[tab,setTab]=useState('Campaigns'),[busy,setBusy]=useState(false),[notice,setNotice]=useState(initialData?.error||'')
 const [filter,setFilter]=useState(''),[status,setStatus]=useState(''),[form,setForm]=useState(null),[landing,setLanding]=useState(()=>initialData?.landings?.[0]?{...initialData.landings[0],config:{...defaultConfig,...initialData.landings[0].config}}:null),[vendor,setVendor]=useState(null)
 const [group,setGroup]=useState({name:'',emails:''}),[schedule,setSchedule]=useState({name:'',report_type:'campaign-funnel',hour:11,minute:20,enabled:false})
 const [legal,setLegal]=useState(null)
 const [siteOrigin,setSiteOrigin]=useState('')
 const [preview,setPreview]=useState(null),[viewport,setViewport]=useState('mobile'),[previewState,setPreviewState]=useState('visitor'),[revisions,setRevisions]=useState([])
 const [reportForm,setReportForm]=useState({report_type:'campaign-funnel',date:dhakaDate(),campaign_id:''}),[report,setReport]=useState(null),[emailText,setEmailText]=useState(''),[confirmSend,setConfirmSend]=useState(false)
 const campaigns=data?.campaigns||[],landings=data?.landings||[],vendors=data?.vendors||[],rules=data?.rules||[],groups=data?.groups||[]
 const hasPublicRevision=Boolean(form?.published_revision_id)
 useEffect(()=>{setSiteOrigin(window.location.origin)},[])
 const selectedLanding=landings.find(item=>String(item.id)===String(form?.landing_id))
 const selectedRule=rules.find(rule=>String(rule.id)===String(form?.event_id))
 const draftPath=form?.id?campaignPublicPath({id:form.id,slug:form.slug,landingName:selectedLanding?.name,urlMode:form.url_mode,subscriptionService:selectedRule?.subscription_service_type}):''
 const publicPath=hasPublicRevision?campaignPublicPath({id:form.id,slug:form.slug,landingName:selectedLanding?.name,urlMode:form.published_url_mode,subscriptionService:form.published_subscription_service_type}):draftPath
 const year=new Intl.DateTimeFormat('en',{timeZone:'Asia/Dhaka',year:'numeric'}).format(new Date())
 function update(key,value){setForm(f=>{
  if(key==='name'){
   if(f.id)return {...f,name:value}
   const previousGenerated=slugifyCampaignName(f.slug===slugifyCampaignName(f.name)?f.name:'')
   return {...f,name:value,...(!f.slug||f.slug===previousGenerated?{slug:slugifyCampaignName(value)}:{})}
  }
  return {...f,[key]:value}
 })}
 async function reload(){const value=await campaignAdmin();if(value.error)throw new Error(value.error);setData(value);return value}
 async function execute(fn){setBusy(true);setNotice('');try{await fn()}catch(e){setNotice(e.message||'Operation failed.')}finally{setBusy(false)}}
 async function mutation(path,body,method='POST'){const result=await campaignAdmin(path,method,body);if(result.error)throw new Error(result.error);return result}
 function freshCampaign(){setForm({name:'',slug:'',url_mode:'design',event_id:rules.find(r=>r.status==='active')?.id||rules[0]?.id,landing_id:landings[0]?.id,vendor_id:'',lookback_days:30,payout:0,payout_currency:'USD',campaign_type:'Acquisition',start_at:'',end_at:''});setRevisions([])}
 async function saveCampaign(publish=false){
  await execute(async()=>{
   const result=await mutation(form.id?String(form.id):'',form,form.id?'PUT':'POST')
   if(publish)await mutation(`${result.id}/publish`,{})
   const current=await reload();setForm(current.campaigns.find(c=>String(c.id)===String(result.id)));setNotice(publish?'Published. The landing is now live.':'Draft saved. Publish to update the public landing.')
  })
 }
 async function showPreview(){await execute(async()=>{
  if(!form?.id)throw new Error('Save the draft before previewing.')
  const result=await campaignAdmin(`${form.id}/preview`);if(result.error)throw new Error(result.error);setPreview(result)
 })}
 async function upload(file,target){
  if(!file)return
  await execute(async()=>{
   const fd=new FormData();fd.set('file',file)
   const response=await fetch('/api/admin/campaign-assets',{method:'POST',body:fd});const result=await response.json()
   if(!response.ok)throw new Error(result.error)
   if(target==='video'&&!result.mime.startsWith('video/'))throw new Error('Choose MP4 for the video field.')
   if(target!=='video'&&result.mime.startsWith('video/'))throw new Error('Choose an image for this field.')
   setLanding(l=>({...l,config:{...l.config,[target]:result.url}}));await reload();setNotice('Uploaded to MinIO. Save the landing draft to use it.')
  })
 }
 function csv(){
  if(!report)return
  const safe=v=>{let s=String(v??'');if(/^[=+\-@]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
  const {columns,rows}=report.dataset
  const file=new Blob(['\uFEFF'+[columns.map(safe).join(','),...rows.map(r=>columns.map(k=>safe(r[k])).join(','))].join('\n')],{type:'text/csv;charset=utf-8'})
  const url=URL.createObjectURL(file),link=document.createElement('a');link.href=url;link.download=`${report.report_type}-${report.period}.csv`;link.click();URL.revokeObjectURL(url)
 }
 const shown=campaigns.filter(c=>(!status||c.lifecycle===status)&&(`${c.name} ${c.id} ${c.slug}`.toLowerCase().includes(filter.toLowerCase())))
 return <div className="space-y-6">
  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
   <div><div className="mb-2 inline-flex items-center gap-2 rounded-full bg-violet-100 px-3 py-1 text-xs font-bold text-violet-800"><Megaphone size={14}/> CAMPAIGN WORKSPACE</div><h1 className="text-3xl font-bold text-slate-900">Campaign Management</h1><p className="mt-2 text-sm text-slate-600">Manage landing designs, QCIDs, publication, attribution, and report emails.</p></div>
   <button className={button} disabled={busy} onClick={()=>execute(reload)}><RefreshCw size={16}/>Refresh</button>
  </div>
  {notice&&<div role="status" className="rounded-xl border border-violet-200 bg-violet-50 p-4 text-sm text-violet-900">{notice}</div>}
  {data?.error?<Link href="/admin/login" className={primary}>Sign in to the CMS</Link>:<>
   <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[['Campaigns',campaigns.length],['Published',campaigns.filter(c=>c.lifecycle==='published').length],['Landing designs',landings.length],['Report schedules',(data.schedules||[]).length]].map(([label,value])=><div key={label} className={panel}><p className="text-xs text-slate-500">{label}</p><p className="mt-2 text-2xl font-bold text-violet-800">{value}</p></div>)}</div>
   <nav aria-label="Campaign sections" className="flex gap-1.5 overflow-x-auto p-1.5 bg-slate-100/80 rounded-2xl border border-slate-200/80 scrollbar-none">
     {[
       { id: 'Campaigns', label: 'Campaigns' },
       { id: 'Landings', label: 'Landings' },
       { id: 'Vendors', label: 'Vendors' },
       { id: 'Reports & emails', label: 'Reports & Emails' },
       { id: 'Schedules', label: 'Schedules' },
       { id: 'Assets', label: 'Assets' },
       { id: 'Legal documents', label: 'Legal Documents' },
       { id: 'History', label: 'History' },
     ].map(({ id, label }) => {
       const isActive = tab === id
       return (
         <button
           key={id}
           onClick={() => setTab(id)}
           className={cn(
             'inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer select-none',
             isActive
               ? 'bg-violet-600 text-white shadow-sm shadow-violet-600/30 ring-1 ring-violet-500'
               : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
           )}
         >
           <span>{label}</span>
         </button>
       )
     })}
   </nav>
   {tab==='Campaigns'&&<div className="grid gap-5 lg:grid-cols-[360px_1fr]">
    <section className={panel}><button className={cn(primary, 'mb-4 w-full')} onClick={freshCampaign}><Plus size={16}/>Create campaign</button>
     <div className="mb-4 space-y-2"><input aria-label="Search campaigns" className={input} placeholder="Search name, slug, or QCID" value={filter} onChange={e=>setFilter(e.target.value)}/><Select placeholder="All statuses" value={status} onChange={setStatus} options={[{id:'draft',label:'Draft'},{id:'published',label:'Published'},{id:'paused',label:'Paused'},{id:'archived',label:'Archived'}]}/></div>
     <p className="mb-3 text-xs text-slate-500">{shown.length} matching campaigns</p>
     <div className="max-h-[680px] space-y-2 overflow-y-auto">{shown.map(c=>{
       const isSelected = String(form?.id) === String(c.id)
       return (
         <button
           key={c.id}
           onClick={()=>{setForm(c);setRevisions([])}}
           className={cn(
             'w-full rounded-2xl border p-3.5 text-left transition-all cursor-pointer',
             isSelected
               ? 'border-violet-500 bg-violet-50/80 shadow-xs ring-2 ring-violet-500/20'
               : 'border-slate-200 bg-white hover:border-violet-200 hover:bg-slate-50/60'
           )}
         >
           <p className={cn('text-sm font-bold line-clamp-2', isSelected ? 'text-violet-950 font-extrabold' : 'text-slate-800')}>{c.name}</p>
           <div className="mt-2.5 flex items-center justify-between">
             <span className="text-xs font-semibold text-slate-500">QCID #{c.id}</span>
             <Status value={c.lifecycle}/>
           </div>
         </button>
       )
     })}</div>
    </section>
    <section className={panel}>{!form?<p className="py-16 text-center text-slate-500">Select a campaign or create one.</p>:<>
     <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">{form.id?`Edit campaign · #${form.id}`:'New campaign'}</h2><button className={button} onClick={()=>{setForm({...form,id:undefined,name:form.name+' copy',slug:form.slug+'-'+crypto.randomUUID().slice(0,6)});setRevisions([])}}><Copy size={14}/>Duplicate</button></div>
     <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Campaign name"><input className={input} value={form.name||''} onChange={e=>update('name',e.target.value)}/></Field>
      <Field label="Unique URL slug"><input className={input} placeholder="Generated from campaign name" value={form.slug||''} onChange={e=>update('slug',e.target.value.toLowerCase().replace(/[^a-z0-9-]/g,'').replace(/-+/g,'-'))}/></Field>
      <Field label="Quiz event / subscription rules"><Select value={form.event_id} onChange={v=>update('event_id',v)} options={rules}/></Field>
      <Field label="Landing design"><Select value={form.landing_id} onChange={v=>update('landing_id',v)} options={landings}/></Field>
      <Field label="Campaign URL format"><Select value={form.url_mode || 'design'} onChange={v=>update('url_mode',v)} options={[{id:'design',label:'Landing design URL'},{id:'subscription-service',label:'Subscription service URL · /tournament/{service}'}]}/><p className="mt-2 text-xs text-slate-500">Uses the selected quiz rule’s subscription service: {selectedRule?.subscription_service_type || 'Not configured — set it in Quiz Rules first.'}</p></Field>
      <Field label="Vendor"><Select placeholder="Organic / no vendor" value={form.vendor_id} onChange={v=>update('vendor_id',v)} options={vendors}/></Field>
      <Field label="Campaign type"><input className={input} value={form.campaign_type||''} onChange={e=>update('campaign_type',e.target.value)}/></Field>
      <Field label="Starts at (Asia/Dhaka)"><input className={input} type="datetime-local" value={form.start_at||''} onChange={e=>update('start_at',e.target.value)}/></Field>
      <Field label="Ends at (Asia/Dhaka)"><input className={input} type="datetime-local" value={form.end_at||''} onChange={e=>update('end_at',e.target.value)}/></Field>
      <Field label="Attribution lookback (1–90 days)"><input className={input} type="number" min="1" max="90" value={form.lookback_days} onChange={e=>update('lookback_days',e.target.value)}/></Field>
      <Field label="Vendor payout per qualifying conversion"><div className="flex gap-2"><input className={input} type="number" min="0" step="0.01" value={form.payout??0} onChange={e=>update('payout',e.target.value)}/><Select value={form.payout_currency} onChange={v=>update('payout_currency',v)} options={[{id:'USD',label:'USD ($)'},{id:'BDT',label:'BDT (৳)'}]}/></div></Field>
     </div>
     <p className="my-4 rounded-xl bg-slate-50 p-3 text-xs leading-6 text-slate-600">First touch is retained. The eligible visit used at checkout determines conversion attribution. Existing subscription attribution stays historical. Pricing and XP come from the selected quiz rules.</p>
     <div className="flex flex-wrap items-center gap-2">
      <button disabled={busy} className={button} onClick={()=>saveCampaign()}><Save size={15}/>Save draft</button>
      <button disabled={busy} className={primary} onClick={()=>saveCampaign(true)}><Send size={15}/>Publish</button>
      <button disabled={busy||!form.id} className={secondary} onClick={showPreview}><Eye size={15}/>Preview saved draft</button>
      {form.id&&<>
      <button className={button} disabled={!hasPublicRevision||!publicPath} onClick={()=>execute(async()=>{const destination=new URL(publicPath,location.origin);await navigator.clipboard.writeText(destination.toString());setNotice('Published campaign URL copied.')} )}><Copy size={15}/>Copy public URL</button>
      {hasPublicRevision&&publicPath&&<a className={button} href={publicPath} target="_blank" rel="noreferrer">Open public landing</a>}
       <button className={button} disabled={busy} onClick={()=>execute(async()=>{await mutation(`${form.id}/status`,{status:'paused'});await reload();setNotice('Campaign paused.')} )}><Pause size={15}/>Pause</button>
       <button className={destructive} disabled={busy} onClick={()=>execute(async()=>{await mutation(`${form.id}/status`,{status:'archived'});await reload();setNotice('Campaign archived.')} )}><Archive size={15}/>Archive</button>
      </>}
     </div>
     {draftPath && hasPublicRevision && draftPath!==publicPath && <p className="mt-3 break-all text-xs text-violet-700">URL after publishing these changes: {siteOrigin}{draftPath}</p>}
     {publicPath&&<p className="mt-3 break-all rounded-xl bg-slate-50 p-3 text-xs text-slate-600">{hasPublicRevision?'Public URL':'URL after publish'} · Design: <strong className="text-slate-800">{selectedLanding?.name||'Default design'}</strong> · <strong className="text-slate-800">{siteOrigin}{publicPath}</strong>{!hasPublicRevision&&' · Publish the campaign to activate this URL.'}</p>}
     {form.id&&<div className="mt-5 border-t border-slate-100 pt-4"><button className={button} onClick={()=>execute(async()=>{const rows=await campaignAdmin(`${form.id}/revisions`);if(rows.error)throw new Error(rows.error);setRevisions(rows)})}>Published revisions</button><div className="mt-3 space-y-2">{revisions.map(r=><div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-xs"><span>Revision #{r.id} · {timestamp(r.created_at)}</span><button className={button} disabled={busy} onClick={()=>execute(async()=>{await mutation(`${form.id}/publish`,{restore_revision_id:r.id});await reload();setNotice('Previous revision restored.')})}>Restore</button></div>)}</div></div>}
    </>}</section>
   </div>}
   {tab==='Landings'&&<div className="grid gap-5 lg:grid-cols-[280px_1fr]">
    <section className={panel}><button className={cn(primary, 'mb-4 w-full')} onClick={()=>setLanding({name:'',config:{...defaultConfig}})}><Plus size={15}/>New landing</button><div className="space-y-2">{landings.map(l=><button key={l.id} aria-pressed={String(landing?.id)===String(l.id)} className={cn(button, 'w-full justify-start text-left truncate',String(landing?.id)===String(l.id)&&'border-violet-500 bg-violet-50 text-violet-900')} onClick={()=>setLanding({...l,config:{...defaultConfig,...l.config}})}>{l.name}</button>)}</div></section>
    <section className={panel}>{landing?<>
     <h2 className="mb-4 text-xl font-bold">Landing design</h2><div className="grid gap-4 sm:grid-cols-2">
      <Field label="Design name"><input className={input} value={landing.name} onChange={e=>setLanding({...landing,name:e.target.value})}/></Field>
      <Field label="Layout"><Select value={landing.config.layout} onChange={v=>setLanding({...landing,config:{...landing.config,layout:v}})} options={[{id:'image',label:'Image + action'},{id:'image-login',label:'Image + login panel'},{id:'video',label:'Video + action'}]}/></Field>
      {['heading','cta','accent','title','metadataDescription'].map(key=><Field key={key} label={({heading:'Bengali heading',cta:'Action button text',accent:'Accent color',title:'SEO title',metadataDescription:'SEO description'})[key]}><input type={key==='accent'?'color':'text'} className={input} value={landing.config[key]||''} onChange={e=>setLanding({...landing,config:{...landing.config,[key]:e.target.value}})}/></Field>)}
      <Field label="Supporting copy"><textarea className={input} rows={4} value={landing.config.description} onChange={e=>setLanding({...landing,config:{...landing.config,description:e.target.value}})}/></Field>
     </div>
     <div className="mt-4 space-y-4">{(landing.config.layout==='video'?['video','poster']:['image']).map(key=><Field key={key} label={key==='video'?'Video (MP4, up to 50 MB)':key==='poster'?'Video poster image':'Hero image'}><div className="flex flex-wrap gap-2"><input className={cn(input, 'flex-1')} value={landing.config[key]||''} onChange={e=>setLanding({...landing,config:{...landing.config,[key]:e.target.value}})}/><label className={button}><Upload size={15}/>Upload<input disabled={busy} type="file" accept={key==='video'?'video/mp4':'image/png,image/jpeg,image/webp'} className="sr-only" onChange={e=>{void upload(e.target.files?.[0],key);e.target.value=''}}/></label></div></Field>)}</div>
     <div className="my-4 flex flex-wrap gap-5 text-sm"><label><input type="checkbox" checked={landing.config.rules!==false} onChange={e=>setLanding({...landing,config:{...landing.config,rules:e.target.checked}})}/> Show prizes and rules from CMS</label>{landing.config.layout==='video'&&<label><input type="checkbox" checked={landing.config.autoplay} onChange={e=>setLanding({...landing,config:{...landing.config,autoplay:e.target.checked}})}/> Muted autoplay</label>}</div>
     <p className="mb-4 text-xs text-slate-500">Header, drawer and legal footer are shared on every landing. Saving this design does not alter already published campaign revisions.</p>
     <div className="flex flex-wrap gap-2"><button disabled={busy} className={primary} onClick={()=>execute(async()=>{const row=await mutation('landings',landing);const value=await reload();setLanding(value.landings.find(l=>String(l.id)===String(row.id)));setNotice('Landing draft saved. Assign it to a campaign and publish to activate its unique URL.')})}><Save size={15}/>Save design</button><button className={button} onClick={()=>setLanding({...landing,id:undefined,name:landing.name+' copy'})}><Copy size={15}/>Duplicate</button><button className={secondary} onClick={()=>setPreview({name:landing.name,slug:'preview',config:landing.config,rule:rules.find(r=>r.status==='active')||rules[0],event_id:(rules.find(r=>r.status==='active')||rules[0])?.id,state:'active'})}><Eye size={15}/>Preview selected design</button></div>
    </>:<p className="py-12 text-center text-slate-500">Choose a design or create one.</p>}</section>
   </div>}
   {tab==='Vendors'&&<div className="grid gap-5 lg:grid-cols-[280px_1fr]">
    <section className={panel}><button className={cn(primary, 'mb-4 w-full')} onClick={()=>setVendor({name:'',click_id_name:'click_id',passback_url:'',callback_hosts:'',enabled:true,callback_enabled:false})}><Plus size={15}/>New vendor</button><div className="max-h-[600px] space-y-2 overflow-auto">{vendors.map(v=><button key={v.id} className={cn(button, 'w-full justify-start text-left truncate')} onClick={()=>setVendor({...v,callback_hosts:(v.callback_hosts||[]).join(',')})}>{v.name}</button>)}</div></section>
    <section className={panel}>{vendor?<><h2 className="mb-5 text-xl font-bold">Vendor settings</h2><div className="space-y-4">{[['name','Name'],['click_id_name','Click-ID query parameter'],['passback_url','HTTPS callback URL ({click_id}, {transaction_id})'],['callback_hosts','Approved callback hostnames (comma-separated)']].map(([key,label])=><Field key={key} label={label}><input className={input} value={vendor[key]||''} onChange={e=>setVendor({...vendor,[key]:e.target.value})}/></Field>)}</div><div className="my-5 flex gap-5 text-sm">{[['enabled','Vendor enabled'],['callback_enabled','Payment callback delivery enabled']].map(([key,label])=><label key={key}><input type="checkbox" checked={vendor[key]} onChange={e=>setVendor({...vendor,[key]:e.target.checked})}/> {label}</label>)}</div><p className="mb-4 text-xs leading-6 text-slate-500">A callback requires a verified payment and matching click ID. Private network destinations and redirects are blocked. Ambiguous deliveries are retained for manual reconciliation.</p><button className={primary} disabled={busy} onClick={()=>execute(async()=>{await mutation('vendors',vendor);await reload();setNotice('Vendor saved.')})}><Save size={15}/>Save vendor</button></>:<p>Select a vendor.</p>}</section>
   </div>}
   {tab==='Reports & emails'&&<div className="space-y-5">
    <section className={panel}><h2 className="mb-4 text-xl font-bold">Generate and preview a report</h2><div className="grid gap-3 md:grid-cols-3"><Field label="Report data source"><Select value={reportForm.report_type} onChange={v=>setReportForm({...reportForm,report_type:v})} options={(data.reportTypes||[]).map(id=>({id,label:id.replaceAll('-',' ')}))}/></Field><Field label="Reporting day (Asia/Dhaka)"><input type="date" className={input} value={reportForm.date} onChange={e=>setReportForm({...reportForm,date:e.target.value})}/></Field><Field label="Campaign scope (native funnel)"><Select value={reportForm.campaign_id} onChange={v=>setReportForm({...reportForm,campaign_id:v})} placeholder="All Quizard campaigns" options={campaigns}/></Field></div><div className="mt-4 flex gap-2"><button className={primary} disabled={busy} onClick={()=>execute(async()=>setReport(await mutation('reports/preview',reportForm)))}><Eye size={15}/>Generate preview</button>{report&&<button className={button} onClick={csv}><Download size={15}/>Download CSV</button>}</div></section>
    {report&&<section className={panel}><h3 className="mb-3 font-bold">{report.subject}</h3>{report.dataset?.warning&&<p className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{report.dataset.warning}</p>}<iframe title="Report email HTML preview" sandbox="" srcDoc={report.html} className="h-[460px] w-full rounded-xl border border-slate-200 bg-white"/><details className="mt-3"><summary className="cursor-pointer text-sm font-semibold text-violet-700">Plain-text version</summary><pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-xs">{report.text_body}</pre></details><div className="mt-5 grid gap-3 md:grid-cols-2"><Field label="Recipient group"><Select placeholder="Choose a group" onChange={v=>setEmailText((groups.find(g=>String(g.id)===v)?.emails||[]).join(', '))} options={groups}/></Field><Field label="Email recipients (shown before delivery)"><input className={input} value={emailText} onChange={e=>setEmailText(e.target.value)}/></Field></div><button disabled={busy||!emailText} className={cn(primary, 'mt-4')} onClick={()=>setConfirmSend(true)}><Send size={15}/>Queue report email</button></section>}
    <section className={panel}><h3 className="mb-4 text-lg font-bold">Recipient groups</h3><div className="mb-4 flex flex-wrap gap-2">{groups.map(g=><button className={button} key={g.id} onClick={()=>setGroup({...g,emails:g.emails.join(', ')})}>{g.name}</button>)}<button className={button} onClick={()=>setGroup({name:'',emails:''})}>New group</button></div><div className="grid gap-3 md:grid-cols-2"><Field label="Group name"><input className={input} value={group.name} onChange={e=>setGroup({...group,name:e.target.value})}/></Field><Field label="Email addresses"><textarea className={input} value={group.emails} onChange={e=>setGroup({...group,emails:e.target.value})}/></Field></div><button disabled={busy} className={cn(button, 'mt-4')} onClick={()=>execute(async()=>{await mutation('groups',group);await reload();setNotice('Recipient group saved.')})}>Save group</button></section>
    <section className={panel}><h3 className="mb-4 text-lg font-bold">Delivery history</h3><div className="overflow-auto"><table className="w-full text-left text-xs"><thead><tr className="border-b text-slate-500"><th className="p-3">Report</th><th className="p-3">Date</th><th className="p-3">Status</th><th className="p-3">Delivery details</th></tr></thead><tbody>{(data.runs||[]).map(r=><tr key={r.id} className="border-b"><td className="p-3"><button className="font-semibold text-violet-700" onClick={()=>execute(async()=>{const full=await campaignAdmin(`reports/runs/${r.id}`);if(full.error)throw new Error(full.error);setReport(full)})}>{r.subject}</button></td><td className="p-3">{r.period?.slice(0,10)}</td><td className="p-3"><Status value={r.status}/></td><td className="p-3">{r.error||r.provider_id||'—'}</td></tr>)}</tbody></table></div><p className="mt-3 text-xs text-slate-500">Unknown outcomes must be checked with the provider before an intentional resend.</p></section>
   </div>}
   {tab==='Schedules'&&<section className={panel}><h2 className="mb-4 text-xl font-bold">Daily report schedules</h2><p className="mb-4 text-sm text-slate-600">Schedules report the previous Bangladesh calendar day. New schedules are paused. Enable the server's campaign mail scheduler after verifying recipients and data.</p><div className="mb-5 flex flex-wrap gap-2">{(data.schedules||[]).map(s=><button key={s.id} className={button} onClick={()=>setSchedule(s)}>{s.name} · {s.enabled?'enabled':'paused'}</button>)}<button className={button} onClick={()=>setSchedule({name:'',report_type:'campaign-funnel',hour:11,minute:20,enabled:false})}>New schedule</button></div><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><Field label="Name"><input className={input} value={schedule.name} onChange={e=>setSchedule({...schedule,name:e.target.value})}/></Field><Field label="Report"><Select value={schedule.report_type} onChange={v=>setSchedule({...schedule,report_type:v})} options={(data.reportTypes||[]).map(id=>({id,label:id.replaceAll('-',' ').toUpperCase()}))}/></Field><Field label="Recipient group"><Select placeholder="Choose recipients" value={schedule.recipient_group_id} onChange={v=>setSchedule({...schedule,recipient_group_id:v})} options={groups}/></Field><Field label="Campaign scope"><Select placeholder="All campaigns" value={schedule.campaign_id} onChange={v=>setSchedule({...schedule,campaign_id:v})} options={campaigns}/></Field><Field label="Hour (Asia/Dhaka)"><input className={input} type="number" min="0" max="23" value={schedule.hour} onChange={e=>setSchedule({...schedule,hour:e.target.value})}/></Field><Field label="Minute"><input className={input} type="number" min="0" max="59" value={schedule.minute} onChange={e=>setSchedule({...schedule,minute:e.target.value})}/></Field></div><label className="my-5 block text-sm"><input type="checkbox" checked={schedule.enabled} onChange={e=>setSchedule({...schedule,enabled:e.target.checked})}/> Enable automatic delivery to this recipient group</label><button className={primary} disabled={busy} onClick={()=>execute(async()=>{await mutation('schedules',schedule);await reload();setNotice('Schedule saved.')})}>Save schedule</button></section>}
   {tab==='Assets'&&<section className={panel}><h2 className="mb-4 text-xl font-bold">MinIO creative library</h2><p className="mb-4 text-sm text-slate-500">Upload creatives from the landing editor. Published revisions retain their referenced objects.</p><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{(data.assets||[]).map(a=><div key={a.id} className="overflow-hidden rounded-xl border border-slate-200">{a.mime.startsWith('video')?<video src={a.url} controls preload="metadata" className="h-40 w-full object-contain"/>:<img src={a.url} alt={a.name} loading="lazy" className="h-40 w-full bg-slate-50 object-contain"/>}<div className="space-y-2 p-3"><p className="truncate text-sm font-semibold">{a.name}</p><p className="text-xs text-slate-500">{a.mime} · {Math.round(Number(a.bytes)/1024)} KB</p><button className={button} onClick={()=>execute(async()=>{await navigator.clipboard.writeText(a.url);setNotice('Asset URL copied.')})}>Copy URL</button></div></div>)}</div></section>}
   {tab==='Legal documents'&&<section className={panel}><h2 className="mb-4 text-xl font-bold">Shared legal documents</h2><p className="mb-4 text-sm text-slate-500">The existing site documents remain visible until approved Markdown is published here. Published documents apply to the player site's legal pages and every landing footer.</p><div className="mb-4 flex gap-2">{(data.legal||[]).map(d=><button className={button} key={d.slug} onClick={()=>setLegal({...d,markdown:d.draft_markdown})}>{d.title}</button>)}</div>{legal&&<div className="grid gap-5 lg:grid-cols-2"><div className="space-y-4"><Field label="Title"><input className={input} value={legal.title} onChange={e=>setLegal({...legal,title:e.target.value})}/></Field><Field label="Approved legal text (Markdown)"><textarea className={input} rows={18} value={legal.markdown} onChange={e=>setLegal({...legal,markdown:e.target.value})}/></Field><div className="flex gap-2"><button className={button} disabled={busy} onClick={()=>execute(async()=>{await mutation('legal',{...legal,publish:false});await reload();setNotice('Legal draft saved.')})}>Save draft</button><button className={primary} disabled={busy} onClick={()=>execute(async()=>{await mutation('legal',{...legal,publish:true});await reload();setNotice('Approved legal document published.')})}>Publish legal text</button></div></div><article className="rounded-xl border border-slate-200 p-5"><h3 className="mb-4 font-bold">Markdown preview</h3><MarkdownInstructions content={legal.markdown}/></article></div>}</section>}
   {tab==='History'&&<section className={panel}><h2 className="mb-4 text-xl font-bold">Audit history</h2><div className="space-y-3">{(data.history||[]).map(h=><details key={h.id} className="rounded-xl border border-slate-200 p-3"><summary className="cursor-pointer text-sm"><strong>{h.actor||'Migration'}</strong> · {h.action} · {h.entity} #{h.entity_id} <span className="text-xs text-slate-500">{timestamp(h.created_at)}</span></summary><pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap bg-slate-50 p-3 text-xs">{JSON.stringify(h.data,null,2)}</pre></details>)}</div></section>}
  </>}
  <Dialog open={Boolean(preview)} onOpenChange={open=>{if(!open)setPreview(null)}}><DialogContent className="max-h-[94dvh] max-w-[1050px] overflow-y-auto rounded-2xl"><DialogHeader><DialogTitle>Landing preview</DialogTitle><DialogDescription>Uses the public renderer. Preview actions do not create visits, subscriptions or deliveries.</DialogDescription></DialogHeader><div className="flex flex-wrap gap-2"><Select value={viewport} onChange={setViewport} options={[{id:'mobile',label:'Mobile viewport'},{id:'desktop',label:'Desktop viewport'}]}/><Select value={previewState} onChange={setPreviewState} options={[{id:'visitor',label:'Anonymous visitor'},{id:'player',label:'Logged-in player'},{id:'subscriber',label:'Subscriber'}]}/></div><div className={`mx-auto w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 ${viewport==='mobile'?'max-w-[430px]':'max-w-[850px]'}`}>{preview&&<CampaignLanding key={previewState} campaign={preview} preview previewState={previewState} year={year}/>}</div></DialogContent></Dialog>
  <Dialog open={confirmSend} onOpenChange={setConfirmSend}><DialogContent className="rounded-2xl"><DialogHeader><DialogTitle>Confirm report email</DialogTitle><DialogDescription>This queues a real email to the recipients below.</DialogDescription></DialogHeader><p className="break-words rounded-xl bg-violet-50 p-3 text-sm">{emailText}</p><p className="text-sm font-semibold">{report?.subject}</p><button className={primary} disabled={busy} onClick={()=>execute(async()=>{await mutation('reports/send',{report_type:report.report_type,date:report.period,campaign_id:report.campaign_id,emails:emailText,confirm:true});setConfirmSend(false);await reload();setNotice('Email queued. Check delivery history for its result.')})}><Send size={15}/>Confirm and queue email</button></DialogContent></Dialog>
 </div>
}
