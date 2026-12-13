import QuestionAuditStudio from '@/components/Admin/QuestionAuditStudio'
import { getAdminQuestionCategories, getAdminQuestions, getAdminRules } from '@/lib/adminAction'
import { parseAdminQuestionQuery, adminQuestionHref } from '@/lib/adminQuestionQuery'
import { redirect } from 'next/navigation'

export const metadata = {
  title: 'Question Audit | Quizard CMS',
  description: 'Filter, review, edit, and moderate the complete Quizard question bank.',
}

export default async function AdminQuestionsPage({ searchParams }) {
  const query = parseAdminQuestionQuery(await searchParams)
  const [data, events, categories] = await Promise.all([
    getAdminQuestions(query),
    getAdminRules({ portalId: 15 }),
    getAdminQuestionCategories(),
  ])
  const lastPage = Math.max(1, Math.ceil(Number(data?.total ?? 0) / query.pageSize))
  if (!data?.error && query.page > lastPage) redirect(adminQuestionHref({ ...query, page: lastPage }))

  return <QuestionAuditStudio
    key={`${JSON.stringify(query)}:${data?.error || ""}`}
    initialQuery={query}
    initialError={data?.error || ''}
    initialQuestions={data?.items ?? data?.questions ?? []}
    initialTotal={Number(data?.total ?? 0)}
    initialExplanationCoverage={data?.explanationCoverage ?? null}
    events={Array.isArray(events) ? events : []}
    categories={Array.isArray(categories) ? categories : []}
  />
}
