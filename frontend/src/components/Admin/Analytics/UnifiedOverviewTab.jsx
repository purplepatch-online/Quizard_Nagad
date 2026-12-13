'use client'

import React from 'react'
import MetricCard from './MetricCard'
import AnalyticsChartCard from './AnalyticsChartCard'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
  Users,
  UserPlus,
  CreditCard,
  DollarSign,
  Gamepad2,
  CheckCircle2,
  Target,
  ArrowRight,
  TrendingUp,
} from 'lucide-react'

export default function UnifiedOverviewTab({ data, onSelectSection }) {
  const metrics = data?.metrics || []
  const getMetric = (key) => metrics.find((m) => m.key === key)

  const totalUsers = getMetric('total_users')
  const newUsers = getMetric('new_users')
  const newSubscribers=getMetric('new_subscribers')
  const activePlayers = getMetric('active_players')
  const gross = getMetric('gross')
  const net = getMetric('net')
  const validRounds = getMetric('valid')
  const accuracy = getMetric('accuracy')

  const series = (data?.series || []).map((s) => ({
    date: s.date,
    value: Number(s.value || 0),
    secondary: Number(s.secondary || 0),
  }))

  return (
    <div className="space-y-6">
      {/* Primary KPI Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          title="Total Registered Players"
          value={totalUsers?.value}
          subtext="Registered accounts as of the range end"
          icon={Users}
          theme="purple"
          change={totalUsers?.change}
        />
        <MetricCard
          title="New Registrations"
          value={newUsers?.value}
          subtext="New accounts in window"
          icon={UserPlus}
          theme="indigo"
          change={newUsers?.change}
        />
        <MetricCard
          title="Active Quiz Players"
          value={activePlayers?.value}
          subtext="Played in selected period"
          icon={Gamepad2}
          theme="blue"
          change={activePlayers?.change}
        />
        <MetricCard
          title="Verified Gross Collections"
          value={gross?.value}
          unit="money"
          subtext="Verified provider payments"
          icon={DollarSign}
          theme="emerald"
          change={gross?.change}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard title="New Paid Subscribers" value={newSubscribers?.value} subtext="First successful payment observed in range" icon={CreditCard} theme="indigo" />
        <MetricCard
          title="Net Cash Collections"
          value={net?.value}
          unit="money"
          subtext="Gross less verified refunds"
          icon={CreditCard}
          theme="emerald"
        />
        <MetricCard
          title="Valid Completed Rounds"
          value={validRounds?.value}
          subtext="Finished quiz rounds"
          icon={CheckCircle2}
          theme="purple"
        />
        <MetricCard
          title="Average Player Accuracy"
          value={accuracy?.value}
          unit="percent"
          subtext="Correct / question count"
          icon={Target}
          theme="amber"
        />
      </div>

      {/* Main Activity Chart */}
      <AnalyticsChartCard
        title="Player Activity & Gameplay Trend"
        description="Daily active player volume and completed tournament rounds over the reporting window"
        data={series}
        primaryKey="value"
        primaryLabel="Active Players"
        primaryColor="#8b5cf6"
        secondaryKey="secondary"
        secondaryLabel="Valid Quiz Rounds"
        secondaryColor="#10b981"
        chartType="area"
        height={300}
      />

      {/* Domain Navigation Quick Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              <DollarSign className="h-5 w-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">Revenue & Payments</h4>
              <p className="text-xs text-slate-500">Transaction logs, renewals, refunds</p>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center">
            <span className="text-xs font-semibold text-emerald-600">Reconciled Cash Flow</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onSelectSection?.('revenue')}
              className="gap-1 text-xs font-bold text-purple-600 hover:text-purple-700 hover:bg-purple-50"
            >
              View Revenue <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </Card>

        <Card className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300">
              <Gamepad2 className="h-5 w-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">Gameplay Performance</h4>
              <p className="text-xs text-slate-500">Rounds audit, score distributions</p>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center">
            <span className="text-xs font-semibold text-purple-600">Accuracy & Duration</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onSelectSection?.('gameplay')}
              className="gap-1 text-xs font-bold text-purple-600 hover:text-purple-700 hover:bg-purple-50"
            >
              View Gameplay <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </Card>

        <Card className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
              <TrendingUp className="h-5 w-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">Player Retention</h4>
              <p className="text-xs text-slate-500">DAU / WAU return curves</p>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center">
            <span className="text-xs font-semibold text-blue-600">Daily Return Cohorts</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onSelectSection?.('retention')}
              className="gap-1 text-xs font-bold text-purple-600 hover:text-purple-700 hover:bg-purple-50"
            >
              View Retention <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </Card>
      </div>
    </div>
  )
}
