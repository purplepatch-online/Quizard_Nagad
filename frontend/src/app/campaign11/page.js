import CampaignPageServer, { campaignMetadata } from '@/components/Campaign/CampaignPageServer'
export const dynamic='force-dynamic'
export async function generateMetadata(props){return campaignMetadata('campaign11',props)}
export default function Page({searchParams}){return <CampaignPageServer path="campaign11" searchParams={searchParams}/>}
