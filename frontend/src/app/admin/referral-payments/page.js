import { redirect } from 'next/navigation'

export const metadata = { title: 'Referral Payments | Quizard CMS' }

export default async function AdminReferralPaymentsPage() {
  redirect('/admin')
}
