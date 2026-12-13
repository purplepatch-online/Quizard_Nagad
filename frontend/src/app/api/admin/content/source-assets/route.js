import { cookies } from 'next/headers'

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:5011'
const endpoint = `${BASE_URL}/api/v1/admin/content/source-assets`

async function forward(method, url = endpoint, body) {
  const cookieStore = await cookies()
  const token = cookieStore.get('quizard_admin_token')?.value || cookieStore.get('auth_token')?.value
  if (!token) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    const response = await fetch(url, {
      method,
      headers: { Authorization: `Token ${token}` },
      ...(body ? { body } : {}),
      cache: 'no-store',
    })
    const payload = await response.json().catch(() => ({ error: 'Unexpected backend response.' }))
    return Response.json(payload, { status: response.status })
  } catch {
    return Response.json({ error: 'Could not reach the content service.' }, { status: 502 })
  }
}

export async function GET() {
  return forward('GET')
}

export async function POST(request) {
  const contentLength = Number(request.headers.get('content-length') || 0)
  if (contentLength > 202 * 1024 * 1024) return Response.json({ error: 'Upload request exceeds the 200 MB PDF limit.' }, { status: 413 })
  const form = await request.formData()
  if (!(form.get('file') instanceof File)) return Response.json({ error: 'Select a file to upload.' }, { status: 400 })
  return forward('POST', endpoint, form)
}
