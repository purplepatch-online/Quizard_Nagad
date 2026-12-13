'use client'

import React from 'react'
import MetricCard from './MetricCard'
import AnalyticsChartCard from './AnalyticsChartCard'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { TrendingUp, Users, Calendar, AlertCircle } from 'lucide-react'

export default function RetentionAnalyticsTab({ data }) {
  const metrics = data?.metrics || []
  const getMetric = (key) => metrics.find((m) => m.key === key)

  const unique = getMetric('unique')
  const days = getMetric('days')

  const series = (data?.series || []).map((s) => ({
    date: s.date,
    value: Number(s.value || 0),
    secondary: Number(s.secondary || 0),
  }))

  return (
    <div className="space-y-6">
      {/* Retention Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <MetricCard
          title="Unique Active Players"
          value={unique?.value}
          subtext="Distinct player identities in window"
          icon={Users}
          theme="purple"
        />
        <MetricCard
          title="Total Player-Days"
          value={days?.value}
          subtext="Sum of distinct (player, day) pairs"
          icon={Calendar}
          theme="emerald"
        />
      </div>

      {/* Retention Chart */}
      <AnalyticsChartCard
        title="Daily Active vs Rolling 7-Day Active Players"
        description="Tracks day-to-day engagement versus weekly sticky player base"
        data={series}
        primaryKey="value"
        primaryLabel="Daily Active Players (DAU)"
        primaryColor="#8b5cf6"
        secondaryKey="secondary"
        secondaryLabel="Rolling 7-Day Active (WAU)"
        secondaryColor="#0ea5e9"
        chartType="area"
        height={300}
      />

      <Card className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 dark:border-slate-800 dark:bg-slate-900/60">
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-purple-600 dark:text-purple-400" />
          <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
            <p className="font-bold text-slate-800 dark:text-slate-100">
              Retention Methodology & Authenticity
            </p>
            <p>
              Daily active players are measured strictly through qualifying, verified gameplay submissions in Bangladesh Standard Time. The rolling 7-day metric computes true deduplicated user identities rather than summing daily counts to avoid double-counting repeat players.
            </p>
          </div>
        </div>
      </Card>
    </div>
  )
}
