import sql from '../../db'
import {metric,columns,pageRows,empty,type ReportData} from '../contracts'
import type {ReportFilters} from '../filters'
import { winnerPayerQuery, normalizePaymentPhone } from '../winnerPayer'
import {loadWinnerPaymentCoverage,winnerSubscription} from '../../lib/winnerEligibility'
export function winnerRowsQuery(period:string,f:ReportFilters,database:any=sql,coverage?:Record<string,string>){
 const table=period==='weekly'?'quizapp_weeklywinnerhistorytemp':'quizapp_dailywinnerhistorytemp'
 const dateClause=period==='weekly'?sql`h.week_end_date>=${f.from}::date and h.week_start_date<=${f.to}::date`:sql`h.date between ${f.from}::date and ${f.to}::date`
 const source=sql(table)
 const weeklyPaymentJoin=period==='weekly'?sql`left join lateral (${winnerSubscription('h',coverage)}) qualifying_week_payment on true`:sql``
 const weeklyPaymentRequired=period==='weekly'?sql`and qualifying_week_payment.id is not null`:sql``
 return sql`select h.id::text,coalesce(h.user_id,u_fallback.id)::text as user_id,h.event_id::text,h.portal_id,h.msisdn::text as msisdn,
 verified_bkash_payer.payer,verified_bkash_payer.payer_source,h.service_type,h.category,h.selection_category,h.selection_rank,
 coalesce(nullif(trim(r.events),''),'Quiz #'||h.event_id,'Unknown quiz') as quiz_name,
 coalesce(nullif(trim(profile.name),''),nullif(trim(coalesce(u.first_name,u_fallback.first_name)),''),nullif(trim(coalesce(u.username,u_fallback.username)),''),nullif(trim(h.msisdn::text),''),'Unknown player') as player_name,h.serial_no as rank,h.right_count as score,h.time_taken,h.status,h.legacy_published,${period==='weekly'?sql`h.week_start_date::text`:sql`h.date::text`} as date,${period==='weekly'?sql`h.week_start_date::text`:sql`h.date::text`} as period_start,${period==='weekly'?sql`h.week_end_date::text`:sql`h.date::text`} as period_end,a.amount_minor::text as expected_minor,a.currency,a.settlement_id::text,p.amount::text as paid_amount,p.disbursed_at::text as paid_at from ${source} h
 left join cms_rules r on r.id=h.event_id and r.company_id=15
 left join auth_user u on u.id=h.user_id
 left join lateral (
   select au.id,au.first_name,au.username from auth_user au
   where h.user_id is null and ${normalizePaymentPhone(sql`au.username`)}=${normalizePaymentPhone(sql`h.msisdn`)}
   order by au.id limit 1
 ) u_fallback on true
 left join lateral(select pd.name from quizapp_participantdetail pd where pd.user_id=coalesce(h.user_id,u_fallback.id) and pd.company_id=15
   order by pd.name_is_custom desc nulls last,pd.updated_at desc nulls last,pd.id desc limit 1) profile on true
 ${weeklyPaymentJoin}
 left join lateral (${winnerPayerQuery(period)}) verified_bkash_payer on true
 left join quiz_winner_awards a on a.winner_id=h.id and a.winner_type=${period} left join quizapp_winnerpayoutledger p on p.winner_id=h.id and p.winner_type=${period} where h.portal_id=15 and ${dateClause} and (${f.eventId}::bigint is null or h.event_id=${f.eventId}) and (${f.userId??null}::bigint is null or h.user_id=${f.userId??null}) and (${f.status}::text is null or (${f.status}='approved' and h.status=2) or (${f.status}='disbursed' and h.status=3) or (${f.status}='legacy' and h.legacy_published) or (${f.status}='pending' and h.status in (0,1)) or (${f.status}='disqualified' and h.status=-1))
 ${weeklyPaymentRequired}
 and (${f.q}='' or concat_ws(' ',profile.name,coalesce(u.first_name,u_fallback.first_name),coalesce(u.username,u_fallback.username)) ilike ${'%'+f.q+'%'} or h.msisdn ilike ${'%'+f.q+'%'} or verified_bkash_payer.payer ilike ${'%'+f.q+'%'} or r.events ilike ${'%'+f.q+'%'})`
}

export async function winnersReport(period:string,f:ReportFilters,database:any=sql):Promise<ReportData>{
 if(period==='mega'){const rows=await database`select r.id::text,r.events as quiz,r.current_rule_version_id::text as version,r.prize_policy->'mega' as policy,r.edate::text as date from cms_rules r where company_id=15 and is_event=true and (${f.eventId}::bigint is null or id=${f.eventId}) and prize_policy?'mega'`;return {...empty('configured campaign prize policies'),items:rows,total:rows.length,metrics:[metric('policies','Configured campaign prize policies',rows.length)],columns:columns('quiz','version','date','policy'),warnings:['This displays configured campaign awards. A campaign winner appears only after an official award record is created; configuring a prize does not manufacture a winner.']}}
 const coverage=period==='weekly'?await loadWinnerPaymentCoverage(database):undefined
 let counts: any
 if (!f.q) {
  const table=period==='weekly'?'quizapp_weeklywinnerhistorytemp':'quizapp_dailywinnerhistorytemp'
  const dateClause=period==='weekly'?sql`h.week_end_date>=${f.from}::date and h.week_start_date<=${f.to}::date`:sql`h.date between ${f.from}::date and ${f.to}::date`
  const source=sql(table)
  const weeklyPaymentJoin=period==='weekly'?sql`left join lateral (${winnerSubscription('h',coverage)}) qualifying_week_payment on true`:sql``
  const weeklyPaymentRequired=period==='weekly'?sql`and qualifying_week_payment.id is not null`:sql``

  const [res]=await database`with filtered_winners as (
    select h.id,h.status,h.legacy_published,a.amount_minor,
      ${period==='weekly'?sql`h.week_start_date`:sql`h.date`} as date,
      h.event_id,h.serial_no as rank
    from ${source} h
    left join cms_rules r on r.id=h.event_id and r.company_id=15
    left join quiz_winner_awards a on a.winner_id=h.id and a.winner_type=${period}
    ${weeklyPaymentJoin}
    where h.portal_id=15 and ${dateClause} and (${f.eventId}::bigint is null or h.event_id=${f.eventId}) and (${f.userId??null}::bigint is null or h.user_id=${f.userId??null}) and (${f.status}::text is null or (${f.status}='approved' and h.status=2) or (${f.status}='disbursed' and h.status=3) or (${f.status}='legacy' and h.legacy_published) or (${f.status}='pending' and h.status in (0,1)) or (${f.status}='disqualified' and h.status=-1))
    ${weeklyPaymentRequired}
  ),
  summary as (
    select count(*)::int as winners,count(*) filter(where status=3)::int as paid,
      count(*) filter(where legacy_published)::int as legacy,count(*) filter(where amount_minor is null)::int as unknown
    from filtered_winners
  ),
  page_ids as (
    select id from filtered_winners order by date desc,event_id,rank,id desc limit ${f.pageSize} offset ${(f.page-1)*f.pageSize}
  ),
  page as (
    select h.id::text,coalesce(h.user_id,u_fallback.id)::text as user_id,h.event_id::text,h.portal_id,h.msisdn::text as msisdn,
      verified_bkash_payer.payer,verified_bkash_payer.payer_source,h.service_type,h.category,h.selection_category,h.selection_rank,
      coalesce(nullif(trim(r.events),''),'Quiz #'||h.event_id,'Unknown quiz') as quiz_name,
      coalesce(nullif(trim(profile.name),''),nullif(trim(coalesce(u.first_name,u_fallback.first_name)),''),nullif(trim(coalesce(u.username,u_fallback.username)),''),nullif(trim(h.msisdn::text),''),'Unknown player') as player_name,
      h.serial_no as rank,h.right_count as score,h.time_taken,h.status,h.legacy_published,
      ${period==='weekly'?sql`h.week_start_date::text`:sql`h.date::text`} as date,
      ${period==='weekly'?sql`h.week_start_date::text`:sql`h.date::text`} as period_start,
      ${period==='weekly'?sql`h.week_end_date::text`:sql`h.date::text`} as period_end,
      a.amount_minor::text as expected_minor,a.currency,a.settlement_id::text,
      p.amount::text as paid_amount,p.disbursed_at::text as paid_at
    from page_ids
    join ${source} h on h.id=page_ids.id
    left join cms_rules r on r.id=h.event_id and r.company_id=15
    left join auth_user u on u.id=h.user_id
    left join lateral (
      select au.id,au.first_name,au.username from auth_user au
      where h.user_id is null and ${normalizePaymentPhone(sql`au.username`)}=${normalizePaymentPhone(sql`h.msisdn`)}
      order by au.id limit 1
    ) u_fallback on true
    left join lateral (
      select pd.name from quizapp_participantdetail pd
      where pd.user_id=coalesce(h.user_id,u_fallback.id) and pd.company_id=15
      order by pd.name_is_custom desc nulls last,pd.updated_at desc nulls last,pd.id desc limit 1
    ) profile on true
    left join lateral (${winnerPayerQuery(period)}) verified_bkash_payer on true
    left join quiz_winner_awards a on a.winner_id=h.id and a.winner_type=${period}
    left join quizapp_winnerpayoutledger p on p.winner_id=h.id and p.winner_type=${period}
    order by date desc,event_id,rank,h.id desc
  )
  select summary.*,coalesce((select jsonb_agg(to_jsonb(page)) from page),'[]'::jsonb) as items from summary`
  counts = res
 } else {
  const query=winnerRowsQuery(period,f,database,coverage)
  const [res]=await database`with records as materialized (${query}),
  page as(select * from records order by date desc,event_id,rank,id desc limit ${f.pageSize} offset ${(f.page-1)*f.pageSize})
  select count(*)::int as winners,count(*) filter(where status=3)::int as paid,
  count(*) filter(where legacy_published)::int as legacy,count(*) filter(where expected_minor is null)::int as unknown,
  coalesce((select jsonb_agg(to_jsonb(page)) from page),'[]'::jsonb) as items from records`
  counts = res
 }
 const pg={items:counts.items,total:Number(counts.winners)}
 let series: any[] = []
 let extra: any = undefined
 const warnings = ['Published and approved winner records are separate from recorded cash disbursement. Legacy prose is not treated as proof of an award amount.']
 let metrics = [
  metric('winners','Winner records',counts.winners),
  metric('paid','Records marked disbursed',counts.paid),
  metric('legacy','Previously published imported winners',counts.legacy),
  metric('unknown','Awards without a frozen cash amount',counts.unknown)
 ]

 if (period === 'weekly') {
  const hasSuccessfulWeekPayment=(alias:'h'|'q'='h')=>sql`and exists (${winnerSubscription(alias,coverage)})`
  const weeklySeries = await database`
   with all_weeks as (
    select distinct h.week_start_date::date as week_start, h.week_end_date::date as week_end
    from quizapp_weeklywinnerhistorytemp h join cms_rules r on r.id=h.event_id and r.company_id=15
    where h.portal_id = 15
      and (${f.eventId}::bigint is null or h.event_id = ${f.eventId})
   ),
   ordered_weeks as (
    select week_start, week_end,
           lag(week_start) over (order by week_start asc) as prev_week_start
    from all_weeks
   ),
   filtered_weeks as (
    select * from ordered_weeks
    where week_end >= ${f.from}::date and week_start <= ${f.to}::date
   ),
   week_players as (
    select distinct h.week_start_date::date as week_start,
                    coalesce(nullif(h.msisdn, ''), h.user_id::text) as player_id
    from quizapp_weeklywinnerhistorytemp h join cms_rules r on r.id=h.event_id and r.company_id=15
    where h.portal_id = 15
      and (${f.eventId}::bigint is null or h.event_id = ${f.eventId})
      ${hasSuccessfulWeekPayment()}
   ),
   week_stats as (
    select 
      w.week_start,
      w.week_end,
      count(h.id)::int as total_awards,
      count(distinct coalesce(nullif(h.msisdn, ''), h.user_id::text))::int as total_unique,
      count(distinct coalesce(nullif(h.msisdn, ''), h.user_id::text)) filter (
        where prev.player_id is not null
      )::int as repeat_prev_week,
      count(distinct coalesce(nullif(h.msisdn, ''), h.user_id::text)) filter (
        where prev.player_id is null
      )::int as new_vs_prev_week,
      count(distinct coalesce(nullif(h.msisdn, ''), h.user_id::text)) filter (
        where not exists (
          select 1 from week_players hist 
          where hist.week_start < w.week_start 
            and hist.player_id = coalesce(nullif(h.msisdn, ''), h.user_id::text)
        )
      )::int as first_time_ever
    from filtered_weeks w
    join quizapp_weeklywinnerhistorytemp h 
      on h.week_start_date::date = w.week_start 
     and h.portal_id = 15
     and (${f.eventId}::bigint is null or h.event_id = ${f.eventId})
    join cms_rules r on r.id=h.event_id and r.company_id=15
    left join week_players prev 
      on prev.week_start = w.prev_week_start 
     and prev.player_id = coalesce(nullif(h.msisdn, ''), h.user_id::text)
    where true ${hasSuccessfulWeekPayment()}
    group by w.week_start, w.week_end
    order by w.week_start asc
   )
   select 
     to_char(week_start, 'YYYY-MM-DD') as date,
     to_char(week_end, 'YYYY-MM-DD') as period_end,
     new_vs_prev_week as value,
     repeat_prev_week as secondary,
     first_time_ever,
     total_unique,
     total_awards,
     round((new_vs_prev_week::numeric / nullif(total_unique, 0)) * 100, 1)::float as deviation_pct,
     round((repeat_prev_week::numeric / nullif(total_unique, 0)) * 100, 1)::float as repeat_pct,
     round((first_time_ever::numeric / nullif(total_unique, 0)) * 100, 1)::float as first_time_pct
   from week_stats
  `
  series = weeklySeries

  const summary = (await database`
   select 
     count(distinct coalesce(nullif(h.msisdn, ''), h.user_id::text))::int as total_unique_winners,
     count(h.id)::int as total_awards
   from quizapp_weeklywinnerhistorytemp h join cms_rules r on r.id=h.event_id and r.company_id=15
   where h.portal_id = 15
     and h.week_end_date >= ${f.from}::date
     and h.week_start_date <= ${f.to}::date
     and (${f.eventId}::bigint is null or h.event_id = ${f.eventId})
     ${hasSuccessfulWeekPayment()}
  `)[0]

  const topRepeaters = await database`
   select coalesce(nullif(h.msisdn, ''), h.user_id::text) as player_id,
          coalesce(nullif(trim(p.name),''), nullif(trim(u.first_name),''), nullif(trim(u.username),''), h.msisdn, 'User #'||h.user_id) as player_name,
          count(distinct h.week_start_date)::int as weeks_won,
          count(h.id)::int as total_awards
   from quizapp_weeklywinnerhistorytemp h join cms_rules r on r.id=h.event_id and r.company_id=15
   left join auth_user u on u.id = h.user_id
   left join lateral (
     select name from quizapp_participantdetail pd 
     where pd.user_id = h.user_id and pd.company_id = 15
     order by pd.name_is_custom desc nulls last, pd.updated_at desc nulls last, pd.id desc limit 1
   ) p on true
   where h.portal_id = 15
     and h.week_end_date >= ${f.from}::date 
     and h.week_start_date <= ${f.to}::date
     and (${f.eventId}::bigint is null or h.event_id = ${f.eventId})
     ${hasSuccessfulWeekPayment()}
   group by coalesce(nullif(h.msisdn, ''), h.user_id::text), player_name
   order by total_awards desc, weeks_won desc
   limit 5
  `

  const totalUniqueWinners = Number(summary?.total_unique_winners || 0)
  const totalAwards = Number(summary?.total_awards || 0)
  const totalNew = weeklySeries.reduce((acc: number, w: any) => acc + Number(w.value || 0), 0)
  const totalSampledUnique = weeklySeries.reduce((acc: number, w: any) => acc + Number(w.total_unique || 0), 0)
  const avgDeviationPct = totalSampledUnique > 0 ? Number(((totalNew / totalSampledUnique) * 100).toFixed(1)) : 0
  const avgRepeatPct = Number((100 - avgDeviationPct).toFixed(1))
  const diversityRatio = totalAwards > 0 ? Number(((totalUniqueWinners / totalAwards) * 100).toFixed(1)) : 0

  extra = {
   weeklyBatches: weeklySeries,
   topRepeaters,
   avgDeviationPct,
   avgRepeatPct,
   diversityRatio,
   totalUniqueWinners,
   totalAwards
  }

  metrics = [
   metric('winners', 'Winner records', counts.winners),
   metric('unique_winners', 'Unique winners', totalUniqueWinners, 'count', 'Distinct players awarded weekly prizes'),
   metric('deviation_rate', 'Avg winner deviation', avgDeviationPct, 'percent', 'Percentage of weekly winners who did not win in the prior week'),
   metric('repeat_rate', 'Repeat winner rate', avgRepeatPct, 'percent', 'Percentage of weekly winners who won in the prior week'),
   metric('paid', 'Records marked disbursed', counts.paid),
   metric('diversity_ratio', 'Diversity ratio', diversityRatio, 'percent', 'Unique winners / total prize slots awarded'),
   metric('legacy', 'Previously published imported winners', counts.legacy),
   metric('unknown', 'Awards without a frozen cash amount', counts.unknown)
  ]
  warnings.push('Weekly winner deviation measures week-over-week winner turnover. Low deviation indicates consecutive repeating winners.')
 } else if (period === 'daily') {
  series = await database`
   select to_char(h.date::timestamp, 'YYYY-MM-DD') as date,
          count(distinct coalesce(nullif(h.msisdn, ''), h.user_id::text))::int as value,
          count(h.id)::int as secondary
   from quizapp_dailywinnerhistorytemp h
   where h.portal_id = 15
     and h.date between ${f.from}::date and ${f.to}::date
     and (${f.eventId}::bigint is null or h.event_id = ${f.eventId})
   group by 1 order by 1
  `
 }

 return {...empty('frozen official winner history and recorded awards',warnings),...pg,metrics,series,extra,columns:columns('date','period_end','quiz_name','player_name','msisdn','payer','service_type','selection_category','selection_rank','event_id','user_id','rank','score','time_taken','status','expected_minor','paid_amount')}
}
export async function prizesReport(topic:string,f:ReportFilters,database:any=sql):Promise<ReportData>{
  if (topic === 'disbursements') {
    const query = sql`select p.id::text,p.winner_type,p.winner_id::text,p.user_id::text,p.event_id::text,(p.amount*100)::numeric(20,0)::text as amount_minor,p.currency,to_char(p.disbursed_at,'YYYY-MM-DD"T"HH24:MI:SS') as date,p.recorded_by::text,coalesce(nullif(trim(pd.name),''),nullif(trim(u.first_name),''),nullif(trim(u.username),''),'Player #'||p.user_id) as player_name,coalesce(nullif(trim(u.username),''),'') as player_msisdn,coalesce(nullif(trim(u.username),''),'') as msisdn,pd.avatar_img as player_avatar_img,pd.avatar_id as player_avatar_id from quizapp_winnerpayoutledger p left join auth_user u on u.id=p.user_id left join lateral (select pd.name,pd.avatar_img,pd.avatar_id from quizapp_participantdetail pd where pd.user_id=p.user_id order by pd.name_is_custom desc nulls last,pd.updated_at desc nulls last,pd.id desc limit 1) pd on true where p.portal_id=15 and p.disbursed_at>=${f.from}::date and p.disbursed_at<${f.to}::date+1 and (${f.eventId}::bigint is null or p.event_id=${f.eventId}) and (${f.userId??null}::bigint is null or p.user_id=${f.userId??null})`
    const pg = await pageRows(query,f,database)
    const amount = (await database`select coalesce(sum(amount),0)*100 as total from quizapp_winnerpayoutledger where portal_id=15 and disbursed_at>=${f.from}::date and disbursed_at<${f.to}::date+1 and (${f.eventId}::bigint is null or event_id=${f.eventId}) and (${f.userId??null}::bigint is null or user_id=${f.userId??null})`)[0]
    return {...empty('actual winner payout ledger'),...pg,metrics:[metric('amount','Recorded cash paid',String(amount.total),'money'),metric('records','Cash disbursements',pg.total)],columns:columns('date','winner_type','winner_id','event_id','user_id','amount_minor','currency','recorded_by')}
  }
 const query=sql`select a.id::text,a.event_id::text,a.winner_type,a.winner_id::text,a.selection_category,a.rank,a.amount_minor::text,a.reward_kind,a.description,r.rule_version_id::text,r.period_start::text as date,r.period_end::text,coalesce(p.amount*100,0)::numeric(20,0)::text as paid_minor from quiz_winner_awards a join quiz_settlement_runs r on r.id=a.settlement_id left join quizapp_winnerpayoutledger p on p.winner_type=a.winner_type and p.winner_id=a.winner_id where a.portal_id=15 and r.period_end>=${f.from}::date and r.period_start<=${f.to}::date and (${f.eventId}::bigint is null or a.event_id=${f.eventId})`
 const pg=await pageRows(query,f,database);const summary=(await database`with awards as(${query}) select coalesce(sum(amount_minor::numeric),0)::text as expected,coalesce(sum(paid_minor::numeric),0)::text as paid,coalesce(sum(greatest(0,amount_minor::numeric-paid_minor::numeric)),0)::text as outstanding from awards`)[0]
 return {...empty('versioned frozen award obligations'),...pg,metrics:[metric('expected','Known frozen cash awards',summary.expected,'money'),metric('paid','Paid against these awards',summary.paid,'money'),metric('outstanding','Known outstanding awards',summary.outstanding,'money')],columns:columns('date','period_end','event_id','winner_type','selection_category','rank','amount_minor','paid_minor','reward_kind','rule_version_id'),warnings:['Only explicit versioned awards contribute to these totals. Older winner records without numeric policies have unknown obligations; inspect the Winners report.']}
}
export async function rewardsReport(topic:string,f:ReportFilters,database:any=sql):Promise<ReportData>{
  if (topic === 'streaks') {
    const query = sql`select s.id::text,s.user_id::text,case when s.last_played_date=(now() at time zone 'Asia/Dhaka')::date then s.current_streak else 0 end as current_streak,s.longest_streak,s.total_xp,s.last_played_date::text as date,coalesce(nullif(trim(pd.name),''),nullif(trim(u.first_name),''),nullif(trim(u.username),''),'Player #'||s.user_id) as player_name,coalesce(nullif(trim(u.username),''),'') as player_msisdn,coalesce(nullif(trim(u.username),''),'') as msisdn,pd.avatar_img as player_avatar_img,pd.avatar_id as player_avatar_id from quizapp_user_streak s left join auth_user u on u.id=s.user_id left join lateral (select pd.name,pd.avatar_img,pd.avatar_id from quizapp_participantdetail pd where pd.user_id=s.user_id order by pd.name_is_custom desc nulls last,pd.updated_at desc nulls last,pd.id desc limit 1) pd on true where s.portal_id=15 and (${f.userId??null}::bigint is null or s.user_id=${f.userId??null}) and s.last_played_date between ${f.from}::date and ${f.to}::date`
    const pg = await pageRows(query,f,database,f.sort==='streak'?sql.unsafe(`current_streak ${f.order},id desc`):sql`date desc,id desc`)
    const stats = (await database`with scoped as(${query}) select count(*) filter(where current_streak>0)::int as active,max(longest_streak)::int as longest from scoped`)[0]
    return {...empty('recorded gameplay streaks'),...pg,metrics:[metric('active','Active streaks today',stats.active),metric('longest','Longest stored streak',stats.longest)],columns:columns('user_id','date','current_streak','longest_streak','total_xp'),warnings:['A current streak must be anchored to today. Date filters select the stored last-played date; balances are current-state values.']}
  }
  const scope = sql`x.portal_id=15 and x.created_at>=${f.from}::date and x.created_at<${f.to}::date+1 and (${f.userId??null}::bigint is null or x.user_id=${f.userId??null}) and (${f.q}='' or x.source_event ilike ${'%'+f.q+'%'})`
  const query = sql`select x.id::text,x.user_id::text,x.xp_amount,x.source_event,x.balance_after,to_char(x.created_at,'YYYY-MM-DD"T"HH24:MI:SS') as date,coalesce(nullif(trim(pd.name),''),nullif(trim(u.first_name),''),nullif(trim(u.username),''),'Player #'||x.user_id) as player_name,coalesce(nullif(trim(u.username),''),'') as player_msisdn,coalesce(nullif(trim(u.username),''),'') as msisdn,pd.avatar_img as player_avatar_img,pd.avatar_id as player_avatar_id from quizapp_xp_ledger x left join auth_user u on u.id=x.user_id left join lateral (select pd.name,pd.avatar_img,pd.avatar_id from quizapp_participantdetail pd where pd.user_id=x.user_id order by pd.name_is_custom desc nulls last,pd.updated_at desc nulls last,pd.id desc limit 1) pd on true where ${scope}`
  const pg = await pageRows(query,f,database)
  const summary = (await database`select coalesce(sum(xp_amount) filter(where xp_amount>0),0)::bigint as earned,coalesce(-sum(xp_amount) filter(where xp_amount<0),0)::bigint as spent from quizapp_xp_ledger x where ${scope}`)[0]
  const series = await database`select to_char(x.created_at,'YYYY-MM-DD') as date,coalesce(sum(x.xp_amount) filter(where x.xp_amount>0),0)::bigint as value,coalesce(-sum(x.xp_amount) filter(where x.xp_amount<0),0)::bigint as secondary from quizapp_xp_ledger x where ${scope} group by 1 order by 1`
  return {...empty('recorded XP reward and spend ledger'),...pg,metrics:[metric('earned','Recorded XP earned',summary.earned,'xp'),metric('spent','Recorded XP spent',summary.spent,'xp'),metric('net','Net XP movement',Number(summary.earned)-Number(summary.spent),'xp')],series,columns:columns('date','user_id','source_event','xp_amount','balance_after'),warnings:['Imported gameplay is not automatically an XP credit. All amounts are recorded reward/spend entries.']}
}
export function referralRowsQuery(topic:string,f:ReportFilters,database:any=sql){
 if(topic==='commissions'){
  return sql`with event_commissions as (
   select
    ('event-' || er.id)::text as id,
    to_char(er.created_at, 'YYYY-MM-DD"T"HH24:MI:SS') as date,
    'tournament_purchase' as commission_type,
    er.event_id::text as event_id,
    coalesce(nullif(trim(r.events), ''), 'Tournament #' || er.event_id) as event_name,
    er.referrer_user_id::text as referrer_id,
    coalesce(nullif(trim(p_ref.name), ''), nullif(trim(u_ref.first_name), ''), nullif(trim(u_ref.username), ''), 'Unknown Referrer') as referrer_name,
    case
      when u_ref.username ~ '^880[0-9]{10}$' then substr(u_ref.username, 3)
      when u_ref.username ~ '^[0-9]{10}$' then '0' || u_ref.username
      else coalesce(u_ref.username, '')
    end as referrer_msisdn,
    case
      when sub_ref.payer ~ '^880[0-9]{10}$' then substr(sub_ref.payer, 3)
      when sub_ref.payer ~ '^[0-9]{10}$' then '0' || sub_ref.payer
      when sub_ref.payer is not null and trim(sub_ref.payer) <> '' and upper(trim(sub_ref.payer)) <> 'N/A' then trim(sub_ref.payer)
      when u_ref.username ~ '^880[0-9]{10}$' then substr(u_ref.username, 3)
      when u_ref.username ~ '^[0-9]{10}$' then '0' || u_ref.username
      else coalesce(u_ref.username, '')
    end as referrer_payer,
    p_ref.avatar_id as referrer_avatar_id,
    p_ref.avatar_img as referrer_avatar_img,
    er.referrer_is_subscribed,
    er.buyer_user_id::text as buyer_id,
    coalesce(nullif(trim(p_buyer.name), ''), nullif(trim(u_buyer.first_name), ''), nullif(trim(u_buyer.username), ''), 'Unknown Player') as buyer_name,
    case
      when u_buyer.username ~ '^880[0-9]{10}$' then substr(u_buyer.username, 3)
      when u_buyer.username ~ '^[0-9]{10}$' then '0' || u_buyer.username
      else coalesce(u_buyer.username, '')
    end as buyer_msisdn,
    p_buyer.avatar_id as buyer_avatar_id,
    p_buyer.avatar_img as buyer_avatar_img,
    coalesce(er.event_base_price, 0)::numeric(12,2)::text as base_price,
    coalesce(er.discounted_price_paid, 0)::numeric(12,2)::text as price_paid,
    coalesce(er.referrer_commission_amount, 0)::numeric(12,2)::text as commission_amount,
    er.commission_status as status,
    er.created_at as created_at_raw
   from quizapp_referral_event_rewards er
   left join cms_rules r on r.id = er.event_id and r.company_id = 15
   left join auth_user u_ref on u_ref.id = er.referrer_user_id
   left join lateral (
    select payer from subscription_subscriptions
    where user_id = er.referrer_user_id and payer is not null and trim(payer) <> '' and upper(trim(payer)) <> 'N/A'
    order by (upper(coalesce("paymentStatus", '')) in ('SUCCESS', 'SUCCEEDED', 'SUCCEEDED_PAYMENT')) desc, id desc limit 1
   ) sub_ref on true
   left join lateral (
    select pd.name, pd.avatar_id, pd.avatar_img
    from quizapp_participantdetail pd
    where pd.user_id = er.referrer_user_id and pd.company_id = 15
    order by pd.name_is_custom desc nulls last, pd.updated_at desc nulls last, pd.id desc limit 1
   ) p_ref on true
   left join auth_user u_buyer on u_buyer.id = er.buyer_user_id
   left join lateral (
    select pd.name, pd.avatar_id, pd.avatar_img
    from quizapp_participantdetail pd
    where pd.user_id = er.buyer_user_id and pd.company_id = 15
    order by pd.name_is_custom desc nulls last, pd.updated_at desc nulls last, pd.id desc limit 1
   ) p_buyer on true
   where er.portal_id = 15
    and er.created_at >= ${f.from}::date and er.created_at < ${f.to}::date + 1
    and (${f.eventId}::bigint is null or er.event_id = ${f.eventId})
    and (${f.userId ?? null}::bigint is null or er.referrer_user_id = ${f.userId ?? null} or er.buyer_user_id = ${f.userId ?? null})
    and (${f.status}::text is null or upper(er.commission_status) = upper(${f.status}))
    and (${f.q} = ''
      or concat_ws(' ', p_ref.name, u_ref.first_name, u_ref.username, sub_ref.payer) ilike ${'%' + f.q + '%'}
      or concat_ws(' ', p_buyer.name, u_buyer.first_name, u_buyer.username) ilike ${'%' + f.q + '%'}
      or r.events ilike ${'%' + f.q + '%'})
  ),
  subscription_commissions as (
   select
    ('sub-' || rd.id)::text as id,
    to_char(rd.created_at, 'YYYY-MM-DD"T"HH24:MI:SS') as date,
    'subscription' as commission_type,
    null::text as event_id,
    'Subscription Referral' as event_name,
    rd.referee_id::text as referrer_id,
    coalesce(nullif(trim(p_ref.name), ''), nullif(trim(u_ref.first_name), ''), nullif(trim(u_ref.username), ''), 'Unknown Referrer') as referrer_name,
    case
      when u_ref.username ~ '^880[0-9]{10}$' then substr(u_ref.username, 3)
      when u_ref.username ~ '^[0-9]{10}$' then '0' || u_ref.username
      else coalesce(u_ref.username, '')
    end as referrer_msisdn,
    case
      when sub_ref.payer ~ '^880[0-9]{10}$' then substr(sub_ref.payer, 3)
      when sub_ref.payer ~ '^[0-9]{10}$' then '0' || sub_ref.payer
      when sub_ref.payer is not null and trim(sub_ref.payer) <> '' and upper(trim(sub_ref.payer)) <> 'N/A' then trim(sub_ref.payer)
      when u_ref.username ~ '^880[0-9]{10}$' then substr(u_ref.username, 3)
      when u_ref.username ~ '^[0-9]{10}$' then '0' || u_ref.username
      else coalesce(u_ref.username, '')
    end as referrer_payer,
    p_ref.avatar_id as referrer_avatar_id,
    p_ref.avatar_img as referrer_avatar_img,
    true as referrer_is_subscribed,
    rd.referral_user_id::text as buyer_id,
    coalesce(nullif(trim(p_buyer.name), ''), nullif(trim(u_buyer.first_name), ''), nullif(trim(u_buyer.username), ''), 'Unknown Player') as buyer_name,
    case
      when u_buyer.username ~ '^880[0-9]{10}$' then substr(u_buyer.username, 3)
      when u_buyer.username ~ '^[0-9]{10}$' then '0' || u_buyer.username
      else coalesce(u_buyer.username, '')
    end as buyer_msisdn,
    p_buyer.avatar_id as buyer_avatar_id,
    p_buyer.avatar_img as buyer_avatar_img,
    coalesce(rd.amount, 0)::numeric(12,2)::text as base_price,
    coalesce(rd.amount, 0)::numeric(12,2)::text as price_paid,
    coalesce(rd.amount, 0)::numeric(12,2)::text as commission_amount,
    rd.status as status,
    rd.created_at as created_at_raw
   from quizapp_referdetails rd
   left join auth_user u_ref on u_ref.id = rd.referee_id
   left join lateral (
    select payer from subscription_subscriptions
    where user_id = rd.referee_id and payer is not null and trim(payer) <> '' and upper(trim(payer)) <> 'N/A'
    order by (upper(coalesce("paymentStatus", '')) in ('SUCCESS', 'SUCCEEDED', 'SUCCEEDED_PAYMENT')) desc, id desc limit 1
   ) sub_ref on true
   left join lateral (
    select pd.name, pd.avatar_id, pd.avatar_img
    from quizapp_participantdetail pd
    where pd.user_id = rd.referee_id and pd.company_id = 15
    order by pd.name_is_custom desc nulls last, pd.updated_at desc nulls last, pd.id desc limit 1
   ) p_ref on true
   left join auth_user u_buyer on u_buyer.id = rd.referral_user_id
   left join lateral (
    select pd.name, pd.avatar_id, pd.avatar_img
    from quizapp_participantdetail pd
    where pd.user_id = rd.referral_user_id and pd.company_id = 15
    order by pd.name_is_custom desc nulls last, pd.updated_at desc nulls last, pd.id desc limit 1
   ) p_buyer on true
   where rd.portal_id = 15 and rd.amount > 0
    and rd.created_at >= ${f.from}::date and rd.created_at < ${f.to}::date + 1
    and (${f.eventId}::bigint is null)
    and (${f.userId ?? null}::bigint is null or rd.referee_id = ${f.userId ?? null} or rd.referral_user_id = ${f.userId ?? null})
    and (${f.status}::text is null or upper(rd.status) = upper(${f.status}))
    and (${f.q} = ''
      or concat_ws(' ', p_ref.name, u_ref.first_name, u_ref.username, sub_ref.payer) ilike ${'%' + f.q + '%'}
      or concat_ws(' ', p_buyer.name, u_buyer.first_name, u_buyer.username) ilike ${'%' + f.q + '%'})
    and not exists (
      select 1 from quizapp_referral_event_rewards er2
      where er2.buyer_user_id = rd.referral_user_id
        and er2.referrer_user_id = rd.referee_id
        and er2.commission_status in ('SUBSCRIPTION_CREDITED', 'SUBSCRIPTION_LEGACY_CREDIT')
    )
  ),
  combined as (
   select * from event_commissions
   union all
   select * from subscription_commissions
  )
  select * from combined`
 }
 return sql`select
  r.id::text,
  to_char(r.created_at, 'YYYY-MM-DD"T"HH24:MI:SS') as date,
  r.referee_id::text as referrer_id,
  coalesce(nullif(trim(p_ref.name), ''), nullif(trim(u_ref.first_name), ''), nullif(trim(u_ref.username), ''), 'Unknown Referrer') as referrer_name,
  case
    when u_ref.username ~ '^880[0-9]{10}$' then substr(u_ref.username, 3)
    when u_ref.username ~ '^[0-9]{10}$' then '0' || u_ref.username
    else coalesce(u_ref.username, '')
  end as referrer_msisdn,
  case
    when sub_ref.payer ~ '^880[0-9]{10}$' then substr(sub_ref.payer, 3)
    when sub_ref.payer ~ '^[0-9]{10}$' then '0' || sub_ref.payer
    when sub_ref.payer is not null and trim(sub_ref.payer) <> '' and upper(trim(sub_ref.payer)) <> 'N/A' then trim(sub_ref.payer)
    when u_ref.username ~ '^880[0-9]{10}$' then substr(u_ref.username, 3)
    when u_ref.username ~ '^[0-9]{10}$' then '0' || u_ref.username
    else coalesce(u_ref.username, '')
  end as referrer_payer,
  p_ref.avatar_id as referrer_avatar_id,
  p_ref.avatar_img as referrer_avatar_img,
  r.referral_user_id::text as buyer_id,
  coalesce(nullif(trim(p_buyer.name), ''), nullif(trim(u_buyer.first_name), ''), nullif(trim(u_buyer.username), ''), 'Unknown Player') as buyer_name,
  case
    when u_buyer.username ~ '^880[0-9]{10}$' then substr(u_buyer.username, 3)
    when u_buyer.username ~ '^[0-9]{10}$' then '0' || u_buyer.username
    else coalesce(u_buyer.username, '')
  end as buyer_msisdn,
  p_buyer.avatar_id as buyer_avatar_id,
  p_buyer.avatar_img as buyer_avatar_img,
  coalesce(r.referred_code, '') as referral_code,
  r.status,
  round(greatest(coalesce(r.amount, 0), coalesce(s.credited, 0)) + coalesce(s.event_amount, 0), 2)::text as commission_amount,
  coalesce(s.purchases_count, 0)::int as events_purchased,
  50 as bonus_xp,
  r.created_at as created_at_raw
 from quizapp_referdetails r
 left join auth_user u_ref on u_ref.id = r.referee_id
 left join lateral (
  select payer from subscription_subscriptions
  where user_id = r.referee_id and payer is not null and trim(payer) <> '' and upper(trim(payer)) <> 'N/A'
  order by (upper(coalesce("paymentStatus", '')) in ('SUCCESS', 'SUCCEEDED', 'SUCCEEDED_PAYMENT')) desc, id desc limit 1
 ) sub_ref on true
 left join lateral (
  select pd.name, pd.avatar_id, pd.avatar_img
  from quizapp_participantdetail pd
  where pd.user_id = r.referee_id and pd.company_id = 15
  order by pd.name_is_custom desc nulls last, pd.updated_at desc nulls last, pd.id desc limit 1
 ) p_ref on true
 left join auth_user u_buyer on u_buyer.id = r.referral_user_id
 left join lateral (
  select pd.name, pd.avatar_id, pd.avatar_img
  from quizapp_participantdetail pd
  where pd.user_id = r.referral_user_id and pd.company_id = 15
  order by pd.name_is_custom desc nulls last, pd.updated_at desc nulls last, pd.id desc limit 1
 ) p_buyer on true
 left join lateral (
  select
    sum(referrer_commission_amount) filter (where commission_status in ('SUBSCRIPTION_CREDITED', 'SUBSCRIPTION_LEGACY_CREDIT')) as credited,
    sum(referrer_commission_amount) filter (where commission_status not in ('SUBSCRIPTION_CREDITED', 'SUBSCRIPTION_LEGACY_CREDIT')) as event_amount,
    count(*)::int as purchases_count
  from quizapp_referral_event_rewards
  where buyer_user_id = r.referral_user_id and referrer_user_id = r.referee_id and portal_id = 15
    and (${f.eventId}::bigint is null or event_id = ${f.eventId})
 ) s on true
 where r.portal_id = 15
  and r.created_at >= ${f.from}::date and r.created_at < ${f.to}::date + 1
  and (${f.eventId}::bigint is null or exists(select 1 from quizapp_referral_event_rewards where buyer_user_id = r.referral_user_id and referrer_user_id = r.referee_id and event_id = ${f.eventId}))
  and (${f.userId ?? null}::bigint is null or r.referee_id = ${f.userId ?? null} or r.referral_user_id = ${f.userId ?? null})
  and (${f.status}::text is null or upper(r.status) = upper(${f.status}))
  and (${f.q} = ''
    or concat_ws(' ', p_ref.name, u_ref.first_name, u_ref.username, sub_ref.payer) ilike ${'%' + f.q + '%'}
    or concat_ws(' ', p_buyer.name, u_buyer.first_name, u_buyer.username) ilike ${'%' + f.q + '%'}
    or r.referred_code ilike ${'%' + f.q + '%'})`
}

export async function referralsReport(topic:string,f:ReportFilters,database:any=sql):Promise<ReportData>{
 const isCommissions = topic === 'commissions'
 const query = referralRowsQuery(topic, f, database)
 if (isCommissions) {
  const [counts] = await database`with records as materialized (${query}),
  page as (select * from records order by created_at_raw desc limit ${f.pageSize} offset ${(f.page - 1) * f.pageSize})
  select
   count(*)::int as total,
   count(distinct referrer_id)::int as referrers,
   coalesce(sum(commission_amount::numeric), 0) * 100 as amount,
   coalesce(sum(commission_amount::numeric) filter (where upper(status) in ('CONFIRMED', 'SUBSCRIPTION_CREDITED', 'EARNED')), 0) * 100 as credited,
   coalesce(sum(commission_amount::numeric) filter (where upper(status) in ('PENDING', 'UNREVIEWED')), 0) * 100 as pending,
   coalesce((select jsonb_agg(to_jsonb(page)) from page), '[]'::jsonb) as items
  from records`
  const pg = { items: counts.items, total: Number(counts.total) }
  return {
   ...empty('referral event and subscription commissions ledger'),
   ...pg,
   metrics: [
    metric('amount', 'Total referral commission', String(counts.amount), 'money'),
    metric('credited', 'Credited / confirmed commission', String(counts.credited), 'money'),
    metric('pending', 'Pending commission', String(counts.pending), 'money'),
    metric('referrers', 'Unique active referrers', counts.referrers)
   ],
   columns: columns('date', 'commission_type', 'event_name', 'referrer_name', 'referrer_msisdn', 'referrer_payer', 'buyer_name', 'buyer_msisdn', 'base_price', 'price_paid', 'commission_amount', 'status'),
   warnings: ['Referral commissions accrue from referred tournament entry purchases and subscription validations.', 'Confirmed status reflects administrative approval or provider credit.']
  }
 }
 const [counts] = await database`with records as materialized (${query}),
  page as (select * from records order by created_at_raw desc limit ${f.pageSize} offset ${(f.page - 1) * f.pageSize})
  select
   count(*)::int as referrals,
   count(distinct buyer_id)::int as buyers,
   count(distinct referrer_id)::int as referrers,
   coalesce(sum(commission_amount::numeric), 0) * 100 as amount,
   coalesce((select jsonb_agg(to_jsonb(page)) from page), '[]'::jsonb) as items
  from records`
 const pg = { items: counts.items, total: Number(counts.referrals) }
 return {
  ...empty('referral relationships and player onboarding'),
  ...pg,
  metrics: [
   metric('referrals', 'Referral relationships', counts.referrals),
   metric('buyers', 'Unique referred players', counts.buyers),
   metric('referrers', 'Unique active referrers', counts.referrers),
   metric('amount', 'Recorded referral commission', String(counts.amount), 'money'),
   metric('xp', 'Total referral bonus XP', counts.referrals * 100, 'xp')
  ],
  columns: columns('date', 'referrer_name', 'referrer_msisdn', 'referrer_payer', 'buyer_name', 'buyer_msisdn', 'referral_code', 'bonus_xp', 'events_purchased', 'commission_amount', 'status'),
  warnings: ['Legacy subscription commission and equivalent credited reward rows are reconciled using the larger recorded value, not added twice. Confirmed/payment states remain separate from a referral registration.']
 }
}
