'use client'

import {useTransition} from 'react'
import Link from 'next/link'
import AdminNavigationHint from './AdminNavigationHint'
import {useRouter} from 'next/navigation'
import {analyticsHref,ANALYTICS_SECTIONS,reportPath,DEFAULT_TOPICS} from '@/lib/analyticsQuery'
import UserAnalyticsTab from './UserAnalyticsTab'
import UnifiedOverviewTab from './Analytics/UnifiedOverviewTab'
import RevenueAnalyticsTab from './Analytics/RevenueAnalyticsTab'
import SubscriptionsAnalyticsTab from './Analytics/SubscriptionsAnalyticsTab'
import GameplayAnalyticsTab from './Analytics/GameplayAnalyticsTab'
import RetentionAnalyticsTab from './Analytics/RetentionAnalyticsTab'
import WinnersAnalyticsTab from './Analytics/WinnersAnalyticsTab'
import ReferralsAnalyticsTab from './Analytics/ReferralsAnalyticsTab'
import CampaignsAnalyticsTab from './Analytics/CampaignsAnalyticsTab'
import PlayerCell from './Analytics/PlayerCell'
import AnalyticsFilterBar from './Analytics/AnalyticsFilterBar'
import MetricCard from './Analytics/MetricCard'
import AnalyticsChartCard from './Analytics/AnalyticsChartCard'
import {Button} from '@/components/ui/button'

const labels={overview:'Overview',revenue:'Revenue',subscriptions:'Subscriptions',gameplay:'Gameplay',content:'Content',users:'Users',retention:'Retention',winners:'Winners',prizes:'Prizes',campaigns:'Campaigns',referrals:'Referrals',rewards:'Rewards',operations:'Operations',exports:'Exports'}
function ReportTable({data}) {
 const columns=data?.columns||[],items=data?.items||[]
 const display=(value,key,row)=>{
  if(key==='user_id'||key==='player') {
   return <PlayerCell id={row.user_id} name={row.player_name} msisdn={row.player_msisdn||row.msisdn} avatarImg={row.player_avatar_img} avatarId={row.player_avatar_id}/>
  }
  if(value==null)return '—'
  if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}(?:[ T]|$)/.test(value)&&(/date|_at$/.test(key))) {
   const raw=value.length===10?value+'T00:00:00':value.replace(' ','T')
   const date=new Date(/[zZ]$|[+-]\d{2}:?\d{2}$/.test(raw)?raw:raw+'+06:00')
   if(!Number.isNaN(date.getTime()))return new Intl.DateTimeFormat('bn-BD',{timeZone:'Asia/Dhaka',dateStyle:'medium',...(value.length>10?{timeStyle:'short'}:{})}).format(date)
  }
  return typeof value==='object'?JSON.stringify(value):String(value)
 }
 return <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{columns.map(column=><th key={column.key} className="px-4 py-3">{column.key==='user_id'?'Player':column.label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{items.map((row,index)=><tr key={row.id||index}>{columns.map(column=><td key={column.key} className="max-w-sm break-words px-4 py-3 text-slate-700">{display(row[column.key],column.key,row)}</td>)}</tr>)}</tbody></table>{!items.length&&<p className="p-8 text-center text-sm text-slate-500">No matching records.</p>}</div>
}
export default function AnalyticsStudio({initialUserData=null,initialUserDetail=null,initialUnifiedData=null,initialMetadata=null,initialSection='overview',initialQuery={}}) {
 const router=useRouter(),[pending,startTransition]=useTransition()
 const query={...initialQuery,section:initialSection},data=initialUnifiedData
 const navigate=updates=>startTransition(()=>{const href=analyticsHref(query,updates);if(href===analyticsHref(query))router.refresh();else router.push(href,{scroll:false})})
 const path=reportPath(query)
 const definitions=initialMetadata?.reports||[]
 const definition=definitions.find(report=>report.path===path)
 const topics=definitions.filter(report=>report.path.startsWith(initialSection+'/'))
 const specialized=!query.topic||query.topic===DEFAULT_TOPICS[initialSection]
 const pages=Math.max(1,Math.ceil(Number(data?.pagination?.total||0)/Number(data?.pagination?.pageSize||25)))
 const page=Number(data?.pagination?.page||query.page||1)
 const size=Number(data?.pagination?.pageSize||query.page_size||25)
 return <div className="space-y-6" aria-busy={pending}>
  {pending&&<p role="status" aria-live="polite" className="sticky top-32 z-30 rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-sm font-semibold text-indigo-700">Loading report… Applying your selection.</p>}
  <header className="space-y-4 border-b border-slate-200 pb-5"><h1 className="text-3xl font-extrabold text-slate-900">{initialSection==='users'?'Player Intelligence & Profiles':definition?.title||`${labels[initialSection]} Analytics`}</h1><p className="text-sm text-slate-500">{definition?.description||'Server-loaded database reports · Asia/Dhaka (UTC+6)'}</p>
   <nav aria-label="Analytics sections" className="flex flex-wrap gap-2">{ANALYTICS_SECTIONS.map(section=><Link key={section} prefetch={false} href={analyticsHref(query,{section})} aria-current={section===initialSection?'page':undefined} className={`rounded-xl border px-3 py-2 text-sm font-semibold ${section===initialSection?'border-violet-200 bg-violet-50 text-violet-700':'border-slate-200 bg-white text-slate-600'}`}>{labels[section]}<AdminNavigationHint/></Link>)}</nav>
   {!!topics.length&&<nav aria-label="Report subsections" className="flex flex-wrap gap-2">{topics.map(topic=><Link key={topic.path} prefetch={false} href={analyticsHref(query,{...Object.fromEntries(Object.keys(query).filter(key=>!['section','topic',...(topic.supportedFilters||[])].includes(key)).map(key=>[key,null])),topic:topic.path.split('/')[1],page:null})} aria-current={path===topic.path?'page':undefined} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${path===topic.path?'bg-indigo-100 text-indigo-700':'bg-white text-slate-600'}`}>{topic.title}<AdminNavigationHint/></Link>)}</nav>}
  </header>
  {initialMetadata?.error&&<p role="alert" className="rounded-xl bg-rose-50 p-3 text-rose-700">{initialMetadata.error}</p>}
  {initialSection==='users'?<UserAnalyticsTab initialUserData={initialUserData} initialUserDetail={initialUserDetail} initialQuery={query}/>:<>
   <AnalyticsFilterBar queryEntries={query} from={data?.scope?.from||query.from} to={data?.scope?.to||query.to} events={initialMetadata?.events||[]} categories={initialMetadata?.categories||[]} vendors={initialMetadata?.vendors||[]} supportedFilters={definition?.supportedFilters||['from','to','page_size']} onApply={updates=>navigate({...updates,page:null})} onRefresh={()=>startTransition(()=>router.refresh())} isLoading={pending}/>
   {data?.error?<p role="alert" className="rounded-xl bg-rose-50 p-4 text-rose-700">{data.error}</p>:<>
    {!!data?.coverage?.warnings?.length&&<details className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"><summary>Data coverage and definitions</summary>{data.coverage.warnings.map((warning,index)=><p key={index} className="mt-2">{warning}</p>)}</details>}
    {specialized&&initialSection==='overview'?<UnifiedOverviewTab data={data} onSelectSection={section=>navigate({section})}/>:
     specialized&&initialSection==='revenue'?<RevenueAnalyticsTab data={data} query={query} onNavigate={navigate}/>:
     specialized&&initialSection==='subscriptions'?<SubscriptionsAnalyticsTab data={data}/>:
     specialized&&initialSection==='gameplay'?<GameplayAnalyticsTab data={data}/>:
     specialized&&initialSection==='retention'?<RetentionAnalyticsTab data={data}/>:
     initialSection==='winners'&&['daily','weekly'].includes(query.topic||'daily')?<WinnersAnalyticsTab data={data} query={query}/>:
     initialSection==='referrals'?<ReferralsAnalyticsTab data={data} query={query}/>:
     initialSection==='campaigns'?<CampaignsAnalyticsTab data={data} query={query} metadata={initialMetadata} onNavigate={navigate}/>:
     <><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{(data?.metrics||[]).map(metric=><MetricCard key={metric.key} title={metric.label} value={metric.value} unit={metric.unit} subtext={metric.description||metric.reason}/>)}</div>{!!data?.series?.length&&<AnalyticsChartCard title="Activity over time" data={data.series} primaryLabel={initialSection==='content'?'Article reads':'Primary'} secondaryKey="secondary" secondaryLabel={initialSection==='content'?'Unique readers':'Secondary'}/>}<ReportTable data={data}/></>}
    {!(specialized&&initialSection==='subscriptions')&&initialSection!=='campaigns'&&data?.pagination&&data?.columns?.length>0&&<footer className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600"><span>{Number(data.pagination.total).toLocaleString()} records · page {page} of {pages}</span><div className="flex items-center gap-2"><select aria-label="Report rows per page" value={size} onChange={e=>navigate({page_size:e.target.value,page:null})} className="rounded-lg border border-slate-200 p-2">{[10,25,50,100].map(n=><option key={n} value={n}>{n} per page</option>)}</select><Button disabled={pending||page<=1} variant="outline" onClick={()=>navigate({page:String(page-1)})}>Previous</Button><Button disabled={pending||page>=pages} variant="outline" onClick={()=>navigate({page:String(page+1)})}>Next</Button></div></footer>}
   </>}
  </>}
 </div>
}
