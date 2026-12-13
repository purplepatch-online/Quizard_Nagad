'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import MetricCard, { formatMetricValue } from './MetricCard'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Users,
  UserCheck,
  DollarSign,
  Award,
  Download,
  LoaderCircle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Zap,
  ShoppingBag,
} from 'lucide-react'
import PlayerCell, { formatPhone } from './PlayerCell'

const statuses = {
  PENDING: ['Pending', 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-400'],
  CONFIRMED: ['Confirmed', 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-400'],
  SUBSCRIPTION_CREDITED: ['Credited', 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-400'],
  EARNED: ['Earned', 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/50 dark:bg-blue-950/40 dark:text-blue-400'],
  APPROVED: ['Approved', 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/50 dark:bg-blue-950/40 dark:text-blue-400'],
  FORFEITED_UNSUBSCRIBED: ['Forfeited (Unsubscribed)', 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-400'],
  FORFEITED: ['Forfeited', 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-400'],
}

const dateLabel = value => {
  if (!value) return '—'
  const raw = value.length === 10 ? `${value}T00:00:00+06:00` : value.replace(' ', 'T')
  const date = new Date(/[zZ]$|[+-]\d{2}:?\d{2}$/.test(raw) ? raw : `${raw}+06:00`)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('bn-BD', {
        timeZone: 'Asia/Dhaka',
        dateStyle: 'medium',
        ...(value.length > 10 ? { timeStyle: 'short' } : {}),
      }).format(date)
}

export default function ReferralsAnalyticsTab({ data, query = {} }) {
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState('')
  const metric = key => data?.metrics?.find(m => m.key === key)
  const items = data?.items || []
  const scope = data?.scope || {}
  const topic = query.topic === 'commissions' ? 'commissions' : 'overview'
  const isCommissions = topic === 'commissions'
  const total = Number(data?.pagination?.total || metric(isCommissions ? 'records' : 'referrals')?.value || items.length)

  const download = async () => {
    setExporting(true)
    setError('')
    try {
      const params = new URLSearchParams({
        topic,
        from: scope.from || query.from || '',
        to: scope.to || query.to || '',
      })
      for (const [key, value] of Object.entries({
        event_id: scope.eventId ?? query.event_id,
        status: scope.status ?? query.status,
        q: scope.q ?? query.q,
      })) {
        if (value) params.set(key, String(value))
      }

      const response = await fetch(`/api/admin/referrals/export?${params}`)
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        throw new Error(body?.error || 'Unable to export referrals. Please retry.')
      }

      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `quizard-referrals-${topic}-${params.get('from')}-to-${params.get('to')}.xlsx`
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) {
      setError(err.message || 'Unable to export referrals.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {isCommissions ? (
          <>
            <MetricCard
              title="Total Commission"
              value={metric('amount')?.value}
              unit="money"
              subtext="Generated referral commission"
              icon={DollarSign}
              theme="emerald"
            />
            <MetricCard
              title="Credited / Paid"
              value={metric('credited')?.value}
              unit="money"
              subtext="Confirmed referral payouts"
              icon={CheckCircle2}
              theme="blue"
            />
            <MetricCard
              title="Pending Approval"
              value={metric('pending')?.value}
              unit="money"
              subtext="Unconfirmed commission ledger"
              icon={Clock}
              theme="amber"
            />
            <MetricCard
              title="Active Referrers"
              value={metric('referrers')?.value}
              subtext="Players earning commissions"
              icon={Users}
              theme="purple"
            />
          </>
        ) : (
          <>
            <MetricCard
              title="Referral Relationships"
              value={metric('referrals')?.value}
              subtext="Registered referral invites"
              icon={Users}
              theme="purple"
            />
            <MetricCard
              title="Referred Players"
              value={metric('buyers')?.value}
              subtext="Unique onboarded invitees"
              icon={UserCheck}
              theme="emerald"
            />
            <MetricCard
              title="Active Referrers"
              value={metric('referrers')?.value}
              subtext="Unique players who invited"
              icon={Award}
              theme="blue"
            />
            <MetricCard
              title="Recorded Commission"
              value={metric('amount')?.value}
              unit="money"
              subtext="Paid or confirmed commission"
              icon={DollarSign}
              theme="amber"
            />
          </>
        )}
      </div>

      {/* Directory Table Card */}
      <Card className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <CardHeader className="gap-4 border-b border-slate-100 bg-gradient-to-r from-indigo-50/80 via-white to-white sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:from-indigo-950/30 dark:via-slate-900 dark:to-slate-900">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600 dark:bg-indigo-900/50 dark:text-indigo-400">
                {isCommissions ? <DollarSign className="h-5 w-5" /> : <Users className="h-5 w-5" />}
              </span>
              <CardTitle className="text-lg">
                {isCommissions ? 'Referral commissions directory' : 'Referral relationships directory'}
              </CardTitle>
              <Badge variant="outline">{total.toLocaleString()} records</Badge>
            </div>
            <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <CalendarDays className="h-3.5 w-3.5" />
              {dateLabel(scope.from || query.from)} – {dateLabel(scope.to || query.to)}
              <span>· Asia/Dhaka (UTC+6)</span>
            </p>
          </div>
          <div className="space-y-1 sm:text-right">
            <Button
              onClick={download}
              disabled={exporting || !total}
              className="gap-2 bg-indigo-600 text-white hover:bg-indigo-700"
            >
              {exporting ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {exporting ? 'Preparing XLSX…' : 'Export XLSX'}
            </Button>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              All matching referrals across every page
            </p>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {error && (
            <p role="alert" className="m-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
              {error}
            </p>
          )}
          {exporting && (
            <p role="status" className="px-5 pt-4 text-sm text-indigo-600 dark:text-indigo-400">
              Preparing your referral workbook…
            </p>
          )}
          {!items.length ? (
            <div className="p-12 text-center text-sm text-slate-500">
              No referral records match these dates and filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1200px] text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50/80 text-[11px] uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
                  <tr>
                    {isCommissions
                      ? [
                          'Date / Time',
                          'Type / Event',
                          'Referrer (Beneficiary)',
                          'Referrer Payer',
                          'Referred Player (Buyer)',
                          'Price / Paid',
                          'Commission',
                          'Status',
                        ].map(label => (
                          <th key={label} className="px-5 py-4 font-semibold">
                            {label}
                          </th>
                        ))
                      : [
                          'Date / Time',
                          'Referrer Player',
                          'Referrer Payer',
                          'Referred Player',
                          'Referral Code',
                          'Bonus XP',
                          'Purchases',
                          'Commission',
                          'Status',
                        ].map(label => (
                          <th key={label} className="px-5 py-4 font-semibold">
                            {label}
                          </th>
                        ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {items.map(row => {
                    const statusKey = String(row.status || '').toUpperCase()
                    const [statusText, statusBadgeColor] =
                       statuses[statusKey] || [row.status || 'Unknown', 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-400']

                    if (isCommissions) {
                      return (
                        <tr key={row.id} className="transition-colors hover:bg-indigo-50/40 dark:hover:bg-slate-800/40">
                          {/* Date / Time */}
                          <td className="whitespace-nowrap px-5 py-5 text-xs text-slate-600 dark:text-slate-400">
                            {dateLabel(row.date)}
                          </td>
                          {/* Type / Event */}
                          <td className="px-5 py-5">
                            <p className="max-w-48 font-semibold text-slate-800 dark:text-slate-200">
                              {row.event_name || 'Tournament Entry'}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {row.commission_type === 'subscription' ? 'Subscription' : 'Tournament Entry'}
                              {row.event_id ? ` · Event ID ${row.event_id}` : ''}
                            </p>
                          </td>
                          {/* Referrer */}
                          <td className="px-5 py-5">
                            <div className="space-y-1">
                              <PlayerCell
                                id={row.referrer_id}
                                name={row.referrer_name}
                                msisdn={row.referrer_msisdn}
                                avatarImg={row.referrer_avatar_img}
                                avatarId={row.referrer_avatar_id}
                                color="violet"
                              />
                              {row.referrer_is_subscribed && (
                                <span className="inline-block rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                                  Subscribed
                                </span>
                              )}
                            </div>
                          </td>
                          {/* Referrer Payer */}
                          <td className="whitespace-nowrap px-5 py-5">
                            <span className="whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">
                              {formatPhone(row.referrer_payer)}
                            </span>
                          </td>
                          {/* Referred / Buyer */}
                          <td className="px-5 py-5">
                            <PlayerCell
                              id={row.buyer_id}
                              name={row.buyer_name}
                              msisdn={row.buyer_msisdn}
                              avatarImg={row.buyer_avatar_img}
                              avatarId={row.buyer_avatar_id}
                              color="emerald"
                            />
                          </td>
                          {/* Price / Paid */}
                          <td className="whitespace-nowrap px-5 py-5">
                            <p className="font-semibold text-slate-800 dark:text-slate-200">
                              {formatMetricValue(
                                row.price_paid != null ? Number(row.price_paid) * 100 : null,
                                'money'
                              )}
                            </p>
                            {row.base_price != null && Number(row.base_price) !== Number(row.price_paid) && (
                              <p className="mt-0.5 text-[11px] text-slate-400 line-through">
                                Regular: {formatMetricValue(Number(row.base_price) * 100, 'money')}
                              </p>
                            )}
                          </td>
                          {/* Commission */}
                          <td className="whitespace-nowrap px-5 py-5">
                            <p className="font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                              {formatMetricValue(
                                row.commission_amount != null ? Number(row.commission_amount) * 100 : null,
                                'money'
                              )}
                            </p>
                          </td>
                          {/* Status */}
                          <td className="px-5 py-5">
                            <Badge variant="outline" className={statusBadgeColor}>
                              {statusText}
                            </Badge>
                          </td>
                        </tr>
                      )
                    }

                    // Relationships view
                    return (
                      <tr key={row.id} className="transition-colors hover:bg-indigo-50/40 dark:hover:bg-slate-800/40">
                        {/* Date / Time */}
                        <td className="whitespace-nowrap px-5 py-5 text-xs text-slate-600 dark:text-slate-400">
                          {dateLabel(row.date)}
                        </td>
                        {/* Referrer Player */}
                        <td className="px-5 py-5">
                          <PlayerCell
                            id={row.referrer_id}
                            name={row.referrer_name}
                            msisdn={row.referrer_msisdn}
                            avatarImg={row.referrer_avatar_img}
                            avatarId={row.referrer_avatar_id}
                            color="violet"
                          />
                        </td>
                        {/* Referrer Payer */}
                        <td className="whitespace-nowrap px-5 py-5">
                          <span className="whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">
                            {formatPhone(row.referrer_payer)}
                          </span>
                        </td>
                        {/* Referred Player */}
                        <td className="px-5 py-5">
                          <PlayerCell
                            id={row.buyer_id}
                            name={row.buyer_name}
                            msisdn={row.buyer_msisdn}
                            avatarImg={row.buyer_avatar_img}
                            avatarId={row.buyer_avatar_id}
                            color="emerald"
                          />
                        </td>
                        {/* Referral Code */}
                        <td className="px-5 py-5">
                          <span className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">
                            {row.referral_code || '—'}
                          </span>
                        </td>
                        {/* Bonus XP */}
                        <td className="whitespace-nowrap px-5 py-5">
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700 dark:bg-amber-950/60 dark:text-amber-400">
                            <Zap className="h-3 w-3 fill-amber-500" />+{row.bonus_xp || 50} XP
                          </span>
                        </td>
                        {/* Tournament Purchases */}
                        <td className="whitespace-nowrap px-5 py-5">
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                            <ShoppingBag className="h-3.5 w-3.5 text-slate-400" />
                            {row.events_purchased || 0} events
                          </span>
                        </td>
                        {/* Commission */}
                        <td className="whitespace-nowrap px-5 py-5">
                          <p className="font-semibold text-slate-800 dark:text-slate-200">
                            {formatMetricValue(
                              row.commission_amount != null ? Number(row.commission_amount) * 100 : null,
                              'money'
                            )}
                          </p>
                        </td>
                        {/* Status */}
                        <td className="px-5 py-5">
                          <Badge variant="outline" className={statusBadgeColor}>
                            {statusText}
                          </Badge>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            Showing {items.length.toLocaleString()} of {total.toLocaleString()} referral records ·
            Player names, avatars, phone numbers, and payer wallets are verified from official database records.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
