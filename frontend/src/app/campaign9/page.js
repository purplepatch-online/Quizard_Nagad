import CampaignPageServer, { campaignMetadata } from '@/components/Campaign/CampaignPageServer'
export const dynamic='force-dynamic'
export async function generateMetadata(props){return campaignMetadata('campaign9',props)}
export default function Page({searchParams}){return <CampaignPageServer path="campaign9" searchParams={searchParams}/>}
