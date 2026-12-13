import { cookies } from 'next/headers'

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:5011'

export async function DELETE(_request, { params }) {
  const { id } = await params
  if (!/^\d+$/.test(id)) return Response.json({ error: 'Invalid source file id.' }, { status: 400 })
  const cookieStore = await cookies()
  const token = cookieStore.get('quizard_admin_token')?.value || cookieStore.get('auth_token')?.value
  if (!token) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    const response = await fetch(`${BASE_URL}/api/v1/admin/content/source-assets/${id}`, {
      method: 'DELETE', headers: { Authorization: `Token ${token}` }, cache: 'no-store',
    })
    const payload = await response.json().catch(() => ({ error: 'Unexpected backend response.' }))
    return Response.json(payload, { status: response.status })
  } catch {
    return Response.json({ error: 'Could not reach the content service.' }, { status: 502 })
  }
}
