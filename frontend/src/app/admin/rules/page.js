import RulesStudio from '@/components/Admin/RulesStudio'
import { getAdminRules } from '@/lib/adminAction'

export const metadata = {
  title: 'Quiz Rules CMS | Quizard CMS',
  description: 'View and edit Quizard quiz and tournament rules.',
}

export const dynamic = 'force-dynamic'

export default async function AdminRulesPage() {
  const result = await getAdminRules({ portalId: 15 })
  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Quiz Rules CMS</h1>
        <p className="mt-1 text-sm text-slate-600">Manage rounds, scoring, timing, dates, prizes, and subscription settings for active quiz events.</p>
      </div>
      <RulesStudio initialRules={Array.isArray(result) ? result : []} initialError={result?.error} />
    </div>
  )
}
