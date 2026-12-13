'use client'
import { useEffect, useState } from 'react'
import { reportEmailAction } from '@/lib/adminAction'
export default function ReportEmailDialog({ open, onClose, type, from, to, filters = {} }) {
  const [emails,setEmails]=useState('')
  const [busy,setBusy]=useState(false)
  const [loaded,setLoaded]=useState(false)
  const [notice,setNotice]=useState('')
  const [html,setHtml]=useState('')
  useEffect(()=>{
    if(!open)return
    let active=true
    setLoaded(false);setNotice('');setHtml('')
    reportEmailAction('settings').then(r=>{
      if(!active)return
      if(r.error)setNotice(r.error)
      else {setEmails(r.recipients.join(', '));setLoaded(true)}
    })
    return()=>{active=false}
  },[open])
  if(!open)return null
  const recipients=()=>emails.split(/[,;\n]/).map(x=>x.trim()).filter(Boolean)
  const save=async()=>{
    if(!loaded)return false
    const result=await reportEmailAction('save',type,{recipients:recipients()})
    setNotice(result.error||'Recipients saved for both reports and automatic emails.')
    return !result.error
  }
  const run=async(operation)=>{
    setBusy(true);setNotice('')
    const result=await reportEmailAction(operation,type,{from,to,filters,recipients:recipients()})
    if(result.error)setNotice(result.error)
    else if(operation==='preview')setHtml(result.html)
    else setNotice('Report sent. Recipients saved for future emails.')
    setBusy(false)
  }
  return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
    <section role="dialog" aria-modal="true" aria-label="Report email" className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 text-slate-900 shadow-xl">
      <div className="mb-4 flex items-center justify-between"><h2 className="font-bold">Send {type==='campaign'?'Campaign':'Revenue & Performance'} Report</h2>
        <button type="button" disabled={busy} aria-label="Close email dialog" onClick={async()=>{if(loaded)await save();onClose()}} className="rounded p-2 text-slate-500">✕</button></div>
      <p className="mb-4 rounded-lg bg-indigo-50 p-3 text-sm">Selected period: {from} to {to}<br/>Automatic daily delivery: {type==='campaign'?'11:20 AM':'11:40 AM'} · Asia/Dhaka · previous day</p>
      <label htmlFor={`report-recipients-${type}`} className="text-sm font-medium">Recipient email addresses (comma separated)</label>
      <textarea id={`report-recipients-${type}`} value={emails} disabled={!loaded||busy} onChange={e=>setEmails(e.target.value)} onBlur={()=>void save()} rows={4} className="mt-2 w-full rounded-lg border border-slate-300 p-3 text-sm outline-none focus:border-indigo-500"/>
      <p className="mt-2 text-xs text-slate-500">Changes save when you leave this field. This list is shared by campaign and revenue emails.</p>
      {notice&&<p role="status" className="my-3 rounded-lg bg-slate-100 p-3 text-sm">{notice}</p>}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" disabled={busy||!loaded} onClick={()=>void save()} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-50">Save recipients</button>
        <button type="button" disabled={busy||!loaded} onClick={()=>void run('preview')} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-50">Email preview</button>
        <button type="button" disabled={busy||!loaded} onClick={()=>void run('send')} className="rounded-lg bg-pink-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy?'Please wait…':'Send report now'}</button>
      </div>
      {html&&<iframe sandbox="" title="Report email preview" srcDoc={html} className="mt-5 h-96 w-full rounded-lg border"/>}
    </section>
  </div>
}
