import {getCampaignLegal} from '@/lib/campaignAction'
import LegacyTerms from '@/components/Campaign/LegacyTerms'
import MarkdownInstructions from '@/components/Common/MarkdownInstructions'
export const dynamic='force-dynamic'
export default async function Page(){
 const document=await getCampaignLegal('terms')
 return document.error?<LegacyTerms/>:<article className="m-4 space-y-5 rounded-3xl border border-slate-200 bg-white p-5"><h1 className="text-xl font-bold text-violet-900">{document.title}</h1><MarkdownInstructions content={document.markdown}/></article>
}
