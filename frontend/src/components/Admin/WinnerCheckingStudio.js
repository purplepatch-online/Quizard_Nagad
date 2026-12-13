'use client'

import { useState, useTransition, useOptimistic } from 'react'
import { getAdminWinners, updateAdminWinnerStatus, processDailyWinners, processWeeklyWinners } from '@/lib/adminAction'
import { getBandTextColor } from '@/config/quizConfig'

const previousDhakaDate = () => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
  const values = Object.fromEntries(parts.filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]))
  const date = new Date(Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day) - 1))
  return date.toISOString().slice(0, 10)
}

const previousDhakaWeek = () => {
  const reference = new Date(`${previousDhakaDate()}T00:00:00Z`)
  const day = reference.getUTCDay()
  const currentWeekStartOffset = (day - 4 + 7) % 7
  reference.setUTCDate(reference.getUTCDate() - currentWeekStartOffset - 7)
  const start = reference.toISOString().slice(0, 10)
  reference.setUTCDate(reference.getUTCDate() + 6)
  return { start, end: reference.toISOString().slice(0, 10) }
}

export default function WinnerCheckingStudio({ initialData = null }) {
  const [winnerType, setWinnerType] = useState('daily') // 'daily' | 'weekly'
  const [statusFilter, setStatusFilter] = useState('1') // '1' (pending) by default
  const [winners, setWinners] = useState(initialData?.items ?? [])
  const [totalCount, setTotalCount] = useState(initialData?.totalCount ?? 0)
  const [page, setPage] = useState(initialData?.page ?? 1)
  const [pageSize] = useState(20)
  const [cronDate, setCronDate] = useState(previousDhakaDate)
  const [cronEventId, setCronEventId] = useState('34')
  const [cronPortalId, setCronPortalId] = useState('15')
  const [cronLimit, setCronLimit] = useState('50')
  const [selectedIds, setSelectedIds] = useState(new Set())

  const [isPending, startTransition] = useTransition()
  const [alert, setAlert] = useState(null)

  const [optimisticWinners, setOptimisticWinners] = useOptimistic(
    winners,
    (state, update) => {
      return state.map((w) => (w.id === update.id ? { ...w, status: update.status } : w))
    }
  )

  const fetchWinners = (typeVal, statusVal, pageNum = 1, dateVal = cronDate, eventVal = cronEventId, portalVal = cronPortalId) => {
    startTransition(async () => {
      const res = await getAdminWinners({
        type: typeVal,
        status: statusVal === 'all' ? null : parseInt(statusVal, 10),
        date: dateVal,
        eventId: eventVal ? Number(eventVal) : null,
        portalId: portalVal ? Number(portalVal) : null,
        page: pageNum,
        pageSize,
      })

      if (res?.items) {
        setWinners(res.items)
        setTotalCount(res.totalCount)
        setPage(res.page)
        setSelectedIds(new Set())
      }
    })
  }

  const handleTypeChange = (type) => {
    setWinnerType(type)
    const nextDate = type === 'weekly' ? previousDhakaWeek().start : previousDhakaDate()
    const nextEvent = type === 'weekly' && cronEventId === '34' ? '75' : cronEventId
    setCronDate(nextDate)
    setCronEventId(nextEvent)
    fetchWinners(type, statusFilter, 1, nextDate, nextEvent, cronPortalId)
  }

  const handleStatusChange = (status) => {
    setStatusFilter(status)
    fetchWinners(winnerType, status, 1, cronDate, cronEventId, cronPortalId)
  }

  const handleUpdateStatus = (winnerId, newStatus) => {
    const actionLabel = newStatus === 2 ? 'Approve for Payout' : newStatus === 3 ? 'Disburse Payout' : newStatus === -1 ? 'Disqualify' : 'Reset'
    let payoutAmount
    if (newStatus === 3) {
      const entered = window.prompt(`Enter the actual amount paid to winner #${winnerId} (BDT):`)
      if (entered === null) return
      payoutAmount = Number(entered)
      if (!Number.isFinite(payoutAmount) || payoutAmount <= 0) {
        setAlert({ type: 'error', text: 'Enter the actual amount paid in BDT (greater than 0).' })
        return
      }
    }
    if (!confirm(`Are you sure you want to ${actionLabel} winner #${winnerId}?`)) return

    startTransition(async () => {
      setOptimisticWinners({ id: winnerId, status: newStatus })
      const res = await updateAdminWinnerStatus(winnerType, winnerId, newStatus, payoutAmount)
      if (res.error) {
        setAlert({ type: 'error', text: res.error })
        setWinners((prev) => [...prev])
      } else {
        setAlert({
          type: 'success',
          text: `Winner record #${winnerId} status updated to ${
            newStatus === 2 ? 'APPROVED' : newStatus === 3 ? 'DISBURSED' : newStatus === -1 ? 'DISQUALIFIED' : 'PENDING'
          }!`,
        })
        setWinners((prev) =>
          prev.map((w) => (w.id === winnerId ? { ...w, status: newStatus } : w))
        )
      }
    })
  }

  const toggleSelection = (winnerId) => {
    const key = String(winnerId)
    setSelectedIds((previous) => {
      const next = new Set(previous)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const toggleSelectAll = () => {
    const visibleIds = optimisticWinners.map((winner) => String(winner.id))
    setSelectedIds((previous) => {
      const allSelected = visibleIds.length > 0 && visibleIds.every((id) => previous.has(id))
      if (allSelected) return new Set()
      return new Set(visibleIds)
    })
  }

  const handleBulkStatus = (newStatus) => {
    const ids = [...selectedIds]
    if (!ids.length) return
    const label = newStatus === 2 ? 'approve' : newStatus === 3 ? 'disburse' : 'disqualify'
    if (!confirm(`Are you sure you want to ${label} ${ids.length} selected winner(s)?`)) return

    startTransition(async () => {
      const results = await Promise.all(ids.map((id) => updateAdminWinnerStatus(winnerType, id, newStatus)))
      const failed = results.find((result) => result?.error)
      if (failed) {
        setAlert({ type: 'error', text: failed.error })
        return
      }
      setWinners((previous) => previous.map((winner) => (
        selectedIds.has(String(winner.id)) ? { ...winner, status: newStatus } : winner
      )))
      setSelectedIds(new Set())
      setAlert({
        type: 'success',
        text: `${ids.length} winner(s) ${newStatus === 2 ? 'approved for payout' : newStatus === 3 ? 'marked as disbursed' : 'disqualified'}.`,
      })
      fetchWinners(winnerType, statusFilter, 1, cronDate, cronEventId, cronPortalId)
    })
  }

  const handleProcessDailyWinners = () => {
    if (!cronDate) {
      setAlert({ type: 'error', text: 'Select a Bangladesh date first.' })
      return
    }

    startTransition(async () => {
      const result = winnerType === 'weekly'
        ? await processWeeklyWinners({
          weekStartDate: cronDate,
          weekEndDate: (() => {
            const end = new Date(`${cronDate}T00:00:00Z`)
            end.setUTCDate(end.getUTCDate() + 6)
            return end.toISOString().slice(0, 10)
          })(),
          eventIds: cronEventId ? [Number(cronEventId)] : [75, 149, 150],
          portalId: Number(cronPortalId) || 15,
          limit: Number(cronLimit) || 50,
        })
        : await processDailyWinners({
          date: cronDate,
          eventIds: cronEventId ? [Number(cronEventId)] : [34, 75, 149, 150],
          portalId: Number(cronPortalId) || 15,
          limit: Number(cronLimit) || 50,
        })
      if (result?.error) {
        setAlert({ type: 'error', text: result.error })
        return
      }
      const inserted = (result.events || []).reduce((sum, event) => sum + Number(event.inserted || 0), 0)
      const alreadyFrozen = inserted === 0
      const label = winnerType === 'weekly' ? 'Weekly winners' : 'Daily winners'
      setAlert({ type: 'success', text: alreadyFrozen
        ? `${label} checked for ${cronDate}. Existing approved records were preserved.`
        : `${label} processed for ${cronDate}. ${inserted} winner record(s) frozen.` })
      fetchWinners(winnerType, statusFilter, 1, cronDate, cronEventId, cronPortalId)
    })
  }

  const handleAuditFilterChange = (field, value) => {
    if (field === 'date') setCronDate(value)
    if (field === 'event') setCronEventId(value)
    if (field === 'portal') setCronPortalId(value)
    const nextDate = field === 'date' ? value : cronDate
    const nextEvent = field === 'event' ? value : cronEventId
    const nextPortal = field === 'portal' ? value : cronPortalId
    fetchWinners(winnerType, statusFilter, 1, nextDate, nextEvent, nextPortal)
  }

  const totalPages = Math.ceil(totalCount / pageSize) || 1
  const allVisibleSelected = optimisticWinners.length > 0 && optimisticWinners.every((winner) => selectedIds.has(String(winner.id)))

  return (
    <div className="space-y-6">
      {/* Alert */}
      {alert && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between text-xs sm:text-sm font-medium shadow-md ${
            alert.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <div className="flex items-center gap-2">
            <span>{alert.type === 'success' ? '✓' : '⚠'}</span>
            <span>{alert.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setAlert(null)}
            className="text-xs opacity-70 hover:opacity-100 font-bold ml-4"
          >
            &times;
          </button>
        </div>
      )}

      {/* Filter and Switcher Controls */}
      <div className="bg-white border border-slate-200 rounded-[28px] p-4 sm:p-5 flex flex-col gap-5 shadow-xl shadow-black/10">
        {/* Daily vs Weekly Toggle */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-slate-900">Winner registry</p>
            <p className="text-xs text-slate-600 mt-1">Choose a board and audit state</p>
          </div>
          <div className="flex items-center bg-slate-100 p-1.5 rounded-2xl border border-slate-300/60">
          <button
            type="button"
            onClick={() => handleTypeChange('daily')}
            className={`px-5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              winnerType === 'daily'
                ? 'bg-gradient-to-r from-indigo-600 to-indigo-500 text-white shadow-md shadow-indigo-600/30'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
            Daily Tournament Winners
          </button>
          <button
            type="button"
            onClick={() => handleTypeChange('weekly')}
            className={`px-5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              winnerType === 'weekly'
                ? 'bg-gradient-to-r from-indigo-600 to-indigo-500 text-white shadow-md shadow-indigo-600/30'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-purple-400"></span>
            Weekly Grand Winners
          </button>
          </div>
        </div>

        {/* Manual daily winner job */}
      <div className="relative overflow-hidden bg-gradient-to-br from-indigo-50 via-violet-50 to-white border border-indigo-200 rounded-[28px] p-5 sm:p-6 shadow-xl shadow-indigo-950/30">
        <div className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="relative grid gap-5 lg:grid-cols-[minmax(220px,0.9fr)_minmax(0,2fr)] lg:items-end">
          <div>
            <div className="flex items-center gap-3 mb-2"><span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/10 text-lg">⚡</span><div><p className="text-sm font-bold text-slate-900">Run daily verification</p><p className="text-[11px] uppercase tracking-[0.16em] text-indigo-700">Operator action</p></div></div>
            <p className="text-xs leading-5 text-slate-600">Freeze the selected Bangladesh calendar date after validity and subscription checks.</p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs text-slate-600">Date (Asia/Dhaka)
            <input type="date" style={{ colorScheme: 'light' }} value={cronDate} onChange={(event) => handleAuditFilterChange('date', event.target.value)} className="mt-1 block rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900" />
          </label>
          <label className="text-xs text-slate-600">Event
            <select value={cronEventId} onChange={(event) => handleAuditFilterChange('event', event.target.value)} className="mt-1 block rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900">
              <option value="34">Islamic Quiz · 34</option>
              <option value="75">Sports Quiz Arena · 75</option>
              <option value="149">Mind Masters Quiz · 149</option>
              <option value="150">Quiz Tournament · 150</option>
              <option value="">All events</option>
            </select>
          </label>
          <label className="text-xs text-slate-600">Portal
            <input type="number" min="1" value={cronPortalId} onChange={(event) => handleAuditFilterChange('portal', event.target.value)} className="mt-1 block w-24 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900" />
          </label>
          <button type="button" onClick={handleProcessDailyWinners} disabled={isPending} className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-indigo-500/30 transition hover:bg-indigo-400 disabled:cursor-wait disabled:opacity-50">
            {isPending ? 'Processing…' : 'Run job'}
          </button>
          </div>
        </div>
      </div>

      {/* Status Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-t border-slate-200 pt-4">
          {[
            { key: '1', label: 'Pending Audit', badgeColor: 'bg-amber-400' },
            { key: '2', label: 'Approved', badgeColor: 'bg-sky-400' },
            { key: '3', label: 'Disbursed', badgeColor: 'bg-emerald-400' },
            { key: '-1', label: 'Disqualified', badgeColor: 'bg-rose-400' },
            { key: 'all', label: 'All Records', badgeColor: 'bg-slate-400' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => handleStatusChange(tab.key)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-2 ${
                statusFilter === tab.key
                  ? 'bg-indigo-600 text-white border border-indigo-600 shadow-sm'
                  : 'bg-slate-50 text-slate-600 hover:text-slate-900 hover:bg-slate-200'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${tab.badgeColor}`}></span>
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table Header Summary */}
      <div className="flex items-center justify-between text-xs text-slate-600 px-1">
        <span>
          Viewing <strong className="text-slate-900">{optimisticWinners.length}</strong> of{' '}
          <strong className="text-slate-900">{totalCount}</strong> frozen winners
        </span>
        {isPending && <span className="text-indigo-400 font-semibold animate-pulse">Syncing winner registry...</span>}
      </div>

      {selectedIds.size > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3 text-sm text-indigo-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white font-bold">{selectedIds.size}</span>
            <span>Winner record(s) selected</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {statusFilter === '1' && <button type="button" disabled={isPending} onClick={() => handleBulkStatus(2)} className="rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-bold text-slate-900 shadow-md shadow-sky-600/20 transition hover:bg-sky-500 disabled:opacity-50">Approve selected</button>}
            {statusFilter === '2' && <span className="text-xs text-slate-600">Disburse each winner individually to record the actual amount paid.</span>}
            <button type="button" disabled={isPending} onClick={() => handleBulkStatus(-1)} className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50">Disqualify selected</button>
            <button type="button" disabled={isPending} onClick={() => setSelectedIds(new Set())} className="rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-200">Clear</button>
          </div>
        </div>
      )}

      {/* Winners Table */}
      <div className="bg-white border border-slate-200 rounded-[28px] overflow-hidden shadow-xl shadow-black/10">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 text-slate-600 uppercase tracking-wider font-bold border-b border-slate-200">
              <tr>
                <th className="w-12 px-4 py-4">
                  <input type="checkbox" aria-label="Select all visible winners" checked={allVisibleSelected} onChange={toggleSelectAll} className="h-4 w-4 accent-indigo-500" />
                </th>
                <th className="px-5 py-4">Rank</th>
                <th className="px-5 py-4">MSISDN</th>
                <th className="px-5 py-4">Payer / Channel</th>
                <th className="px-5 py-4">Tournament Event</th>
                <th className="px-5 py-4">Right Answers</th>
                <th className="px-5 py-4">Time Taken</th>
                <th className="px-5 py-4">{winnerType === 'daily' ? 'Tournament Date' : 'Week Period'}</th>
                <th className="min-w-[130px] px-5 py-4">Audit Status</th>
                <th className="min-w-[260px] px-5 py-4 text-right">Payout operations</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-medium">
              {optimisticWinners.map((w) => {
                const isPodium = w.serialNo >= 1 && w.serialNo <= 3
                const podiumColor =
                  w.serialNo === 1
                    ? 'text-amber-300 bg-amber-500/10 border-amber-500/30'
                    : w.serialNo === 2
                    ? 'text-slate-800 bg-slate-400/10 border-slate-400/30'
                    : w.serialNo === 3
                    ? 'text-amber-600 bg-amber-700/10 border-amber-700/30'
                    : 'text-slate-600 bg-slate-100 border-slate-300'

                return (
                  <tr key={w.id} className={`hover:bg-slate-50 transition ${selectedIds.has(String(w.id)) ? 'bg-indigo-50' : ''}`}>
                    <td className="w-12 px-4 py-4">
                      <input type="checkbox" aria-label={`Select winner ${w.id}`} checked={selectedIds.has(String(w.id))} onChange={() => toggleSelection(w.id)} className="h-4 w-4 accent-indigo-500" />
                    </td>
                    <td className="px-5 py-4">
                      <span className={`inline-flex items-center justify-center px-2.5 py-1 rounded-lg text-xs font-mono font-black border ${podiumColor}`}>
                        #{w.serialNo || '—'}
                      </span>
                    </td>
                    <td className="px-5 py-4 font-mono font-bold text-slate-900">
                      <div style={{ color: getBandTextColor(w.ratingBand || w.rating || 'Brainy', true) }}>
                        {w.name || (w.msisdn ? `${w.msisdn.slice(0, 6)}****${w.msisdn.slice(-2)}` : '—')}
                      </div>
                      {w.name && w.msisdn && (
                        <div className="text-[10px] text-slate-600 font-mono font-normal">
                          {`${w.msisdn.slice(0, 6)}****${w.msisdn.slice(-2)}`}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <span className="bg-slate-100 text-slate-700 border border-slate-300/60 px-2.5 py-1 rounded-lg text-[11px] font-semibold">
                        {w.payer || w.serviceType || 'Nagad DOB'}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-slate-700">
                      Event {w.eventId} {w.category ? <span className="text-slate-600 font-normal">({w.category})</span> : ''}
                    </td>
                    <td className="px-5 py-4">
                      <span className="font-extrabold text-emerald-400 text-sm">{w.rightCount}</span>
                      <span className="text-slate-600 text-[11px]"> / 60</span>
                    </td>
                    <td className="px-5 py-4 font-mono text-slate-800">
                      {w.timeTaken}s
                    </td>
                    <td className="px-5 py-4 text-slate-600">
                      {winnerType === 'daily'
                        ? w.date ? new Date(w.date).toLocaleDateString('en-GB') : '—'
                        : w.weekStartDate && w.weekEndDate
                        ? `${new Date(w.weekStartDate).toLocaleDateString('en-GB')} – ${new Date(w.weekEndDate).toLocaleDateString('en-GB')}`
                        : '—'}
                    </td>
                    <td className="min-w-[130px] px-5 py-4">
                      <span
                        className={`inline-flex whitespace-nowrap px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                          w.status === 3
                            ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                            : w.status === 2
                            ? 'bg-sky-50 border border-sky-200 text-sky-700'
                            : w.status === -1 || w.status === 0
                            ? 'bg-rose-50 border border-rose-200 text-rose-700'
                            : 'bg-amber-50 border border-amber-200 text-amber-700'
                        }`}
                      >
                        {w.status === 3 ? 'Disbursed' : w.status === 2 ? 'Approved' : w.status === -1 || w.status === 0 ? 'Disqualified' : 'Pending Audit'}
                      </span>
                    </td>
                    <td className="min-w-[260px] px-5 py-4 text-right">
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {w.status === 1 && (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleUpdateStatus(w.id, 2)}
                            className="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-md shadow-sky-600/30 transition disabled:opacity-50 inline-flex items-center gap-1"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                            </svg>
                            Approve
                          </button>
                        )}

                        {w.status === 2 && (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleUpdateStatus(w.id, 3)}
                            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-600/30 transition disabled:opacity-50 inline-flex items-center gap-1"
                          >
                            Disburse payout
                          </button>
                        )}

                        {w.status !== -1 && w.status !== 3 && (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleUpdateStatus(w.id, -1)}
                            className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold transition disabled:opacity-50"
                          >
                            Disqualify
                          </button>
                        )}

                        {w.status !== 1 && w.status !== 3 && (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleUpdateStatus(w.id, 1)}
                            className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs transition"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}

              {optimisticWinners.length === 0 && (
                <tr>
                  <td colSpan="10" className="px-5 py-14 text-center text-slate-600">
                    No winner records found for this tournament filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-4 border-t border-slate-200 text-xs">
          <button
            type="button"
            disabled={page <= 1 || isPending}
            onClick={() => fetchWinners(winnerType, statusFilter, page - 1, cronDate, cronEventId, cronPortalId)}
            className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-40 transition font-semibold"
          >
            &larr; Previous Page
          </button>
          <span className="text-slate-600">
            Page <strong className="text-slate-900">{page}</strong> of <strong className="text-slate-900">{totalPages}</strong>
          </span>
          <button
            type="button"
            disabled={page >= totalPages || isPending}
            onClick={() => fetchWinners(winnerType, statusFilter, page + 1, cronDate, cronEventId, cronPortalId)}
            className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-40 transition font-semibold"
          >
            Next Page &rarr;
          </button>
        </div>
      )}
    </div>
  )
}
