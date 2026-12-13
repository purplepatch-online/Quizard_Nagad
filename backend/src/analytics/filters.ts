export type ReportFilters={from:string;to:string;eventId:number|null;campaignId:number|null;vendorId:number|null;provider:string|null;currency:string;status:string|null;q:string;band:string;subscription:string;page:number;pageSize:number;sort:string;order:'asc'|'desc';groupBy:'day'|'week'|'month';compare:boolean;includeTest:boolean;asOf:string;userId?:number}
export const dhakaDay=(now=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).format(now)
export const dayOffset=(day:string,days:number)=>new Date(Date.parse(day+'T12:00:00Z')+days*86400000).toISOString().slice(0,10)
export function validDay(value:string){return /^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value+'T12:00:00Z'))&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value&&value>='2000-01-01'&&value<='2100-12-31'}
const positive=(value:string|undefined,fallback:number,max:number)=>{if(!value)return fallback;const n=Number(value);if(!Number.isSafeInteger(n)||n<1||n>max)throw new Error('Invalid pagination or identifier.');return n}
export function parseReportFilters(query:Record<string,string>,now=new Date(),defaultDays=7):ReportFilters {
 if(query.portal_id&&query.portal_id!=='15')throw new Error('Only Quizard portal 15 is supported.')
 if(query.product&&query.product!=='quizard')throw new Error('Only Quizard is supported.')
 const today=dhakaDay(now),from=query.from||dayOffset(today,-(defaultDays-1)),to=query.to||today
 if(!validDay(from)||!validDay(to)||from>to||to>today)throw new Error('Choose valid Bangladesh dates ending no later than today.')
 if((Date.parse(to)-Date.parse(from))/86400000>3660)throw new Error('Date range cannot exceed ten years.')
 const q=(query.q||'').trim();if(q.length>100)throw new Error('Search is limited to 100 characters.')
 const groupBy=query.group_by||'day',order=query.order||'desc'
 if(!['day','week','month'].includes(groupBy)||!['asc','desc'].includes(order))throw new Error('Invalid grouping or sort order.')
 const currency=(query.currency||'BDT').toUpperCase();if(currency!=='BDT')throw new Error('Only BDT is supported for Quizard reports.')
 const band=query.band||'all',subscription=query.subscription||'all'
 if(!['all','Brainy','Thinker','Specialist','Expert','Master','Grandmaster'].includes(band)||!['all','subscribed','unsubscribed'].includes(subscription))throw new Error('Invalid player filter.')
 const status=query.status||null
 if(status&&!['succeeded','failed','pending','cancelled','unknown','published','draft','archived','valid','invalid','approved','disbursed','disqualified','legacy','expired','REGISTERED','SUCCEEDED','CANCELLED','EARNED','PENDING','CONFIRMED','SUBSCRIPTION_CREDITED'].includes(status))throw new Error('Invalid status.')
 if(query.provider&&!['bkash','legacy'].includes(query.provider))throw new Error('Invalid provider.')
 const sort=query.sort||'date';if(!['date','amount','score','rating','streak','xp','joined','name','clicks','visits','registrations','subscriptions','paid_subscriptions','success_rate','revenue'].includes(sort))throw new Error('Invalid sort field.')
 const asOf=query.as_of||`${today}T23:59:59+06:00`;if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+06:00$/.test(asOf)||!Number.isFinite(Date.parse(asOf)))throw new Error('Invalid snapshot date.')
 if(query.include_test&&!['true','false'].includes(query.include_test))throw new Error('Invalid test-data filter.')
 return {from,to,eventId:query.event_id?positive(query.event_id,0,2147483647):null,campaignId:query.campaign_id?positive(query.campaign_id,0,2147483647):null,vendorId:query.vendor_id?positive(query.vendor_id,0,2147483647):null,provider:query.provider||null,currency,status,q,band,subscription,page:positive(query.page,1,100000),pageSize:positive(query.page_size,25,100),sort,order:order as any,groupBy:groupBy as any,compare:query.compare==='previous_period',includeTest:query.include_test==='true',asOf}
}
export function previousFilters(f:ReportFilters):ReportFilters{const days=Math.round((Date.parse(f.to)-Date.parse(f.from))/86400000)+1;return {...f,from:dayOffset(f.from,-days),to:dayOffset(f.from,-1),compare:false}}
