import AdminLoginForm from '@/components/Admin/AdminLoginForm'

export const metadata = {
  title: 'Admin Authentication | Quizard CMS',
  description: 'Sign in to Quizard CMS with administrator credentials.',
}

export const dynamic = 'force-dynamic'

export default function AdminLoginPage() {
  return (
    <div className="min-h-[80vh] flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <AdminLoginForm />
    </div>
  )
}
