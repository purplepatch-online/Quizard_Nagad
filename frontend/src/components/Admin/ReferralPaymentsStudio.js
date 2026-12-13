'use client'

import { useState, useTransition } from 'react'
import { confirmAdminReferralPayment, getAdminReferralPayments } from '@/lib/adminAction'

const money = (value) => `৳${Number(value || 0).toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

function payerNumber(payment) {
  return payment.referrerPayerMsisdn || payment.payerMsisdn || payment.bkashPayerNumber || payment.payerNumber || payment.bkashPayer || payment.payer || payment.referrerMsisdn || '—'
}

export default function ReferralPaymentsStudio({ initialPayments = [], initialError = null, initialStartDate = '', initialEndDate = '' }) {
  const [payments, setPayments] = useState(initialPayments)
  const [startDate, setStartDate] = useState(initialStartDate)
  const [endDate, setEndDate] = useState(initialEndDate)
  const [isPending, startTransition] = useTransition()
  const [alert, setAlert] = useState(initialError ? { type: 'error', text: initialError } : null)

  function loadDateRange() {
    if (!startDate || !endDate || startDate > endDate) {
      setAlert({ type: 'error', text: 'Please select a valid start and end date.' })
      return
    }
    startTransition(async () => {
      const result = await getAdminReferralPayments({ portalId: 15, includeConfirmed: true, startDate, endDate })
      if (result?.error) {
        setAlert({ type: 'error', text: result.error })
        return
      }
      setPayments(Array.isArray(result) ? result : [])
      setAlert(null)
    })
  }

  function confirmPayment(payment) {
    if (!window.confirm(`Confirm payment of ${money(payment.amount)} to ${payment.referrerMsisdn}?`)) return
    startTransition(async () => {
      const result = await confirmAdminReferralPayment(payment.id)
      if (result.error) {
        setAlert({ type: 'error', text: result.error })
        return
      }
      setPayments((current) => current.filter((item) => item.id !== payment.id))
      setAlert({ type: 'success', text: `Payment ${money(payment.amount)} confirmed for ${payment.referrerMsisdn}.` })
    })
  }

  const duePayments = payments.filter((item) => item.status !== 'CONFIRMED')
  const totalDue = duePayments.reduce((sum, item) => sum + Number(item.amount || 0), 0)

  return (
    <div className="space-y-5">
      {alert && <div className={`rounded-2xl border px-4 py-3 text-sm ${alert.type === 'success' ? 'bg-emerald-50 border-emerald-200  text-emerald-700' : 'bg-rose-50 border-rose-200  text-rose-700'}`}>{alert.text}</div>}
      <div className="flex flex-col sm:flex-row sm:items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <label className="flex flex-col gap-1.5 text-xs font-bold text-slate-600">
          Start date
          <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500" />
        </label>
        <label className="flex flex-col gap-1.5 text-xs font-bold text-slate-600">
          End date
          <input type="date" value={endDate} min={startDate || undefined} onChange={(event) => setEndDate(event.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500" />
        </label>
        <button type="button" onClick={loadDateRange} disabled={isPending || !startDate || !endDate} className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-indigo-500 disabled:cursor-wait disabled:opacity-50">Load records</button>
        <span className="text-xs text-slate-500 sm:pb-2">Showing records created between the selected Dhaka dates.</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-amber-200 bg-white p-5"><p className="text-xs uppercase tracking-wider font-bold text-slate-600">Due payments</p><p className="mt-2 text-3xl font-black text-slate-900">{duePayments.length}</p></div>
        <div className="rounded-2xl border border-emerald-200 bg-white p-5"><p className="text-xs uppercase tracking-wider font-bold text-slate-600">Total due commission</p><p className="mt-2 text-3xl font-black text-emerald-700">{money(totalDue)}</p></div>
      </div>
      <div className="rounded-3xl border border-slate-200 bg-white overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 text-slate-600 uppercase tracking-wider font-bold"><tr><th className="px-5 py-4">Referrer</th><th className="px-5 py-4">Nagad payer number</th><th className="px-5 py-4">Referred user</th><th className="px-5 py-4">Commission</th><th className="px-5 py-4">Status</th><th className="px-5 py-4">Created</th><th className="px-5 py-4">Action</th></tr></thead>
            <tbody className="divide-y divide-slate-200">
              {payments.map((payment) => <tr key={payment.id} className="hover:bg-slate-50">
                <td className="px-5 py-4"><div className="font-bold text-slate-900">{payment.referrerMsisdn || payment.referrerName || '—'}</div><div className="text-slate-500">ID: {payment.referrerUserId ?? '—'}</div></td>
                <td className="px-5 py-4 font-bold text-cyan-700">{payerNumber(payment)}</td>
                <td className="px-5 py-4">{payment.referredUserMsisdn || '—'}</td>
                <td className="px-5 py-4 font-black text-emerald-700">{money(payment.amount)}</td>
                <td className="px-5 py-4"><span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 font-bold text-amber-700">{payment.status}</span></td>
                <td className="px-5 py-4 text-slate-600">{payment.createdAt ? new Date(payment.createdAt).toLocaleDateString('en-BD') : '—'}</td>
                <td className="px-5 py-4">{payment.status === 'CONFIRMED' ? <span className="font-bold text-emerald-700">Confirmed</span> : <button type="button" disabled={isPending} onClick={() => confirmPayment(payment)} className="rounded-xl bg-emerald-600 px-3 py-2 font-bold text-white transition hover:bg-emerald-500 disabled:cursor-wait disabled:opacity-50">Confirm payment</button>}</td>
              </tr>)}
            </tbody>
          </table>
        </div>
        {payments.length === 0 && <div className="px-5 py-12 text-center text-slate-600">No due referral commissions.</div>}
      </div>
    </div>
  )
}
