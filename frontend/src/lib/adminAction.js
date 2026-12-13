'use server'

import { cookies } from 'next/headers'
import { revalidatePath, updateTag } from 'next/cache'
import { CATALOG_TAG } from './eventCatalog'
import { readAnalyticsResponse } from './analyticsResponse'

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:5011'

async function getAdminHeaders() {
  const headers = {
    'Content-Type': 'application/json',
  }
  try {
    const co = await cookies()
    const adminToken = co.get('quizard_admin_token')?.value
    const userToken = co.get('auth_token')?.value
    const token = adminToken || userToken
    if (token) {
      headers['Authorization'] = `Token ${token}`
    }
  } catch {
    // When called during static build analysis, ignore missing cookie context
  }
  return headers
}

export async function adminLogin({ username, password }) {
  try {
    const res = await fetch(`${BASE_URL}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: username?.trim(), password }),
      cache: 'no-store',
    })
    const data = await res.json()
    if (!res.ok || !data?.token) return { success: false, error: data?.error || 'Invalid admin credentials.' }

    const co = await cookies()
    co.set('quizard_admin_token', data.token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    })
    co.set('quizard_admin_user', data.user?.username || username?.trim() || 'admin', {
      httpOnly: false,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    })
    return { success: true, username: data.user?.username || username?.trim() }
  } catch (err) {
    return { success: false, error: err.message || 'Unable to reach authentication service.' }
  }
}

export async function adminLogout() {
  const co = await cookies()
  co.delete('quizard_admin_token')
  co.delete('quizard_admin_user')
  revalidatePath('/admin')
  return { success: true }
}

export async function getAdminSession() {
  try {
    const co = await cookies()
    const token = co.get('quizard_admin_token')?.value
    const username = co.get('quizard_admin_user')?.value || 'admin'
    const isAuthenticated = Boolean(token && /^[a-f0-9]{40}$/i.test(token))
    return {
      isAuthenticated,
      username: isAuthenticated ? username : null,
    }
  } catch {
    return { isAuthenticated: false, username: null }
  }
}

export async function getAdminOverview() {
  try {
    const headers = await getAdminHeaders()
    const res = await fetch(`${BASE_URL}/api/admin/overview`, {
      method: 'GET',
      headers,
      cache: 'no-store',
    })
    if (!res.ok) {
      return { error: `Failed to fetch overview: ${res.statusText}`, status: res.status }
    }
    return await res.json()
  } catch (err) {
    console.error('[adminAction] getAdminOverview error:', err)
    return { error: err.message || 'Network error' }
  }
}

export async function getAdminContent({ status = '', category = '', search = '', page = 1, pageSize = 20 } = {}) {
  try {
    const headers = await getAdminHeaders()
    const params = new URLSearchParams()
    if (status) params.set('status', status)
    if (category) params.set('category', category)
    if (search) params.set('search', search)
    params.set('page', String(page))
    params.set('pageSize', String(pageSize))
    const res = await fetch(`${BASE_URL}/api/v1/admin/content?${params}`, { headers, cache: 'no-store' })
    const data = await res.json()
    return res.ok ? data : { error: data?.error || `Failed to fetch content: ${res.statusText}` }
  } catch (err) { return { error: err.message || 'Network error' } }
}

export async function filterAdminContent(filters) {
  return getAdminContent(filters)
}

export async function getAdminContentAuthoringResources() {
  try {
    const headers = await getAdminHeaders()
    const res = await fetch(`${BASE_URL}/api/v1/admin/content/generation/resources`, { headers, cache: 'no-store' })
    const data = await res.json()
    return res.ok ? data : { error: data?.error || `Failed to fetch story-authoring resources: ${res.status}` }
  } catch (err) { return { error: err.message || 'Network error' } }
}

export async function prepareAdminSourceAsset(id) {
  try {
    const headers = await getAdminHeaders()
    const res = await fetch(`${BASE_URL}/api/v1/admin/content/source-assets/${id}/extract`, {
      method: 'POST', headers, cache: 'no-store',
    })
    const data = await res.json()
    return res.ok ? data : { error: data?.error || `Could not prepare PDF text: ${res.status}` }
  } catch (err) { return { error: err.message || 'Could not reach the content service.' } }
}

export async function generateAdminStory(payload) {
  try {
    const headers = await getAdminHeaders()
    const res = await fetch(`${BASE_URL}/api/v1/admin/content/generation`, {
      method: 'POST', headers, body: JSON.stringify(payload), cache: 'no-store',
    })
    const data = await res.json()
    return res.ok ? data : { error: data?.error || 'Story generation failed.', code: data?.code }
  } catch (err) { return { error: err.message || 'Network error' } }
}

export async function getNextAdminContentTopic(categorySlug) {
  try {
    const headers = await getAdminHeaders()
    const res = await fetch(`${BASE_URL}/api/v1/admin/content/generation/topics/next`, {
      method: 'POST', headers, body: JSON.stringify({ category_slug: categorySlug }), cache: 'no-store',
    })
    const data = await res.json()
    return res.ok ? data : { error: data?.error || 'Could not assign an unwritten topic.' }
  } catch (err) { return { error: err.message || 'Network error' } }
}

export async function getAdminGenerationSession(id) {
  try {
    const headers = await getAdminHeaders()
    const res = await fetch(`${BASE_URL}/api/v1/admin/content/generation/sessions/${encodeURIComponent(id)}`, { headers, cache: 'no-store' })
    const data = await res.json()
    return res.ok ? data : { error: data?.error || 'Could not load generation history.' }
  } catch (err) { return { error: err.message || 'Network error' } }
}

export async function uploadAdminContent(payload) {
  try {
    const headers = await getAdminHeaders()
    const res = await fetch(`${BASE_URL}/api/v1/admin/content`, { method: 'POST', headers, body: JSON.stringify(payload), cache: 'no-store' })
    const data = await res.json()
    if (!res.ok) return { error: data?.error || 'Content validation failed.', errors: data?.errors || [] }
    revalidatePath('/')
    revalidatePath('/admin/content')
    return data
  } catch (err) { return { error: err.message || 'Network error' } }
}

export async function saveAdminContentEdits(id, payload) {
  try {
    const headers = await getAdminHeaders()
    const res = await fetch(`${BASE_URL}/api/v1/admin/content/${id}`, { method: 'PUT', headers, body: JSON.stringify(payload), cache: 'no-store' })
    const data = await res.json()
    if (!res.ok) return { error: data?.error || 'Content validation failed.', errors: data?.errors || [] }
    revalidatePath('/admin/content')
    revalidatePath('/')
    return data
  } catch (err) { return { error: err.message || 'Network error' } }
}

export async function updateAdminContentStatus(id, action) {
  try {
    const headers = await getAdminHeaders()
    const res = await fetch(`${BASE_URL}/api/v1/admin/content/${id}/${action}`, { method: 'POST', headers, cache: 'no-store' })
    const data = await res.json()
    if (!res.ok) return { error: data?.error || 'Could not update content.' }
    revalidatePath('/admin/content')
    revalidatePath('/')
    return data
  } catch (err) { return { error: err.message || 'Network error' } }
}

export async function deleteAdminContent(id) {
  try {
    const headers = await getAdminHeaders()
    const res = await fetch(`${BASE_URL}/api/v1/admin/content/${id}`, { method: 'DELETE', headers, cache: 'no-store' })
    const data = await res.json()
    if (!res.ok) return { error: data?.error || 'Could not delete content.' }
    revalidatePath('/admin/content')
    revalidatePath('/')
    revalidatePath(`/content/${encodeURIComponent(data.slug)}`)
    return data
  } catch (err) { return { error: err.message || 'Network error' } }
}

export async function getAdminRules({ portalId = 15 } = {}) {
  try {
    const headers = await getAdminHeaders()
    const res = await fetch(`${BASE_URL}/api/admin/rules?portalId=${portalId}`, { headers, cache: 'no-store' })
    const data = await res.json()
    return res.ok ? data : { error: data?.error || `Failed to fetch rules: ${res.statusText}` }
  } catch (err) {
    return { error: err.message || 'Network error' }
  }
}

export async function updateAdminRule(id, payload, portalId = 15) {
  try {
    const headers = await getAdminHeaders()
    const res = await fetch(`${BASE_URL}/api/admin/rules/${id}?portalId=${portalId}`, {
      method: 'PUT', headers, body: JSON.stringify(payload), cache: 'no-store',
    })
    const data = await res.json()
    if (!res.ok) return { error: data?.error || `Failed to update rule: ${res.statusText}` }
    updateTag(CATALOG_TAG)
    revalidatePath('/', 'layout')
    revalidatePath('/admin/rules')
    revalidatePath('/tournaments')
    revalidatePath('/quiz')
    return data
  } catch (err) {
    return { error: err.message || 'Network error' }
  }
}


export async function getAnalyticsEvents({ from, to, eventName, operatorName, campaignId, vendorId, portalId, search, page = 1, pageSize = 100 } = {}) {
  try {
    const headers = await getAdminHeaders()
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
    for (const [key, value] of Object.entries({ from, to, eventName, operatorName, campaignId, vendorId, portalId, search })) {
      if (value !== undefined && value !== null && value !== '') params.set(key, String(value))
    }
    const res = await fetch(`${BASE_URL}/api/admin/analytics/events?${params}`, { headers, cache: 'no-store' })
    const data = await res.json()
    return res.ok ? data : { error: data?.error || `Analytics request failed: ${res.status}` }
  } catch (err) {
    return { error: err.message || 'Network error' }
  }
}

export async function getContentAnalytics({ category, limit = 20 } = {}) {
  try {
    const headers = await getAdminHeaders()
    const params = new URLSearchParams()
    if (category) params.append('category', category)
    if (limit) params.append('limit', String(limit))
    const res = await fetch(`${BASE_URL}/api/admin/analytics/content?${params}`, { headers, cache: 'no-store' })
    const data = await res.json()
    return res.ok ? data : { error: data?.error || `Content analytics request failed: ${res.status}` }
  } catch (err) {
    return { error: err.message || 'Network error' }
  }
}

export async function getUserAnalytics({ page = 1, limit = 10, search = '', band = '', subscription = '', sortBy = 'rating', sortOrder = 'desc' } = {}) {
  try {
    const headers = await getAdminHeaders()
    const params = new URLSearchParams()
    if (page) params.append('page', String(page))
    if (limit) params.append('limit', String(limit))
    if (search) params.append('search', search.trim())
    if (band && band !== 'all') params.append('band', band)
    if (subscription && subscription !== 'all') params.append('subscription', subscription)
    if (sortBy) params.append('sort_by', sortBy)
    if (sortOrder) params.append('sort_order', sortOrder)

    const res = await fetch(`${BASE_URL}/api/admin/analytics/users?${params}`, { headers, cache: 'no-store', signal: AbortSignal.timeout(25000) })
    return await readAnalyticsResponse(res)
  } catch (err) {
    console.error('Admin user analytics request failed', { code: err.cause?.code || err.code || 'FETCH_FAILED' })
    return { error: 'Unable to reach the analytics service. Please retry.' }
  }
}

export async function getUserAnalyticsDetail(userId, { tab = 'all', page = 1, limit = 50 } = {}) {
  try {
    const headers = await getAdminHeaders()
    const params = new URLSearchParams({tab, page: String(page), limit: String(limit)})
    const res = await fetch(`${BASE_URL}/api/admin/analytics/users/${userId}?${params}`, { headers, cache: 'no-store', signal: AbortSignal.timeout(15000) })
    const data = await res.json()
    return res.ok ? data : { error: data?.error || `User detail request failed: ${res.status}` }
  } catch (err) {
    console.error('Admin user analytics request failed', { code: err.cause?.code || err.code || 'FETCH_FAILED' })
    return { error: 'Unable to reach the analytics service. Please retry.' }
  }
}

export async function getUnifiedAnalyticsReport(reportPath = 'overview', filters = {}) {
  try {
    const headers = await getAdminHeaders()
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== null && value !== '') {
        params.set(key, String(value))
      }
    }
    const cleanPath = reportPath.startsWith('/') ? reportPath.slice(1) : reportPath
    const res = await fetch(`${BASE_URL}/api/admin/analytics/report/${cleanPath}?${params}`, { headers, cache: 'no-store', signal: AbortSignal.timeout(50000) })
    return await readAnalyticsResponse(res)
  } catch (err) {
    return { error: ['TimeoutError', 'AbortError'].includes(err?.name) ? 'The report took too long to generate. Choose a shorter date range or retry.' : 'Could not reach the analytics service. Please retry.' }
  }
}

let metadataCache = null
let metadataExpires = 0

export async function getAnalyticsMetadata() {
  if (metadataCache && Date.now() < metadataExpires) {
    return metadataCache
  }
  try {
    const headers = await getAdminHeaders()
    const res = await fetch(`${BASE_URL}/api/admin/analytics/metadata`, { headers, cache: 'no-store', signal: AbortSignal.timeout(10000) })
    const data = await readAnalyticsResponse(res)
    if (!data.error) {
      metadataCache = data
      metadataExpires = Date.now() + 300000
    }
    return data
  } catch (err) {
    return metadataCache || { error: err.message || 'Network error' }
  }
}

export async function sendDailyRevenueReportEmailAction(dateOrOpts, recipients, eventId) {
  try {
    const headers = await getAdminHeaders()
    const payload = typeof dateOrOpts === 'object' && dateOrOpts !== null
      ? dateOrOpts
      : { date: dateOrOpts, recipients, event_id: eventId }

    const res = await fetch(`${BASE_URL}/api/admin/analytics/revenue/send-email`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      cache: 'no-store',
    })
    const data = await res.json()
    if (!res.ok) return { success: false, error: data?.error || 'Failed to send revenue report email.' }
    return data
  } catch (err) {
    return { success: false, error: err.message || 'Network error' }
  }
}

export async function getDailyRevenueReportAction(dateOrOpts, eventId, portal, toDate) {
  try {
    const headers = await getAdminHeaders()
    const params = new URLSearchParams()

    if (typeof dateOrOpts === 'object' && dateOrOpts !== null) {
      if (dateOrOpts.date) params.set('date', dateOrOpts.date)
      if (dateOrOpts.from) params.set('from', dateOrOpts.from)
      if (dateOrOpts.to) params.set('to', dateOrOpts.to)
      if (dateOrOpts.portal) params.set('portal', String(dateOrOpts.portal))
      if (dateOrOpts.eventId || dateOrOpts.event_id) {
        params.set('event_id', String(dateOrOpts.eventId || dateOrOpts.event_id))
      }
    } else {
      if (dateOrOpts) params.set('date', dateOrOpts)
      if (eventId) params.set('event_id', String(eventId))
      if (portal) params.set('portal', String(portal))
      if (toDate) params.set('to', toDate)
    }

    const res = await fetch(`${BASE_URL}/api/admin/analytics/revenue/daily?${params}`, {
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(25000),
    })
    const data = await res.json()
    return res.ok ? data : { error: data?.error || 'Failed to fetch daily revenue report' }
  } catch (err) {
    return { error: err.message || 'Network error' }
  }
}

export async function getRevenueVerifyDetailsAction(opts = {}) {
  try {
    const headers = await getAdminHeaders()
    const params = new URLSearchParams()
    if (opts.portal) params.set('portal', String(opts.portal))
    if (opts.from) params.set('from', opts.from)
    if (opts.to) params.set('to', opts.to)
    if (opts.date) params.set('date', opts.date)
    if (opts.page) params.set('page', String(opts.page))
    if (opts.limit) params.set('limit', String(opts.limit))
    if (opts.search || opts.q) params.set('q', (opts.search || opts.q).trim())

    const res = await fetch(`${BASE_URL}/api/admin/analytics/revenue/verify-details?${params}`, {
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(30000),
    })
    const data = await res.json()
    return res.ok ? data : { error: data?.error || 'Failed to fetch revenue verification details' }
  } catch (err) {
    return { error: err.message || 'Network error' }
  }
}

export async function getAdminQuestions({ status = '', categoryId = null, eventId = null, level = '', search = '', page = 1, pageSize = 20 } = {}) {
  try {
    const headers = await getAdminHeaders()
    const params = new URLSearchParams()
    if (status) params.append('status', status)
    if (categoryId) params.append('categoryId', categoryId.toString())
    if (eventId) params.append('eventId', eventId.toString())
    if (level) params.append('level', level.toString())
    if (search) params.append('search', search)
    params.append('page', page.toString())
    params.append('pageSize', pageSize.toString())

    const res = await fetch(`${BASE_URL}/api/admin/questions?${params.toString()}`, {
      method: 'GET',
      headers,
      cache: 'no-store',
    })
    if (!res.ok) {
      return { error: `Failed to fetch questions: ${res.statusText}`, status: res.status }
    }
    return await res.json()
  } catch (err) {
    console.error('[adminAction] getAdminQuestions error:', err)
    return { error: err.message || 'Network error' }
  }
}

export async function getAdminQuestionCategories() {
  try {
    const headers = await getAdminHeaders()
    const res = await fetch(`${BASE_URL}/api/admin/question-categories`, { headers, cache: 'no-store' })
    const data = await res.json()
    return res.ok ? data : { error: data?.error || `Failed to fetch categories: ${res.status}` }
  } catch (err) {
    return { error: err.message || 'Network error' }
  }
}

export async function createAdminQuestion(questionData) {
  try {
    const headers = await getAdminHeaders()
    const res = await fetch(`${BASE_URL}/api/admin/questions`, {
      method: 'POST',
      headers,
      body: JSON.stringify(questionData),
    })
    const data = await res.json()
    if (!res.ok) {
      return { error: data?.error || `Failed to create question: ${res.statusText}`, status: res.status }
    }
    revalidatePath('/admin')
    revalidatePath('/admin/questions')
    revalidatePath('/admin/audit')
    return { success: true, question: data }
  } catch (err) {
    console.error('[adminAction] createAdminQuestion error:', err)
    return { error: err.message || 'Network error' }
  }
}

export async function bulkCreateAdminQuestions(questions) {
  try {
    const headers = await getAdminHeaders()
    const res = await fetch(`${BASE_URL}/api/admin/questions/bulk`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ questions }),
    })
    const data = await res.json()
    if (!res.ok) {
      return {
        error: data?.error || `Bulk upload failed: ${res.statusText}`,
        status: res.status,
        rowErrors: data?.rowErrors,
        totalErrors: data?.totalErrors,
      }
    }
    revalidatePath('/admin')
    revalidatePath('/admin/questions')
    revalidatePath('/admin/audit')
    return { success: true, result: data }
  } catch (err) {
    console.error('[adminAction] bulkCreateAdminQuestions error:', err)
    return { error: err.message || 'Network error' }
  }
}

export async function bulkModerateAdminQuestions({ action, filters }) {
  try {
    const headers = await getAdminHeaders()
    const res = await fetch(`${BASE_URL}/api/admin/questions/bulk-action`, {
      method: 'POST', headers, body: JSON.stringify({ action, ...filters }),
    })
    const data = await res.json()
    if (!res.ok) return { error: data?.error || `Bulk action failed: ${res.statusText}`, status: res.status }
    revalidatePath('/admin')
    revalidatePath('/admin/questions')
    revalidatePath('/admin/audit')
    return { success: true, ...data }
  } catch (err) {
    return { error: err.message || 'Network error' }
  }
}

export async function updateAdminQuestionStatus(id, newStatus) {
  try {
    const headers = await getAdminHeaders()
    const res = await fetch(`${BASE_URL}/api/admin/questions/${id}/status`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ status: newStatus }),
    })
    const data = await res.json()
    if (!res.ok) {
      return { error: data?.error || `Failed to update status: ${res.statusText}`, status: res.status }
    }
    revalidatePath('/admin')
    revalidatePath('/admin/questions')
    revalidatePath('/admin/audit')
    return { success: true, question: data }
  } catch (err) {
    console.error('[adminAction] updateAdminQuestionStatus error:', err)
    return { error: err.message || 'Network error' }
  }
}

export async function updateAdminQuestion(id, questionData) {
  try {
    const headers = await getAdminHeaders()
    const res = await fetch(`${BASE_URL}/api/admin/questions/${id}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify(questionData),
    })
    const data = await res.json()
    if (!res.ok) return { error: data?.error || `Failed to update question: ${res.statusText}`, status: res.status }
    revalidatePath('/admin')
    revalidatePath('/admin/questions')
    revalidatePath('/admin/audit')
    return { success: true, question: data }
  } catch (err) {
    console.error('[adminAction] updateAdminQuestion error:', err)
    return { error: err.message || 'Network error' }
  }
}

export async function deleteAdminQuestion(id) {
  try {
    const headers = await getAdminHeaders()
    const res = await fetch(`${BASE_URL}/api/admin/questions/${id}`, {
      method: 'DELETE',
      headers,
    })
    if (!res.ok) {
      return { error: `Failed to delete question: ${res.statusText}`, status: res.status }
    }
    revalidatePath('/admin')
    revalidatePath('/admin/questions')
    revalidatePath('/admin/audit')
    return { success: true }
  } catch (err) {
    console.error('[adminAction] deleteAdminQuestion error:', err)
    return { error: err.message || 'Network error' }
  }
}

export async function getAdminWinners({ type = 'daily', eventId = null, status = null, date = null, portalId = null, page = 1, pageSize = 20 } = {}) {
  try {
    const headers = await getAdminHeaders()
    const params = new URLSearchParams()
    params.append('type', type)
    if (eventId) params.append('eventId', eventId.toString())
    if (date) params.append('date', date)
    if (portalId) params.append('portalId', portalId.toString())
    if (status !== null && status !== undefined && status !== '') params.append('status', status.toString())
    params.append('page', page.toString())
    params.append('pageSize', pageSize.toString())

    const res = await fetch(`${BASE_URL}/api/admin/winners?${params.toString()}`, {
      method: 'GET',
      headers,
      cache: 'no-store',
    })
    if (!res.ok) {
      return { error: `Failed to fetch winners: ${res.statusText}`, status: res.status }
    }
    return await res.json()
  } catch (err) {
    console.error('[adminAction] getAdminWinners error:', err)
    return { error: err.message || 'Network error' }
  }
}

export async function processDailyWinners({ date, eventIds = [34, 75, 149, 150], portalId = 15, limit = 50 } = {}) {
  try {
    const headers = await getAdminHeaders()
    const res = await fetch(`${BASE_URL}/api/admin/daily-winners/process`, {
      method: 'POST', headers, body: JSON.stringify({ date, event_ids: eventIds, portal_id: portalId, limit }), cache: 'no-store',
    })
    const data = await res.json()
    if (!res.ok) return { error: data?.error || `Daily winner job failed: ${res.statusText}`, status: res.status }
    revalidatePath('/admin/winners')
    return data
  } catch (err) {
    return { error: err.message || 'Network error' }
  }
}

export async function processWeeklyWinners({ weekStartDate, weekEndDate, eventIds = [75, 149, 150], portalId = 15, limit = 50 } = {}) {
  try {
    const headers = await getAdminHeaders()
    const res = await fetch(`${BASE_URL}/api/admin/weekly-winners/process`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ week_start_date: weekStartDate, week_end_date: weekEndDate, event_ids: eventIds, portal_id: portalId, limit }),
      cache: 'no-store',
    })
    const data = await res.json()
    if (!res.ok) return { error: data?.error || `Weekly winner job failed: ${res.statusText}`, status: res.status }
    revalidatePath('/admin/winners')
    return data
  } catch (err) {
    return { error: err.message || 'Network error' }
  }
}

export async function updateAdminWinnerStatus(type, id, newStatus, payoutAmount) {
  try {
    const headers = await getAdminHeaders()
    const res = await fetch(`${BASE_URL}/api/admin/winners/${type}/${id}/status`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ status: newStatus, ...(newStatus === 3 ? { payout_amount: payoutAmount } : {}) }),
    })
    const data = await res.json()
    if (!res.ok) {
      return { error: data?.error || `Failed to update winner: ${res.statusText}`, status: res.status }
    }
    revalidatePath('/admin')
    revalidatePath('/admin/winners')
    return { success: true, result: data }
  } catch (err) {
    console.error('[adminAction] updateAdminWinnerStatus error:', err)
    return { error: err.message || 'Network error' }
  }
}

export async function getAdminReferralPayments({ portalId = 15, includeConfirmed = false, date = '', startDate = '', endDate = '' } = {}) {
  try {
    const headers = await getAdminHeaders()
    const params = new URLSearchParams({ portalId: String(portalId), includeConfirmed: String(includeConfirmed) })
    if (date) params.set('date', date)
    if (startDate) params.set('startDate', startDate)
    if (endDate) params.set('endDate', endDate)
    const res = await fetch(`${BASE_URL}/api/admin/referral-payments?${params}`, { method: 'GET', headers, cache: 'no-store' })
    const data = await res.json()
    return res.ok ? data : { error: data?.error || `Failed to fetch referral payments: ${res.statusText}` }
  } catch (err) {
    return { error: err.message || 'Network error' }
  }
}

export async function confirmAdminReferralPayment(id, portalId = 15) {
  try {
    const headers = await getAdminHeaders()
    const res = await fetch(`${BASE_URL}/api/admin/referral-payments/${id}/confirm?portalId=${portalId}`, { method: 'PUT', headers, cache: 'no-store' })
    const data = await res.json()
    if (!res.ok) return { error: data?.error || `Failed to confirm referral payment: ${res.statusText}` }
    revalidatePath('/admin/referral-payments')
    return { success: true, payment: data }
  } catch (err) {
    return { error: err.message || 'Network error' }
  }
}

export async function createAdminRule(payload, portalId = 15) {
  try {
    const headers = await getAdminHeaders()
    const res = await fetch(`${BASE_URL}/api/admin/rules?portalId=${portalId}`, { method: 'POST', headers, body: JSON.stringify(payload), cache: 'no-store' })
    const data = await res.json()
    if (!res.ok) return { error: data.error || 'Could not create tournament.' }
    updateTag(CATALOG_TAG)
    revalidatePath('/', 'layout')
    revalidatePath('/admin/rules')
    return data
  } catch (error) { return { error: error.message || 'Could not create tournament.' } }
}

export async function deleteAdminRule(id, portalId = 15) {
  try {
    const headers = await getAdminHeaders()
    const res = await fetch(`${BASE_URL}/api/admin/rules/${id}?portalId=${portalId}`, {
      method: 'DELETE',
      headers,
      cache: 'no-store',
    })
    const data = await res.json()
    if (!res.ok) return { error: data?.error || `Failed to delete tournament: ${res.statusText}` }
    updateTag(CATALOG_TAG)
    revalidatePath('/', 'layout')
    revalidatePath('/admin/rules')
    revalidatePath('/tournaments')
    revalidatePath('/quiz')
    return data
  } catch (err) {
    return { error: err.message || 'Network error' }
  }
}


export async function reportEmailAction(operation, type = 'revenue', payload = {}) {
  const headers = await getAdminHeaders()
  const report = type === 'campaign' ? 'campaigns' : 'revenue'
  let path = '/api/admin/analytics/email-settings'
  let options = { headers, cache: 'no-store', signal: AbortSignal.timeout(90000) }
  if (operation === 'save') options = { ...options, method: 'PUT', body: JSON.stringify(payload) }
  else if (operation === 'send') {
    path = `/api/admin/analytics/${report}/send-email`
    options = { ...options, method: 'POST', body: JSON.stringify(payload) }
  } else if (operation === 'preview') {
    path = `/api/admin/analytics/${report}/preview-email?${new URLSearchParams({ ...payload.filters, from: payload.from, to: payload.to })}`
  } else if (operation !== 'settings') return { error: 'Unsupported email operation.' }
  try {
    const response = await fetch(`${BASE_URL}${path}`, options)
    if (operation === 'preview' && response.ok) return { html: await response.text() }
    const result = await response.json()
    return response.ok ? result : { error: result.error || 'Unable to process report email.' }
  } catch { return { error: 'Unable to connect to the report email service.' } }
}
