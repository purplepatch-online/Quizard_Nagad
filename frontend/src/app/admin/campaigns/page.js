import { campaignAdmin } from '@/lib/campaignAction'
import CampaignStudio from '@/components/Admin/CampaignStudio'
export const dynamic='force-dynamic'
export const metadata={title:'Campaign Management | Quizard CMS'}
export default async function Page(){return <CampaignStudio initialData={await campaignAdmin()}/>}
