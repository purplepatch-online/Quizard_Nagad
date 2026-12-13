import Link from 'next/link'
import { getAdminOverview } from '@/lib/adminAction'

export const metadata = {
  title: 'Operations Overview | Quizard CMS',
  description: 'Real-time telemetry across the question approval lifecycle and financial winner disbursements.',
}

export const dynamic = 'force-dynamic'

const formatDate = (value) => value ? String(value).slice(0, 10).split('-').reverse().join('/') : 'No run yet'

export default async function AdminOverviewPage() {
  const overview = await getAdminOverview()

  const stats = {
    totalQuestions: overview?.totalQuestions ?? 0,
    pendingQuestions: overview?.pendingQuestions ?? 0,
    approvedQuestions: overview?.approvedQuestions ?? 0,
    rejectedQuestions: overview?.rejectedQuestions ?? 0,
    pendingDailyWinners: overview?.pendingDailyWinners ?? 0,
    pendingWeeklyWinners: overview?.pendingWeeklyWinners ?? 0,
    totalApprovedDailyWinners: overview?.totalApprovedDailyWinners ?? 0,
    totalApprovedWeeklyWinners: overview?.totalApprovedWeeklyWinners ?? 0,
    disbursedDailyWinners: overview?.disbursedDailyWinners ?? 0,
    disbursedWeeklyWinners: overview?.disbursedWeeklyWinners ?? 0,
    latestDailyDate: overview?.latestDailyDate ?? null,
    latestWeeklyStartDate: overview?.latestWeeklyStartDate ?? null,
    latestWeeklyEndDate: overview?.latestWeeklyEndDate ?? null,
  }

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-indigo-400 uppercase tracking-wider mb-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            Live Telemetry Dashboard
          </div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-slate-900">
            Operations & Editorial Overview
          </h1>
          <p className="text-sm text-slate-600 mt-1.5 max-w-2xl">
            Real-time control tower for the trivia question authoring pipeline, senior editorial review, and telco prize disbursements.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <Link
            href="/admin/questions"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-slate-900 text-xs sm:text-sm font-bold shadow-lg shadow-indigo-600/25 transition transform active:scale-95"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4" />
            </svg>
            Author Question
          </Link>
          <Link
            href="/admin/audit"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 text-xs sm:text-sm font-bold shadow-sm transition transform active:scale-95"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            Audit Queue ({stats.pendingQuestions})
          </Link>
        </div>
      </div>

      {/* 4 Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Card 1: Total Question Bank */}
        <div className="relative overflow-hidden bg-white border border-slate-200 hover:border-indigo-300 rounded-2xl p-6 shadow-xl transition group">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">Total Questions</span>
            <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
              </svg>
            </div>
          </div>
          <div className="mt-4">
            <div className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
              {stats.totalQuestions.toLocaleString()}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                {stats.approvedQuestions.toLocaleString()} active
              </span>
              <span className="text-amber-700 font-semibold bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                {stats.pendingQuestions} in review
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Pending Editorial Audit */}
        <div className="relative overflow-hidden bg-white border border-amber-500/30 hover:border-amber-500/50 rounded-2xl p-6 shadow-xl transition group">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-400 uppercase tracking-wider">Pending Editorial Audit</span>
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
          </div>
          <div className="mt-4">
            <div className="text-3xl sm:text-4xl font-black text-amber-700 tracking-tight">
              {stats.pendingQuestions.toLocaleString()}
            </div>
            <div className="mt-3 text-xs text-slate-600">
              Quarantined awaiting Senior Editor verification
            </div>
          </div>
        </div>

        {/* Card 3: Daily Winners Frozen */}
        <div className="relative overflow-hidden bg-white border border-slate-200 hover:border-indigo-300 rounded-2xl p-6 shadow-xl transition group">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">Daily Winners To Audit</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
          </div>
          <div className="mt-4">
            <div className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
              {stats.pendingDailyWinners.toLocaleString()}
            </div>
            <div className="mt-3 flex items-center gap-2 text-xs text-slate-600">
              <span className="text-slate-700 font-semibold">{stats.disbursedDailyWinners.toLocaleString()}</span> disbursed to date
            </div>
            <div className="mt-2 text-[11px] text-slate-600">Latest run: {formatDate(stats.latestDailyDate)}</div>
          </div>
        </div>

        {/* Card 4: Weekly Winners Frozen */}
        <div className="relative overflow-hidden bg-white border border-slate-200 hover:border-indigo-300 rounded-2xl p-6 shadow-xl transition group">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">Weekly Winners To Audit</span>
            <div className="w-9 h-9 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400 flex items-center justify-center">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
              </svg>
            </div>
          </div>
          <div className="mt-4">
            <div className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
              {stats.pendingWeeklyWinners.toLocaleString()}
            </div>
            <div className="mt-3 flex items-center gap-2 text-xs text-slate-600">
              <span className="text-slate-700 font-semibold">{stats.disbursedWeeklyWinners.toLocaleString()}</span> disbursed to date
            </div>
            <div className="mt-2 text-[11px] text-slate-600">
              Latest week: {formatDate(stats.latestWeeklyStartDate)} – {formatDate(stats.latestWeeklyEndDate)}
            </div>
          </div>
        </div>
      </div>

    </div>
  )
}
