'use client'

import React, { useState, useMemo } from 'react'
import ReportEmailDialog from './ReportEmailDialog'
import MetricCard from './MetricCard'
import AnalyticsChartCard from './AnalyticsChartCard'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Download,
  Search,
  X,
  LoaderCircle,
  FileSpreadsheet,
  Users,
  MousePointerClick,
  UserCheck,
  CreditCard,
  ShieldCheck,
  TrendingUp,
  Percent,
  Banknote,
  RotateCcw,
} from 'lucide-react'

// Subsequence matching algorithm: checks if characters in needle appear in order in haystack
function isSubsequence(needle, haystack) {
  if (!needle) return true
  if (!haystack) return false
  const n = String(needle).toLowerCase().trim()
  const h = String(haystack).toLowerCase()
  if (!n) return true
  let i = 0
  let j = 0
  while (i < n.length && j < h.length) {
    if (n[i] === h[j]) i++
    j++
  }
  return i === n.length
}

export default function CampaignsAnalyticsTab({
  data,
  query = {},
  metadata = {},
  onNavigate,
}) {
  const [subseqSearch, setSubseqSearch] = useState(query.q || '')
  const [selectedVendor, setSelectedVendor] = useState(query.vendor_id || '')
  const [emailOpen,setEmailOpen]=useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = Number(query.page_size || data?.pagination?.pageSize || 25)

  const items = data?.items || []
  const metrics = data?.metrics || []
  const series = data?.series || []
  const vendors = metadata?.vendors || []

  const getMetric = (key) => metrics.find((m) => m.key === key)

  const visits = getMetric('visits')
  const clicks = getMetric('visitor_sessions')
  const regs = getMetric('registrations')
  const subs = getMetric('checkout')
  const paid = getMetric('payments')
  const prevPaid = getMetric('previous_payments')
  const totalPaid = getMetric('total_payments')
  const churn = getMetric('churn')
  const successRate = getMetric('success_rate')
  const revenue = getMetric('revenue')

  // Filter items in real-time by subsequence matching and vendor
  const filteredItems = useMemo(() => {
    let result = items

    // Filter by selected vendor in dropdown
    if (selectedVendor) {
      result = result.filter(
        (row) =>
          String(row.vendor_id) === String(selectedVendor) ||
          String(row.vendor_name).toLowerCase() === String(selectedVendor).toLowerCase()
      )
    }

    // Filter by subsequence search query
    const q = subseqSearch.trim()
    if (q) {
      result = result.filter((row) => {
        const nameMatch = isSubsequence(q, row.campaign_name || row.name || '')
        const vendorMatch = isSubsequence(q, row.vendor_name || row.vendor || '')
        const idMatch = String(row.campaign_id || row.id || '').includes(q)
        return nameMatch || vendorMatch || idMatch
      })
    }

    return result
  }, [items, selectedVendor, subseqSearch])

  // Pagination for the filtered items
  const totalFiltered = filteredItems.length
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize))
  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filteredItems.slice(start, start + pageSize)
  }, [filteredItems, currentPage, pageSize])

  const startIndex = totalFiltered > 0 ? (currentPage - 1) * pageSize + 1 : 0
  const endIndex = Math.min(currentPage * pageSize, totalFiltered)

  // Download export XLSX
  const handleExport = async () => {
    setExporting(true)
    setExportError('')
    try {
      const params = new URLSearchParams()
      if (query.from || data?.scope?.from) params.set('from', query.from || data?.scope?.from)
      if (query.to || data?.scope?.to) params.set('to', query.to || data?.scope?.to)
      if (selectedVendor || query.vendor_id) params.set('vendor_id', selectedVendor || query.vendor_id)
      if (query.campaign_id) params.set('campaign_id', query.campaign_id)
      if (subseqSearch.trim()) params.set('q', subseqSearch.trim())
      if (query.sort) params.set('sort', query.sort)
      if (query.order) params.set('order', query.order)

      const response = await fetch(`/api/admin/campaigns/export?${params}`)
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        throw new Error(body?.error || 'Failed to generate campaign export.')
      }

      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `quizard-campaigns-${params.get('from') || 'export'}-to-${params.get('to') || 'date'}.xlsx`
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1500)
    } catch (err) {
      setExportError(err.message || 'Unable to download export.')
    } finally {
      setExporting(false)
    }
  }

  // Handle server-side navigation when submitting search or vendor
  const handleServerFilter = (newVendor, newQuery) => {
    if (!onNavigate) return
    const updates = {}
    if (newVendor !== undefined) updates.vendor_id = newVendor || null
    if (newQuery !== undefined) updates.q = newQuery ? newQuery.trim() : null
    updates.page = null
    onNavigate(updates)
  }

  return (
    <div className="space-y-6">
      {/* KPI Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
        <MetricCard
          title="Visitors"
          value={visits?.value ?? 0}
          unit="count"
          subtext="Landing page visits"
          icon={Users}
          theme="indigo"
        />
        <MetricCard
          title="Clicks on Reg"
          value={clicks?.value ?? 0}
          unit="count"
          subtext="Click on Registration"
          icon={MousePointerClick}
          theme="blue"
        />
        <MetricCard
          title="Registrations"
          value={regs?.value ?? 0}
          unit="count"
          subtext="Attributed signups"
          icon={UserCheck}
          theme="purple"
        />
        <MetricCard
          title="Subscriptions"
          value={subs?.value ?? 0}
          unit="count"
          subtext="Initiated checkout"
          icon={CreditCard}
          theme="amber"
        />
        <MetricCard
          title="Paid Subscriptions"
          value={paid?.value ?? 0}
          unit="count"
          subtext="New cohort payments"
          icon={ShieldCheck}
          theme="emerald"
        />
        <MetricCard
          title="Previous Paid"
          value={prevPaid?.value ?? 0}
          unit="count"
          subtext="Past subscriber renewals"
          icon={RotateCcw}
          theme="blue"
        />
        <MetricCard
          title="Total Paid"
          value={totalPaid?.value ?? (Number(paid?.value ?? 0) + Number(prevPaid?.value ?? 0))}
          unit="count"
          subtext="New + Previous"
          icon={TrendingUp}
          theme="indigo"
        />
        <MetricCard
          title="Churn"
          value={churn?.value ?? 0}
          unit="count"
          subtext="Cancellations"
          icon={RotateCcw}
          theme="rose"
        />
        <MetricCard
          title="Success Rate"
          value={successRate?.value ?? 0}
          unit="percent"
          subtext="Paid / Subscriptions"
          icon={Percent}
          theme="emerald"
        />
        <MetricCard
          title="Revenue (BDT)"
          value={revenue?.value ?? 0}
          unit="money"
          subtext="Attributed collections"
          icon={Banknote}
          theme="indigo"
        />
      </div>

      {/* Toolbar: Export, Subsequence Filter, Vendor Select */}
      <Card className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <CardContent className="p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              {/* Export to Excel Button matching Image 0 & Image 1 */}
              <Button
                type="button"
                onClick={handleExport}
                disabled={exporting}
                className="bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm flex items-center gap-2 font-medium"
              >
                {exporting ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  <FileSpreadsheet className="h-4 w-4" />
                )}
                Export to Excel
              </Button>

              <Button type="button" className="bg-pink-600 text-white hover:bg-pink-700" onClick={() => setEmailOpen(true)}>Send Campaign Email</Button>
              {/* Vendor Selector Dropdown */}
              {vendors.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500">Vendor:</span>
                  <select
                    value={selectedVendor}
                    onChange={(e) => {
                      const val = e.target.value
                      setSelectedVendor(val)
                      setCurrentPage(1)
                      handleServerFilter(val, subseqSearch)
                    }}
                    className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-800 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <option value="">All Vendors</option>
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Subsequence Search Box */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">Search:</span>
              <div className="relative">
                <Input
                  type="text"
                  placeholder="Subsequence (e.g. wrdly, smsng)..."
                  value={subseqSearch}
                  onChange={(e) => {
                    setSubseqSearch(e.target.value)
                    setCurrentPage(1)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      handleServerFilter(selectedVendor, subseqSearch)
                    }
                  }}
                  className="h-9 w-64 pr-8 text-xs bg-slate-50 border-slate-200 focus:bg-white dark:bg-slate-800"
                />
                {subseqSearch ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSubseqSearch('')
                      setCurrentPage(1)
                      handleServerFilter(selectedVendor, '')
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <Search className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
                )}
              </div>
            </div>
          </div>

          {exportError && (
            <p className="mt-2 text-xs font-medium text-rose-600" role="alert">
              {exportError}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Main Campaign Data Table matching Image 0 & Image 1 */}
      <Card className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs whitespace-nowrap">
            <thead className="bg-slate-900 text-white dark:bg-slate-950 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3.5 px-4 text-center">Date</th>
                <th className="py-3.5 px-3 text-center">Campaign ID</th>
                <th className="py-3.5 px-4 text-left min-w-[240px]">Campaign Name</th>
                <th className="py-3.5 px-4 text-left">Vendor Name</th>
                <th className="py-3.5 px-3 text-right">Landing page visitor</th>
                <th className="py-3.5 px-3 text-right">Click on Reg</th>
                <th className="py-3.5 px-3 text-right">Registration</th>
                <th className="py-3.5 px-3 text-right">Subscription</th>
                <th className="py-3.5 px-3 text-right">Paid Subscriptions</th>
                <th className="py-3.5 px-3 text-right">Previous Paid</th>
                <th className="py-3.5 px-3 text-right">Total Paid</th>
                <th className="py-3.5 px-3 text-right">Churn</th>
                <th className="py-3.5 px-3 text-center">Success Rate</th>
                <th className="py-3.5 px-3 text-center">Postback</th>
                <th className="py-3.5 px-3 text-center">Lookback</th>
                <th className="py-3.5 px-4 text-right">Revenue (BDT)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700 dark:divide-slate-800 dark:text-slate-300">
              {paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={16} className="py-12 text-center text-slate-400">
                    {subseqSearch || selectedVendor
                      ? 'No campaigns matching the subsequence filter.'
                      : 'No campaign activity recorded in this period.'}
                  </td>
                </tr>
              ) : (
                paginatedItems.map((row, idx) => {
                  const sRate = row.success_rate != null ? Number(row.success_rate) : 0
                  const revenueVal = Number(row.total_revenue_bdt ?? row.revenue_bdt ?? 0)
                  const newPaidVal = Number(row.paid_subscriptions ?? row.confirmed_payments ?? 0)
                  const prevPaidVal = Number(row.previous_paid_subscriptions ?? 0)
                  const totalPaidVal = Number(row.total_paid_subscriptions ?? (newPaidVal + prevPaidVal))
                  const isEven = idx % 2 === 0

                  return (
                    <tr
                      key={`${row.date}-${row.campaign_id}-${idx}`}
                      className={`hover:bg-indigo-50/40 dark:hover:bg-slate-800/60 transition-colors ${
                        isEven ? 'bg-white dark:bg-slate-900' : 'bg-slate-50/50 dark:bg-slate-800/30'
                      }`}
                    >
                      {/* Date */}
                      <td className="py-3 px-4 text-center font-mono text-[11px] text-slate-500">
                        {row.date || '—'}
                      </td>

                      {/* Campaign ID */}
                      <td className="py-3 px-3 text-center font-mono font-medium">
                        <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                          {row.campaign_id || row.id || '—'}
                        </span>
                      </td>

                      {/* Campaign Name */}
                      <td className="py-3 px-4 text-left font-semibold text-slate-900 dark:text-slate-100 max-w-xs truncate">
                        <span title={row.campaign_name || row.name}>
                          {row.campaign_name || row.name || `Campaign #${row.campaign_id}`}
                        </span>
                      </td>

                      {/* Vendor Name */}
                      <td className="py-3 px-4 text-left">
                        <Badge
                          variant="outline"
                          className="font-normal text-[11px] border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        >
                          {row.vendor_name || row.vendor || 'Unassigned'}
                        </Badge>
                      </td>

                      {/* Landing page visitor */}
                      <td className="py-3 px-3 text-right tabular-nums font-medium text-slate-800 dark:text-slate-200">
                        {Number(row.landing_page_visitors ?? row.visits ?? 0).toLocaleString()}
                      </td>

                      {/* Click on Reg */}
                      <td className="py-3 px-3 text-right tabular-nums text-slate-600 dark:text-slate-400">
                        {Number(row.click_on_reg ?? row.visitor_sessions ?? 0).toLocaleString()}
                      </td>

                      {/* Registration */}
                      <td className="py-3 px-3 text-right tabular-nums text-slate-600 dark:text-slate-400">
                        {Number(row.registrations ?? 0).toLocaleString()}
                      </td>

                      {/* Subscription */}
                      <td className="py-3 px-3 text-right tabular-nums text-slate-600 dark:text-slate-400">
                        {Number(row.subscriptions ?? row.checkouts ?? 0).toLocaleString()}
                      </td>

                      {/* Paid Subscriptions (New) */}
                      <td className="py-3 px-3 text-right tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                        {newPaidVal.toLocaleString()}
                      </td>

                      {/* Previous Paid Subscriptions (Renewals) */}
                      <td className="py-3 px-3 text-right tabular-nums font-medium text-indigo-600 dark:text-indigo-400">
                        {prevPaidVal.toLocaleString()}
                      </td>

                      {/* Total Paid Subscriptions */}
                      <td className="py-3 px-3 text-right tabular-nums font-bold text-slate-900 dark:text-slate-100">
                        {totalPaidVal.toLocaleString()}
                      </td>

                      {/* Churn */}
                      <td className="py-3 px-3 text-right tabular-nums text-rose-600 dark:text-rose-400">
                        {Number(row.churn ?? 0).toLocaleString()}
                      </td>

                      {/* Success Rate */}
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            sRate >= 20
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : sRate > 0
                              ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                              : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {sRate.toFixed(0)}%
                        </span>
                      </td>

                      {/* Postback */}
                      <td className="py-3 px-3 text-center tabular-nums text-slate-500">
                        {Number(row.postbacks ?? 0).toLocaleString()}
                      </td>

                      {/* Lookback */}
                      <td className="py-3 px-3 text-center tabular-nums text-slate-500">
                        {Number(row.lookback_days ?? 0)}
                      </td>

                      {/* Revenue (BDT) */}
                      <td className="py-3 px-4 text-right tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        ৳ {revenueVal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination & Status matching Image 0: "Showing 1 to 10 of 32 entries" */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/50 p-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/50">
          <div>
            Showing <span className="font-semibold">{startIndex}</span> to{' '}
            <span className="font-semibold">{endIndex}</span> of{' '}
            <span className="font-semibold">{totalFiltered.toLocaleString()}</span> entries
            {subseqSearch && (
              <span className="ml-1 text-slate-400">
                (filtered from {items.length.toLocaleString()} total)
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="h-8 text-xs"
            >
              Previous
            </Button>

            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
              let pageNum = i + 1
              if (totalPages > 5 && currentPage > 3) {
                pageNum = currentPage - 2 + i
                if (pageNum > totalPages) pageNum = totalPages - (4 - i)
              }
              return (
                <Button
                  key={pageNum}
                  variant={pageNum === currentPage ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setCurrentPage(pageNum)}
                  className={`h-8 w-8 p-0 text-xs ${
                    pageNum === currentPage
                      ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                      : ''
                  }`}
                >
                  {pageNum}
                </Button>
              )
            })}

            <Button
              variant="outline"
              size="sm"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="h-8 text-xs"
            >
              Next
            </Button>
          </div>
        </div>
      </Card>

      <ReportEmailDialog open={emailOpen} onClose={()=>setEmailOpen(false)} type="campaign" from={query.from || new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka'}).format(new Date())} to={query.to || query.from || new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka'}).format(new Date())} filters={{vendor_id:selectedVendor,q:subseqSearch,event_id:query.event_id || ''}}/>
      {/* Activity Chart over Time */}
      {series.length > 0 && (
        <AnalyticsChartCard
          title="Campaign Activity over time"
          data={series}
          primaryLabel="Visitors"
          secondaryKey="secondary"
          secondaryLabel="Paid Subscriptions"
        />
      )}
    </div>
  )
}
