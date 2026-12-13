'use client'

import React from 'react'
import MetricCard from './MetricCard'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { CreditCard, Users, UserCheck, RefreshCw } from 'lucide-react'

export default function SubscriptionsAnalyticsTab({ data }) {
  const metrics = data?.metrics || []
  const getMetric = (key) => metrics.find((m) => m.key === key)

  const active = getMetric('active_subscribers')
  const users = getMetric('total_subscriber_accounts')
  const newSubs = getMetric('new_subscribers')
  const repeat = getMetric('repeat_payers')
  const provisional = getMetric('provisional_users')

  const items = data?.items || []

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <MetricCard
          title="Active Subscribers"
          value={active?.value}
          subtext="Current recurring entitlements, including provisional"
          icon={UserCheck}
          theme="emerald"
        />
        <MetricCard
          title="Total Subscriber Accounts"
          value={users?.value}
          subtext="Accounts with subscription history"
          icon={Users}
          theme="purple"
        />
        <MetricCard
          title="New Subscribers"
          value={newSubs?.value}
          subtext="First successful payment observed in range"
          icon={CreditCard}
          theme="indigo"
        />
        <MetricCard
          title="Repeat Payers"
          value={repeat?.value}
          subtext="At least two observed payments in range"
          icon={RefreshCw}
          theme="blue"
        />
        <MetricCard
          title="Provisional Users"
          value={provisional?.value}
          subtext="Registered in range; no successful payment by range end"
          icon={Users}
          theme="amber"
        />
      </div>

      <Card className="rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
            Subscription Service Breakdown
          </CardTitle>
        </CardHeader>
        <CardContent>
          {items.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No subscription cohort items in selected period
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-900 dark:text-slate-100">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500 dark:border-slate-800">
                    <th className="px-4 pb-3 font-semibold">Quiz / billing service</th>
                    <th className="px-4 pb-3 font-semibold">Current offers</th>
                    <th className="px-4 pb-3 text-right font-semibold">Active accounts</th>
                    <th className="px-4 pb-3 text-right font-semibold">New service subscribers</th>
                    <th className="px-4 pb-3 text-right font-semibold">Repeat payers</th>
                    <th className="px-4 pb-3 text-right font-semibold">Records created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {items.map((item, index) => (
                    <tr key={item.service || index} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="max-w-96 px-4 py-3.5">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {item.quizzes || (item.service ? item.service : 'General Subscriptions')}
                        </p>
                        <p className="mt-1 text-[10px] text-slate-500">
                          Quizard · {item.service || 'general'}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700 dark:text-slate-300 font-medium">
                        {item.current_offers || 'Not configured'}
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold text-slate-900 dark:text-slate-100">
                        {Number(item.active_accounts || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-indigo-700 dark:text-indigo-400">
                        {Number(item.new_service_subscribers || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-purple-700 dark:text-purple-400">
                        {Number(item.repeat_payers || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-3.5 text-right font-medium text-slate-800 dark:text-slate-200">
                        {Number(item.new_records || 0).toLocaleString()}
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
