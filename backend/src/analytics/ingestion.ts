import sql from '../db'
import {moneyMinor} from './rules'
export function localTimestamp(value:unknown,fallback:string){if(!value)return fallback;const raw=String(value).trim();const normalized=/^\d{4}-\d{2}-\d{2}$/.test(raw)?raw+'T00:00:00+06:00':/(Z|[+-]\d{2}:?\d{2})$/i.test(raw)?raw:raw.replace(' ','T')+'+06:00';const d=new Date(normalized);if(!Number.isFinite(d.getTime()))return fallback;return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(d).replace(' ','T')}
export function providerFact(row:any){let payload:any;try{payload=JSON.parse(row.PayloadJson||'{}')}catch{return null}
 const payment=String(row.PaymentId??payload.paymentId??''),trx=String(row.TransactionId??payload.trxId??payload.transactionId??'').trim()
 if(!payment&&!trx)return null
 const status=String(row.PaymentStatus||payload.paymentStatus||'').toUpperCase()
 const refund=payload.refundTrxID||payload.refundTransactionId
 const type=String(payload.paymentType||payload.transactionType||'').toLowerCase()
 const firstPaymentRaw=payload.firstPayment??row.FirstPayment
 const firstPayment=typeof firstPaymentRaw==='string'?firstPaymentRaw.toLowerCase():firstPaymentRaw
 const dueDate=row.due_date_local??row.DueDate??payload.dueDate
 const createdAt=row.subscription_created_date??row.subscription_created_at
 const dueMatchesCreated=!!dueDate&&!!createdAt&&String(dueDate).slice(0,10)===String(createdAt).slice(0,10)
 const isFirstExplicit=firstPayment===true||firstPayment==='true'||firstPayment===1||type.includes('subscription')||type.includes('first')||dueMatchesCreated
 const isRenewExplicit=firstPayment===false||firstPayment==='false'||firstPayment===0||type.includes('renew')
 const at=localTimestamp(payload.paymentExecuteTime||payload.paymentTime||payload.timeStamp,row.received_local)
 const isSameDay=!!createdAt&&!!at&&String(createdAt).slice(0,10)===String(at).slice(0,10)
 const isLaterDay=!!createdAt&&!!at&&String(createdAt).slice(0,10)<String(at).slice(0,10)
 // Explicit provider flags outrank timing heuristics, including delayed callbacks.
 const explicitFirst=firstPayment===true||firstPayment==='true'||firstPayment===1||firstPayment==='1'
 const explicitRenewal=firstPayment===false||firstPayment==='false'||firstPayment===0||firstPayment==='0'
 const kind=refund?'refund':explicitFirst?'subscription':explicitRenewal?'renewal':isRenewExplicit?'renewal':isFirstExplicit?'subscription':isLaterDay?'renewal':isSameDay?'subscription':'unknown'
 const state=['SUCCEEDED_PAYMENT','SUCCEEDED','SUCCESS','COMPLETED','PAID'].includes(status)?'succeeded':status.includes('FAIL')?'failed':status.includes('CANCEL')?'cancelled':'unknown'
 let amount:string|null=null;try{if((refund?payload.refundAmount:payload.paidAmount??payload.amount)!=null)amount=moneyMinor(refund?payload.refundAmount:payload.paidAmount??payload.amount)}catch{}
 return {provider:'bkash',provider_key:refund?`bkash:refund:${refund}`:trx?`bkash:trx:${trx}`:`bkash:payment:${payment}`,provider_payment_id:payment||null,provider_transaction_id:trx||null,user_id:row.user_id,portal_id:15,event_id:row.event_id||null,subscription_id:row.subscription_id,service_type:row.service_type,campaign_id:row.campaign_id||null,rule_version_id:null,kind,status:refund?'succeeded':state,amount_minor:amount,currency:'BDT',paid_at:at,source:'subscription_webhook_events',source_record:String(row.id),verified:!!row.subscription_id&&(refund?['COMPLETED','SUCCEEDED','SUCCESS','REFUNDED'].includes(String(payload.refundStatus||status).toUpperCase()):state==='succeeded')&&amount!==null,amount_source:amount!==null?'provider_payload':null,original_payment_key:refund&&trx?`bkash:trx:${trx}`:null,quality:amount===null?'unknown_amount':'complete'}
}
export async function insertPaymentFacts(records:any[],database:any=sql){
 if(!records.length)return 0
 const paymentIds=records.filter(r=>r.provider==='bkash'&&r.kind!=='refund'&&r.provider_payment_id).map(r=>r.provider_payment_id)
 const transactionIds=records.filter(r=>r.provider==='bkash'&&r.kind!=='refund'&&r.provider_transaction_id).map(r=>r.provider_transaction_id)
 const existing=paymentIds.length||transactionIds.length?await database`select provider_key,provider_payment_id,provider_transaction_id,verified from analytics_payment_facts where provider='bkash' and kind<>'refund' and (provider_payment_id=any(${database.array(paymentIds,25)}) or provider_transaction_id=any(${database.array(transactionIds,25)})) order by verified desc,id`:[]
 const byPayment=new Map<string,string>(),byTransaction=new Map<string,string>()
 for(const r of existing){if(r.provider_payment_id&&!byPayment.has(r.provider_payment_id))byPayment.set(r.provider_payment_id,r.provider_key);if(r.provider_transaction_id&&!byTransaction.has(r.provider_transaction_id))byTransaction.set(r.provider_transaction_id,r.provider_key)}
 const unique=new Map<string,any>()
 for(const record of records){const key=record.provider==='bkash'&&record.kind!=='refund'?(byPayment.get(record.provider_payment_id)||byTransaction.get(record.provider_transaction_id)||record.provider_key):record.provider_key
  const previous=unique.get(key),priority=(r:any)=>(r.status==='succeeded'?2:0)+(r.verified?1:0)
  if(!previous||priority(record)>=priority(previous))unique.set(key,{...record,provider_key:key})
  if(record.provider==='bkash'&&record.kind!=='refund'){if(record.provider_payment_id)byPayment.set(record.provider_payment_id,key);if(record.provider_transaction_id)byTransaction.set(record.provider_transaction_id,key)}
 }
 const deduped=[...unique.values()]
 if(!deduped.length)return 0
 const rows=await database.unsafe(`insert into analytics_payment_facts(provider,provider_key,provider_payment_id,provider_transaction_id,user_id,portal_id,event_id,subscription_id,service_type,campaign_id,rule_version_id,kind,status,amount_minor,currency,paid_at,source,source_record,verified,amount_source,original_payment_key,quality)
  select * from jsonb_to_recordset($1::text::jsonb) as x(provider text,provider_key text,provider_payment_id text,provider_transaction_id text,user_id bigint,portal_id int,event_id bigint,subscription_id bigint,service_type text,campaign_id bigint,rule_version_id bigint,kind text,status text,amount_minor numeric,currency char(3),paid_at timestamp,source text,source_record text,verified boolean,amount_source text,original_payment_key text,quality text)
 on conflict(provider_key) do update set status=case when analytics_payment_facts.status='succeeded' then 'succeeded' else excluded.status end,
 kind=case when analytics_payment_facts.kind='unknown' and excluded.kind<>'unknown' then excluded.kind else analytics_payment_facts.kind end,
 amount_minor=case when analytics_payment_facts.verified then analytics_payment_facts.amount_minor else coalesce(excluded.amount_minor,analytics_payment_facts.amount_minor) end,
 verified=analytics_payment_facts.verified or excluded.verified,
 provider_payment_id=coalesce(analytics_payment_facts.provider_payment_id,excluded.provider_payment_id),provider_transaction_id=coalesce(analytics_payment_facts.provider_transaction_id,excluded.provider_transaction_id),
 quality=case when analytics_payment_facts.verified and excluded.amount_minor is not null and analytics_payment_facts.amount_minor<>excluded.amount_minor then 'amount_conflict' when excluded.amount_minor is null then analytics_payment_facts.quality else excluded.quality end
  returning id`,[JSON.stringify(deduped)]);return rows.length}
export async function syncFinancialFacts(backfill=false){
  const [chk] = await sql`select to_regclass('analytics_job_runs') as has_runs`
  let run: any = null
  if (chk?.has_runs) {
    run = (await sql`insert into analytics_job_runs(job,state) values('payment-facts','running') returning id`)[0]
  }
  let count=0
  try{
    try {
      await sql`CREATE INDEX IF NOT EXISTS idx_sub_subscriptions_request ON subscription_subscriptions (company_id, "subscriptionRequestId") WHERE company_id = 15;`
      await sql`CREATE INDEX IF NOT EXISTS idx_sub_subscriptions_provid ON subscription_subscriptions (company_id, "SubscriptionID") WHERE company_id = 15;`
      await sql`CREATE INDEX IF NOT EXISTS idx_webhook_events_received ON subscription_webhook_events ("ReceivedAt");`
    } catch {}

    let after = 0
    if (!backfill) {
      try {
        const [minRow] = await sql`
          select coalesce(min(id), 0)::bigint as min_id
          from subscription_webhook_events
          where "ReceivedAt" >= (now() at time zone 'Asia/Dhaka') - interval '14 days'
        `
        if (minRow?.min_id) after = Math.max(0, Number(minRow.min_id) - 1)
      } catch {}
    }

    do {
      const rows=await sql`select w.*,to_char(w."ReceivedAt",'YYYY-MM-DD"T"HH24:MI:SS') as received_local,to_char(w."DueDate",'YYYY-MM-DD') as due_date_local,s.id as subscription_id,s.user_id,s."serviceType" as service_type,s.campaign_id,to_char(s.created_at,'YYYY-MM-DD') as subscription_created_date,(s.campaign_attribution->>'event_id')::bigint as event_id
       from subscription_webhook_events w join lateral (select *,to_char(created_at,'YYYY-MM-DD"T"HH24:MI:SS') as subscription_created_at from subscription_subscriptions where company_id=15 and ("subscriptionRequestId"=w."SubscriptionRequestId" or (w."SubscriptionId" is not null and "SubscriptionID"=w."SubscriptionId")) order by id desc limit 1) s on true
       where w.id>${after} and (${backfill} or w."ReceivedAt">=(now() at time zone 'Asia/Dhaka')-interval '14 days') and (w."SubscriptionRequestId" ilike 'PurplePatch%' or w."SubscriptionRequestId" is null or w."SubscriptionId" is not null) order by w.id limit 2000`
      if(!rows.length)break;after=Number(rows.at(-1)!.id)
      count+=await insertPaymentFacts(rows.map(providerFact).filter(Boolean))

      const stateEvents = rows.filter((r: any) => r.SubscriptionStatus).map((r: any) => ({
        source_key: `webhook:${r.id}`,
        subscription_id: r.subscription_id,
        user_id: r.user_id,
        event_id: r.event_id,
        service_type: r.service_type,
        status: r.SubscriptionStatus,
        effective_at: r.received_local,
        source: 'provider_webhook',
      }))
      if (stateEvents.length) {
        try {
          await sql.unsafe(`
            insert into analytics_subscription_state_events (source_key, subscription_id, user_id, event_id, service_type, status, effective_at, source)
            select source_key, subscription_id, user_id, event_id, service_type, status, effective_at::timestamp, source
            from jsonb_to_recordset($1::text::jsonb) as x(source_key text, subscription_id bigint, user_id bigint, event_id bigint, service_type text, status text, effective_at text, source text)
            on conflict (source_key) do nothing
          `, [JSON.stringify(stateEvents)])
        } catch {}
      }
      if(rows.length<2000)break
    }while(true)
  // Checkout transactions carry an actual confirmed amount and transaction ID.
  const checkouts=await sql`select *,to_char(created_at,'YYYY-MM-DD"T"HH24:MI:SS') as local_time from checkout_bkashpayment where company_id=15 and nullif("trxID",'') is not null and lower("transactionStatus") in ('completed','succeeded','success') and (${backfill} or created_at>=(now() at time zone 'Asia/Dhaka')-interval '3 days')`
  for(let i=0;i<checkouts.length;i+=1000)count+=await insertPaymentFacts(checkouts.slice(i,i+1000).map(r=>({provider:'bkash',provider_key:`bkash:trx:${r.trxID}`,provider_payment_id:r.paymentID,provider_transaction_id:r.trxID,user_id:r.user_id,portal_id:15,event_id:r.event_id,subscription_id:null,service_type:r.serviceType,campaign_id:null,rule_version_id:null,kind:'one_time',status:'succeeded',amount_minor:moneyMinor(r.amount),currency:r.currency||'BDT',paid_at:localTimestamp(r.paymentExecuteTime,r.local_time),source:'checkout_bkashpayment',source_record:String(r.id),verified:true,amount_source:'verified_checkout',original_payment_key:null,quality:'complete'})))
  if(backfill){
   const exists=(await sql`select to_regclass('report_succeededpaymenthistory') as relation`)[0]?.relation
   if(exists){const legacy=await sql`with requests as materialized(select distinct on("subscriptionRequestId") "subscriptionRequestId" as request_id,user_id,id from subscription_subscriptions where company_id=15 and nullif("subscriptionRequestId",'') is not null order by "subscriptionRequestId",id desc), providers as materialized(select distinct on("SubscriptionID") "SubscriptionID"::text as provider_id,user_id,id from subscription_subscriptions where company_id=15 and "SubscriptionID" is not null order by "SubscriptionID",id desc)
    select h.*,coalesce(h.user_id,r.user_id,p.user_id) as mapped_user_id,to_char(coalesce(payment_date::timestamp,created_at),'YYYY-MM-DD"T"HH24:MI:SS') as local_time from report_succeededpaymenthistory h left join requests r on r.request_id=h.subscription_request_id left join providers p on p.provider_id=h.subscription_id where upper(coalesce(payment_status,'')) in ('SUCCEEDED_PAYMENT','SUCCEEDED','SUCCESS') and (r.id is not null or p.id is not null)`
    for(let i=0;i<legacy.length;i+=1000)count+=await insertPaymentFacts(legacy.slice(i,i+1000).filter(r=>r.local_time&&r.amount!=null).map(r=>({provider:'legacy',provider_key:`legacy:observation:${r.id}`,provider_payment_id:null,provider_transaction_id:null,user_id:r.mapped_user_id,portal_id:15,event_id:null,subscription_id:null,service_type:r.service_type,campaign_id:null,rule_version_id:null,kind:'unknown',status:'succeeded',amount_minor:moneyMinor(r.amount),currency:'BDT',paid_at:r.local_time,source:'report_succeededpaymenthistory',source_record:String(r.id),verified:false,amount_source:'historical_success_record',original_payment_key:null,quality:'unverified_provider_identity'})))
   }
  }
  await sql`insert into analytics_source_watermarks(source,status,last_success_at,first_date,last_date,processed_records,message) select 'payments','partial',(now() at time zone 'Asia/Dhaka'),min(paid_at)::date,max(paid_at)::date,${count},'Historical observations without provider transaction identities are separate from verified cash totals.' from analytics_payment_facts on conflict(source) do update set status=excluded.status,last_success_at=excluded.last_success_at,first_date=least(analytics_source_watermarks.first_date,excluded.first_date),last_date=excluded.last_date,processed_records=analytics_source_watermarks.processed_records+excluded.processed_records,message=excluded.message,updated_at=(now() at time zone 'Asia/Dhaka')`
  if(run)await sql`update analytics_job_runs set state='completed',records=${count},finished_at=(now() at time zone 'Asia/Dhaka') where id=${run.id}`
  return count
 }catch(error:any){if(run)await sql`update analytics_job_runs set state='failed',error=${String(error.message).slice(0,500)},finished_at=(now() at time zone 'Asia/Dhaka') where id=${run.id}`;throw error}
}
