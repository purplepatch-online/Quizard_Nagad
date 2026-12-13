import WinnerCheckingStudio from '@/components/Admin/WinnerCheckingStudio'
import { getAdminWinners } from '@/lib/adminAction'

export const metadata = {
  title: 'Winner Checking & Audit | Quizard CMS',
  description: 'Operations Finance audit suite for daily and weekly frozen tournament winners and Nagad disbursement execution.',
}

export default async function AdminWinnersPage() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
  const values = Object.fromEntries(parts.filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]))
  const yesterday = new Date(Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day) - 1)).toISOString().slice(0, 10)
  // Fetch pending daily winners for the previous Bangladesh calendar day.
  const data = await getAdminWinners({ type: 'daily', status: 1, date: yesterday, portalId: 15, eventId: 34, page: 1, pageSize: 20 })

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Winner operations
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Verify frozen winners, run the Bangladesh-time settlement job, and review payout eligibility from one workspace.
        </p>
      </div>

      <WinnerCheckingStudio initialData={data} />
    </div>
  )
}
