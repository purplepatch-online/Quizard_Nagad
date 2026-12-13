import { getEventCatalog } from '../lib/eventCatalog'
import type { Context } from 'hono'
import sql from '../db'
import { getAuthenticatedUser } from './authControllers'
import { hasAnySubscription } from '../lib/subscriptionAccess'
import { subscriptionReferralQuote } from '../lib/referralPricing'
import { checkoutAttribution } from '../lib/campaigns'
import { starcomOfferAmount } from '../lib/starcomOffer'

const REFERRAL_XP = 50
const COMMISSION = 0.5
const portalOf = (value: unknown) => {
  const portal = Number(value ?? process.env.DEFAULT_PORTAL_ID ?? 15)
  return Number.isInteger(portal) && portal > 0 ? portal : 15
}
const money = (value: unknown) => {
  const amount = Number(value)
  return Number.isFinite(amount) && amount >= 0 ? Math.round(amount * 100) / 100 : null
}
const maskMsisdn = (value: unknown) => {
  const msisdn = String(value ?? '')
  return msisdn.length >= 7 ? `${msisdn.slice(0, 3)}****${msisdn.slice(-3)}` : '017******00'
}

const isSubscribed = async (userId: number) => {
  return hasAnySubscription(userId, null)
}

export const applyReferralCode = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ error: 'Unauthorized' }, 401)
  const body = await c.req.json<{ code?: string; referCode?: string; portal?: number }>()
    .catch(() => ({} as { code?: string; referCode?: string; portal?: number }))
  const code = String(body.code ?? body.referCode ?? '').trim().slice(0, 12)
  const portal = portalOf(body.portal)
  if (!code) return c.json({ error: 'Referral code is required.' }, 400)

  try {
    const result = await sql.begin(async (tx) => {
      const owner = (await tx`
        select p.user_id, u.username
        from quizapp_participantdetail p
        join auth_user u on u.id = p.user_id
        where p.company_id = ${portal} and lower(p.code) = lower(${code})
        order by p.id desc limit 1
      `)[0]
      if (!owner?.user_id || Number(owner.user_id) === Number(user.id)) {
        return { status: 'invalid_code', xpAwarded: 0 }
      }

      const participant = (await tx`
        select id, redeemed_code
        from quizapp_participantdetail
        where user_id = ${user.id} and company_id = ${portal}
        order by id desc limit 1 for update
      `)[0]
      if (!participant) return { status: 'profile_not_found', xpAwarded: 0 }
      if (participant.redeemed_code) return { status: 'already_referred', xpAwarded: 0 }

      const prior = await tx`
        select id from quizapp_referdetails
        where referral_user_id = ${user.id} and portal_id = ${portal}
        limit 1
      `
      if (prior[0]) return { status: 'already_referred', xpAwarded: 0 }

      await tx`
        update quizapp_participantdetail
        set redeemed_code = ${code}, updated_at = (now() at time zone 'Asia/Dhaka')
        where id = ${participant.id}
      `
      await tx`
        insert into quizapp_referdetails
          (referral_user_id, referee_id, referred_code, portal_id, amount, status, created_at, updated_at)
        values
          (${user.id}, ${owner.user_id}, ${code}, ${portal}, 0, 'PENDING',
           (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka'))
      `

      for (const target of [
        { id: Number(user.id), msisdn: String(user.username), source: 'referral_refer_bonus' },
        { id: Number(owner.user_id), msisdn: String(owner.username), source: 'referral_invite_bonus' },
      ]) {
        const streak = (await tx`
          select id, total_xp from quizapp_user_streak
          where user_id = ${target.id} and portal_id = ${portal}
          order by id desc limit 1 for update
        `)[0]
        const balance = Number(streak?.total_xp ?? 0) + REFERRAL_XP
        if (streak) {
          await tx`update quizapp_user_streak set total_xp = ${balance}, updated_at = (now() at time zone 'Asia/Dhaka') where id = ${streak.id}`
        } else {
          await tx`
            insert into quizapp_user_streak
              (user_id, msisdn, portal_id, current_streak, longest_streak, total_xp, created_at, updated_at)
            values (${target.id}, ${target.msisdn}, ${portal}, 0, 0, ${REFERRAL_XP},
              (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka'))
          `
        }
        await tx`
          insert into quizapp_xp_ledger
            (user_id, msisdn, portal_id, xp_amount, source_event, balance_after, created_at)
          values (${target.id}, ${target.msisdn}, ${portal}, ${REFERRAL_XP}, ${target.source}, ${balance},
            (now() at time zone 'Asia/Dhaka'))
        `
      }
      return { status: 'applied', xpAwarded: REFERRAL_XP }
    })

    if (result.status !== 'applied') {
      const messages: Record<string, string> = {
        invalid_code: 'Invalid referral code.',
        profile_not_found: 'Participant profile not found.',
        already_referred: 'You have already used a referral code.',
      }
      return c.json({ error: messages[result.status] ?? 'Referral code could not be applied.' }, 409)
    }
    return c.json({ success: true, message: 'Referral code applied. 50 XP awarded to both players.', xpAwarded: REFERRAL_XP })
  } catch (error) {
    console.error('Referral code application failed:', error)
    return c.json({ error: 'Unable to apply referral code.' }, 500)
  }
}

export const getReferralSummary = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ error: 'Unauthorized' }, 401)
  const portal = portalOf(c.req.query('portal'))

  try {
    const [participant, referrals, rewards, subscribed, referralXp] = await Promise.all([
      sql`select code from quizapp_participantdetail where user_id = ${user.id} and company_id = ${portal} order by id desc limit 1`,
      sql`
        select r.id, r.referral_user_id, r.amount, r.status, to_char(r.created_at, 'YYYY-MM-DD"T"HH24:MI:SS') as created_at,
               u.username as referred_msisdn, p.name as player_name, p.avatar_img, p.avatar_id
        from quizapp_referdetails r
        left join auth_user u on u.id = r.referral_user_id
        left join lateral (select name,avatar_img,avatar_id from quizapp_participantdetail
          where user_id=r.referral_user_id and company_id=r.portal_id order by id desc limit 1) p on true
        where r.referee_id = ${user.id} and r.portal_id = ${portal}
        order by r.created_at desc
      `,
      sql`select event_id, buyer_user_id, event_base_price, referrer_commission_amount, commission_status from quizapp_referral_event_rewards where referrer_user_id = ${user.id} and portal_id = ${portal}`,
      isSubscribed(user.id),
      sql`select coalesce(sum(xp_amount),0)::int as earned from quizapp_xp_ledger
        where user_id=${user.id} and portal_id=${portal}
          and source_event in ('referral_refer_bonus','referral_invite_bonus')`,
    ])

    const history = referrals.map((referral: any) => {
      const buyerRewards = rewards.filter((reward: any) => Number(reward.buyer_user_id) === Number(referral.referral_user_id))
      const subscriptionLedgerTotal = buyerRewards
        .filter((reward: any) => ['SUBSCRIPTION_CREDITED', 'SUBSCRIPTION_LEGACY_CREDIT'].includes(reward.commission_status))
        .reduce((sum: number, reward: any) => sum + Number(reward.referrer_commission_amount ?? 0), 0)
      const eventAmount = buyerRewards
        .filter((reward: any) => reward.commission_status === 'EARNED')
        .reduce((sum: number, reward: any) => sum + Number(reward.referrer_commission_amount ?? 0), 0)
      const subscriptionAmount = Number(referral.amount ?? 0)
      const amount = Math.round((Math.max(subscriptionAmount, subscriptionLedgerTotal) + eventAmount) * 100) / 100
      return {
        playerName: referral.player_name ?? 'Quizard Player',
        avatarImg: referral.avatar_img,
        avatarId: referral.avatar_id,
        msisdn: maskMsisdn(referral.referred_msisdn),
        referralAmount: amount,
        referralStatus: amount > 0 || rewards.some((reward: any) => Number(reward.buyer_user_id) === Number(referral.referral_user_id)) ? 'accepted' : 'pending',
        paymentStatus: subscriptionAmount > 0 ? referral.status : 'PENDING',
        createdAt: referral.created_at,
      }
    })

    const earned = rewards.filter((reward: any) => reward.commission_status === 'EARNED')
      .reduce((sum: number, reward: any) => sum + Number(reward.referrer_commission_amount ?? 0), 0)
    const subscriptionCommission = referrals.reduce((sum: number, referral: any) => {
      const ledgerTotal = rewards
        .filter((reward: any) => Number(reward.buyer_user_id) === Number(referral.referral_user_id)
          && ['SUBSCRIPTION_CREDITED', 'SUBSCRIPTION_LEGACY_CREDIT'].includes(reward.commission_status))
        .reduce((earnedForBuyer: number, reward: any) => earnedForBuyer + Number(reward.referrer_commission_amount ?? 0), 0)
      return sum + Math.max(Number(referral.amount ?? 0), ledgerTotal)
    }, 0)
    const forfeited = rewards.filter((reward: any) => reward.commission_status === 'FORFEITED_UNSUBSCRIBED')
      .reduce((sum: number, reward: any) => sum + Math.round(Number(reward.event_base_price ?? 0) * COMMISSION * 100) / 100, 0)

    return c.json({
      referralCode: participant[0]?.code ?? '',
      totalReferredPlayers: referrals.length,
      totalXpEarnedFromReferrals: Number(referralXp[0]?.earned ?? 0),
      totalCommissionEarnedTk: Math.round((earned + subscriptionCommission) * 100) / 100,
      forfeitedCommissionTk: Math.round(forfeited * 100) / 100,
      isCurrentlySubscribed: subscribed,
      referrals: history,
    })
  } catch (error) {
    console.error('Referral summary failed:', error)
    return c.json({ error: 'Unable to load referral summary.' }, 500)
  }
}

export const getEventPrice = async (c: Context) => {
  const user = await getAuthenticatedUser(c)
  if (!user) return c.json({ error: 'Unauthorized' }, 401)
  const eventId = Number(c.req.param('eventId'))
  const portal = portalOf(c.req.query('portal'))
  const rule=(await getEventCatalog(portal)).find(rule=>rule.id===eventId && rule.status==='active')
  const basePrice=rule ? money(rule.subscription_price) : null
  if (!Number.isInteger(eventId) || eventId <= 0) return c.json({ error: 'eventId must be valid.' }, 400)
  if (basePrice === null) return c.json({ error: 'basePrice must be a non-negative number.' }, 400)

  let quotedBase = basePrice
  const visitId = c.req.query('campaign_visit_id')
  if (visitId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(visitId)) {
    const visit = (await sql`select event_id from campaign_visits where id=${visitId}
      and (user_id is null or user_id=${user.id}) limit 1`)[0]
    if (Number(visit?.event_id) === eventId) {
      try {
        const attribution = await checkoutAttribution(c.req.query(), user.id, eventId, false)
        quotedBase = starcomOfferAmount(attribution, eventId, basePrice)
      } catch {
        return c.json({error:'Campaign pricing is unavailable. Reopen the campaign link.'},400)
      }
    }
  }
  const quote = await subscriptionReferralQuote(user.id, portal, eventId, rule.subscription_service_type, quotedBase)
  return c.json({ eventId, basePrice: quote.basePrice, finalPrice: quote.finalPrice,
    isDiscountApplied: quote.isDiscountApplied, discountAmount: quote.discountAmount,
    discountReason: quote.isDiscountApplied ? '50% referral discount on the first payment' : 'Regular Price' })
}

/** Legacy entry endpoint cannot fabricate a payment or commission. */
export const purchaseEvent = async (c: Context) => {
  if (!(await getAuthenticatedUser(c))) return c.json({ error: 'Unauthorized' }, 401)
  return c.json({ success: false, code: 'PAYMENT_VERIFICATION_REQUIRED',
    error: 'Complete subscription checkout. Referral commission is recorded automatically after a successful bKash payment.' }, 409)
}
