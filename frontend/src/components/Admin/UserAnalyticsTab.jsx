'use client'

import { useState, useMemo, useTransition, useEffect, useRef } from 'react'
import {
  Users,
  Flame,
  Award,
  Zap,
  Sparkles,
  Trophy,
  Calendar,
  CheckCircle,
  Clock,
  ShieldCheck,
  CreditCard,
  ChevronRight,
  ArrowUpDown,
  RefreshCw,
  X,
  Search,
  ChevronLeft,
  ArrowLeft,
} from 'lucide-react'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import AvatarImage from '@/components/AvatarImage'
import { getUserAvatarSrc, getDefaultAvatarSrc } from '@/utils/avatar'
import { Input } from '@/components/ui/input'
import { useRouter } from 'next/navigation'
import { analyticsHref } from '@/lib/analyticsQuery'

const BAND_COLORS = {
  Brainy: { bg: 'bg-slate-100', text: 'text-slate-700', border: 'border-slate-200' },
  Thinker: { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' },
  Specialist: { bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200' },
  Expert: { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
  Master: { bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200' },
  Grandmaster: { bg: 'bg-yellow-50', text: 'text-yellow-800', border: 'border-yellow-300' },
}

function getRatingBadge(band, rating) {
  const style = BAND_COLORS[band] || BAND_COLORS.Thinker
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${style.bg} ${style.text} ${style.border}`}>
      <span>{rating}</span>
      <span className="opacity-70 font-medium">· {band}</span>
    </span>
  )
}

function formatDate(dateStr) {
  if (!dateStr) return '—'
  try {
    const normalized = String(dateStr).replace(' ', 'T')
    const d = new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized) ? normalized : `${normalized.length === 10 ? normalized + 'T00:00:00' : normalized}+06:00`)
    return new Intl.DateTimeFormat('bn-BD', {
      timeZone: 'Asia/Dhaka',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(d)
  } catch {
    return dateStr
  }
}

function formatDateTime(dateStr) {
  if (!dateStr) return '—'
  try {
    const normalized = String(dateStr).replace(' ', 'T')
    const d = new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized) ? normalized : `${normalized.length === 10 ? normalized + 'T00:00:00' : normalized}+06:00`)
    return new Intl.DateTimeFormat('bn-BD', {
      timeZone: 'Asia/Dhaka',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d)
  } catch {
    return dateStr
  }
}

export default function UserAnalyticsTab({ initialUserData = null, initialUserDetail = null, initialQuery = {} }) {
  const router = useRouter()
  const data = initialUserData
  const error = data?.error || ''
  const [search, setSearch] = useState(initialQuery.search || '')
  const [band, setBand] = useState(initialQuery.band || 'all')
  const [subscription, setSubscription] = useState(initialQuery.subscription || 'all')
  const [sortBy, setSortBy] = useState(initialQuery.sort_by || 'rating')
  const [sortOrder, setSortOrder] = useState(initialQuery.sort_order || 'desc')
  const page = Number(initialQuery.page || 1)
  const limit = Number(initialQuery.limit || 10)
  const [isPending, startTransition] = useTransition()
  const [selectedUserId, setSelectedUserId] = useState(initialQuery.user_id ? Number(initialQuery.user_id) : null)
  const [userDetail, setUserDetail] = useState(initialUserDetail)
  const [isLoadingDetail, setIsLoadingDetail] = useState(Boolean(initialQuery.user_id && !initialUserDetail?.user))
  const [detailTab, setDetailTabState] = useState(initialQuery.detail_tab || 'rating')
  const [detailPage, setDetailPage] = useState(1)
  const [detailRetry, setDetailRetry] = useState(0)
  const detailCache = useRef(new Map())
  const navigate = updates => startTransition(() => {
    const href = analyticsHref({ ...initialQuery, section: 'users', user_id: selectedUserId ? String(selectedUserId) : null, detail_tab: selectedUserId ? detailTab : null }, updates)
    if (href === window.location.pathname + window.location.search) router.refresh()
    else router.push(href, {scroll: false})
  })
  const updateDetailUrl = (userId, tab) => window.history.replaceState(null, '', analyticsHref(
    {...initialQuery, section: 'users'}, {user_id: userId ? String(userId) : null, detail_tab: userId ? tab : null},
  ))
  const setDetailTab = tab => {
    setDetailTabState(tab)
    setDetailPage(1)
    updateDetailUrl(selectedUserId, tab)
  }
  useEffect(() => {
    if (!selectedUserId) { setUserDetail(null); setIsLoadingDetail(false); return }
    const key = `${selectedUserId}:${detailTab}:${detailPage}`
    const cached = detailCache.current.get(key)
    if (cached && cached.expiresAt > Date.now()) { setUserDetail(cached.data); setIsLoadingDetail(false); return }
    const controller = new AbortController()
    setIsLoadingDetail(true)
    const params = new URLSearchParams({user_id: String(selectedUserId), tab: detailTab, page: String(detailPage), limit: '50'})
    fetch(`/api/admin/player-detail?${params}`, {signal: controller.signal, cache: 'no-store'})
      .then(async response => {
        const value = await response.json()
        if (!response.ok || !value?.user) throw new Error(value?.error || 'Unable to load player details')
        if (controller.signal.aborted) return
        if (detailCache.current.size >= 20) detailCache.current.clear()
        detailCache.current.set(key, {data: value, expiresAt: Date.now() + 30000})
        setUserDetail(value)
      })
      .catch(error => { if (!controller.signal.aborted) setUserDetail({error: error.message || 'Unable to load player details'}) })
      .finally(() => { if (!controller.signal.aborted) setIsLoadingDetail(false) })
    return () => controller.abort()
  }, [selectedUserId, detailTab, detailPage, detailRetry])
  const setLimit = value => navigate({ limit: String(value), page: null })
  const hasSummary = Boolean(data?.summary)
  const summary = data?.summary || {
    totalUsers: 0,
    avgRating: 0,
    activeStreaks: 0,
    subscribedUsers: 0,
  }

  const users = data?.users || []
  const pagination = data?.pagination || { page: 1, limit: 10, total: 0, totalPages: 1 }

  const refreshUsers = (newPage = page) => { detailCache.current.clear(); setDetailRetry(value => value + 1); navigate({ page: String(newPage) }) }
  const handleSearchSubmit = e => {
    e?.preventDefault()
    navigate({ search, band, subscription, sort_by: sortBy, sort_order: sortOrder, page: null, user_id: null, detail_tab: null })
  }
  const handleOpenUser = userId => { setIsLoadingDetail(true); setUserDetail(null); setSelectedUserId(userId); setDetailTabState('rating'); setDetailPage(1); updateDetailUrl(userId, 'rating') }
  const handleCloseUser = () => { setSelectedUserId(null); setUserDetail(null); updateDetailUrl(null, null) }

  // Render SVG Rating Trajectory Chart for Selected User
  const ratingChart = useMemo(() => {
    if (!userDetail?.ratingHistory || userDetail.ratingHistory.length === 0) return null

    // Reverse to show chronological order (oldest to newest)
    const points = [...userDetail.ratingHistory].reverse()
    const width = 640
    const height = 200
    const padX = 40
    const padY = 24

    const maxVal = 60
    const minVal = 0

    const innerW = width - padX * 2
    const innerH = height - padY * 2
    const step = innerW / Math.max(points.length - 1, 1)

    const coords = points.map((p, idx) => {
      const x = padX + idx * step
      const y = height - padY - ((p.ratingAfter - minVal) / (maxVal - minVal)) * innerH
      return {
        ...p,
        x,
        y: Math.min(Math.max(y, padY), height - padY),
      }
    })

    const pathData = coords.reduce((acc, p, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`, '')
    const areaData = coords.length > 0
      ? `${pathData} L ${coords[coords.length - 1].x} ${height - padY} L ${coords[0].x} ${height - padY} Z`
      : ''

    return { width, height, coords, pathData, areaData, padX, padY }
  }, [userDetail?.ratingHistory])

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {initialUserDetail?.error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{initialUserDetail.error}</p>}
      {/* Overview Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-white border-slate-200/80 shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Total Players
            </CardTitle>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600">
              <Users className="w-4 h-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-extrabold text-slate-900 tracking-tight">
              {hasSummary ? summary.totalUsers?.toLocaleString() || 0 : '—'}
            </div>
            <p className="text-xs text-slate-400 mt-1">Active registered player accounts</p>
          </CardContent>
        </Card>

        <Card className="bg-white border-slate-200/80 shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Subscribed Players
            </CardTitle>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600">
              <CreditCard className="w-4 h-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-extrabold text-emerald-600 tracking-tight">
              {hasSummary ? summary.subscribedUsers?.toLocaleString() || 0 : '—'}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              {summary.totalUsers > 0
                ? `${((summary.subscribedUsers / summary.totalUsers) * 100).toFixed(1)}% conversion rate`
                : 'Active paid services'}
            </p>
          </CardContent>
        </Card>

        <Card className="bg-white border-slate-200/80 shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Active Streaks
            </CardTitle>
            <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600">
              <Flame className="w-4 h-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-extrabold text-amber-600 tracking-tight">
              {hasSummary ? summary.activeStreaks?.toLocaleString() || 0 : '—'}
            </div>
            <p className="text-xs text-slate-400 mt-1">Daily consecutive quiz players</p>
          </CardContent>
        </Card>

        <Card className="bg-white border-slate-200/80 shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Average Rating
            </CardTitle>
            <div className="w-8 h-8 rounded-lg bg-purple-50 flex items-center justify-center text-purple-600">
              <Trophy className="w-4 h-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-extrabold text-purple-700 tracking-tight">
              {hasSummary ? summary.avgRating || 0 : '—'}
            </div>
            <p className="text-xs text-slate-400 mt-1">Competitive Elo rating (0–60)</p>
          </CardContent>
        </Card>
      </div>

      {/* Filter and Search Bar */}
      <Card className="bg-white border-slate-200/80 shadow-xs">
        <CardContent className="p-4 sm:p-5">
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
            {/* Search Input */}
            <form onSubmit={handleSearchSubmit} className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <Input
                type="text"
                placeholder="খেলোয়াড়ের ফোন নম্বর, ডাকনাম বা ইউজার আইডি দিয়ে খুঁজুন..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 pr-20 h-10 text-sm text-black bg-slate-50/70 border-slate-200 focus:bg-white"
              />
              <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="p-1 rounded text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <Button type="submit" size="sm" variant="ghost" className="h-7 px-2.5 text-xs text-indigo-600 font-semibold">
                  Search
                </Button>
              </div>
            </form>

            {/* Filter Dropdowns */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Rating Band Filter */}
              <select
                value={band}
                onChange={(e) => setBand(e.target.value)}
                className="h-10 px-3 text-xs font-semibold rounded-md border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="all">সব রেটিং ব্যান্ড</option>
                <option value="Brainy">Brainy (0–19)</option>
                <option value="Thinker">Thinker (20–29)</option>
                <option value="Specialist">Specialist (30–39)</option>
                <option value="Expert">Expert (40–49)</option>
                <option value="Master">Master (50–59)</option>
                <option value="Grandmaster">Grandmaster (60)</option>
              </select>

              {/* Subscription Filter */}
              <select
                value={subscription}
                onChange={(e) => setSubscription(e.target.value)}
                className="h-10 px-3 text-xs font-semibold rounded-md border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="all">সব সাবস্ক্রিপশন</option>
                <option value="subscribed">সাবস্ক্রাইবার</option>
                <option value="unsubscribed">ফ্রি ইউজার</option>
              </select>

              {/* Sort By */}
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="h-10 px-3 text-xs font-semibold rounded-md border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="rating">রেটিং অনুযায়ী সাজান</option>
                <option value="streak">স্ট্রিক অনুযায়ী সাজান</option>
                <option value="xp">মোট XP অনুযায়ী সাজান</option>
                <option value="joined">যুক্ত হওয়ার তারিখ</option>
              </select>

              {/* Sort Order Toggle */}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc')}
                className="h-10 px-3 text-xs font-semibold gap-1 text-slate-600 border-slate-200"
                title={sortOrder === 'desc' ? 'Descending' : 'Ascending'}
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                {sortOrder === 'desc' ? 'সর্বোচ্চ আগে' : 'সর্বনিম্ন আগে'}
              </Button>

              <Button type="button" onClick={handleSearchSubmit} disabled={isPending}>Apply filters</Button>
              {/* Refresh Button */}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => startTransition(() => router.refresh())}
                disabled={isPending}
                className="h-10 px-3 text-xs font-semibold text-slate-600 border-slate-200"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isPending ? 'animate-spin' : ''}`} />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Users Table */}
      <Card className="bg-white border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/75 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">প্লেয়ার / ইউজার</th>
                <th className="py-3 px-4">রেটিং ও ব্যান্ড</th>
                <th className="py-3 px-4">সাবস্ক্রিপশন স্ট্যাটাস</th>
                <th className="py-3 px-4">স্ট্রিক ও XP</th>
                <th className="py-3 px-4">খেলার সংখ্যা ও সেরা</th>
                <th className="py-3 px-4">যুক্ত হওয়ার তারিখ</th>
                <th className="py-3 px-4 text-right">বিশ্লেষণ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {users.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400 text-sm">
                    {isPending ? 'তথ্য লোড হচ্ছে...' : error ? 'তথ্য লোড করা যায়নি। আবার চেষ্টা করুন।' : 'কোন খেলোয়াড় পাওয়া যায়নি।'}
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr
                    key={u.id}
                    onClick={() => handleOpenUser(u.id)}
                    className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                  >
                    {/* User Info */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-600 text-white font-extrabold flex items-center justify-center text-xs shadow-xs shrink-0">
                          <AvatarImage src={getUserAvatarSrc(u)} fallbackSrc={getDefaultAvatarSrc(u.avatarId)} alt="" width={36} height={36} sizes="36px" className="h-full w-full rounded-full object-cover" />
                        </div>
                        <div>
                          <div className="font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">
                            {u.nickname}
                          </div>
                          <div className="text-xs text-slate-400 font-mono">
                            {u.username} <span className="text-slate-300">· ID: {u.id}</span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Rating & Band */}
                    <td className="py-3.5 px-4">
                      <div className="space-y-1">
                        <div>{getRatingBadge(u.ratingBand, u.rating)}</div>
                        <div className="text-[11px] text-slate-400">
                          Peak: <span className="font-semibold text-slate-600">{u.peakRating}</span>
                        </div>
                      </div>
                    </td>

                    {/* Subscription */}
                    <td className="py-3.5 px-4">
                      {u.isSubscribed ? (
                        <div className="space-y-1">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle className="w-3 h-3" />
                            সাবস্ক্রাইবড
                          </span>
                          {u.activeServices?.length > 0 && (
                            <div className="text-[10.5px] text-slate-400">
                              {u.activeServices.join(', ')}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-500 border border-slate-200">
                          ফ্রি অ্যাকাউন্ট
                        </span>
                      )}
                    </td>

                    {/* Streak & XP */}
                    <td className="py-3.5 px-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            <Flame className="w-3 h-3 text-amber-500" />
                            {u.currentStreak} দিন
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200">
                            <Sparkles className="w-3 h-3 text-purple-500" />
                            {u.totalXp} XP
                          </span>
                        </div>
                        {u.lastPlayedDate && (
                          <div className="text-[11px] text-slate-400">
                            সর্বশেষ: {formatDate(u.lastPlayedDate)}
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Games Played & Best Score */}
                    <td className="py-3.5 px-4">
                      <div className="text-xs">
                        <span className="font-bold text-slate-800">{u.totalPlays || 0}</span>
                        <span className="text-slate-400"> রাউন্ড</span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        সেরা স্কোর: <span className="font-semibold text-slate-600">{u.bestScore || 0}</span>
                      </div>
                    </td>

                    {/* Date Joined */}
                    <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                      {formatDate(u.dateJoined)}
                    </td>

                    {/* Action */}
                    <td className="py-3.5 px-4 text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-8 px-2.5 text-xs text-indigo-600 font-bold hover:bg-indigo-50"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleOpenUser(u.id)
                        }}
                      >
                        বিশ্লেষণ
                        <ChevronRight className="w-3.5 h-3.5 ml-1" />
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="p-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50/50">
          <div className="text-xs text-slate-500">
            মোট <span className="font-bold text-slate-800">{pagination.total?.toLocaleString() || 0}</span> জনের মধ্যে{' '}
            <span className="font-bold text-slate-800">
              {users.length > 0 ? (pagination.page - 1) * pagination.limit + 1 : 0}–
              {Math.min(pagination.page * pagination.limit, pagination.total)}
            </span> জন দেখানো হচ্ছে
          </div>

          <div className="flex items-center gap-2">
            <select
              value={limit}
              onChange={(e) => setLimit(Number(e.target.value))}
              className="h-8 px-2 text-xs font-semibold rounded border border-slate-200 bg-white text-slate-600"
            >
              <option value={10}>১০ জন</option>
              <option value={20}>২০ জন</option>
              <option value={50}>৫০ জন</option>
            </select>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page <= 1 || isPending}
              onClick={() => refreshUsers(page - 1)}
              className="h-8 px-2.5 text-xs font-semibold text-slate-600"
            >
              <ChevronLeft className="w-3.5 h-3.5 mr-1" />
              পূর্ববর্তী
            </Button>

            <span className="text-xs font-bold text-slate-700 px-2">
              পাতা {page} / {pagination.totalPages || 1}
            </span>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page >= pagination.totalPages || isPending}
              onClick={() => refreshUsers(page + 1)}
              className="h-8 px-2.5 text-xs font-semibold text-slate-600"
            >
              পরবর্তী
              <ChevronRight className="w-3.5 h-3.5 ml-1" />
            </Button>
          </div>
        </div>
      </Card>

      {/* In-Depth User Analysis Modal / Drawer */}
      {selectedUserId && (
        <Dialog open={Boolean(selectedUserId)} onOpenChange={(open) => { if (!open) handleCloseUser() }}>
          <DialogContent showCloseButton={false} className="flex max-w-4xl flex-col gap-0 overflow-hidden p-0">
            <DialogDescription className="sr-only">Database-backed player analysis</DialogDescription>
            {/* Modal Header */}
            <div className="flex items-center justify-between p-4 sm:p-5 border-b border-slate-100 bg-slate-50/80">
              <div className="flex items-center gap-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleCloseUser}
                  className="h-8 w-8 p-0 rounded-full hover:bg-slate-200"
                >
                  <ArrowLeft className="w-4 h-4 text-slate-600" />
                </Button>
                <div>
                  <DialogTitle className="text-base sm:text-lg font-extrabold text-slate-900">
                    {userDetail?.user?.name || `Player ${selectedUserId}`} — বিস্তারিত বিশ্লেষণ
                  </DialogTitle>
                  <p className="text-xs text-slate-500 font-mono">
                    MSISDN: {userDetail?.user?.username || '—'} · ID: {selectedUserId}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleCloseUser}
                className="h-8 w-8 p-0 rounded-full hover:bg-slate-200"
              >
                <X className="w-4 h-4 text-slate-500" />
              </Button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
              {isLoadingDetail ? (
                <div className="py-24 text-center space-y-3">
                  <RefreshCw className="w-8 h-8 animate-spin mx-auto text-indigo-500" />
                  <p className="text-sm font-semibold text-slate-500">খেলোয়াড়ের ডেটাবেস তথ্য লোড হচ্ছে...</p>
                </div>
              ) : !userDetail?.user || userDetail?.error ? (
                <div className="py-12 text-center text-slate-400 text-sm">
                  <p role="alert">{userDetail?.error || 'ব্যবহারকারীর তথ্য লোড করা যায়নি।'}</p>
                  <Button type="button" variant="outline" className="mt-3" onClick={() => {detailCache.current.clear(); setDetailRetry(value => value + 1)}}>আবার চেষ্টা করুন</Button>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-3">
                    <AvatarImage src={getUserAvatarSrc(userDetail.user)} fallbackSrc={getDefaultAvatarSrc(userDetail.user.avatarId)} alt="" width={48} height={48} sizes="48px" className="h-12 w-12 rounded-full object-cover" />
                    <div className="text-xs text-slate-600">Joined: {formatDate(userDetail.user.dateJoined)} · {userDetail.user.isVerified ? 'Verified' : 'Unverified'}<br />নিজের রেফারেল কোড: {userDetail.user.referralCode || '—'}<br />ব্যবহৃত রেফারেল কোড: {userDetail.user.appliedReferralCode || '—'}{userDetail.user.referrerUserId ? ` · Referrer ID: ${userDetail.user.referrerUserId}` : ''}</div>
                  </div>
                  {/* User Profile Card */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50/80 p-4 rounded-xl border border-slate-100">
                    <div>
                      <div className="text-[11px] font-bold text-slate-400 uppercase">রেটিং ও ব্যান্ড</div>
                      <div className="mt-1 flex items-center gap-1.5">
                        {getRatingBadge(userDetail.user.ratingBand, userDetail.user.rating)}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">পিক রেটিং: {userDetail.user.peakRating}</div>
                    </div>

                    <div>
                      <div className="text-[11px] font-bold text-slate-400 uppercase">বর্তমান স্ট্রিক</div>
                      <div className="text-lg font-extrabold text-amber-600 mt-0.5 flex items-center gap-1">
                        <Flame className="w-4 h-4" />
                        {userDetail.streak.currentStreak} দিন
                      </div>
                      <div className="text-[11px] text-slate-400">সর্বোচ্চ: {userDetail.streak.longestStreak} দিন</div>
                    </div>

                    <div>
                      <div className="text-[11px] font-bold text-slate-400 uppercase">মোট অর্জিত XP</div>
                      <div className="text-lg font-extrabold text-purple-700 mt-0.5 flex items-center gap-1">
                        <Sparkles className="w-4 h-4" />
                        {userDetail.streak.totalXp} XP
                      </div>
                      <div className="text-[11px] text-slate-400">ব্যালেন্স হিসেব</div>
                    </div>

                    <div>
                      <div className="text-[11px] font-bold text-slate-400 uppercase">খেলার সংখ্যা</div>
                      <div className="text-lg font-extrabold text-slate-900 mt-0.5">
                        {userDetail.playingStats.totalPlays} রাউন্ড
                      </div>
                      <div className="text-[11px] text-slate-400">সেরা স্কোর: {userDetail.playingStats.bestScore}</div>
                    </div>
                  </div>

                  {/* Subsection Tabs */}
                  <div className="flex border-b border-slate-200 gap-4 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setDetailTab('rating')}
                      className={`pb-2.5 transition-colors border-b-2 ${detailTab === 'rating' ? 'border-purple-600 text-purple-700 font-extrabold' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
                    >
                      📈 রেটিং ট্র্যাজেক্টরি ও গ্রাফ
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailTab('subscriptions')}
                      className={`pb-2.5 transition-colors border-b-2 ${detailTab === 'subscriptions' ? 'border-purple-600 text-purple-700 font-extrabold' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
                    >
                      💳 সাবস্ক্রিপশন হিস্ট্রি ({userDetail.subscriptions?.length || 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailTab('plays')}
                      className={`pb-2.5 transition-colors border-b-2 ${detailTab === 'plays' ? 'border-purple-600 text-purple-700 font-extrabold' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
                    >
                      🎮 খেলার ইতিহাস ({userDetail.recentPlays?.length || 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailTab('xp')}
                      className={`pb-2.5 transition-colors border-b-2 ${detailTab === 'xp' ? 'border-purple-600 text-purple-700 font-extrabold' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
                    >
                      ✨ XP লেনদেন লেজার ({userDetail.xpLedger?.length || 0})
                    </button>
                  </div>

                  {/* Tab 1: Rating Trajectory & Interactive Graph */}
                  {detailTab === 'rating' && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="text-sm font-extrabold text-slate-900">রেটিং পরিবর্তন চার্ট</h3>
                          <p className="text-xs text-slate-400">প্রতি রাউন্ড খেলার পর খেলোয়াড়ের কার্যকর রেটিং উত্থান-পতন</p>
                        </div>
                        <div className="flex items-center gap-2 text-xs">
                          <span className="flex items-center gap-1 font-semibold text-purple-700">
                            <span className="w-2.5 h-2.5 rounded-full bg-purple-600 inline-block" />
                            বর্তমান: {userDetail.user.rating} ({userDetail.user.ratingBand})
                          </span>
                        </div>
                      </div>

                      {ratingChart ? (
                        <div className="bg-slate-50/60 p-4 rounded-xl border border-slate-200/80">
                          <svg
                            viewBox={`0 0 ${ratingChart.width} ${ratingChart.height}`}
                            className="w-full h-44 overflow-visible"
                          >
                            <defs>
                              <linearGradient id="userRatingGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#9333ea" stopOpacity="0.25" />
                                <stop offset="100%" stopColor="#9333ea" stopOpacity="0.0" />
                              </linearGradient>
                            </defs>

                            {/* Horizontal guide lines */}
                            <line x1={ratingChart.padX} y1={ratingChart.padY} x2={ratingChart.width - ratingChart.padX} y2={ratingChart.padY} stroke="#e2e8f0" strokeDasharray="3 3" />
                            <text x={ratingChart.padX - 8} y={ratingChart.padY + 4} textAnchor="end" className="text-[10px] fill-slate-400 font-mono">60</text>

                            <line x1={ratingChart.padX} y1={ratingChart.height / 2} x2={ratingChart.width - ratingChart.padX} y2={ratingChart.height / 2} stroke="#e2e8f0" strokeDasharray="3 3" />
                            <text x={ratingChart.padX - 8} y={ratingChart.height / 2 + 4} textAnchor="end" className="text-[10px] fill-slate-400 font-mono">30</text>

                            <line x1={ratingChart.padX} y1={ratingChart.height - ratingChart.padY} x2={ratingChart.width - ratingChart.padX} y2={ratingChart.height - ratingChart.padY} stroke="#cbd5e1" />
                            <text x={ratingChart.padX - 8} y={ratingChart.height - ratingChart.padY + 4} textAnchor="end" className="text-[10px] fill-slate-400 font-mono">0</text>

                            {/* Area and Line */}
                            <path d={ratingChart.areaData} fill="url(#userRatingGrad)" />
                            <path d={ratingChart.pathData} fill="none" stroke="#9333ea" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

                            {/* Plot points */}
                            {ratingChart.coords.map((pt, i) => (
                              <g key={pt.id}>
                                <title>{`${formatDateTime(pt.createdAt)} · ${pt.eventName || 'Quiz #'+pt.eventId} · ${pt.platformName || 'Quizard'} · Event ID ${pt.qcid ?? pt.eventId} · Score ${pt.roundScore} · Δ ${pt.ratingDelta} · ${pt.ratingAfter} ${pt.bandTitle}`}</title>
                                <circle
                                  cx={pt.x}
                                  cy={pt.y}
                                  r="3.5"
                                  fill="#ffffff"
                                  stroke="#7e22ce"
                                  strokeWidth="2"
                                />
                              </g>
                            ))}
                          </svg>
                        </div>
                      ) : (
                        <div className="py-8 text-center text-xs text-slate-400 bg-slate-50 rounded-lg">
                          কোন রেটিং পরিবর্তনের ইতিহাস পাওয়া যায়নি।
                        </div>
                      )}

                      {/* Rating Points Table */}
                      <div className="border border-slate-200/80 rounded-xl overflow-hidden">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                            <tr>
                              <th className="py-2.5 px-3">তারিখ ও সময়</th>
                              <th className="py-2.5 px-3">ইভেন্ট</th>
                              <th className="py-2.5 px-3">রাউন্ড স্কোর</th>
                              <th className="py-2.5 px-3">আগের রেটিং</th>
                              <th className="py-2.5 px-3">পরিবর্তন (ডেল্টা)</th>
                              <th className="py-2.5 px-3">নতুন রেটিং ও ব্যান্ড</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {userDetail.ratingHistory.map((r) => (
                              <tr key={r.id} className="hover:bg-slate-50/60">
                                <td className="py-2 px-3 text-slate-500 font-mono text-[11px]">{formatDateTime(r.createdAt)}</td>
                                <td className="py-2 px-3 text-slate-700"><span className="font-semibold">{r.eventName || `Quiz #${r.eventId}`}</span><span className="mt-0.5 block text-[10px] text-slate-500">{r.platformName || 'Quizard'} · Event ID ${r.qcid ?? r.eventId}</span></td>
                                <td className="py-2 px-3 font-bold text-slate-800">{r.roundScore} / {r.questionCount || "—"}</td>
                                <td className="py-2 px-3 text-slate-500">{r.ratingBefore}</td>
                                <td className="py-2 px-3">
                                  <span className={`font-bold ${r.ratingDelta > 0 ? 'text-emerald-600' : r.ratingDelta < 0 ? 'text-rose-600' : 'text-slate-500'}`}>
                                    {r.ratingDelta > 0 ? `+${r.ratingDelta}` : r.ratingDelta}
                                  </span>
                                </td>
                                <td className="py-2 px-3">{getRatingBadge(r.bandTitle, r.ratingAfter)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Tab 2: Subscriptions */}
                  {detailTab === 'subscriptions' && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-extrabold text-slate-900">সাবস্ক্রিপশন রেকর্ড</h3>
                        <Badge variant="outline" className={userDetail.isSubscribed ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-50 text-slate-500'}>
                          {userDetail.isSubscribed ? 'সক্রিয় সাবস্ক্রিপশন রয়েছে' : 'কোন সক্রিয় সাবস্ক্রিপশন নেই'}
                        </Badge>
                      </div>

                      {userDetail.subscriptions.length === 0 ? (
                        <div className="py-8 text-center text-xs text-slate-400 bg-slate-50 rounded-lg">
                          কোন সাবস্ক্রিপশন রেকর্ড পাওয়া যায়নি।
                        </div>
                      ) : (
                        <div className="border border-slate-200/80 rounded-xl overflow-hidden">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                              <tr>
                                <th className="py-2.5 px-3">সার্ভিস টাইপ</th>
                                <th className="py-2.5 px-3">স্ট্যাটাস</th>
                                <th className="py-2.5 px-3">পরিমাণ (BDT)</th>
                                <th className="py-2.5 px-3">শুরুর তারিখ</th>
                                <th className="py-2.5 px-3">মেয়াদ শেষ</th>
                                <th className="py-2.5 px-3">সর্বশেষ সফল পেমেন্ট</th>
                                <th className="py-2.5 px-3">তৈরির সময়</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {userDetail.subscriptions.map((s) => (
                                <tr key={s.id} className="hover:bg-slate-50/60">
                                  <td className="py-2.5 px-3 font-bold text-slate-800">{s.serviceType || 'Standard'}</td>
                                  <td className="py-2.5 px-3">
                                    <span className={`inline-flex px-2 py-0.5 rounded text-[11px] font-bold ${
                                      s.status === 'SUCCEEDED' || s.status === 'SUCCESS' ? 'bg-emerald-50 text-emerald-700' :
                                      s.status === 'FAILED_PAYMENT' || s.status === 'FAILED' ? 'bg-rose-50 text-rose-700 border border-rose-200' :
                                      s.status === 'EXPIRED' ? 'bg-orange-50 text-orange-700 border border-orange-200' :
                                      s.status === 'CANCELLED' || s.status === 'CANCELED' ? 'bg-slate-100 text-slate-600 border border-slate-200' :
                                      s.status === 'INITIALIZED' ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600'
                                    }`}>
                                      {s.status || 'PENDING'}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3 font-semibold text-slate-700">{s.amount ? `৳${s.amount}` : '—'}</td>
                                  <td className="py-2.5 px-3 text-slate-500">{formatDate(s.startDate)}</td>
                                  <td className="py-2.5 px-3 text-slate-500">{formatDate(s.expiryDate)}</td>
                                  <td className="py-2.5 px-3 text-slate-600">
                                    {s.lastPaymentDate ? (
                                      <span>
                                        {formatDate(s.lastPaymentDate)}
                                        {s.totalPaidCount > 0 && (
                                          <span className="ml-1 text-[10px] text-slate-400 font-medium">({s.totalPaidCount} বার)</span>
                                        )}
                                      </span>
                                    ) : '—'}
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-400 font-mono text-[11px]">{formatDateTime(s.createdAt)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Tab 3: Playing History */}
                  {detailTab === 'plays' && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50/60 p-3 rounded-lg border border-slate-100 text-center">
                        <div>
                          <div className="text-[10px] font-bold text-slate-400 uppercase">মোট রাউন্ড</div>
                          <div className="text-base font-extrabold text-slate-900">{userDetail.playingStats.totalPlays}</div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold text-slate-400 uppercase">সর্বোচ্চ স্কোর</div>
                          <div className="text-base font-extrabold text-emerald-600">{userDetail.playingStats.bestScore}</div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold text-slate-400 uppercase">গড় স্কোর</div>
                          <div className="text-base font-extrabold text-indigo-600">{userDetail.playingStats.avgScore}</div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold text-slate-400 uppercase">গড় সময়</div>
                          <div className="text-base font-extrabold text-slate-700">{userDetail.playingStats.avgTime}s</div>
                        </div>
                      </div>

                      <div className="border border-slate-200/80 rounded-xl overflow-hidden">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                            <tr>
                              <th className="py-2.5 px-3">তারিখ ও সময়</th>
                              <th className="py-2.5 px-3">ইভেন্ট / ক্যাটাগরি</th>
                              <th className="py-2.5 px-3">সঠিক উত্তর</th>
                              <th className="py-2.5 px-3">সময় (সেকেন্ড)</th>
                              <th className="py-2.5 px-3">বৈধতা</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {userDetail.recentPlays.map((p) => (
                              <tr key={p.id} className="hover:bg-slate-50/60">
                                <td className="py-2.5 px-3 text-slate-500 font-mono text-[11px]">{formatDateTime(p.createdAt)}</td>
                                <td className="py-2.5 px-3 text-slate-800"><p className="font-semibold">{p.eventName || p.category}</p><p className="text-[10px] text-slate-500">{p.platformName||'Quizard'} · Event ID {p.qcid??p.eventId}</p></td>
                                <td className="py-2.5 px-3 font-bold text-slate-900">
                                  {p.rightCount} <span className="text-slate-400 font-normal">/ {p.questionCount}</span>
                                </td>
                                <td className="py-2.5 px-3 text-slate-600">{p.timeTaken}s</td>
                                <td className="py-2.5 px-3">
                                  <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold ${p.isValid ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                                    {p.isValid ? 'বৈধ' : 'বাতিল'}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Tab 4: XP Ledger */}
                  {detailTab === 'xp' && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-extrabold text-slate-900">XP লেনদেন ও ব্যালেন্স অডিট</h3>
                        <div className="text-xs font-bold text-purple-700">বর্তমান ব্যালেন্স: {userDetail.streak.totalXp} XP</div>
                      </div>

                      {userDetail.xpLedger.length === 0 ? (
                        <div className="py-8 text-center text-xs text-slate-400 bg-slate-50 rounded-lg">
                          কোন XP লেনদেন পাওয়া যায়নি।
                        </div>
                      ) : (
                        <div className="border border-slate-200/80 rounded-xl overflow-hidden">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                              <tr>
                                <th className="py-2.5 px-3">তারিখ ও সময়</th>
                                <th className="py-2.5 px-3">ইভেন্ট উৎস</th>
                                <th className="py-2.5 px-3">পরিমাণ</th>
                                <th className="py-2.5 px-3">পরবর্তী ব্যালেন্স</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {userDetail.xpLedger.map((x) => (
                                <tr key={x.id} className="hover:bg-slate-50/60">
                                  <td className="py-2.5 px-3 text-slate-500 font-mono text-[11px]">{formatDateTime(x.createdAt)}</td>
                                  <td className="py-2.5 px-3 font-semibold text-slate-800">
                                    {x.sourceEvent === 'daily_check_in' ? 'দৈনিক চেক-ইন বোনাস' :
                                     x.sourceEvent === 'quiz_completion' ? 'কুইজ সম্পন্ন বোনাস' :
                                     x.sourceEvent === 'streak_15_day_milestone' ? '১৫ দিনের মাইলস্টোন' :
                                     x.sourceEvent === 'streak_repair' ? 'স্ট্রিক মেরামত খরচ' : x.sourceEvent}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <span className={`font-bold ${x.xpAmount > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                                      {x.xpAmount > 0 ? `+${x.xpAmount}` : x.xpAmount} XP
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3 font-bold text-slate-700">{x.balanceAfter} XP</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs text-slate-600">
                    <Button variant="outline" size="sm" disabled={detailPage <= 1 || isLoadingDetail} onClick={() => setDetailPage(value => value - 1)}>পূর্ববর্তী</Button>
                    <span>পাতা {detailPage} · সর্বোচ্চ ৫০টি রেকর্ড</span>
                    <Button variant="outline" size="sm" disabled={!userDetail.pagination?.hasMore || isLoadingDetail} onClick={() => setDetailPage(value => value + 1)}>পরবর্তী</Button>
                  </div>
                </>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
