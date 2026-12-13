import sql from '../../db'
import {metric,columns,pageRows,empty,type ReportData} from '../contracts'
import type {ReportFilters} from '../filters'
export async function operationsReport(topic:string,f:ReportFilters,database:any=sql):Promise<ReportData>{
 if(topic==='data-quality'){
 const counts=(await database`select (select count(*) from quizapp_quizplaysummery where portal_id=15 and user_id is null and date between ${f.from}::date and ${f.to}::date)::int as orphaned_plays,
 (select count(*) from analytics_payment_facts where portal_id=15 and amount_minor is null and paid_at>=${f.from}::date and paid_at<${f.to}::date+1)::int as unknown_amounts,
 (select count(*) from analytics_payment_facts where portal_id=15 and event_id is null and paid_at>=${f.from}::date and paid_at<${f.to}::date+1)::int as unmapped_payments,
 (select count(*) from analytics_payment_facts where portal_id=15 and quality='amount_conflict' and paid_at>=${f.from}::date and paid_at<${f.to}::date+1)::int as amount_conflicts`)[0]
 const items=Object.entries(counts).map(([issue,count])=>({issue,count}));return {...empty('account linkage and financial provenance checks'),items,total:items.length,columns:columns('issue','count'),metrics:items.map(r=>metric(r.issue,r.issue.replace(/_/g,' '),r.count))}
 }
 if(topic==='webhooks'){
 const query=sql`select w.id::text,w."SubscriptionRequestId" as subscription_request,w."PaymentId"::text as payment_id,w."PaymentStatus" as payment_status,w."SubscriptionStatus" as subscription_status,to_char(w."ReceivedAt",'YYYY-MM-DD"T"HH24:MI:SS') as date,to_char(w."ProcessedAt",'YYYY-MM-DD"T"HH24:MI:SS') as processed_at,extract(epoch from(w."ProcessedAt"-w."ReceivedAt"))::numeric(10,2) as processing_seconds from subscription_webhook_events w where w."ReceivedAt">=${f.from}::date and w."ReceivedAt"<${f.to}::date+1 and exists(select 1 from subscription_subscriptions s where s.company_id=15 and (s."subscriptionRequestId"=w."SubscriptionRequestId" or s."SubscriptionID"=w."SubscriptionId"))`
 const pg=await pageRows(query,f,database);const counts=(await database`with events as(${query}) select count(*)::int as events,count(*) filter(where processed_at is null)::int as pending,avg(processing_seconds) as lag from events`)[0]
 return {...empty('Quizard-linked provider webhook receipts'),...pg,metrics:[metric('events','Captured webhook events',counts.events),metric('pending','Unprocessed events',counts.pending),metric('lag','Average processing delay',counts.lag,'seconds')],columns:columns('date','subscription_request','payment_id','payment_status','subscription_status','processed_at','processing_seconds'),warnings:['Only events linked to Quizard portal 15 subscriptions appear. Raw provider payloads are omitted.']}
 }
 if(topic==='events'){
 const query=sql`select "Id"::text as id,"EventName" as event_name,"UserId"::text as user_id,"Source" as source,"Value"::text as value,"Currency" as currency,to_char("EventTime",'YYYY-MM-DD"T"HH24:MI:SS') as date from internal_analytics_events where "PortalId"=15 and "EventTime">=${f.from}::date and "EventTime"<${f.to}::date+1 and (${f.q}='' or "EventName" ilike ${'%'+f.q+'%'})`
 const pg=await pageRows(query,f,database);return {...empty('internal engagement events'),...pg,metrics:[metric('events','Recorded internal events',pg.total)],columns:columns('date','event_name','user_id','source','value','currency'),warnings:['Client-generated engagement values are observations, not verified financial collections.']}
 }
 const query=sql`select id::text,job,state,records,error,to_char(started_at,'YYYY-MM-DD"T"HH24:MI:SS') as date,to_char(finished_at,'YYYY-MM-DD"T"HH24:MI:SS') as finished_at from analytics_job_runs where started_at>=${f.from}::date and started_at<${f.to}::date+1`
 const pg=await pageRows(query,f,database);const stats=(await database`with runs as(${query}) select count(*)::int as runs,count(*) filter(where state='failed')::int as failed,count(*) filter(where state='running')::int as running from runs`)[0]
 return {...empty('analytics ingestion and export processing journal'),...pg,metrics:[metric('runs','Recorded processing runs',stats.runs),metric('failed','Failed processing runs',stats.failed),metric('running','Running jobs',stats.running)],columns:columns('date','job','state','records','error','finished_at'),warnings:['This journal covers analytics processing. Existing winner and publishing scheduler diagnostics remain in their service logs until they emit journal records.']}
}
