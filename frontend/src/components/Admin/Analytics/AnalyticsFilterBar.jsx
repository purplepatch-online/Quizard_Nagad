'use client'
import {useState} from 'react'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'

export default function AnalyticsFilterBar({from='',to='',queryEntries={},events=[],categories=[],vendors=[],supportedFilters=[],onApply,onRefresh,isLoading=false}) {
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
 const [draft,setDraft]=useState({...queryEntries,from:from||today,to:to||today})
 const change=(key,value)=>setDraft(current=>({...current,[key]:value}))
 const supported=key=>supportedFilters.includes(key)
 const select=(key,label,choices)=><label key={key} className="text-xs font-semibold text-slate-600">{label}<select name={key} value={draft[key]||''} onChange={e=>change(key,e.target.value)} className="mt-1 block h-10 min-w-36 max-w-full rounded-xl border border-slate-200 bg-white px-3 text-xs"><option value="">Default / all</option>{choices.map(([value,title])=><option key={value} value={value}>{title}</option>)}</select></label>
 const input=(key,label,type='text')=><label key={key} className="text-xs font-semibold text-slate-600">{label}<Input name={key} type={type} value={draft[key]||''} onChange={e=>change(key,e.target.value)} className="mt-1 h-10 w-44 bg-white text-slate-900"/></label>
 return <form action="/admin/analytics" method="GET" onSubmit={event=>{if(onApply){event.preventDefault();const fields={};for(const key of supportedFilters)fields[key]=draft[key]||null;onApply(fields)}}} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
  <input type="hidden" name="section" value={queryEntries.section||'overview'}/>{queryEntries.topic&&<input type="hidden" name="topic" value={queryEntries.topic}/>}
  {["daily_date","email_preview"].filter(key=>queryEntries[key]).map(key=><input key={key} type="hidden" name={key} value={queryEntries[key]}/>)}
  <div className="flex flex-wrap gap-2">{[1,7,14,30].map(days=><Button key={days} type="button" size="sm" variant="outline" onClick={()=>{const start=new Date(Date.parse(today+'T12:00:00Z')-(days-1)*86400000).toISOString().slice(0,10);setDraft(current=>({...current,from:start,to:today}))}}>{days===1?'Today':`Last ${days} days`}</Button>)}<span className="self-center text-xs text-slate-500">Asia/Dhaka (UTC+6)</span></div>
  <div className="flex flex-wrap items-end gap-3">
   <label className="text-xs font-semibold text-slate-600">From<Input aria-label="Report start date" name="from" type="date" value={draft.from} max={draft.to||today} onChange={e=>change('from',e.target.value)} className="mt-1 h-10 w-44 bg-white text-slate-900"/></label>
   <label className="text-xs font-semibold text-slate-600">To<Input aria-label="Report end date" name="to" type="date" value={draft.to} min={draft.from} max={today} onChange={e=>change('to',e.target.value)} className="mt-1 h-10 w-44 bg-white text-slate-900"/></label>
   {supported('event_id')&&select('event_id','Quiz / tournament',events.map(event=>[String(event.id),`${event.name} · Event ID ${event.id}`]))}
   {supported('q')&&input('q','Search')}
   {supported('category')&&select('category','Category',categories.map(category=>[category.slug,category.title||category.slug]))}
   {supported('status')&&select('status','Status',(queryEntries.section==='content'?['published','draft','archived']:queryEntries.section==='gameplay'?['valid','invalid']:queryEntries.section==='winners'?['pending','approved','disbursed','disqualified','legacy']:queryEntries.section==='subscriptions'?['REGISTERED','SUCCEEDED','CANCELLED']:queryEntries.section==='referrals'?['EARNED','PENDING','CONFIRMED','SUBSCRIPTION_CREDITED']:['succeeded','failed','pending','cancelled','approved','disbursed','legacy','expired','unknown']).map(status=>[status,status]))}
   {supported('provider')&&select('provider','Provider',[['bkash','Nagad'],['legacy','Legacy']])}
   {supported('campaign_id')&&input('campaign_id','Campaign ID','number')}
   {supported('vendor_id')&&(vendors.length>0?select('vendor_id','Vendor',vendors.map(v=>[String(v.id),v.name])):input('vendor_id','Vendor ID','number'))}
   {supported('sort')&&select('sort','Sort by',(queryEntries.section==='content'?['date','clicks','name']:queryEntries.section==='revenue'?['date','amount']:queryEntries.section==='gameplay'?['date','score']:queryEntries.section==='campaigns'?['date','visits','registrations','subscriptions','paid_subscriptions','success_rate','revenue']:queryEntries.section==='rewards'?['date','streak']:['date','rating']).map(sort=>[sort,sort]))}
   {supported('order')&&select('order','Order',[['desc','Highest / latest first'],['asc','Lowest / earliest first']])}
   {supported('group_by')&&select('group_by','Chart grouping',[['day','Day'],['week','Week'],['month','Month']])}
   {supported('page_size')&&select('page_size','Rows per page',[10,25,50,100].map(n=>[String(n),String(n)]))}
   <div className="flex items-center gap-2 pt-1">
     <Button type="submit" className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-sm" disabled={isLoading||!draft.from||!draft.to||draft.from>draft.to}>{isLoading?'Loading report…':'Apply filters'}</Button>
     <Button type="button" variant="outline" disabled={isLoading} onClick={onRefresh}>Refresh</Button>
   </div>
  </div>
  <details className="text-xs text-slate-600"><summary className="cursor-pointer">Advanced reporting options</summary><div className="mt-3 flex flex-wrap gap-3">{supported('compare')&&select('compare','Comparison',[['previous_period','Previous period']])}{supported('include_test')&&select('include_test','Test accounts',[['false','Exclude'],['true','Include']])}{supported('as_of')&&input('as_of','Snapshot (BST timestamp)')}</div></details>
 </form>
}
