import EditorialAuditQueue from '@/components/Admin/EditorialAuditQueue'
import { getAdminQuestions } from '@/lib/adminAction'

export const metadata = {
  title: 'Editorial Audit Pipeline | Quizard CMS',
  description: 'Senior Editor verification queue for question validation, syllabus review, and tournament approval.',
}

export default async function AdminAuditPage() {
  // Fetch questions pending review on server
  const data = await getAdminQuestions({ status: 'pending', page: 1, pageSize: 15 })

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Senior Editorial Audit Pipeline
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Review quarantined questions, inspect option choices and designated correct answers, and 1-click approve for live competitive tournaments.
        </p>
      </div>

      <EditorialAuditQueue initialData={data} />
    </div>
  )
}
