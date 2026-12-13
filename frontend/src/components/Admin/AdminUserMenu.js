'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { adminLogout } from '@/lib/adminAction'

export default function AdminUserMenu({ username = 'admin' }) {
  const [isPending, startTransition] = useTransition()
  const router = useRouter()

  const handleLogout = () => {
    startTransition(async () => {
      await adminLogout()
      router.push('/admin/login')
      router.refresh()
    })
  }

  return (
    <div className="flex items-center gap-1.5 sm:gap-3">
      {/* Operator Pill */}
      <div className="flex items-center gap-1.5 sm:gap-2 bg-white border border-slate-200 shadow-sm px-2 sm:px-3 py-1.5 rounded-full text-xs">
        <div className="w-5 h-5 shrink-0 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-500 text-white font-bold flex items-center justify-center text-[10px]">
          {username ? username.charAt(0).toUpperCase() : 'A'}
        </div>
        <span className="hidden sm:inline max-w-24 truncate font-medium text-slate-700">{username}</span>
        <span className="hidden lg:inline text-[10px] text-emerald-700 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
          Super Admin
        </span>
      </div>

      {/* Logout Button */}
      <button
        type="button"
        disabled={isPending}
        onClick={handleLogout}
        className="px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-rose-700 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition disabled:opacity-50 flex items-center gap-1.5"
        title="Sign Out of Admin Console"
      >
        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
        </svg>
        <span className="hidden sm:inline">{isPending ? 'Exiting...' : 'Sign Out'}</span>
      </button>
    </div>
  )
}
