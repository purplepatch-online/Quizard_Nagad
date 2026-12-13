import { notFound } from 'next/navigation'
import CampaignPageServer from '@/components/Campaign/CampaignPageServer'

export const dynamic = 'force-dynamic'

export default async function TournamentCampaignRoute({ searchParams }) {
  const query = await searchParams || {}
  if (!query.qcid) notFound()
  return <CampaignPageServer path="campaign/tournament" searchParams={searchParams} />
}
