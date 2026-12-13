import ContentStudio from '@/components/Admin/ContentStudio'
import { getAdminContent, getAdminContentAuthoringResources } from '@/lib/adminAction'

export const dynamic = 'force-dynamic'

export default async function AdminContentPage() {
  const [data, authoring] = await Promise.all([getAdminContent(), getAdminContentAuthoringResources()])
  const topics = authoring?.topics || []
  const initialTopicId = topics[Math.floor(Math.random() * topics.length)]?.id || authoring?.categories?.[0]?.slug || ''
  return <ContentStudio initialItems={data?.items || []} initialPagination={data || {}} initialAuthoring={authoring || {}} initialTopicId={initialTopicId} authoringError={authoring?.error || ''} />
}
