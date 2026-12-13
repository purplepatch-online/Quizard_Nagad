import CampaignPageServer, { campaignMetadata } from '@/components/Campaign/CampaignPageServer'
export const dynamic='force-dynamic'
export async function generateMetadata(props){const {slug}=await props.params;return campaignMetadata(slug,props,true)}
export default async function Page(props){const {slug}=await props.params;return <CampaignPageServer path={slug} searchParams={props.searchParams} canonical/>}
