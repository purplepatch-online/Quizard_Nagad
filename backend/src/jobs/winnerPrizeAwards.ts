import {randomBytes} from 'node:crypto'

export type PrizeWinnerRow={id:number|string;event_id:number|string;portal_id:number|string;serial_no:number|string;selection_category:string;selection_rank?:number|string}

const prizePlan={
  daily:{winners:50,amountMinor:1000,currency:'BDT'},
  weekly:{topRanked:{winners:3,amountMinor:3000},topNewcomers:{winners:3,amountMinor:3000},random:{winners:4,amountMinor:3000},currency:'BDT',totalMinor:30000},
}

/** Store the draw seed and prize rules with the event settlement for replay-safe selection. */
export async function ensurePrizeSettlement(tx:any,period:'daily'|'weekly',eventId:number,portalId:number,start:string,end:string){
  const [rule]=await tx`select id,current_rule_version_id,passing_score,question_set,allocated_time,to_jsonb(cms_rules) as rule_snapshot
    from cms_rules where id=${eventId} and company_id=${portalId} limit 1`
  if(!rule)throw new Error(`Cannot freeze prizes: CMS rule ${eventId} is missing.`)
  const [inserted]=await tx`insert into quiz_settlement_runs(event_id,portal_id,period,period_start,period_end,rule_version_id,policy,algorithm)
    values(${eventId},${portalId},${period},${start}::date,${end}::date,${rule.current_rule_version_id},
      jsonb_build_object('rule',${tx.json(rule.rule_snapshot)},'passingScore',${Number(rule.passing_score??0)}::int,'prizePlan',${tx.json(prizePlan)},'selectionSeed',${randomBytes(32).toString('hex')}::text),
      ${period==='daily'?'daily-top-50-bdt10-v1':'weekly-top3-newcomer3-random4-v1'})
    on conflict(event_id,portal_id,period,period_start,period_end) do nothing returning id,policy`
  if(inserted)return inserted
  let [existing]=await tx`select id,policy from quiz_settlement_runs where event_id=${eventId} and portal_id=${portalId}
    and period=${period} and period_start=${start}::date and period_end=${end}::date for update`
  if(!existing)throw new Error('Prize settlement could not be locked or created.')
  if(!existing.policy?.selectionSeed){
    ;[existing]=await tx`update quiz_settlement_runs set
      policy=policy||jsonb_build_object('rule',${tx.json(rule.rule_snapshot)},'passingScore',${Number(rule.passing_score??0)}::int,'prizePlan',${tx.json(prizePlan)},'selectionSeed',${randomBytes(32).toString('hex')}::text),
      algorithm=${period==='daily'?'daily-top-50-bdt10-v1':'weekly-top3-newcomer3-random4-v1'}
      where id=${existing.id} returning id,policy`
  }
  return existing
}

/** Insert frozen obligations beside selected history records; never creates a payout transfer. */
export async function persistPrizeAwards(tx:any,settlementId:number,period:'daily'|'weekly',rows:PrizeWinnerRow[]){
  for(const row of rows){
    const daily=row.selection_category==='daily_top'
    const amountMinor=daily?'1000':'3000'
    const description=daily?'Daily top 50 prize — BDT 10':row.selection_category==='weekly_top'
      ?'Weekly top 3 prize — BDT 30':row.selection_category==='weekly_newcomer'
        ?'Weekly top newcomer prize — BDT 30':'Weekly random draw prize — BDT 30'
    await tx`insert into quiz_winner_awards(settlement_id,winner_type,winner_id,event_id,portal_id,rank,amount_minor,currency,reward_kind,description,selection_category)
      values(${settlementId},${period},${row.id},${row.event_id},${row.portal_id},${Number(row.selection_rank??row.serial_no)},${amountMinor}::numeric,'BDT','cash',${description},${row.selection_category})
      on conflict(winner_type,winner_id) do nothing`
  }
}
