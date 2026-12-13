import { notFound } from 'next/navigation'
import CampaignPageServer from '@/components/Campaign/CampaignPageServer'

export const dynamic = 'force-dynamic'

export default async function TournamentCampaignLanding({ params, searchParams }) {
  const { serviceType } = await params
  if (!serviceType || serviceType.length>100 || /[\/\\?#\x00-\x1f\x7f]/.test(serviceType) || serviceType==='.' || serviceType==='..') notFound()
  return <CampaignPageServer path={`tournaments/${serviceType}`} searchParams={searchParams} />
}
