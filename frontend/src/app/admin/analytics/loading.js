import {LoaderCircle} from 'lucide-react'

export default function AnalyticsLoading({label='Loading analytics report…'}={}){
 return <section aria-busy="true" aria-label={label} className="space-y-6">
  <p role="status" aria-live="polite" className="flex items-center gap-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4 font-semibold text-indigo-700"><LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin"/>{label}</p>
  <div aria-hidden="true" className="h-32 animate-pulse rounded-2xl bg-slate-200/70"/>
  <div aria-hidden="true" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">{[0,1,2,3,4].map(n=><div key={n} className="h-36 animate-pulse rounded-2xl bg-slate-200/70"/>)}</div>
  <div aria-hidden="true" className="h-64 animate-pulse rounded-2xl bg-slate-200/70"/>
 </section>
}
