import { cookies } from 'next/headers'
import { readAnalyticsResponse } from '@/lib/analyticsResponse'

export const dynamic = 'force-dynamic'

export async function GET(request) {
  const jar = await cookies()
  const token = jar.get('quizard_admin_token')?.value || jar.get('auth_token')?.value
  if (!token || !/^[a-f0-9]{40}$/i.test(token)) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const params = new URL(request.url).searchParams
  const selected = new URLSearchParams()
  for (const key of ['from', 'to', 'date', 'portal', 'event_id', 'view']) {
    if (params.has(key)) selected.set(key, params.get(key))
  }

  try {
    const base = process.env.NEXT_PUBLIC_BASE_URL || 'https://cms.quizard.live'
    const response = await fetch(`${base}/api/admin/analytics/revenue/export?${selected}`, {
      headers: { Authorization: `Token ${token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(50000),
    })

    if (!response.ok) {
      return Response.json(await readAnalyticsResponse(response), {
        status: response.status,
        headers: { 'Cache-Control': 'private, no-store' },
      })
    }

    if (!response.headers.get('content-type')?.includes('spreadsheetml')) {
      return Response.json(
        { error: 'The revenue export service returned an invalid file. Please retry.' },
        { status: 502 }
      )
    }

    return new Response(response.body, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition':
          response.headers.get('content-disposition') || 'attachment; filename="daily-revenue-report.xlsx"',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    return Response.json(
      {
        error: ['TimeoutError', 'AbortError'].includes(error?.name)
          ? 'Revenue export timed out. Choose a shorter date range.'
          : 'Unable to download daily revenue report. Please retry.',
      },
      { status: 502 }
    )
  }
}
