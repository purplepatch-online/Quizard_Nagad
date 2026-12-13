import { campaignAdmin } from '@/lib/campaignAction'
import CampaignLanding from '@/components/Campaign/CampaignLanding'
export const dynamic='force-dynamic'
export const metadata={title:'Campaign Draft Preview | Quizard CMS',robots:{index:false,follow:false}}
export default async function Page({params}){
 const {id}=await params
 const result=await campaignAdmin(`${id}/preview`)
 return <CampaignLanding campaign={result} preview year={new Intl.DateTimeFormat('en',{timeZone:'Asia/Dhaka',year:'numeric'}).format(new Date())}/>
}
