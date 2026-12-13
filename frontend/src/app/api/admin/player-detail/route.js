import {getUserAnalyticsDetail} from '@/lib/adminAction'
export const dynamic = 'force-dynamic'
export async function GET(request) {
  const params = new URL(request.url).searchParams
  const id = Number(params.get('user_id'))
  if (!Number.isSafeInteger(id) || id < 1) return Response.json({error: 'Invalid user ID'}, {status: 400})
  const data = await getUserAnalyticsDetail(id, {
    tab: params.get('tab') || 'rating', page: params.get('page') || 1, limit: params.get('limit') || 50,
  })
  return Response.json(data, {status: data?.error ? 502 : 200, headers: {'Cache-Control': 'private, no-store'}})
}
