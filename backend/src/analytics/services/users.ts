import {subscriptionCtes} from '../subscriptions'
import {playScope,playerIdentity} from './gameplay'
import sql from '../../db'
import {metric,columns,pageRows,playerFilter,empty,type ReportData} from '../contracts'
import type {ReportFilters} from '../filters'

export async function usersReport(f:ReportFilters,database:any=sql):Promise<ReportData>{
  const paid = sql`select user_id, min(paid_at)::date as first_paid from analytics_payment_facts where user_id is not null and status='succeeded' and kind<>'refund' and (amount_minor is null or amount_minor>0) group by user_id`
  const eligibility = playerFilter(f)
  const selected = sql`(${f.userId??null}::bigint is null or u.id=${f.userId??null}) and (${f.q}='' or u.username ilike ${'%'+f.q+'%'} or u.first_name ilike ${'%'+f.q+'%'} or exists (select 1 from quizapp_participantdetail pd where pd.user_id=u.id and pd.company_id=15 and pd.name ilike ${'%'+f.q+'%'})) and (${f.band}='all' or u.rating_band=${f.band}) and (${f.subscription}='all' or (${f.subscription}='subscribed')=exists(select 1 from active_subscriptions a where a.account_id=u.id))`

  const stock = (await database`
    with ${subscriptionCtes()},paid as (${paid}),
    scoped as (
      select u.id, u.date_joined, u.rating, paid.first_paid
      from auth_user u
      left join paid on paid.user_id = u.id
      where ${eligibility} and u.date_joined < (${f.to}::date + 1) and ${selected}
    )
    select count(*)::int as total,
           count(*) filter(where date_joined >= ${f.from}::date)::int as new_users,
           count(*) filter(where first_paid >= ${f.from}::date and first_paid <= ${f.to}::date)::int as new_paid,
           count(*) filter(where first_paid is not null)::int as paid,
           avg(rating)::numeric(10,2) as rating
    from scoped
  `)[0]

  const scopedRows = sql`
    with ${subscriptionCtes()}
    select u.id, u.username,
           coalesce(nullif(pd.name, ''), nullif(u.first_name, ''), 'Player ' || u.id) as name,
           u.rating, u.rating_band,
           to_char(u.date_joined, 'YYYY-MM-DD"T"HH24:MI:SS') as date,
           u.is_active,
           paid.first_paid::text as first_paid
    from auth_user u
    left join lateral (
      select name from quizapp_participantdetail
      where user_id = u.id and company_id = 15
      order by id desc limit 1
    ) pd on true
    left join (${paid}) paid on paid.user_id = u.id
    where ${eligibility}
      and u.date_joined >= ${f.from}::date and u.date_joined < (${f.to}::date + 1)
      and ${selected}
  `

  const pg = await pageRows(scopedRows, f, database, f.sort === 'rating' ? sql.unsafe(`rating ${f.order}, id ${f.order}`) : sql.unsafe(`date ${f.order}, id ${f.order}`))

  const series = await database`
    with ${subscriptionCtes()},dates as (
      select generate_series(${f.from}::date, ${f.to}::date, '1 day')::date as day
    ),
    daily_users as (
      select u.date_joined::date as day, count(*)::int as cnt
      from auth_user u
      left join (${paid}) paid on paid.user_id = u.id
      where ${eligibility}
        and u.date_joined >= ${f.from}::date and u.date_joined < (${f.to}::date + 1)
        and ${selected}
      group by 1
    ),
    daily_paid as (
      select first_paid as day, count(*)::int as cnt
      from (${paid}) paid
      join auth_user u on u.id = paid.user_id
      where ${eligibility}
        and first_paid >= ${f.from}::date and first_paid <= ${f.to}::date
        and ${selected}
      group by 1
    )
    select dates.day::text as date,
           coalesce(u.cnt, 0)::int as value,
           coalesce(p.cnt, 0)::int as secondary
    from dates
    left join daily_users u on u.day = dates.day
    left join daily_paid p on p.day = dates.day
    order by dates.day
  `

  const activity = (await database`select count(distinct ${playerIdentity})::int as active from quizapp_quizplaysummery q where ${playScope(f)} and q.is_valid=true`)[0]

  return {
    source: 'accounts + successful payment observations',
    warnings: [
      'New paid subscribers means the first successful payment observed across all available history; historical coverage may be incomplete.',
      'Registered accounts are scoped by name/rating/paid filters; event filtering applies to quiz activity, not account registration.'
    ],
    metrics: [
      metric('total_users', 'Total unique registered accounts', stock.total, 'count', 'Distinct player account IDs registered by the range end.'),
      metric('new_users', 'New registered users', stock.new_users, 'count', 'Accounts whose registration falls inside the selected dates.'),
      metric('new_subscribers', 'New paid subscribers', stock.new_paid, 'count', 'Distinct users whose earliest observed successful payment falls in this range; renewals do not add another user.'),
      metric('paid_users', 'Users with a paid history', stock.paid),
      metric('active_players', 'Active quiz players', activity.active),
      metric('average_rating', 'Average rating', stock.rating, 'rating')
    ],
    series,
    columns: columns('id', 'name', 'username', 'rating', 'rating_band', 'date', 'first_paid'),
    ...pg
  }
}

export async function accountRatings(f:ReportFilters,database:any=sql):Promise<ReportData>{
  const query = sql`select id::text,user_id::text,event_id::text,round_score,rating_before,rating_delta,rating_after,to_char(created_at,'YYYY-MM-DD"T"HH24:MI:SS') as date from quizard_participant_rating_history where portal_id=15 and user_id=${f.userId} and created_at>=${f.from}::date and created_at<${f.to}::date+1 and (${f.eventId}::bigint is null or event_id=${f.eventId})`
  const pg = await pageRows(query,f,database)
  const latest = await database`select distinct on(event_id) event_id,rating_after from quizard_participant_rating_history where user_id=${f.userId} and portal_id=15 order by event_id,created_at desc,id desc`
  const series = await database`select to_char(created_at,'YYYY-MM-DD') as date,event_id::text as event,rating_after as value from quizard_participant_rating_history where user_id=${f.userId} and portal_id=15 and (${f.eventId}::bigint is null or event_id=${f.eventId}) and created_at>=${f.from}::date and created_at<${f.to}::date+1 order by created_at,id`
  return {
    ...empty('recorded event rating ledger'),
    ...pg,
    metrics: [
      metric('rating','Current overall rating',Math.max(0,...latest.map((r:any)=>Number(r.rating_after))),'rating'),
      metric('records','Rating changes',pg.total)
    ],
    series,
    columns: columns('date','event_id','round_score','rating_before','rating_delta','rating_after'),
    warnings: f.eventId ? [] : ['Choose a quiz to view a single rating trajectory. Points from different quizzes are separated by event.']
  }
}
