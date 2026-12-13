'use client'

import React, { useState, useEffect } from 'react'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts'

export default function AnalyticsChartCard({
  title,
  description,
  data = [],
  primaryKey = 'value',
  primaryLabel = 'Primary',
  primaryColor = '#8b5cf6',
  secondaryKey = null,
  secondaryLabel = 'Secondary',
  secondaryColor = '#10b981',
  chartType = 'area',
  height = 280,
  unit = '',
  actionSlot = null,
}) {
  const [isMounted, setIsMounted] = useState(false)
  useEffect(() => {
    setIsMounted(true)
  }, [])

  const formatTooltipValue = (val) => {
    if (val === null || val === undefined) return '0'
    if (unit === 'money') {
      return `BDT ${Number(val).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    }
    if (unit === 'percent') {
      return `${Number(val).toFixed(1)}%`
    }
    return Number(val).toLocaleString('en-US')
  }

  const formatYAxis = (val) => {
    if (unit === 'money') {
      if (val >= 1000) return `${(val / 1000).toFixed(1)}k`
      return String(val)
    }
    if (val >= 1000) return `${(val / 1000).toFixed(0)}k`
    return String(val)
  }

  return (
    <Card className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <CardHeader className="flex flex-row items-start justify-between pb-2">
        <div className="space-y-1">
          <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100">{title}</CardTitle>
          {description && <CardDescription className="text-xs text-slate-500">{description}</CardDescription>}
        </div>
        {actionSlot}
      </CardHeader>
      <CardContent className="pt-2">
        {!isMounted || !data || data.length === 0 ? (
          <div style={{ height }} className="grid place-items-center text-xs text-slate-400">
            {isMounted ? 'No trend activity in selected range' : 'Loading chart visual...'}
          </div>
        ) : (
          <div style={{ width: '100%', height }}>
            <ResponsiveContainer width="100%" height="100%">
              {chartType === 'bar' ? (
                <BarChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis
                    dataKey="date"
                    tickLine={false}
                    axisLine={{ stroke: '#e2e8f0' }}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickFormatter={formatYAxis}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'rgba(255, 255, 255, 0.95)',
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.08)',
                      fontSize: '12px',
                    }}
                    formatter={(val, name) => [formatTooltipValue(val), name]}
                  />
                  {secondaryKey && <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />}
                  <Bar dataKey={primaryKey} name={primaryLabel} fill={primaryColor} radius={[6, 6, 0, 0]} />
                  {secondaryKey && (
                    <Bar dataKey={secondaryKey} name={secondaryLabel} fill={secondaryColor} radius={[6, 6, 0, 0]} />
                  )}
                </BarChart>
              ) : chartType === 'line' ? (
                <LineChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis
                    dataKey="date"
                    tickLine={false}
                    axisLine={{ stroke: '#e2e8f0' }}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickFormatter={formatYAxis}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'rgba(255, 255, 255, 0.95)',
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.08)',
                      fontSize: '12px',
                    }}
                    formatter={(val, name) => [formatTooltipValue(val), name]}
                  />
                  {secondaryKey && <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />}
                  <Line
                    type="monotone"
                    dataKey={primaryKey}
                    name={primaryLabel}
                    stroke={primaryColor}
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                    activeDot={{ r: 5 }}
                  />
                  {secondaryKey && (
                    <Line
                      type="monotone"
                      dataKey={secondaryKey}
                      name={secondaryLabel}
                      stroke={secondaryColor}
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                      activeDot={{ r: 5 }}
                    />
                  )}
                </LineChart>
              ) : (
                <AreaChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id={`grad-${primaryColor.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={primaryColor} stopOpacity={0.35} />
                      <stop offset="95%" stopColor={primaryColor} stopOpacity={0.0} />
                    </linearGradient>
                    {secondaryKey && (
                      <linearGradient id={`grad-${secondaryColor.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={secondaryColor} stopOpacity={0.3} />
                        <stop offset="95%" stopColor={secondaryColor} stopOpacity={0.0} />
                      </linearGradient>
                    )}
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis
                    dataKey="date"
                    tickLine={false}
                    axisLine={{ stroke: '#e2e8f0' }}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickFormatter={formatYAxis}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'rgba(255, 255, 255, 0.95)',
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.08)',
                      fontSize: '12px',
                    }}
                    formatter={(val, name) => [formatTooltipValue(val), name]}
                  />
                  {secondaryKey && <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />}
                  <Area
                    type="monotone"
                    dataKey={primaryKey}
                    name={primaryLabel}
                    stroke={primaryColor}
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill={`url(#grad-${primaryColor.replace('#', '')})`}
                  />
                  {secondaryKey && (
                    <Area
                      type="monotone"
                      dataKey={secondaryKey}
                      name={secondaryLabel}
                      stroke={secondaryColor}
                      strokeWidth={2}
                      fillOpacity={1}
                      fill={`url(#grad-${secondaryColor.replace('#', '')})`}
                    />
                  )}
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
