import sql from '../db'
export type PrizeTier={rankFrom:number;rankTo:number;amountMinor:string|null;rewardKind:'cash'|'non_cash';description:string;deliveryMethod:string}
export type PrizePolicy={enabled:boolean;currency:'BDT';tiers:PrizeTier[];minimumDays:number;bestDays:number}
export function moneyMinor(value:unknown):string {const s=String(value??'').trim();if(!/^\d+(?:\.\d{1,2})?$/.test(s))throw new Error('Enter a non-negative money amount with at most two decimal places.');const [a,b='']=s.split('.');const result=BigInt(a)*100n+BigInt(b.padEnd(2,'0'));if(result>1000000000n)throw new Error('Money amount exceeds the supported limit.');return result.toString()}
export function validatePrizes(value:unknown):Record<string,PrizePolicy>{
 if(value==null)return {};if(typeof value!=='object'||Array.isArray(value))throw new Error('Prize policy must be an object.')
 const result:Record<string,PrizePolicy>={}
 for(const [period,raw] of Object.entries(value as any)){
  if(!['daily','weekly','mega'].includes(period))throw new Error('Unknown prize period.')
  const p=raw as any;if(!p||typeof p.enabled!=='boolean'||!Array.isArray(p.tiers)||p.tiers.length>100)throw new Error('Invalid prize configuration.')
  const min=Number(p.minimumDays??3),best=Number(p.bestDays??3)
  if(!Number.isInteger(min)||!Number.isInteger(best)||best<1||min<best||min>7)throw new Error('Qualification must fit a seven-day weekly window.')
  let previous=0
  const tiers=p.tiers.map((t:any)=>{
   const a=Number(t.rankFrom),b=Number(t.rankTo)
   if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a!==previous+1||b<a||b>100)throw new Error('Prize ranks must be consecutive, non-overlapping, and within the supported 100-winner limit.')
   previous=b;const kind=t.rewardKind||'cash'
   if(!['cash','non_cash'].includes(kind))throw new Error('Invalid reward kind.')
   const description=String(t.description||'').trim(),delivery=String(t.deliveryMethod||'bkash_cash_in')
   if(description.length>500||!['bkash_cash_in','bank_transfer','non_cash'].includes(delivery))throw new Error('Invalid prize description or delivery method.')
   const amount=kind==='cash'?(t.amountMinor!=null?String(t.amountMinor):moneyMinor(t.amount)):null
   if(kind==='cash'&&(!/^\d+$/.test(amount!)||BigInt(amount!)<=0n||BigInt(amount!)>1000000000n))throw new Error('Cash awards need a positive exact amount.')
   if(kind==='non_cash'&&!description)throw new Error('Non-cash prizes need a description.')
   return {rankFrom:a,rankTo:b,amountMinor:amount,rewardKind:kind,description,deliveryMethod:delivery} as PrizeTier
  })
  if(p.enabled&&!tiers.length)throw new Error('An enabled prize needs at least one tier.')
  if(p.currency&&p.currency!=='BDT')throw new Error('Quizard prizes use BDT.')
  result[period]={enabled:p.enabled,currency:'BDT',tiers,minimumDays:min,bestDays:best}
 }
 return result
}
const bn=(n:unknown)=>new Intl.NumberFormat('bn-BD',{maximumFractionDigits:2}).format(Number(n))
export function prizeMarkdown(policy:PrizePolicy|undefined){if(!policy?.enabled)return '';return policy.tiers.map(t=>{
 const ranks=t.rankFrom===t.rankTo?`${bn(t.rankFrom)} নম্বর বিজয়ী`:`${bn(t.rankFrom)}–${bn(t.rankTo)} স্থান অর্জনকারী ${bn(t.rankTo-t.rankFrom+1)} জন`
 return t.rewardKind==='non_cash'?`- ${ranks} পাবেন ${t.description}।`:`- ${ranks} প্রত্যেকে পাবেন ${bn(Number(t.amountMinor)/100)} টাকা ${t.deliveryMethod==='bkash_cash_in'?'নগদ ক্যাশ-ইন':'ব্যাংক ট্রান্সফার'}।`
 }).join('\n')}
export function resolvedRule(rule:any){const policies=validatePrizes(rule.prize_policy||{});const tokens:Record<string,string>={};for(const period of ['daily','weekly','mega']){const p=policies[period];if(p?.enabled){tokens[period+'WinnerCount']=bn(p.tiers.at(-1)?.rankTo||0);if(p.tiers.length===1&&p.tiers[0].rewardKind==='cash')tokens[period+'PrizeAmount']=bn(Number(p.tiers[0].amountMinor)/100)}}return {...rule,prize_policy:policies,prize1:policies.daily?.enabled?prizeMarkdown(policies.daily):rule.prize1,prize2:policies.weekly?.enabled?prizeMarkdown(policies.weekly):rule.prize2,prize3:policies.mega?.enabled?prizeMarkdown(policies.mega):rule.prize3,policyTokens:tokens}}
export async function effectiveRule(eventId:number,at:string,database:any=sql){const exists=(await database`select to_regclass('cms_rule_versions') as relation`)[0]?.relation;if(!exists)return null;return (await database`select * from cms_rule_versions where event_id=${eventId} and state in ('published','superseded') and effective_from<=${at}::text::timestamp and (effective_to is null or effective_to>${at}::text::timestamp) order by version desc limit 1`)[0]||null}
export async function freezeSettlement(eventId:number,portal:number,period:'daily'|'weekly',start:string,end:string,database:any=sql){
 const exists=(await database`select to_regclass('quiz_settlement_runs') as relation`)[0]?.relation;if(!exists)return null
 const original=(await database`select * from quiz_settlement_runs where event_id=${eventId} and portal_id=${portal} and period=${period} and period_start=${start}::date and period_end=${end}::date`)[0];if(original)return original
 const version=await effectiveRule(eventId,start+'T00:00:00',database)
 const raw=(await database`select to_jsonb(r) as snapshot from cms_rules r where id=${eventId} limit 1`)[0]?.snapshot||{}
 const policy=version?.prize_policy||raw.prize_policy||{}
 const snapshot={prizes:validatePrizes(policy),questionCount:Number(version?.snapshot.question_set??raw.question_set??60),durationSeconds:Number(version?.snapshot.allocated_time??raw.allocated_time??180)}
 return (await database`insert into quiz_settlement_runs(event_id,portal_id,period,period_start,period_end,rule_version_id,policy,algorithm) values(${eventId},${portal},${period},${start}::date,${end}::date,${version?.id??null},${database.json(snapshot)},${period==='weekly'?'weekly-consistency-v1':'daily-best-round-v1'}) on conflict(event_id,portal_id,period,period_start,period_end) do nothing returning *`)[0]||null
}
export async function recordAwards(run:any,rows:any[],type:'daily'|'weekly',database:any=sql){const policy=run?.policy?.prizes?.[type];if(!policy?.enabled)return;for(const row of rows){const tier=policy.tiers.find((t:any)=>row.serial_no>=t.rankFrom&&row.serial_no<=t.rankTo);if(!tier)continue;await database`insert into quiz_winner_awards(settlement_id,winner_type,winner_id,event_id,portal_id,rank,amount_minor,currency,reward_kind,description) values(${run.id},${type},${row.id},${row.event_id},${row.portal_id},${row.serial_no},${tier.amountMinor}::numeric,'BDT',${tier.rewardKind},${tier.description}) on conflict(winner_type,winner_id) do nothing`}}
