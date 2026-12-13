import { getCampaign } from '@/lib/campaignAction'
import CampaignLanding from './CampaignLanding'
import { getBkashOfferPresentation } from '@/lib/bkashOffer'
import { getMetaAdPresentation } from '@/lib/metaAdLanding'
export async function campaignMetadata(path,props,canonical=false){
 const query=await props.searchParams||{}
 const metaAd=getMetaAdPresentation(path,query.qcid)
 const data=await getCampaign(path,metaAd?.presentationQcid||query.qcid,canonical)
 return {title:data.config?.title||data.name||'Quizard Campaign',description:data.config?.metadataDescription||'কুইজ খেলুন, পুরস্কার জিতুন।',
  alternates:{canonical:data.slug?`/campaign/${data.slug}`:`/${path}`},robots:data.error?{index:false,follow:true}:undefined}
}
export default async function CampaignPageServer({path,searchParams,canonical=false}){
 const query=await searchParams||{}
 const metaAd=getMetaAdPresentation(path,query.qcid)
 // QCID 289 keeps its own visit/checkout attribution, but presents the same
 // campaign information as the existing Meta ad QCID 295.
 const data=await getCampaign(path,metaAd?.presentationQcid||query.qcid,canonical)
 const year=new Intl.DateTimeFormat('en',{timeZone:'Asia/Dhaka',year:'numeric'}).format(new Date())
 return <CampaignLanding campaign={data} path={path} qcid={query.qcid||null} canonical={canonical} query={query} year={year} offer={getBkashOfferPresentation(path,query.qcid)} metaAd={metaAd}/>
}
