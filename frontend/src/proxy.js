import { NextResponse } from 'next/server'

// Content negotiation for the homepage: when a client (typically an LLM crawler
// or answer engine) asks for markdown — either via `Accept: text/markdown` or
// the `?format=md` query param — serve the markdown mirror at /index.md while
// keeping the `/` URL. Normal HTML requests pass straight through. `Vary: Accept`
// is set so CDNs cache each variant separately.
//
// In Next.js 16 this file convention is named `proxy` (formerly `middleware`).
export function proxy(request) {
  const { pathname } = request.nextUrl

  // 1. Admin Authentication Protection
  if (pathname.startsWith('/admin')) {
    const adminToken = request.cookies.get('quizard_admin_token')?.value
    const isLoginPage = pathname === '/admin/login'
    // Backend-issued admin tokens are 40-character hex database tokens.
    // Legacy placeholder cookies must not be treated as authenticated.
    const isAuthenticated = Boolean(adminToken && /^[a-f0-9]{40}$/i.test(adminToken))

    // If on login page and already authenticated, redirect to /admin overview
    if (isLoginPage && isAuthenticated) {
      return NextResponse.redirect(new URL('/admin', request.url))
    }

    // If not authenticated and trying to access admin pages, redirect to /admin/login
    if (!isLoginPage && !isAuthenticated) {
      const loginUrl = new URL('/admin/login', request.url)
      return NextResponse.redirect(loginUrl)
    }

    return NextResponse.next()
  }

  // 2. Content Negotiation for Homepage
  const accept = request.headers.get('accept') || ''
  const wantsMarkdown =
    accept.includes('text/markdown') ||
    request.nextUrl.searchParams.get('format') === 'md'

  if (wantsMarkdown) {
    const url = request.nextUrl.clone()
    url.pathname = '/index.md'
    url.search = ''
    const res = NextResponse.rewrite(url)
    res.headers.set('Vary', 'Accept')
    return res
  }

  const res = NextResponse.next()
  res.headers.set('Vary', 'Accept')
  return res
}

export const config = {
  matcher: ['/', '/admin/:path*'],
}
