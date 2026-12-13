import AdminNav from '@/components/Admin/AdminNav'
import AdminLayoutUnwrapper from '@/components/Admin/AdminLayoutUnwrapper'
import AdminUserMenu from '@/components/Admin/AdminUserMenu'
import Link from 'next/link'
import { getAdminSession } from '@/lib/adminAction'

export const metadata = {
  title: 'Quizard CMS Admin | Operations Console',
  description:
    'Quizard CMS operations workspace for question authoring, editorial audit pipeline, and financial winner disbursement.',
  robots: { index: false, follow: false },
}

export const dynamic = 'force-dynamic'

export default async function AdminLayout({ children }) {
  const session = await getAdminSession()

  return (
    <div className="admin-root-shell select-text [&_*]:!select-text min-h-screen bg-[#f6f7fb] text-slate-900 flex flex-col font-sans w-full">
      {/* Unwrapper to break out of mobile 430px shell */}
      <AdminLayoutUnwrapper />

      {/* Admin Topbar (only shown when authenticated) */}
      {session.isAuthenticated ? (
        <header className="sticky top-0 z-40 bg-white/95 border-b border-slate-200 backdrop-blur-md w-full">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex min-h-16 items-center justify-between gap-2 py-2 sm:gap-4">
              {/* Brand */}
              <div className="min-w-0 flex-1">
                <Link href="/admin" className="flex min-w-0 items-center gap-2 sm:gap-3 group">
                  <div className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-xl bg-gradient-to-tr from-indigo-600 via-purple-600 to-pink-500 flex items-center justify-center text-white font-black text-xl shadow-lg shadow-indigo-600/30 group-hover:scale-105 transition">
                    Q
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900 flex items-center gap-2 whitespace-nowrap">
                      Quizard CMS
                      <span className="hidden sm:inline-flex text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                        v2.0 Ops
                      </span>
                    </div>
                    <div className="hidden sm:block text-xs text-slate-500">Operations, content & winner audit</div>
                  </div>
                </Link>
              </div>

              {/* Center/Right Meta & Actions */}
              <div className="flex shrink-0 items-center gap-2 sm:gap-3 sm:space-x-1">
                <div className="hidden lg:flex items-center space-x-2 text-xs text-slate-500 bg-slate-50 px-3 py-1.5 rounded-full border border-slate-200">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                  <span>Asia/Dhaka (UTC+6)</span>
                </div>

                <Link
                  href="/"
                  className="hidden sm:inline-flex text-xs font-medium text-slate-600 hover:text-indigo-700 bg-white hover:bg-indigo-50 px-3 py-1.5 rounded-lg border border-slate-200 transition"
                >
                  Player Portal &rarr;
                </Link>

                <AdminUserMenu username={session.username || 'admin'} />
              </div>
            </div>

            {/* Navigation Bar */}
            <div className="border-t border-slate-100">
              <AdminNav />
            </div>
          </div>
        </header>
      ) : null}

      {/* Main Page Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {children}
      </main>

      {/* Admin Footer */}
      <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500 w-full mt-auto">
        <p className="max-w-7xl mx-auto px-4">© 2026 Quizard CMS. All rights reserved.</p>
      </footer>
    </div>
  )
}
