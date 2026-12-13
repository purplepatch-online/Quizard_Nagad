import {Suspense} from 'react'
import AnalyticsLoading from './loading'
import AnalyticsStudio from '@/components/Admin/AnalyticsStudio'
import {getUserAnalytics,getUnifiedAnalyticsReport,getAnalyticsMetadata} from '@/lib/adminAction'
import {analyticsQuery,reportPath,analyticsHref} from '@/lib/analyticsQuery'
import {redirect} from 'next/navigation'

export const dynamic = 'force-dynamic'
export const metadata = {title:'Analytics Studio | Quizard CMS',description:'Quizard business reports with Bangladesh date-range filters.'}
export default async function AdminAnalyticsPage({searchParams}) {
 const query=analyticsQuery(await searchParams)
 return <Suspense key={JSON.stringify(query)} fallback={<AnalyticsLoading/>}><AnalyticsReport query={query}/></Suspense>
}

async function AnalyticsReport({query}) {
 const section=query.section
 const path=reportPath(query)
 const {section:_,topic:__,user_id:___,detail_tab:____ ,...filters}=query
 const [metadata,unifiedData,userData,userDetail]=await Promise.all([
  getAnalyticsMetadata(),
  section!=='users'?getUnifiedAnalyticsReport(path,filters):Promise.resolve(null),
  section==='users'?getUserAnalytics({page:Number(query.page)||1,limit:Number(query.limit)||10,search:query.search||'',band:query.band||'all',subscription:query.subscription||'all',sortBy:query.sort_by||'rating',sortOrder:query.sort_order||'desc'}):Promise.resolve(null),
  Promise.resolve(null),
 ])
 const pagination=section==='users'?userData?.pagination:unifiedData?.pagination
 const last=Math.max(1,Math.ceil(Number(pagination?.total||0)/Number(pagination?.limit||pagination?.pageSize||25)))
 if(pagination && !userData?.error && !unifiedData?.error && Number(query.page||1)>last) redirect(analyticsHref(query,{page:String(last)}))
 return <AnalyticsStudio key={JSON.stringify(query)} initialUserData={userData} initialUserDetail={userDetail} initialUnifiedData={unifiedData} initialMetadata={metadata} initialSection={section} initialFilters={filters} initialQuery={query} initialTopic={query.topic||null}/>
}
