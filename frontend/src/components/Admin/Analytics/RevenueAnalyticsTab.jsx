'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import ReportEmailDialog from './ReportEmailDialog'
import MetricCard, { formatMetricValue } from './MetricCard'
import AnalyticsChartCard from './AnalyticsChartCard'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DollarSign,
  TrendingDown,
  CreditCard,
  Users,
  CheckCircle2,
  AlertTriangle,
  Mail,
  Send,
  Eye,
  RefreshCw,
  Calendar,
  Sparkles,
  Layers,
  UserCheck,
  UserMinus,
  Percent,
  Download,
  Search,
  ChevronLeft,
  ChevronRight,
  X,
  FileSpreadsheet,
} from 'lucide-react'
import {
  getDailyRevenueReportAction,
  getRevenueVerifyDetailsAction,
} from '@/lib/adminAction'
import { analyticsHref } from '@/lib/analyticsQuery'



export default function RevenueAnalyticsTab({ data, query = {}, onNavigate }) {
  const metrics = data?.metrics || []
  const getMetric = (key) => metrics.find((m) => m.key === key)

  const gross = getMetric('gross')
  const refunds = getMetric('refunds')
  const net = getMetric('net')
  const payments = getMetric('payments')
  const payingUsers = getMetric('paying_users')
  const unresolved = getMetric('unresolved')

  const series = (data?.series || []).map((s) => ({
    date: s.date,
    value: Number(s.value || 0),
    secondary: Number(s.secondary || 0),
  }))

  const transactions = data?.items || []

  // Dhaka time helpers
  const getDhakaDateString = (daysOffset = 0) => {
    const now = new Date()
    const dhaka = new Date(now.getTime() + 6 * 3600 * 1000)
    if (daysOffset !== 0) dhaka.setUTCDate(dhaka.getUTCDate() + daysOffset)
    return dhaka.toISOString().slice(0, 10)
  }

  const todayDhaka = getDhakaDateString(0)

  // SECTION 1: Daily Revenue & User Performance Report State
  const initialDaily = data?.extra?.daily || null
  const defaultDate = todayDhaka

  const [dailyFrom, setDailyFrom] = useState(defaultDate)
  const [dailyTo, setDailyTo] = useState(defaultDate)
  const [dailyReport, setDailyReport] = useState(initialDaily)
  const [isLoadingDaily, setIsLoadingDaily] = useState(false)
  const [dailyError, setDailyError] = useState('')
  const [dailyView, setDailyView] = useState('daily')
  const [dailySearch, setDailySearch] = useState('')
  const [dailyPage, setDailyPage] = useState(1)
  const dailyPageSize = 25
  const [isExportingDaily, setIsExportingDaily] = useState(false)

  // Email modal and preview state
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false)
  const [emailNotice, setEmailNotice] = useState(null)
  const showEmailPreview = query.email_preview === '1'
  const setShowEmailPreview = (value) =>
    onNavigate?.({
      email_preview: (typeof value === 'function' ? value(showEmailPreview) : value) ? '1' : null,
    })

  // SECTION 2: Revenue Verify Details State
  const [verifyFrom, setVerifyFrom] = useState(defaultDate)
  const [verifyTo, setVerifyTo] = useState(defaultDate)
  const [verifyItems, setVerifyItems] = useState([])
  const [verifyTotal, setVerifyTotal] = useState(0)
  const [verifyPage, setVerifyPage] = useState(1)
  const verifyPageSize = 25
  const [verifySearch, setVerifySearch] = useState('')
  const [isLoadingVerify, setIsLoadingVerify] = useState(false)
  const [verifyError, setVerifyError] = useState('')
  const [isExportingVerify, setIsExportingVerify] = useState(false)

  // Fetch Daily Report
  const loadDailyReport = async (from = dailyFrom, to = dailyTo) => {
    setIsLoadingDaily(true)
    setDailyError('')
    try {
      const result = await getDailyRevenueReportAction({
        from,
        to,
        portal: 15,
        eventId: query.event_id,
      })
      if (result?.error) {
        setDailyError(result.error)
      } else {
        setDailyReport(result)
        setDailyPage(1)
      }
    } catch {
      setDailyError('Could not load the daily revenue report.')
    } finally {
      setIsLoadingDaily(false)
    }
  }

  // Fetch Verify Details
  const loadVerifyDetails = async (
    from = verifyFrom,
    to = verifyTo,
    page = verifyPage,
    search = verifySearch
  ) => {
    setIsLoadingVerify(true)
    setVerifyError('')
    try {
      const result = await getRevenueVerifyDetailsAction({
        from,
        to,
        portal: 15,
        page,
        limit: verifyPageSize,
        search,
      })
      if (result?.error) {
        setVerifyError(result.error)
      } else {
        setVerifyItems(result?.items || [])
        setVerifyTotal(result?.total || 0)
      }
    } catch {
      setVerifyError('Could not load revenue verification details.')
    } finally {
      setIsLoadingVerify(false)
    }
  }

  // Initial load
  useEffect(() => {
    loadDailyReport(dailyFrom, dailyTo)
    loadVerifyDetails(verifyFrom, verifyTo, 1, '')
  }, [])

  // KPI cards calculation
  const kpis = dailyReport?.kpis || {}
  const rawServices = (dailyView === 'accumulated' ? dailyReport?.accumulated_services : dailyReport?.services) || []

  // Client search and pagination for Daily Performance services
  const filteredServices = useMemo(() => {
    if (!dailySearch.trim()) return rawServices
    const s = dailySearch.toLowerCase().trim()
    return rawServices.filter(
      (item) =>
        (item.service_name && item.service_name.toLowerCase().includes(s)) ||
        (item.service_type && item.service_type.toLowerCase().includes(s)) ||
        (item.date && String(item.date).includes(s))
    )
  }, [rawServices, dailySearch])

  const totalDailyPages = Math.ceil(filteredServices.length / dailyPageSize) || 1
  const displayedServices = useMemo(() => {
    const start = (dailyPage - 1) * dailyPageSize
    return filteredServices.slice(start, start + dailyPageSize)
  }, [filteredServices, dailyPage, dailyPageSize])

  // Verify Details pagination
  const totalVerifyPages = Math.ceil(verifyTotal / verifyPageSize) || 1

  // Handle Daily Export
  const handleExportDaily = async () => {
    setIsExportingDaily(true)
    try {
      const params = new URLSearchParams()
      params.set('from', dailyFrom)
      params.set('to', dailyTo)
      params.set('portal', '15')
      params.set('view', dailyView)
      if (query.event_id) params.set('event_id', query.event_id)

      const res = await fetch(`/api/admin/revenue/export?${params}`)
      if (!res.ok) {
        const body = await res.json().catch(() => null)
        throw new Error(body?.error || 'Failed to download Excel report.')
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${dailyView}-revenue-quizard-${dailyFrom}-to-${dailyTo}.xlsx`
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1500)
    } catch (err) {
      alert(err.message || 'Export failed')
    } finally {
      setIsExportingDaily(false)
    }
  }

  // Handle Verify Details Export
  const handleExportVerify = async () => {
    setIsExportingVerify(true)
    try {
      const params = new URLSearchParams()
      params.set('from', verifyFrom)
      params.set('to', verifyTo)
      params.set('portal', '15')
      if (verifySearch.trim()) params.set('q', verifySearch.trim())

      const res = await fetch(`/api/admin/revenue/verify-details/export?${params}`)
      if (!res.ok) {
        const body = await res.json().catch(() => null)
        throw new Error(body?.error || 'Failed to download verify details report.')
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `revenue-verify-details-quizard-${verifyFrom}-to-${verifyTo}.xlsx`
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1500)
    } catch (err) {
      alert(err.message || 'Export failed')
    } finally {
      setIsExportingVerify(false)
    }
  }

  const formatDhakaDate = (isoStr) => {
    if (!isoStr) return '—'
    try {
      const d = new Date(isoStr)
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Dhaka',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      })
        .format(d)
        .replace(',', '')
    } catch {
      return isoStr
    }
  }

  const sixteenKpis = [
    { title: 'Registered User', value: kpis.registered_user ?? 0, icon: Users, color: 'text-blue-600', bg: 'bg-blue-50' },
    { title: 'Subscribed User', value: kpis.subscribed_user ?? 0, icon: UserCheck, color: 'text-emerald-600', bg: 'bg-emerald-50' },
    { title: 'Renewal Charging', value: kpis.renewal_charging ?? 0, icon: RefreshCw, color: 'text-indigo-600', bg: 'bg-indigo-50' },
    { title: 'Total Charging', value: kpis.total_charging ?? 0, icon: CreditCard, color: 'text-violet-600', bg: 'bg-violet-50' },
    { title: 'Total Succeed Payment', value: kpis.total_succeed_payment ?? 0, icon: CheckCircle2, color: 'text-teal-600', bg: 'bg-teal-50' },
    { title: 'Failed Payment', value: kpis.failed_payment ?? 0, icon: AlertTriangle, color: 'text-rose-600', bg: 'bg-rose-50' },
    { title: 'Renew Failed Payment', value: kpis.renew_failed_payment ?? 0, icon: AlertTriangle, color: 'text-orange-600', bg: 'bg-orange-50' },
    { title: 'Registered Base', value: Number(kpis.registered_base || 0).toLocaleString(), icon: Users, color: 'text-slate-700', bg: 'bg-slate-50' },
    { title: 'Subscribe Base', value: Number(kpis.subscribe_base || 0).toLocaleString(), icon: Layers, color: 'text-purple-600', bg: 'bg-purple-50' },
    { title: 'Opening Base', value: Number(kpis.opening_base || 0).toLocaleString(), icon: Layers, color: 'text-amber-700', bg: 'bg-amber-50' },
    { title: 'Closing Base', value: Number(kpis.closing_base || 0).toLocaleString(), icon: Layers, color: 'text-emerald-700', bg: 'bg-emerald-50' },
    { title: 'Registered Churn', value: kpis.registered_churn ?? '—', icon: UserMinus, color: 'text-rose-600', bg: 'bg-rose-50' },
    { title: 'Cancelled Agreements', value: kpis.subscribe_churn ?? 0, icon: UserMinus, color: 'text-red-600', bg: 'bg-red-50' },
    { title: 'Registered Subscription %', value: `${(kpis.registered_subscription_pct ?? 0).toFixed(2)}%`, icon: Percent, color: 'text-blue-600', bg: 'bg-blue-50' },
    { title: 'Subscribed User %', value: `${(kpis.subscribed_user_pct ?? 0).toFixed(2)}%`, icon: Percent, color: 'text-emerald-600', bg: 'bg-emerald-50' },
    { title: 'Registered Churn %', value: kpis.registered_churn_pct == null ? '—' : `${kpis.registered_churn_pct.toFixed(2)}%`, icon: Percent, color: 'text-rose-600', bg: 'bg-rose-50' },
  ]

  return (
    <div className="space-y-8">
      {/* SECTION 0: Metric Overview Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <MetricCard
          title="Gross Collections"
          value={gross?.value}
          unit="money"
          subtext="Total subscription + renewal receipts"
          icon={DollarSign}
          theme="emerald"
        />
        <MetricCard
          title="Total Refunds"
          value={refunds?.value}
          unit="money"
          subtext="Returned payment collections"
          icon={TrendingDown}
          theme="rose"
        />
        <MetricCard
          title="Net Cash Collections"
          value={net?.value}
          unit="money"
          subtext="Gross collections less refunds"
          icon={CreditCard}
          theme="purple"
        />
        <MetricCard
          title="Confirmed Payments"
          value={payments?.value}
          subtext="Total transaction volume"
          icon={CheckCircle2}
          theme="indigo"
        />
        <MetricCard
          title="Unique Paying Players"
          value={payingUsers?.value}
          subtext="Distinct paying accounts"
          icon={Users}
          theme="blue"
        />
        <MetricCard
          title="Needs Reconciliation"
          value={unresolved?.value}
          subtext="Unverified provider identities or gaps"
          icon={AlertTriangle}
          theme="amber"
          badgeText="Audit"
        />
      </div>

      {/* Revenue by Quiz/Tournament */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Revenue by quiz / tournament
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          {data?.scope?.from || query.from || 'Selected start date'} –{' '}
          {data?.scope?.to || query.to || 'Selected end date'} · Verified subscription and renewal collections
        </p>
        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-700">
              <tr>
                {['Quiz / tournament', 'Payments', 'Subscriptions', 'Renewals', 'Total revenue'].map((label) => (
                  <th key={label} className="px-3 py-3 font-medium">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(data?.extra?.eventRevenue || []).map((row) => (
                <tr key={`${row.event_id ?? 'service'}:${row.service_type}`}>
                  <td className="px-3 py-4 font-medium text-slate-900 dark:text-slate-100">
                    {row.name}
                    {!row.event_id && (
                      <span className="mt-1 block text-xs font-normal text-slate-500">
                        Billing service · event not identified
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-4 tabular-nums">{Number(row.payments).toLocaleString('en-US')}</td>
                  <td className="px-3 py-4 whitespace-nowrap tabular-nums">
                    {formatMetricValue(row.subscription_minor, 'money')}
                  </td>
                  <td className="px-3 py-4 whitespace-nowrap tabular-nums">
                    {formatMetricValue(row.renewal_minor, 'money')}
                  </td>
                  <td className="px-3 py-4 whitespace-nowrap font-semibold tabular-nums">
                    {formatMetricValue(row.revenue_minor, 'money')}
                  </td>
                </tr>
              ))}
              {!data?.extra?.eventRevenue?.length && (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-slate-500">
                    No quiz or tournament revenue available for these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Revenue Timeline Chart */}
      <AnalyticsChartCard
        title="Collections & Refunds Timeline"
        description="Daily verified revenue cash flow (BDT) and refund volume"
        data={series}
        primaryKey="value"
        primaryLabel="Gross (BDT)"
        primaryColor="#10b981"
        secondaryKey="secondary"
        secondaryLabel="Refunds (BDT)"
        secondaryColor="#f43f5e"
        chartType="area"
        height={280}
        unit="money"
      />

      {/* ========================================================================= */}
      {/* SECTION 1: Daily Revenue & User Performance Report (Screenshot 0 Match)  */}
      {/* ========================================================================= */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {/* Section Header with Left Accent */}
        <div className="flex flex-col gap-4 pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="border-l-4 border-cyan-500 pl-3">
            <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Daily Revenue & User Performance Report
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Matches Quizard analytics standard: 16 core KPIs, service breakdown, and automated daily email reports.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              type="button"
              variant="outline"
              onClick={() => setShowEmailPreview(!showEmailPreview)}
              className="text-xs text-slate-700 dark:text-slate-200"
            >
              <Eye className="mr-1.5 h-3.5 w-3.5" />
              {showEmailPreview ? 'Hide Email Preview' : 'Email Preview'}
            </Button>

            <Button
              size="sm"
              type="button"
              onClick={() => setIsEmailModalOpen(true)}
              disabled={isLoadingDaily}
              className="bg-pink-600 text-xs font-semibold text-white hover:bg-pink-700 dark:bg-pink-700 dark:hover:bg-pink-800 shadow-sm"
            >
              <Send className="mr-1.5 h-3.5 w-3.5" />
              Send Revenue Email
            </Button>
          </div>
        </div>

        {/* Filter Bar (Screenshot 0: Date range, Portal, Apply Filters) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-800/50">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
            {/* Date Range Inputs */}
            <div className="md:col-span-9">
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Date range
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    type="date"
                    value={dailyFrom}
                    max={todayDhaka}
                    onChange={(e) => setDailyFrom(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 shadow-sm focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  />
                </div>
                <span className="text-xs text-slate-400">to</span>
                <div className="relative flex-1">
                  <input
                    type="date"
                    value={dailyTo}
                    max={todayDhaka}
                    onChange={(e) => setDailyTo(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 shadow-sm focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  />
                </div>
                {(dailyFrom !== todayDhaka || dailyTo !== todayDhaka) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDailyFrom(todayDhaka)
                      setDailyTo(todayDhaka)
                    }}
                    title="Reset to today"
                    className="rounded-md p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Apply Filters Button */}
            <div className="md:col-span-3">
              <button
                type="button"
                onClick={() => loadDailyReport(dailyFrom, dailyTo)}
                disabled={isLoadingDaily || !dailyFrom || !dailyTo}
                className="w-full rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 px-4 py-2 text-xs font-bold text-white shadow-md transition-all hover:opacity-90 disabled:opacity-50"
              >
                {isLoadingDaily ? (
                  <span className="flex items-center justify-center gap-1.5">
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" /> Loading…
                  </span>
                ) : (
                  'Apply Filters'
                )}
              </button>
            </div>
          </div>
        </div>

        {emailNotice && (
          <div
            className={`mt-4 flex items-center justify-between rounded-lg p-3 text-xs ${
              emailNotice.type === 'success'
                ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                : 'border border-rose-200 bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200'
            }`}
          >
            <span>{emailNotice.message}</span>
            <button
              onClick={() => setEmailNotice(null)}
              className="font-bold opacity-70 hover:opacity-100"
            >
              ✕
            </button>
          </div>
        )}

        {dailyError && (
          <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
            {dailyError}
          </p>
        )}

        {/* 3 Top Summary Highlight Cards */}
        {dailyReport && (
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-pink-200 bg-gradient-to-br from-pink-50 via-rose-50/30 to-white p-4 dark:border-pink-900/60 dark:bg-slate-800">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-pink-700 dark:text-pink-400">
                Daily Revenue ({dailyReport?.formatted_date || dailyFrom})
              </span>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900 dark:text-slate-100">
                  ৳ {Number(kpis.revenue_bdt || 0).toLocaleString()}
                </span>
                <span className="text-xs font-medium text-slate-500">BDT</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Verified daily subscription and renewal collections.
              </p>
            </div>

            <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4 dark:border-indigo-900/40 dark:bg-slate-800">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
                Total Charging
              </span>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900 dark:text-slate-100">
                  {kpis.total_charging ?? 0}
                </span>
                <span className="text-xs font-medium text-slate-500">transactions</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                {kpis.subscribed_user ?? 0} new subs + {kpis.renewal_charging ?? 0} renewals.
              </p>
            </div>

            <div className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-4 dark:border-emerald-900/40 dark:bg-slate-800">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Subscription Record Base
              </span>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900 dark:text-slate-100">
                  {Number(kpis.subscribe_base || 0).toLocaleString()}
                </span>
                <span className="text-xs font-medium text-slate-500">records</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Records at close (Opening: {Number(kpis.opening_base || 0).toLocaleString()} - Churn:{' '}
                {kpis.subscribe_churn ?? 0}).
              </p>
            </div>
          </div>
        )}

        {/* 16 KPI Cards Grid */}
        {dailyReport && (
          <div className="mt-5">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              16 Performance Indicators ({dailyReport?.formatted_date || dailyFrom})
            </h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-4 xl:grid-cols-8">
              {sixteenKpis.map((kpi, idx) => {
                const Icon = kpi.icon
                return (
                  <div
                    key={idx}
                    className="flex flex-col justify-between rounded-xl border border-slate-100 bg-slate-50/70 p-3 transition-shadow hover:shadow-sm dark:border-slate-800 dark:bg-slate-800/60"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-slate-500 dark:text-slate-400" title={kpi.title}>
                        {kpi.title}
                      </span>
                      <span className={`shrink-0 rounded-md p-1 ${kpi.bg} ${kpi.color}`}>
                        <Icon className="h-3 w-3" />
                      </span>
                    </div>
                    <span className="mt-2 text-base font-bold text-slate-800 dark:text-slate-100">
                      {kpi.value}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Action Toolbar above Service Breakdown Table (Export to Excel + Search) */}
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={handleExportDaily}
            disabled={isExportingDaily || filteredServices.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
          >
            {isExportingDaily ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-3.5 w-3.5" />
            )}
            {isExportingDaily ? 'Preparing Excel…' : 'Export to Excel'}
          </button>

          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-slate-500">Search:</label>
            <div className="relative">
              <input
                type="text"
                placeholder="Search services…"
                value={dailySearch}
                onChange={(e) => {
                  setDailySearch(e.target.value)
                  setDailyPage(1)
                }}
                className="w-48 sm:w-60 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              />
              {dailySearch && (
                <button
                  type="button"
                  onClick={() => setDailySearch('')}
                  className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {dailyReport?.notes?.length > 0 && (
          <div className="mt-3 rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-600 dark:bg-slate-900 dark:text-slate-300">
            {dailyReport.notes.map((note) => <p key={note}>{note}</p>)}
            {dailyReport.quality?.unverified_payments > 0 && <p className="mt-1 text-amber-700">Unverified successful payment records excluded from revenue: {dailyReport.quality.unverified_payments}</p>}
          </div>
        )}

        <div className="my-3 flex flex-wrap items-center gap-2" role="group" aria-label="Revenue aggregation">
          {[['daily', 'Daily breakdown'], ['accumulated', 'Accumulated by service']].map(([value,label]) => (
            <button key={value} type="button" aria-pressed={dailyView === value}
              onClick={() => { setDailyView(value); setDailyPage(1) }}
              className={`rounded-lg border px-3 py-2 text-xs font-semibold ${dailyView === value ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-200 bg-white text-slate-600 dark:bg-slate-900 dark:text-slate-200'}`}>
              {label}
            </button>
          ))}
          <span className="text-xs text-slate-500">{dailyFrom} to {dailyTo}</span>
        </div>
        {/* Service Performance Table matching Screenshot 0 */}
        <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0f2744] text-white dark:bg-[#0a192f]">
              <tr>
                <th className="px-3.5 py-3 font-semibold whitespace-nowrap">Date</th>
                <th className="px-3.5 py-3 font-semibold whitespace-nowrap">Service</th>
                <th className="px-3.5 py-3 font-semibold text-center whitespace-nowrap">Active Players</th>
                <th className="px-3.5 py-3 font-semibold text-center whitespace-nowrap">Completed Rounds</th>
                <th className="px-3.5 py-3 font-semibold text-center whitespace-nowrap">Correct Answers</th>
                <th className="px-3.5 py-3 font-semibold text-center whitespace-nowrap">Total Questions</th>
                <th className="px-3.5 py-3 font-semibold text-center whitespace-nowrap">Accuracy (%)</th>
                <th className="px-3.5 py-3 font-semibold text-center whitespace-nowrap">Average Score</th>
                <th className="px-3.5 py-3 font-semibold text-center whitespace-nowrap">Average Round Time (s)</th>
                <th className="px-3.5 py-3 font-semibold text-center whitespace-nowrap">Renewal Payments</th>
                <th className="px-3.5 py-3 font-semibold text-center whitespace-nowrap">Successful Payments</th>
                <th className="px-3.5 py-3 font-semibold text-center whitespace-nowrap">Failed Payments</th>
                <th className="px-3.5 py-3 font-semibold text-center whitespace-nowrap">New Paid Subscriptions</th>
                <th className="px-3.5 py-3 font-semibold text-center whitespace-nowrap">Current Campaign New Paid Subscriptions</th>
                <th className="px-3.5 py-3 font-semibold text-center whitespace-nowrap">Previous Campaign New Paid Subscriptions</th>
                <th className="px-3.5 py-3 font-semibold text-center whitespace-nowrap">Organic New Paid Subscriptions</th>
                <th className="px-3.5 py-3 font-semibold text-center whitespace-nowrap">Referral New Paid Subscriptions</th>
                <th className="px-3.5 py-3 font-semibold text-right whitespace-nowrap">Revenue (BDT)</th>
                <th className="px-3.5 py-3 font-semibold text-center whitespace-nowrap">Unsubscribe Count</th>
                <th className="px-3.5 py-3 font-semibold text-center whitespace-nowrap">Unsubscribe Rate</th>
                <th className="px-3.5 py-3 font-semibold text-center whitespace-nowrap">Referral Growth</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900">
              {displayedServices.length === 0 ? (
                <tr>
                  <td colSpan={21} className="py-8 text-center text-xs text-slate-400">
                    No data available in table
                  </td>
                </tr>
              ) : (
                displayedServices.map((item, idx) => (
                  <tr
                    key={idx}
                    className="hover:bg-slate-50/80 transition-colors dark:hover:bg-slate-800/50"
                  >
                    <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {item.date}
                    </td>
                    <td className="px-3.5 py-2.5 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {item.service_name}
                    </td>
                    <td className="px-3.5 py-2.5 text-center font-medium text-slate-700 dark:text-slate-300">
                      {item.active_players}
                    </td>
                    <td className="px-3.5 py-2.5 text-center text-slate-600 dark:text-slate-400">{item.completed_rounds ?? '—'}</td>
                    <td className="px-3.5 py-2.5 text-center text-slate-600 dark:text-slate-400">{item.correct_answers ?? '—'}</td>
                    <td className="px-3.5 py-2.5 text-center text-slate-600 dark:text-slate-400">{item.total_questions ?? '—'}</td>
                    <td className="px-3.5 py-2.5 text-center text-slate-600 dark:text-slate-400">{item.accuracy_pct ?? '—'}</td>
                    <td className="px-3.5 py-2.5 text-center text-slate-600 dark:text-slate-400">{item.average_score ?? '—'}</td>
                    <td className="px-3.5 py-2.5 text-center text-slate-600 dark:text-slate-400">{item.average_round_seconds ?? '—'}</td>
                    <td className="px-3.5 py-2.5 text-center text-slate-600 dark:text-slate-400">{item.renewal_charging ?? '—'}</td>
                    <td className="px-3.5 py-2.5 text-center text-slate-600 dark:text-slate-400">{item.total_charging ?? '—'}</td>
                    <td className="px-3.5 py-2.5 text-center text-slate-600 dark:text-slate-400">{Number(item.failed_payment || 0) + Number(item.renew_failed_payment || 0)}</td>
                    <td className="px-3.5 py-2.5 text-center font-bold text-emerald-600 dark:text-emerald-400">
                      {item.new_paid_subscriptions}
                    </td>
                    <td className="px-3.5 py-2.5 text-center text-slate-600 dark:text-slate-400">
                      {item.current_campaign_new_paid_subscriptions}
                    </td>
                    <td className="px-3.5 py-2.5 text-center text-slate-600 dark:text-slate-400">
                      {item.previous_campaign_new_paid_subscriptions}
                    </td>
                    <td className="px-3.5 py-2.5 text-center text-slate-600 dark:text-slate-400">
                      {item.organic_new_paid_subscriptions}
                    </td>
                    <td className="px-3.5 py-2.5 text-center text-slate-600 dark:text-slate-400">
                      {item.referral_new_paid_subscriptions ?? 0}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-bold font-mono text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                      ৳ {Number(item.revenue || 0).toLocaleString()}
                    </td>
                    <td className="px-3.5 py-2.5 text-center text-slate-600 dark:text-slate-400">{item.cancellations ?? '—'}</td>
                    <td className="px-3.5 py-2.5 text-center text-slate-600 dark:text-slate-400">
                      {item.unsubscribe_rate_pct == null ? '—' : `${Number(item.unsubscribe_rate_pct).toFixed(2)}%`}
                    </td>
                    <td className="px-3.5 py-2.5 text-center font-medium text-slate-700 dark:text-slate-300">
                      {item.referral_growth ?? '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination & Entry Count footer */}
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs text-slate-500">
          <span>
            Showing {filteredServices.length === 0 ? 0 : (dailyPage - 1) * dailyPageSize + 1} to{' '}
            {Math.min(dailyPage * dailyPageSize, filteredServices.length)} of {filteredServices.length} entries
          </span>
          {totalDailyPages > 1 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setDailyPage((p) => Math.max(1, p - 1))}
                disabled={dailyPage <= 1}
                className="rounded border border-slate-200 px-2 py-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-400"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="px-2 font-medium">
                {dailyPage} / {totalDailyPages}
              </span>
              <button
                type="button"
                onClick={() => setDailyPage((p) => Math.min(totalDailyPages, p + 1))}
                disabled={dailyPage >= totalDailyPages}
                className="rounded border border-slate-200 px-2 py-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-400"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Email Preview Container */}
        {showEmailPreview && (
          <div className="mt-6 rounded-xl border border-pink-200 bg-pink-50/20 p-4 dark:border-pink-900/40 dark:bg-slate-800/40">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-pink-600" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-pink-800 dark:text-pink-300">
                  Email Template Preview (HTML)
                </h4>
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900">
              <iframe
                srcDoc={data?.extra?.emailPreview?.html || ''}
                sandbox=""
                title="Daily Revenue Email Preview"
                className="h-[520px] w-full rounded border-0"
              />
            </div>
          </div>
        )}
      </section>

      {/* ========================================================================= */}
      {/* SECTION 2: Revenue Verify Details Report (Screenshot 0 Match)             */}
      {/* ========================================================================= */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {/* Section Header with Left Accent */}
        <div className="border-l-4 border-cyan-500 pl-3 pb-5">
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Revenue Verify Details Report
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Detailed verification records for every first payment and subscriber conversion.
          </p>
        </div>

        {/* Filter Bar (Date range, Portal, Apply Filters) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-800/50">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
            {/* Date Range Inputs */}
            <div className="md:col-span-9">
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Date range
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    type="date"
                    value={verifyFrom}
                    max={todayDhaka}
                    onChange={(e) => setVerifyFrom(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 shadow-sm focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  />
                </div>
                <span className="text-xs text-slate-400">to</span>
                <div className="relative flex-1">
                  <input
                    type="date"
                    value={verifyTo}
                    max={todayDhaka}
                    onChange={(e) => setVerifyTo(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 shadow-sm focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  />
                </div>
                {(verifyFrom !== todayDhaka || verifyTo !== todayDhaka) && (
                  <button
                    type="button"
                    onClick={() => {
                      setVerifyFrom(todayDhaka)
                      setVerifyTo(todayDhaka)
                    }}
                    title="Reset to today"
                    className="rounded-md p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Apply Filters Button */}
            <div className="md:col-span-3">
              <button
                type="button"
                onClick={() => {
                  setVerifyPage(1)
                  loadVerifyDetails(verifyFrom, verifyTo, 1, verifySearch)
                }}
                disabled={isLoadingVerify || !verifyFrom || !verifyTo}
                className="w-full rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 px-4 py-2 text-xs font-bold text-white shadow-md transition-all hover:opacity-90 disabled:opacity-50"
              >
                {isLoadingVerify ? (
                  <span className="flex items-center justify-center gap-1.5">
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" /> Loading…
                  </span>
                ) : (
                  'Apply Filters'
                )}
              </button>
            </div>
          </div>
        </div>

        {verifyError && (
          <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
            {verifyError}
          </p>
        )}

        {/* Toolbar: Export to Excel + Real-time Search */}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={handleExportVerify}
            disabled={isExportingVerify || verifyTotal === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
          >
            {isExportingVerify ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-3.5 w-3.5" />
            )}
            {isExportingVerify ? 'Preparing Excel…' : 'Export to Excel'}
          </button>

          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-slate-500">Search:</label>
            <div className="relative">
              <input
                type="text"
                placeholder="Search MSISDN, TRX, Campaign…"
                value={verifySearch}
                onChange={(e) => {
                  setVerifySearch(e.target.value)
                  setVerifyPage(1)
                  loadVerifyDetails(verifyFrom, verifyTo, verifyPortal, 1, e.target.value)
                }}
                className="w-48 sm:w-64 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              />
              {verifySearch && (
                <button
                  type="button"
                  onClick={() => {
                    setVerifySearch('')
                    setVerifyPage(1)
                    loadVerifyDetails(verifyFrom, verifyTo, verifyPortal, 1, '')
                  }}
                  className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Verify Details Table matching Screenshot 0 */}
        <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0f2744] text-white dark:bg-[#0a192f]">
              <tr>
                <th className="px-3.5 py-3 font-semibold whitespace-nowrap">MSISDN</th>
                <th className="px-3.5 py-3 font-semibold whitespace-nowrap">Campaign Name</th>
                <th className="px-3.5 py-3 font-semibold whitespace-nowrap">Company ID</th>
                <th className="px-3.5 py-3 font-semibold whitespace-nowrap">Campaign ID</th>
                <th className="px-3.5 py-3 font-semibold whitespace-nowrap">Payer</th>
                <th className="px-3.5 py-3 font-semibold whitespace-nowrap">Service Type</th>
                <th className="px-3.5 py-3 font-semibold whitespace-nowrap">Subscription Date</th>
                <th className="px-3.5 py-3 font-semibold whitespace-nowrap">Trx ID</th>
                <th className="px-3.5 py-3 font-semibold whitespace-nowrap">First Payment Date</th>
                <th className="px-3.5 py-3 font-semibold whitespace-nowrap">Referral</th>
                <th className="px-3.5 py-3 font-semibold whitespace-nowrap">Refer Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900">
              {verifyItems.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-8 text-center text-xs text-slate-400">
                    No data available in table
                  </td>
                </tr>
              ) : (
                verifyItems.map((item, idx) => (
                  <tr
                    key={idx}
                    className="hover:bg-slate-50/80 transition-colors dark:hover:bg-slate-800/50"
                  >
                    <td className="px-3.5 py-2.5 font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {item.msisdn}
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-700 dark:text-slate-300 max-w-xs truncate" title={item.campaign_name || '—'}>
                      {item.campaign_name || '—'}
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-400 font-mono">
                      {item.company_id ?? '—'}
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-400 font-mono">
                      {item.campaign_id ?? '—'}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {item.payer || '—'}
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {item.serviceType || '—'}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {formatDhakaDate(item.subscription_date)}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono font-medium text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                      {item.trxId || '—'}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {formatDhakaDate(item.first_payment_date)}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {item.referral || '—'}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {formatDhakaDate(item.refer_date)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination & Entry Count footer */}
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs text-slate-500">
          <span>
            Showing {verifyTotal === 0 ? 0 : (verifyPage - 1) * verifyPageSize + 1} to{' '}
            {Math.min(verifyPage * verifyPageSize, verifyTotal)} of {verifyTotal} entries
          </span>
          {totalVerifyPages > 1 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  const p = Math.max(1, verifyPage - 1)
                  setVerifyPage(p)
                  loadVerifyDetails(verifyFrom, verifyTo, verifyPortal, p, verifySearch)
                }}
                disabled={verifyPage <= 1}
                className="rounded border border-slate-200 px-2 py-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-400"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="px-2 font-medium">
                {verifyPage} / {totalVerifyPages}
              </span>
              <button
                type="button"
                onClick={() => {
                  const p = Math.min(totalVerifyPages, verifyPage + 1)
                  setVerifyPage(p)
                  loadVerifyDetails(verifyFrom, verifyTo, verifyPortal, p, verifySearch)
                }}
                disabled={verifyPage >= totalVerifyPages}
                className="rounded border border-slate-200 px-2 py-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-400"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* ========================================================================= */}
      {/* SECTION 3: Transaction Records Table                                     */}
      {/* ========================================================================= */}
      <Card className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
            Payment records ({transactions.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {transactions.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No recent payment transactions recorded in this period
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500 dark:border-slate-800">
                    <th className="pb-2.5 font-bold">Date & Time</th>
                    <th className="pb-2.5 font-bold">Provider Key</th>
                    <th className="pb-2.5 font-bold">User</th>
                    <th className="pb-2.5 font-bold">Kind</th>
                    <th className="pb-2.5 font-bold">Status</th>
                    <th className="pb-2.5 font-bold text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {transactions.map((tx, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 font-mono text-slate-600 dark:text-slate-400">
                        {tx.date || '—'}
                      </td>
                      <td className="py-2.5 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                        {tx.provider_payment_id || tx.provider_key || '—'}
                      </td>
                      <td className="py-2.5 font-semibold text-slate-800 dark:text-slate-200">
                        {tx.user_id ? `Player #${tx.user_id}` : 'Anonymous'}
                      </td>
                      <td className="py-2.5 capitalize text-slate-600 dark:text-slate-400">
                        {tx.kind || 'Subscription'}
                      </td>
                      <td className="py-2.5">
                        <Badge
                          variant="outline"
                          className={
                            tx.status === 'succeeded'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : tx.status === 'refund'
                              ? 'border-rose-200 bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                              : 'border-amber-200 bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                          }
                        >
                          {tx.status}
                        </Badge>
                      </td>
                      <td className="py-2.5 text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                        {tx.amount_minor == null
                          ? 'Amount unavailable'
                          : formatMetricValue(tx.amount_minor, 'money')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ========================================================================= */}
      {/* Send Revenue Email Confirmation Modal Dialog                              */}
      {/* ========================================================================= */}
      <ReportEmailDialog open={isEmailModalOpen} onClose={() => setIsEmailModalOpen(false)} type="revenue" from={dailyFrom} to={dailyTo} filters={{event_id:query.event_id || ''}}/>
    </div>
  )
}
