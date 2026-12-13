import { randomInt } from 'node:crypto'
import { uuid } from './campaignValidation'
import { normalizedAdPhone } from './adEvents'

// Only these BCS Meta campaigns are authorized for temporary-account checkout.
// These identifiers are not phone numbers and must never be used as ad phone hashes.
const META_BCS_CAMPAIGN_IDS = [289, 295] as const

export async function loginMetaCampaignGuest(db: any, resolve: any, login: any, body: any) {
  if (!uuid(body.visit_id) || !uuid(body.session_id)) throw new Error('Invalid campaign visit.')
  const visit = (await db`select v.id, v.campaign_id, v.event_id, v.user_id, u.username
    from campaign_visits v left join auth_user u on u.id = v.user_id
    where v.id = ${body.visit_id} and v.session_id = ${body.session_id}
      and v.campaign_id in (289, 295) and v.event_id = 149
      and v.created_at >= (now() at time zone 'Asia/Dhaka') - interval '15 minutes'`)[0]
  const campaignId = Number(visit?.campaign_id)
  if (!visit || !META_BCS_CAMPAIGN_IDS.includes(campaignId as typeof META_BCS_CAMPAIGN_IDS[number]) || Number(visit.event_id) !== 149) throw new Error('This visit is not eligible for guest checkout.')
  const campaign = await resolve('tournament/BCS', campaignId)
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  if (!campaign || campaign.state !== 'active' || Number(campaign.rule?.id) !== 149
    || campaign.rule.status !== 'active' || (campaign.rule.sdate && campaign.rule.sdate > today)
    || (campaign.rule.edate && campaign.rule.edate < today)) throw new Error('Campaign is not currently available.')
  if (visit.user_id && !/^20\d{8}$/.test(visit.username || '')) throw new Error('Use the existing authenticated account for this visit.')
  let msisdn = visit.username
  if (!msisdn) {
    for (let attempt = 0; attempt < 20; attempt++) {
      const candidate = `20${String(randomInt(0, 100000000)).padStart(8, '0')}`
      const existing = await db`select id from auth_user where username in (${candidate}, ${`0${candidate}`}, ${`880${candidate}`}) limit 1`
      if (!existing.length) { msisdn = candidate; break }
    }
    if (!msisdn) throw new Error('Guest checkout is busy. Please retry.')
  }
  const result = await login({ msisdn, portal: 15, qcid: campaignId, campaign_visit_id: visit.id }, true)
  if (!result?.token) throw new Error('Guest login could not be completed.')
  return { ...result, msisdn }
}

export async function getMetaGuestPayment(db: any, userId: number, requestId: string) {
  const row = (await db`select s.id, s.user_id, s.campaign_id, s.campaign_attribution, u.username,
      w."PayloadJson"::jsonb->>'payer' as paid_payer, w."PaymentStatus" as confirmed_status
    from subscription_subscriptions s join auth_user u on u.id=s.user_id
    left join lateral (select "PayloadJson", "PaymentStatus" from subscription_webhook_events
      where "SubscriptionRequestId"=s."subscriptionRequestId"
        and upper(coalesce("PaymentStatus",''))='SUCCEEDED_PAYMENT' order by id limit 1) w on true
    where s.user_id=${userId} and s."subscriptionRequestId"=${requestId}
      and s.company_id=15 and s.campaign_id in (289, 295) and s."serviceType"='BCS'`)[0]
  return row && /^20\d{8}$/.test(row.username || '') ? row : null
}

export async function completeMetaGuestProfile(db: any, login: any, userId: number, body: any) {
  const name = String(body.name || '').trim()
  if (!name || name.length > 200) throw new Error('Enter a valid profile name.')
  const payment = await getMetaGuestPayment(db, userId, String(body.subscription_request_id || ''))
  if (!payment || payment.confirmed_status?.toUpperCase() !== 'SUCCEEDED_PAYMENT') throw new Error('A confirmed BCS Meta campaign guest payment is required.')
  const payer = normalizedAdPhone(payment.paid_payer)
  if (!payer || payer !== normalizedAdPhone(body.msisdn)) throw new Error('Use the mobile number confirmed by the Nagad payment. If it is not available yet, try again shortly.')
  const msisdn = payer.slice(3)
  const result = await login({ msisdn, portal: 15 })
  if (!result?.token) throw new Error('Profile login could not be completed.')
  await db.begin(async (tx: any) => {
    const target = (await tx`select user_id from authtoken_token where key=${result.token} limit 1`)[0]
    if (!target?.user_id) throw new Error('Profile account was not found.')
    const moved = await tx`update subscription_subscriptions set user_id=${target.user_id},
      updated_at=(now() at time zone 'Asia/Dhaka') where id=${payment.id} and user_id=${userId}
      and campaign_id=${payment.campaign_id} returning id`
    if (!moved.length) throw new Error('This checkout has already been paired. Refresh the page.')
    await tx`update quizapp_participantdetail set name=${name},name_is_custom=true,
      updated_at=(now() at time zone 'Asia/Dhaka') where user_id=${target.user_id} and company_id=15`
    const visitId = payment.campaign_attribution?.visit_id
    if (uuid(visitId)) await tx`update campaign_visits set user_id=${target.user_id}
      where id=${visitId} and user_id=${userId} and campaign_id=${payment.campaign_id}`
  })
  return { token: result.token, msisdn, name }
}
