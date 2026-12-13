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
  for (const key of ['from', 'to', 'date', 'portal', 'q', 'search']) {
    if (params.has(key)) selected.set(key, params.get(key))
  }

  try {
    const base = process.env.NEXT_PUBLIC_BASE_URL || 'https://cms.quizard.live'
    const response = await fetch(`${base}/api/admin/analytics/revenue/verify-details/export?${selected}`, {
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
        { error: 'The verify details export service returned an invalid file. Please retry.' },
        { status: 502 }
      )
    }

    return new Response(response.body, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition':
          response.headers.get('content-disposition') || 'attachment; filename="revenue-verify-details.xlsx"',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    return Response.json(
      {
        error: ['TimeoutError', 'AbortError'].includes(error?.name)
          ? 'Verify details export timed out. Choose a shorter date range.'
          : 'Unable to download revenue verification details. Please retry.',
      },
      { status: 502 }
    )
  }
}
