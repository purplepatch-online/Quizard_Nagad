'use client'

import React from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { TrendingUp, TrendingDown } from 'lucide-react'

const THEMES = {
  purple: {
    iconBg: 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300',
    border: 'border-purple-100 hover:border-purple-300',
    accent: 'text-purple-600',
  },
  emerald: {
    iconBg: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
    border: 'border-emerald-100 hover:border-emerald-300',
    accent: 'text-emerald-600',
  },
  blue: {
    iconBg: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
    border: 'border-blue-100 hover:border-blue-300',
    accent: 'text-blue-600',
  },
  amber: {
    iconBg: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
    border: 'border-amber-100 hover:border-amber-300',
    accent: 'text-amber-600',
  },
  rose: {
    iconBg: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
    border: 'border-rose-100 hover:border-rose-300',
    accent: 'text-rose-600',
  },
  indigo: {
    iconBg: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300',
    border: 'border-indigo-100 hover:border-indigo-300',
    accent: 'text-indigo-600',
  },
}

export function formatMetricValue(val, unit) {
  if (val === null || val === undefined) return '—'
  if (unit === 'money') {
    const num = Number(val) / 100
    return `BDT ${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }
  if (unit === 'percent') {
    return `${Number(val).toFixed(1)}%`
  }
  if (unit === 'seconds') {
    return `${Number(val).toFixed(1)}s`
  }
  const n = Number(val)
  if (!Number.isNaN(n) && Number.isFinite(n)) {
    return n.toLocaleString('en-US')
  }
  return String(val)
}

export default function MetricCard({
  title,
  value,
  subtext,
  icon: Icon,
  unit,
  change,
  theme = 'purple',
  badgeText,
}) {
  const selectedTheme = THEMES[theme] || THEMES.purple
  const formattedVal = formatMetricValue(value, unit)

  const isMoney = typeof formattedVal === 'string' && formattedVal.startsWith('BDT ')
  const currencyPrefix = isMoney ? 'BDT' : null
  const displayVal = isMoney ? formattedVal.slice(4) : formattedVal

  return (
    <Card className={`relative overflow-hidden rounded-2xl border transition-all duration-200 shadow-sm hover:shadow-md ${selectedTheme.border} bg-white dark:bg-slate-900`}>
      <CardContent className="p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <span
              className="block truncate text-[11px] font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400"
              title={title}
            >
              {title}
            </span>
            <div className="flex flex-wrap items-baseline gap-1.5">
              {currencyPrefix && (
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 shrink-0">
                  {currencyPrefix}
                </span>
              )}
              <span
                className={`font-black tracking-tight text-slate-900 dark:text-slate-100 truncate ${
                  String(displayVal).length > 8 ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'
                }`}
                title={String(formattedVal)}
              >
                {displayVal}
              </span>
            </div>
          </div>
          {Icon && (
            <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${selectedTheme.iconBg} shadow-inner`}>
              <Icon className="h-5 w-5" />
            </div>
          )}
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          <span
            className="truncate text-xs text-slate-500 dark:text-slate-400"
            title={subtext || 'In reporting window'}
          >
            {subtext || 'In reporting window'}
          </span>

          {change !== undefined && change !== null && (
            <div
              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                change >= 0
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
              }`}
            >
              {change >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
              <span>{Math.abs(change).toFixed(1)}%</span>
            </div>
          )}

          {badgeText && !change && (
            <Badge variant="outline" className="text-[10px] font-semibold shrink-0">
              {badgeText}
            </Badge>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
