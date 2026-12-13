'use client'
import {useLinkStatus} from 'next/link'
import {LoaderCircle} from 'lucide-react'

export default function AdminNavigationHint(){
 const {pending}=useLinkStatus()
 return pending?<span role="status" className="ml-2 inline-flex items-center gap-1 text-xs"><LoaderCircle aria-hidden="true" className="h-3 w-3 animate-spin"/><span>Loading…</span></span>:null
}
