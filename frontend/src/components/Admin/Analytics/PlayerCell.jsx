'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { getAvatarImageUrl, getDefaultAvatarSrc } from '@/utils/avatar'

export const formatPhone = value => {
  if (!value) return 'Not recorded'
  let str = String(value).trim().replace(/^\+/, '')
  if (str.startsWith('880')) str = str.slice(2)
  if (str.length === 10 && !str.startsWith('0')) return `0${str}`
  return str
}

export default function PlayerCell({
  id,
  name,
  msisdn,
  avatarImg,
  avatarId,
  role = 'Player',
  color = 'violet',
}) {
  const [imgFailed, setImgFailed] = useState(false)
  const bgClasses = {
    violet: 'bg-violet-100 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300',
    emerald: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
    indigo: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300',
  }

  let avatarSrc = null
  if (avatarImg && !imgFailed) {
    avatarSrc = getAvatarImageUrl(avatarImg)
  } else if (avatarId && !imgFailed) {
    avatarSrc = getDefaultAvatarSrc(avatarId)
  }

  const displayName = name || (id ? `Player #${id}` : 'Unknown player')

  return (
    <div className="flex items-center gap-3">
      {avatarSrc ? (
        <img
          src={avatarSrc}
          alt={displayName}
          onError={() => setImgFailed(true)}
          className="h-10 w-10 shrink-0 rounded-full border border-slate-200 object-cover dark:border-slate-700"
        />
      ) : (
        <span
          aria-hidden="true"
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-bold ${
            bgClasses[color] || bgClasses.violet
          }`}
        >
          {displayName.slice(0, 1)}
        </span>
      )}
      <div className="min-w-0">
        <p title={displayName} className="max-w-44 truncate font-semibold text-slate-900 dark:text-slate-100">
          {displayName}
        </p>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
          <span className="whitespace-nowrap rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">
            {formatPhone(msisdn)}
          </span>
          {id && (
            <Link
              prefetch={false}
              href={`/admin/analytics?section=users&user_id=${id}`}
              className="text-[11px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              #{id}
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}
