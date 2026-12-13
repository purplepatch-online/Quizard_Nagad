import { beforeAll, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import sql from '../src/db'
import { initDatabaseSchema } from '../scripts/initTestDb'
import { app } from '../src/index'
import { invalidateEventCatalog } from '../src/lib/eventCatalog'
import { subscriptionReferralQuote, moneyMinor } from '../src/lib/referralPricing'
import { creditSubscriptionReferral } from '../src/lib/subscriptionReferral'
import { recordLedgerEvent } from '../src/lib/paymentLedger'
import { FakeNagad, fakeConfig } from './helpers/fakeNagad'

beforeAll(initDatabaseSchema)

async function scenario(run: (f: any) => Promise<void>) {
  const tag = randomUUID().replaceAll('-', '').slice(0, 10)
  const ids: number[] = []
  const rules: number[] = []
  const previousSecret = process.env.BKASH_WEBHOOK_SECRET
  process.env.BKASH_WEBHOOK_SECRET = 'referral-flow-test'
  const user = async () => {
    const suffix = String(Date.now()).slice(-7) + ids.length
    const [u] = await sql`insert into auth_user (username,first_name,is_active,is_staff,is_superuser,date_joined)
      values (${'19' + suffix}, ${tag + ids.length},true,false,false,(now() at time zone 'Asia/Dhaka')) returning *`
    ids.push(Number(u.id))
    const token = randomUUID()
    const code = ('R' + tag + ids.length).slice(0, 12)
    await sql`insert into authtoken_token(key,user_id,created) values (${token},${u.id},(now() at time zone 'Asia/Dhaka'))`
    await sql`insert into quizapp_participantdetail(user_id,company_id,name,code,created_at,updated_at)
      values (${u.id},15,${tag + ids.length},${code},(now() at time zone 'Asia/Dhaka'),(now() at time zone 'Asia/Dhaka'))`
    return {...u, token, code}
  }
  const rule = async (service: string, price = 30) => {
    const [r] = await sql`insert into cms_rules(events,is_event,company_id,status,subscription_service_type,
      subscription_price,subscription_frequency,subscription_currency,sdate,edate)
      values (${'Referral test ' + tag},true,15,'active',${service},${price},'WEEKLY','BDT',
      (now() at time zone 'Asia/Dhaka')::date - 1,(now() at time zone 'Asia/Dhaka')::date + 30) returning *`
    rules.push(Number(r.id)); invalidateEventCatalog(); return r
  }
  const headers = (u: any) => ({Authorization: `Token ${u.token}`, 'Content-Type': 'application/json'})
  try {
    const owner = await user(), buyer = await user()
    const r = await rule('Referral-' + tag)
    const apply = await app.request('/api/redeemedCode', {method:'PUT', headers:headers(buyer), body:JSON.stringify({code:owner.code,portal:15})})
    expect(apply.status).toBe(200)
    const subscription = async (target = r) => {
      const quote = await subscriptionReferralQuote(buyer.id,15,Number(target.id),target.subscription_service_type,target.subscription_price)
      const [s] = await sql`insert into subscription_subscriptions(user_id,company_id,"serviceType",status,active,expired,
        amount,"paymentStatus","subscriptionRequestId",request_data,created_at,updated_at)
        values (${buyer.id},15,${target.subscription_service_type},'PENDING',false,false,${quote.finalPrice},'PENDING',
        ${'Referral-' + randomUUID()},${sql.json({event_id:Number(target.id),referral_pricing:quote.snapshot})},
        (now() at time zone 'Asia/Dhaka'),(now() at time zone 'Asia/Dhaka')) returning *`
      return s
    }
    const payment = (s: any, more = {}) => ({subscriptionRequestId:s.subscriptionRequestId,
      subscriptionId: Number(s.id) + 1000000, paymentId:Number(s.id) + 2000000,
      trxId:'TRX-' + s.id, paymentStatus:'SUCCEEDED_PAYMENT', amount:15, ...more})
    // Nagad writes payment events straight into the ledger (bKash posted them to a webhook).
    const webhook = async (payload: any) => {
      const result = await recordLedgerEvent(payload)
      return { status: 202, json: async () => result }
    }
    await run({owner,buyer,r,rule,user,headers,subscription,payment,webhook})
  } finally {
    if (previousSecret === undefined) delete process.env.BKASH_WEBHOOK_SECRET
    else process.env.BKASH_WEBHOOK_SECRET = previousSecret
    const subscriptions = await sql`select id,"subscriptionRequestId" from subscription_subscriptions where user_id=any(${ids}::bigint[])`
    if (subscriptions.length) {
      if ((await sql`select to_regclass('ad_conversion_jobs') as present`)[0].present)
        await sql`delete from ad_conversion_jobs where subscription_id=any(${subscriptions.map(s=>s.id)}::bigint[])`
      await sql`delete from subscription_webhook_events where "SubscriptionRequestId"=any(${subscriptions.map(s=>s.subscriptionRequestId)}::text[])`
    }
    await sql`delete from quizapp_referral_event_rewards where buyer_user_id=any(${ids}::bigint[]) or referrer_user_id=any(${ids}::bigint[])`
    await sql`delete from quizapp_referdetails where referral_user_id=any(${ids}::bigint[]) or referee_id=any(${ids}::bigint[])`
    await sql`delete from nagad_payments where subscription_id in (select id from nagad_subscriptions where user_id=any(${ids}::bigint[]))`
    await sql`delete from nagad_subscriptions where user_id=any(${ids}::bigint[])`
    await sql`delete from subscription_subscriptions where user_id=any(${ids}::bigint[])`
    await sql`delete from quizapp_xp_ledger where user_id=any(${ids}::bigint[])`
    await sql`delete from quizapp_user_streak where user_id=any(${ids}::bigint[])`
    await sql`delete from quizapp_participantdetail where user_id=any(${ids}::bigint[])`
    await sql`delete from authtoken_token where user_id=any(${ids}::bigint[])`
    await sql`delete from auth_user where id=any(${ids}::bigint[])`
    await sql`delete from cms_rules where id=any(${rules}::bigint[])`
    invalidateEventCatalog()
  }
}

test('referral quote, custom service checkout and Nagad checkout agree on the 50% first payment', async () => scenario(async f => {
  const price = await (await app.request(`/api/referral/events/${f.r.id}/price?basePrice=1`,{headers:f.headers(f.buyer)})).json()
  expect(price).toMatchObject({basePrice:30,finalPrice:15,discountAmount:15,isDiscountApplied:true})
  const xp = await sql`select user_id,sum(xp_amount)::int as xp from quizapp_xp_ledger where user_id=any(${[f.owner.id,f.buyer.id]}::bigint[]) group by user_id`
  expect(xp.map(r=>r.xp)).toEqual([50,50])
  const original = globalThis.fetch
  const saved = { ...process.env }
  const config = fakeConfig()
  Object.assign(process.env, {
    NAGAD_BASE_URL: config.baseUrl, NAGAD_MERCHANT_ID: config.merchantId, NAGAD_MERCHANT_PRIVATE_KEY: config.merchantPrivateKey,
    NAGAD_GATEWAY_PUBLIC_KEY: config.gatewayPublicKey, NAGAD_SYMMETRIC_KEY: config.symmetricKey, NAGAD_SYMMETRIC_IV: config.symmetricIv,
    NAGAD_TOKEN_ENCRYPTION_KEY: config.tokenEncryptionKey,
  })
  const fake = new FakeNagad()
  globalThis.fetch = fake.fetch
  try {
    const response = await app.request('/subscription/create',{method:'POST',headers:f.headers(f.buyer),
      body:JSON.stringify({service_type:f.r.subscription_service_type,event_id:Number(f.r.id)})})
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body).toMatchObject({amount:30,firstPaymentAmount:15,finalPrice:15,isDiscountApplied:true})
    expect(new URL(body.redirectURL).hostname).toBe('sandbox.mynagad.com')
    const [s] = await sql`select request_data,amount,to_char("startDate",'YYYY-MM-DD') as start,to_char("createdAt",'YYYY-MM-DD') as created from subscription_subscriptions where user_id=${f.buyer.id}`
    expect(s.request_data.referral_pricing).toMatchObject({base_minor:3000,first_payment_minor:1500,commission_minor:1500})
    expect(Number(s.amount)).toBe(15); expect(s.start).toBe(s.created)
    const [n] = await sql`select weekly_fee, first_payment_amount, period_days from nagad_subscriptions where user_id=${f.buyer.id} order by id desc limit 1`
    expect(Number(n.weekly_fee)).toBe(30); expect(Number(n.first_payment_amount)).toBe(15); expect(n.period_days).toBe(7)
  } finally {
    globalThis.fetch = original
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key]
    Object.assign(process.env, saved)
  }
}))

test('payment-only webhook grants access and credits exactly once, including retries and changed CMS prices', async () => scenario(async f => {
  const s = await f.subscription()
  await sql`update cms_rules set subscription_price=60 where id=${f.r.id}`
  const payload = f.payment(s,{firstPayment:false,payer:'+8801912345678',dueDate:'2030-01-01T20:00:00Z'})
  expect((await f.webhook(payload)).status).toBe(202)
  expect((await f.webhook(payload)).status).toBe(202)
  expect((await f.webhook({...payload,subscriptionStatus:'SUCCEEDED'})).status).toBe(202)
  const rewards = await sql`select * from quizapp_referral_event_rewards where buyer_user_id=${f.buyer.id}`
  expect(rewards).toHaveLength(1)
  expect(Number(rewards[0].event_base_price)).toBe(30)
  expect(Number(rewards[0].discounted_price_paid)).toBe(15)
  expect(Number(rewards[0].referrer_commission_amount)).toBe(15)
  const [ref] = await sql`select amount,status from quizapp_referdetails where referral_user_id=${f.buyer.id}`
  expect(Number(ref.amount)).toBe(15); expect(ref.status).toBe('PENDING')
  const [sub] = await sql`select status,active,payer,to_char(last_payment,'YYYY-MM-DD HH24:MI:SS') as paid from subscription_subscriptions where id=${s.id}`
  expect(sub.status).toBe('SUCCEEDED');expect(sub.active).toBe(true);expect(sub.payer).toBe('+8801912345678');expect(sub.paid).toBe('2030-01-02 00:00:00')
}))

test('approval, failure, missing identity, wrong amount and renewals cannot generate commission', async () => scenario(async f => {
  const s=await f.subscription()
  expect((await f.webhook({subscriptionRequestId:s.subscriptionRequestId,subscriptionStatus:'REGISTERED'})).status).toBe(202)
  for (const p of [f.payment(s,{paymentStatus:'FAILED_PAYMENT'}), f.payment(s,{amount:30}),
    f.payment(s,{paymentId:null,trxId:null}), f.payment(s,{paymentType:'RENEWAL'}), {status:'SUCCEEDED',amount:15}]) {
    expect(await creditSubscriptionReferral(s,p)).toBe(false)
  }
  expect((await sql`select id from quizapp_referral_event_rewards where buyer_user_id=${f.buyer.id}`).length).toBe(0)
  const response = await app.request(`/api/events/${f.r.id}/purchase?transactionId=fake`,{method:'POST',headers:f.headers(f.buyer)})
  expect(response.status).toBe(409)
}))

test('one discount per billing service, imported paid history, no self referral and deterministic paisa rounding', async () => scenario(async f => {
  const alternate=await f.rule(f.r.subscription_service_type)
  const s=await f.subscription()
  expect((await f.webhook(f.payment(s))).status).toBe(202)
  const used=await subscriptionReferralQuote(f.buyer.id,15,alternate.id,alternate.subscription_service_type,30)
  expect(used.isDiscountApplied).toBe(false)
  const other=await f.rule('Other-'+randomUUID().slice(0,8),30.01)
  const eligible=await subscriptionReferralQuote(f.buyer.id,15,other.id,other.subscription_service_type,'30.01')
  expect(eligible.finalPrice).toBe(15.01);expect(eligible.discountAmount).toBe(15)
  await sql`insert into subscription_subscriptions(payer,company_id,"serviceType",status,"paymentStatus")
    values (${'0'+f.buyer.username},15,${other.subscription_service_type},'CANCELLED','SUCCEEDED_PAYMENT')`
  expect((await subscriptionReferralQuote(f.buyer.id,15,other.id,other.subscription_service_type,30.01)).isDiscountApplied).toBe(false)
  await sql`delete from subscription_subscriptions where payer=${'0'+f.buyer.username} and user_id is null`
  const self = await app.request('/api/referral/code',{method:'PUT',headers:f.headers(f.owner),body:JSON.stringify({code:f.owner.code})})
  expect(self.status).toBe(409)
  expect(moneyMinor('not money')).toBeNull();expect(moneyMinor('1.001')).toBeNull()
}))

test('different services accrue separate commissions and preserve paid history after an admin payout', async () => scenario(async f => {
  const s=await f.subscription()
  await f.webhook(f.payment(s))
  await sql`update quizapp_referdetails set status='CONFIRMED' where referral_user_id=${f.buyer.id}`
  const other=await f.rule('Other-'+randomUUID().slice(0,8))
  const next=await f.subscription(other)
  const attempts=await Promise.all([f.webhook(f.payment(next)),f.webhook(f.payment(next,{subscriptionStatus:'SUCCEEDED'}))])
  expect(attempts.every(r=>r.status===202)).toBe(true)
  const [ref]=await sql`select amount,status from quizapp_referdetails where referral_user_id=${f.buyer.id}`
  expect(Number(ref.amount)).toBe(15);expect(ref.status).toBe('PENDING')
  const summary=await (await app.request('/api/referral/summary',{headers:f.headers(f.owner)})).json()
  expect(summary.totalCommissionEarnedTk).toBe(30)
}))


test('cancelling after payment never restores the first-payment discount', async () => scenario(async f => {
  const s = await f.subscription()
  await f.webhook(f.payment(s))
  await f.webhook(f.payment(s,{subscriptionStatus:'CANCELLED',paymentStatus:'CANCELLED'}))
  await f.webhook(f.payment(s,{subscriptionStatus:'ACTIVE',paymentId:Number(s.id)+3000000,amount:30}))
  const [cancelled]=await sql`select status,active from subscription_subscriptions where id=${s.id}`
  expect(cancelled.status).toBe('CANCELLED');expect(cancelled.active).toBe(false)
  const quote = await subscriptionReferralQuote(f.buyer.id,15,f.r.id,f.r.subscription_service_type,30)
  expect(quote.isDiscountApplied).toBe(false)
  const rows = await sql`select referrer_commission_amount from quizapp_referral_event_rewards where buyer_user_id=${f.buyer.id}`
  expect(rows).toHaveLength(1)
}))

test('invalid and repeated code application cannot change ownership or award XP twice', async () => scenario(async f => {
  const retry=await app.request('/api/referral/code',{method:'PUT',headers:f.headers(f.buyer),body:JSON.stringify({code:f.owner.code})})
  expect(retry.status).toBe(409)
  const regular=await subscriptionReferralQuote(f.owner.id,15,f.r.id,f.r.subscription_service_type,30)
  expect(regular.isDiscountApplied).toBe(false);expect(regular.finalPrice).toBe(30)
  await app.request('/api/participantProfileEdit',{method:'POST',headers:f.headers(f.owner),body:JSON.stringify({redeemed_code:f.buyer.code})})
  const [owner]=await sql`select redeemed_code from quizapp_participantdetail where user_id=${f.owner.id}`
  expect(owner.redeemed_code).toBeNull()
  const [xp]=await sql`select sum(xp_amount)::int as total from quizapp_xp_ledger where user_id=${f.buyer.id}`
  expect(xp.total).toBe(50)
}))

test('legacy discounted subscriptions without snapshots can recover a missed commission', async () => scenario(async f => {
  const s = await f.subscription()
  await sql`update subscription_subscriptions set request_data='{}'::jsonb where id=${s.id}`
  const legacy = {...s,request_data:{event_id:Number(f.r.id)},user_id:null,payer:'0'+f.buyer.username}
  expect(await creditSubscriptionReferral(legacy,f.payment(s))).toBe(true)
  expect(await creditSubscriptionReferral(legacy,f.payment(s))).toBe(false)
  const [reward]=await sql`select discounted_price_paid,referrer_commission_amount from quizapp_referral_event_rewards where buyer_user_id=${f.buyer.id}`
  expect(Number(reward.discounted_price_paid)).toBe(15)
  expect(Number(reward.referrer_commission_amount)).toBe(15)
}))
