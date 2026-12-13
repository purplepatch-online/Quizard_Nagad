'use client'

import React from 'react'
import MetricCard from './MetricCard'
import AnalyticsChartCard from './AnalyticsChartCard'
import PlayerCell from './PlayerCell'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  Gamepad2,
  CheckCircle2,
  XCircle,
  Users,
  Award,
  Target,
  Clock,
} from 'lucide-react'

export default function GameplayAnalyticsTab({ data }) {
  const metrics = data?.metrics || []
  const getMetric = (key) => metrics.find((m) => m.key === key)

  const completed = getMetric('rounds')
  const valid = getMetric('valid')
  const invalid = getMetric('invalid')
  const players = getMetric('players')
  const score = getMetric('average_score')
  const accuracy = getMetric('accuracy')
  const duration = getMetric('duration')

  const series = (data?.series || []).map((s) => ({
    date: s.date,
    value: Number(s.value || 0),
    secondary: Number(s.secondary || 0),
  }))

  const rounds = data?.items || []

  return (
    <div className="space-y-6">
      {/* Gameplay KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          title="Completed Attempts"
          value={completed?.value}
          subtext="Total gameplay sessions submitted"
          icon={Gamepad2}
          theme="purple"
          change={completed?.change}
        />
        <MetricCard
          title="Valid Completed Rounds"
          value={valid?.value}
          subtext="Eligible for scores and ranking"
          icon={CheckCircle2}
          theme="emerald"
        />
        <MetricCard
          title="Invalid / Incomplete"
          value={invalid?.value}
          subtext="Timed out or abandoned"
          icon={XCircle}
          theme="rose"
        />
        <MetricCard
          title="Unique Active Players"
          value={players?.value}
          subtext="Individual participants"
          icon={Users}
          theme="blue"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard
          title="Average Round Score"
          value={score?.value}
          subtext="Average correct answers"
          icon={Award}
          theme="indigo"
        />
        <MetricCard
          title="Player Accuracy"
          value={accuracy?.value}
          unit="percent"
          subtext="Correct / answered question ratio"
          icon={Target}
          theme="amber"
        />
        <MetricCard
          title="Average Duration"
          value={duration?.value}
          unit="seconds"
          subtext="Average seconds per completed round"
          icon={Clock}
          theme="blue"
        />
      </div>

      {/* Rounds Chart */}
      <AnalyticsChartCard
        title="Completed Rounds Activity"
        description="Daily completed tournament rounds and distinct active players"
        data={series}
        primaryKey="value"
        primaryLabel="Valid Rounds"
        primaryColor="#8b5cf6"
        secondaryKey="secondary"
        secondaryLabel="Active Players"
        secondaryColor="#3b82f6"
        chartType="area"
        height={280}
      />

      {/* Gameplay Rounds Audit Table */}
      <Card className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
            Recent Completed Rounds ({rounds.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {rounds.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No quiz rounds recorded in this period
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500 dark:border-slate-800">
                    <th className="pb-2.5 font-bold">Date</th>
                    <th className="pb-2.5 font-bold">Quiz</th>
                    <th className="pb-2.5 font-bold">Player</th>
                    <th className="pb-2.5 font-bold">Round</th>
                    <th className="pb-2.5 font-bold">Score</th>
                    <th className="pb-2.5 font-bold">Accuracy</th>
                    <th className="pb-2.5 font-bold">Duration</th>
                    <th className="pb-2.5 font-bold text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {rounds.map((r, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 font-mono text-slate-600 dark:text-slate-400">
                        {r.date || '—'}
                      </td>
                      <td className="py-2.5 font-semibold text-slate-800 dark:text-slate-200">
                        {r.quiz || `Event #${r.event_id}`}
                      </td>
                      <td className="py-2.5">
                        <PlayerCell
                          id={r.user_id}
                          name={r.player_name}
                          msisdn={r.player_msisdn}
                          avatarImg={r.player_avatar_img}
                          avatarId={r.player_avatar_id}
                          color="violet"
                        />
                      </td>
                      <td className="py-2.5 text-slate-700 dark:text-slate-300">
                        Round {r.round_number || 1}
                      </td>
                      <td className="py-2.5 font-bold text-purple-700 dark:text-purple-300">
                        {r.score} / {r.question_count || 60}
                      </td>
                      <td className="py-2.5 font-semibold text-slate-700 dark:text-slate-300">
                        {r.accuracy ? `${Number(r.accuracy).toFixed(1)}%` : '—'}
                      </td>
                      <td className="py-2.5 text-slate-600 dark:text-slate-400">
                        {r.time_taken ? `${r.time_taken}s` : '—'}
                      </td>
                      <td className="py-2.5 text-right">
                        <Badge
                          variant="outline"
                          className={
                            r.is_valid
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'border-rose-200 bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                          }
                        >
                          {r.is_valid ? 'Valid' : 'Invalid'}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
