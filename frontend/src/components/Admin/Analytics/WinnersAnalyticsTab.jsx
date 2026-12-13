'use client'

import React,{useState} from 'react'
import Link from 'next/link'
import MetricCard,{formatMetricValue} from './MetricCard'
import AnalyticsChartCard from './AnalyticsChartCard'
import {Card,CardHeader,CardTitle,CardContent} from '@/components/ui/card'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Award,CheckCircle2,DollarSign,AlertTriangle,Download,LoaderCircle,CalendarDays,Users,TrendingUp,RefreshCw} from 'lucide-react'

const statuses={[-1]:['Disqualified','border-rose-200 bg-rose-50 text-rose-700'],0:['Unreviewed','border-slate-200 bg-slate-50 text-slate-600'],1:['Pending audit','border-amber-200 bg-amber-50 text-amber-700'],2:['Approved','border-blue-200 bg-blue-50 text-blue-700'],3:['Disbursed','border-emerald-200 bg-emerald-50 text-emerald-700']}
const prizeCategories={daily_top:'Daily top 50',weekly_top:'Weekly top 3',weekly_newcomer:'Weekly newcomers',weekly_random:'Weekly random draw',weekly_ranked:'Existing ranked winner',legacy_ranked:'Legacy ranked winner'}
const dateLabel=value=>{
 if(!value)return '—'
 const date=new Date(`${value.slice(0,10)}T00:00:00+06:00`)
 return Number.isNaN(date.getTime())?value:new Intl.DateTimeFormat('bn-BD',{timeZone:'Asia/Dhaka',dateStyle:'medium'}).format(date)
}

export default function WinnersAnalyticsTab({data,query={}}){
 const [exporting,setExporting]=useState(false),[error,setError]=useState('')
 const [chartMetric,setChartMetric]=useState('counts') // 'counts' | 'deviation_pct'
 const metric=key=>data?.metrics?.find(m=>m.key===key)
 const items=data?.items||[],scope=data?.scope||{},period=query.topic==='weekly'?'weekly':'daily'
 const series=data?.series||[],extra=data?.extra||{}
 const total=Number(data?.pagination?.total||metric('winners')?.value||0)

 const download=async()=>{
  setExporting(true);setError('')
  try{
   const params=new URLSearchParams({period,from:scope.from||query.from||'',to:scope.to||query.to||''})
   for(const [key,value] of Object.entries({event_id:scope.eventId??query.event_id,status:scope.status??query.status,q:scope.q??query.q}))if(value)params.set(key,String(value))
   const response=await fetch(`/api/admin/winners/export?${params}`)
   if(!response.ok){const body=await response.json().catch(()=>null);throw new Error(body?.error||'Unable to export winners. Please retry.')}
   const url=URL.createObjectURL(await response.blob()),link=document.createElement('a')
   link.href=url;link.download=`quizard-${period}-winners-${params.get('from')}-to-${params.get('to')}.xlsx`;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)
  }catch(err){setError(err.message||'Unable to export winners.')}
  finally{setExporting(false)}
 }

 return <div className="space-y-6">
  {period==='weekly' ? (
   <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
    <MetricCard title="Recorded Awards" value={metric('winners')?.value} subtext="Total weekly prizes awarded" icon={Award} theme="purple"/>
    <MetricCard title="Unique Winners" value={metric('unique_winners')?.value ?? '—'} subtext={metric('diversity_ratio')?.value!=null?`${metric('diversity_ratio')?.value}% diversity ratio`:'Deduplicated players in range'} icon={Users} theme="blue"/>
    <MetricCard title="Avg Winner Deviation" value={metric('deviation_rate')?.value!=null?`${metric('deviation_rate')?.value}%`:'—'} subtext="Turnover vs previous week" icon={TrendingUp} theme="emerald"/>
    <MetricCard title="Repeat Winner Rate" value={metric('repeat_rate')?.value!=null?`${metric('repeat_rate')?.value}%`:'—'} subtext="Won in consecutive weeks" icon={RefreshCw} theme="amber"/>
   </div>
  ) : (
   <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
    <MetricCard title="Recorded Winners" value={metric('winners')?.value} subtext="Official winner records in range" icon={Award} theme="purple"/>
    <MetricCard title="Marked Disbursed" value={metric('paid')?.value} subtext="Winner records marked as paid" icon={CheckCircle2} theme="emerald"/>
    <MetricCard title="Legacy Published" value={metric('legacy')?.value} subtext="Previously published imported winners" icon={DollarSign} theme="blue"/>
    <MetricCard title="Unassigned Awards" value={metric('unknown')?.value} subtext="Records without a frozen cash prize" icon={AlertTriangle} theme="amber"/>
   </div>
  )}

  {period==='weekly' ? (
   <AnalyticsChartCard
    title={chartMetric==='counts'?'Weekly Winner Turnover & Deviation (New vs Repeat)':'Weekly Winner Deviation Rate Trend (%)'}
    description={chartMetric==='counts'?'Tracks week-over-week winner turnover. Green indicates new/different winners (deviation), purple indicates players repeating from the previous week.':'Percentage of weekly winners who are new/different from the immediately preceding week. Higher deviation indicates healthy winner circulation.'}
    data={series}
    primaryKey={chartMetric==='counts'?'value':'deviation_pct'}
    primaryLabel={chartMetric==='counts'?'New / Deviated Winners':'Deviation Rate (%)'}
    primaryColor="#10b981"
    secondaryKey={chartMetric==='counts'?'secondary':'repeat_pct'}
    secondaryLabel={chartMetric==='counts'?'Repeat from Prev Week':'Repeat Rate (%)'}
    secondaryColor={chartMetric==='counts'?'#8b5cf6':'#f59e0b'}
    chartType={chartMetric==='counts'?'bar':'area'}
    unit={chartMetric==='counts'?'':'percent'}
    height={320}
    actionSlot={
     <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-800">
      <button
       type="button"
       onClick={()=>setChartMetric('counts')}
       className={`rounded-md px-2.5 py-1 font-medium transition-colors ${chartMetric==='counts'?'bg-white text-slate-900 shadow-sm font-semibold dark:bg-slate-900 dark:text-slate-100':'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'}`}
      >
       Winner Counts
      </button>
      <button
       type="button"
       onClick={()=>setChartMetric('deviation_pct')}
       className={`rounded-md px-2.5 py-1 font-medium transition-colors ${chartMetric==='deviation_pct'?'bg-white text-slate-900 shadow-sm font-semibold dark:bg-slate-900 dark:text-slate-100':'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'}`}
      >
       Deviation %
      </button>
     </div>
    }
   />
  ) : (
   series.length>0 && (
    <AnalyticsChartCard
     title="Daily Winners Trend"
     description="Daily unique winners and prize awards across active events"
     data={series}
     primaryKey="value"
     primaryLabel="Daily Unique Winners"
     primaryColor="#8b5cf6"
     secondaryKey="secondary"
     secondaryLabel="Total Prize Slots"
     secondaryColor="#0ea5e9"
     chartType="area"
     height={280}
    />
   )
  )}

  {period==='weekly' && (!series||series.length===0) && (
   <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
    <p className="font-semibold">No 7-day weekly tournament cycles ended in this selected date range.</p>
    <p className="mt-1">Weekly winner batches are grouped by 7-day cycles. Expand your date filter (e.g. 30 days, 90 days, or All Time) to visualize winner deviation trends.</p>
   </div>
  )}

  {period==='weekly' && !!extra?.weeklyBatches?.length && (
   <Card className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
    <CardHeader className="gap-2 border-b border-slate-100 bg-gradient-to-r from-emerald-50/70 via-white to-white sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:from-emerald-950/20 dark:via-slate-900 dark:to-slate-900">
     <div>
      <div className="flex items-center gap-2">
       <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
        <TrendingUp className="h-4 w-4" />
       </span>
       <CardTitle className="text-base">Weekly Winner Turnover & Deviation Breakdown</CardTitle>
       <Badge variant="outline">{extra.weeklyBatches.length} cycles</Badge>
      </div>
      <p className="mt-1 text-xs text-slate-500">
       Cycle-by-cycle audit of player turnover and repeated winner concentration.
      </p>
     </div>
    </CardHeader>
    <CardContent className="p-0">
     <div className="overflow-x-auto">
      <table className="w-full min-w-[750px] text-left text-sm">
       <thead className="border-b border-slate-100 bg-slate-50/80 text-[11px] uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/40">
        <tr>
         <th className="px-5 py-3 font-semibold">Week Cycle</th>
         <th className="px-5 py-3 font-semibold text-right">Total Awards</th>
         <th className="px-5 py-3 font-semibold text-right">Unique Winners</th>
         <th className="px-5 py-3 font-semibold text-right">New / Deviated</th>
         <th className="px-5 py-3 font-semibold text-right">Repeat from Prev</th>
         <th className="px-5 py-3 font-semibold text-right">First-Time Ever</th>
         <th className="px-5 py-3 font-semibold text-center">Deviation Status</th>
        </tr>
       </thead>
       <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
        {extra.weeklyBatches.slice().reverse().map((b,idx)=>{
         const devPct=Number(b.deviation_pct??0)
         const statusConfig=devPct>=40 
          ? {label:`${devPct}% Healthy Rotation`,color:'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'}
          : devPct>=15
          ? {label:`${devPct}% Moderate`,color:'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'}
          : {label:`${devPct}% High Repeat Lock`,color:'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300'}
         return (
          <tr key={b.date||idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50">
           <td className="whitespace-nowrap px-5 py-3.5 font-medium text-slate-900 dark:text-slate-100">
            {dateLabel(b.date)} – {dateLabel(b.period_end)}
           </td>
           <td className="px-5 py-3.5 text-right font-mono text-slate-600 dark:text-slate-400">{b.total_awards}</td>
           <td className="px-5 py-3.5 text-right font-mono font-semibold text-slate-800 dark:text-slate-200">{b.total_unique}</td>
           <td className="px-5 py-3.5 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">{b.value}</td>
           <td className="px-5 py-3.5 text-right font-mono text-purple-600 dark:text-purple-400">{b.secondary} ({b.repeat_pct}%)</td>
           <td className="px-5 py-3.5 text-right font-mono text-slate-600 dark:text-slate-400">{b.first_time_ever??'—'}</td>
           <td className="px-5 py-3.5 text-center">
            <Badge variant="outline" className={statusConfig.color}>{statusConfig.label}</Badge>
           </td>
          </tr>
         )
        })}
       </tbody>
      </table>
     </div>
    </CardContent>
   </Card>
  )}

  {period==='weekly' && !!extra?.topRepeaters?.length && (
   <Card className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
    <div className="mb-3 flex items-center justify-between">
     <div className="flex items-center gap-2">
      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
       <Award className="h-4 w-4" />
      </span>
      <div>
       <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">Top Recurring Winners in Range</h4>
       <p className="text-[11px] text-slate-500">Players winning multiple weekly tournament cycles during this period</p>
      </div>
     </div>
    </div>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
     {extra.topRepeaters.map((r,i)=>(
      <div key={r.player_id||i} className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
       <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-100 text-xs font-bold text-violet-700 dark:bg-violet-950 dark:text-violet-300">
        #{i+1}
       </span>
       <div className="min-w-0 flex-1">
        <p title={r.player_name} className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
         {r.player_name}
        </p>
        <p className="truncate font-mono text-[10px] text-slate-500">{r.player_id}</p>
        <div className="mt-1 flex items-center gap-2 text-[10px] font-semibold">
         <span className="text-purple-600 dark:text-purple-400">{r.weeks_won} weeks won</span>
         <span className="text-slate-400">·</span>
         <span className="text-slate-600 dark:text-slate-400">{r.total_awards} prizes</span>
        </div>
       </div>
      </div>
     ))}
    </div>
   </Card>
  )}

  <Card className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
   <CardHeader className="gap-4 border-b border-slate-100 bg-gradient-to-r from-indigo-50/80 via-white to-white sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:from-indigo-950/30 dark:via-slate-900 dark:to-slate-900">
    <div><div className="mb-2 flex items-center gap-2"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-400"><Award className="h-5 w-5"/></span><CardTitle className="text-lg">{period==='weekly'?'Weekly':'Daily'} winner directory</CardTitle><Badge variant="outline">{total.toLocaleString()} records</Badge></div>
     <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500"><CalendarDays className="h-3.5 w-3.5"/>{dateLabel(scope.from||query.from)} – {dateLabel(scope.to||query.to)}<span>· Asia/Dhaka</span></p>
    </div>
    <div className="space-y-1 sm:text-right"><Button onClick={download} disabled={exporting||!total} className="gap-2">{exporting?<LoaderCircle className="h-4 w-4 animate-spin"/>:<Download className="h-4 w-4"/>}{exporting?'Preparing XLSX…':'Export XLSX'}</Button><p className="text-[11px] text-slate-500">All matching winners across every page</p></div>
   </CardHeader>
   <CardContent className="p-0">
    {error&&<p role="alert" className="m-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    {exporting&&<p role="status" className="px-5 pt-4 text-sm text-indigo-600">Preparing your winner workbook…</p>}
    {!items.length?<div className="p-12 text-center text-sm text-slate-500">No winners match these dates and filters.</div>:<div className="overflow-x-auto"><table className="w-full min-w-[1100px] text-left text-sm">
     <thead className="border-b border-slate-100 bg-slate-50/80 text-[11px] uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/40"><tr>{['Rank','Player','Payer number','Quiz / tournament','Date / week','Score / time','Prize / paid','Audit status'].map(label=><th key={label} className="px-5 py-4 font-semibold">{label}</th>)}</tr></thead>
     <tbody className="divide-y divide-slate-100 dark:divide-slate-800">{items.map(w=>{const [status,color]=statuses[Number(w.status)]||['Unknown','border-slate-200 text-slate-500'];return <tr key={w.id} className="transition-colors hover:bg-indigo-50/40">
      <td className="px-5 py-5"><span className="inline-flex min-w-10 items-center justify-center rounded-xl bg-indigo-50 px-2 py-2 font-bold tabular-nums text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">#{w.rank??'—'}</span></td>
      <td className="px-5 py-5"><div className="flex items-center gap-3"><span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-100 font-bold text-violet-600 dark:bg-violet-950 dark:text-violet-300">{(w.player_name||'?').slice(0,1)}</span><div className="min-w-0"><p title={w.player_name} className="max-w-48 truncate font-semibold text-slate-900 dark:text-slate-100">{w.player_name||'Unknown player'}</p><p className="mt-1 font-mono text-xs text-slate-500">{w.msisdn||'MSISDN not recorded'}</p>{w.user_id&&<Link prefetch={false} href={`/admin/analytics?section=users&user_id=${w.user_id}`} className="text-[11px] font-medium text-indigo-600 hover:underline">User #{w.user_id}</Link>}</div></div></td>
      <td className="px-5 py-5"><span className="whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">{w.payer||'Not recorded'}</span></td>
      <td className="px-5 py-5"><p className="max-w-48 font-semibold text-slate-800 dark:text-slate-200">{w.quiz_name||`Quiz #${w.event_id}`}</p><p className="mt-1 text-xs text-slate-500">{w.service_type||'—'} · Event ID {w.event_id}</p></td>
      <td className="whitespace-nowrap px-5 py-5 text-xs text-slate-600 dark:text-slate-400"><p>{dateLabel(w.period_start||w.date)}</p>{period==='weekly'&&<p className="mt-1 text-slate-400">to {dateLabel(w.period_end)}</p>}</td>
      <td className="whitespace-nowrap px-5 py-5"><p className="font-semibold tabular-nums text-slate-800 dark:text-slate-200">{w.score??'—'} pts</p><p className="mt-1 text-xs text-slate-500">{w.time_taken==null?'—':`${w.time_taken}s`}</p></td>
      <td className="whitespace-nowrap px-5 py-5"><p className="font-semibold text-slate-800 dark:text-slate-200">{formatMetricValue(w.expected_minor,'money')}</p>{w.expected_minor!=null&&<p className="mt-1 text-[11px] font-medium text-violet-700">{prizeCategories[w.selection_category]||w.selection_category||'Frozen award'}{w.selection_rank?` · #${w.selection_rank}`:''}</p>}<p className="mt-1 text-[11px] text-slate-500">Paid: {formatMetricValue(w.paid_amount==null?null:Number(w.paid_amount)*100,'money')}</p></td>
      <td className="px-5 py-5"><Badge variant="outline" className={color}>{status}</Badge>{w.legacy_published&&<p className="mt-1 text-[10px] text-slate-400">Legacy published</p>}</td>
     </tr>})}</tbody>
    </table></div>}
    <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">Showing {items.length.toLocaleString()} of {total.toLocaleString()} winners · Payer numbers appear only when matched to a successful, verified Nagad payment.</p>
   </CardContent>
  </Card>
 </div>
}
