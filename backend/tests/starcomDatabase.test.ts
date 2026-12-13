import { expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import sql from '../src/db'
import { saveStarcomAttribution, starcomCheckoutMetadata, queueStarcomConversion } from '../src/lib/starcomQueue'
import { deliverStarcomJob } from '../src/lib/starcomDelivery'
import { claimGenericCampaignCallback } from '../src/lib/campaignCallbackQueue'

test('Starcom migration, attribution, first-user queue, receipt and retry run against isolated PostgreSQL fixtures', async () => {
  const old = process.env.STARCOM_QCIDS
  process.env.STARCOM_QCIDS = '9001'
  const rollback = new Error('rollback isolated Starcom fixtures')
  try {
    await sql.begin(async tx => {
      const schema = 'starcom_test_' + randomUUID().replaceAll('-', '')
      await tx.unsafe(`create schema ${schema}; set local search_path to ${schema}, public;`).simple()
      await tx.unsafe(`
        create table subscription_subscriptions(id bigint primary key, user_id bigint, company_id bigint, payer text,
          "subscriptionRequestId" text, "SubscriptionID" bigint, "paymentStatus" text, click_id varchar(255));
        create table subscription_webhook_events(id bigint primary key, "SubscriptionRequestId" text,
          "PaymentStatus" text, "PayloadJson" jsonb, "TransactionId" text, "ReceivedAt" timestamp, "ProcessedAt" timestamp);
        create table webhook_webhook("subscriptionRequestId" text, "subscriptionId" bigint,
          "paymentStatus" text, "trxId" text, amount numeric, "timeStamp" timestamp);
        create table campaign_visits(id uuid primary key, campaign_id bigint, user_id bigint, source jsonb,
          created_at timestamp, click_id varchar(255));
        create table campaign_campaign(id bigint primary key, service bigint, published_revision_id bigint, lifecycle text);
        create table analytics_payment_facts(subscription_id bigint, portal_id bigint, user_id bigint, verified boolean,
          status text, amount_minor bigint, kind text, provider_transaction_id text, paid_at timestamp);
        create table campaign_conversions(id bigint primary key, campaign_id bigint);
        create table campaign_adnetwork(id bigint primary key, callback_hosts jsonb, callback_enabled boolean, enabled boolean);
        create table campaign_callback_jobs(id bigint primary key, conversion_id bigint, vendor_id bigint, url text,
          status text, attempts integer default 0, available_at timestamp default (now() at time zone 'Asia/Dhaka'),
          updated_at timestamp, error text);
      `).simple()
      const migration = (await readFile(new URL('../migrations/20261017_starcom_tracking.sql', import.meta.url), 'utf8'))
        .replace(/^BEGIN;\s*/, '').replace(/COMMIT;\s*$/, '')
      await tx.unsafe(migration).simple()
      const db: any = Object.assign((parts: any, ...values: any[]) => (tx as any)(parts, ...values), {
        begin: (fn: any) => fn(tx),
      })
      await tx`insert into campaign_campaign values (9001,15,1,'published')`
      const click = 'x'.repeat(512)
      const body = { starcom_qcid: '9001', starcom_click_id: click, starcom_clicked_at: new Date(Date.now() - 60000).toISOString() }
      const attribution = await saveStarcomAttribution(db, 3, body)
      expect(attribution.click_id).toBe(click)
      expect(attribution.clicked_at.endsWith('+06:00')).toBe(true)
      const replay = await saveStarcomAttribution(db, 3, { ...body, starcom_clicked_at: new Date().toISOString() })
      expect(replay.clicked_at).toBe(attribution.clicked_at)
      expect(await starcomCheckoutMetadata(db, 3, { qcid: '295' }, null)).toBeNull()
      const metadata = await starcomCheckoutMetadata(db, 3, {}, { campaign_id: 9001 })
      expect(metadata.click_id).toBe(click)
      const s = { id: 44, company_id: 15, user_id: 3, campaign_id: 9001, payer: '1712345678', currency: 'BDT',
        subscriptionRequestId: 'request-starcom', request_data: { starcom: metadata } }
      const p = { paymentStatus: 'SUCCEEDED_PAYMENT', amount: 15, trxId: 'test-first-trx', firstPayment: true,
        timeStamp: new Date().toISOString() }
      await tx`insert into subscription_subscriptions values (44,3,15,'1712345678','request-starcom',12,'SUCCEEDED_PAYMENT',null)`
      await tx`insert into subscription_webhook_events values (10,'request-starcom','SUCCEEDED_PAYMENT',${tx.json(p)},
        'test-first-trx',(now() at time zone 'Asia/Dhaka'),(now() at time zone 'Asia/Dhaka'))`
      await queueStarcomConversion(db, s, p)
      await queueStarcomConversion(db, s, p)
      let jobs = await tx`select * from starcom_conversion_jobs`
      expect(jobs).toHaveLength(1)
      expect(JSON.parse(jobs[0].request_body).val).toBe(15)
      await tx`update starcom_conversion_jobs set status='sending',attempts=1`
      await deliverStarcomJob(db, { ...jobs[0], attempts: 1 }, 'unit-test-secret',
        (async () => Response.json({ status: 'ok', conversion_id: 'starcom-test-receipt' })) as any)
      jobs = await tx`select * from starcom_conversion_jobs`
      expect(jobs[0].status).toBe('sent')
      expect(jobs[0].conversion_id).toBe('starcom-test-receipt')
      expect((await tx`select * from starcom_delivery_attempts`)).toHaveLength(1)
      await queueStarcomConversion(db, s)
      expect((await tx`select * from starcom_conversion_jobs`)).toHaveLength(1)
      // A different user with a previously paid game must not enter the queue.
      await tx`insert into subscription_subscriptions values (40,4,15,'1812345678','old-paid-game',13,'SUCCEEDED_PAYMENT',null)`
      const another = { ...s, id: 45, user_id: 4, payer: '1812345678', subscriptionRequestId: 'request-second-user' }
      await tx`insert into subscription_subscriptions values (45,4,15,'1812345678','request-second-user',14,'SUCCEEDED_PAYMENT',null)`
      await tx`insert into subscription_webhook_events values (11,'request-second-user','SUCCEEDED_PAYMENT',
        ${tx.json({ ...p, trxId: 'other-trx' })},'other-trx',(now() at time zone 'Asia/Dhaka'),(now() at time zone 'Asia/Dhaka'))`
      await queueStarcomConversion(db, another)
      expect((await tx`select * from starcom_conversion_jobs`)).toHaveLength(1)
      // Temporary failures persist a backoff and an attempt log, not a receipt.
      await tx`update starcom_conversion_jobs set status='sending',attempts=2,conversion_id=null`
      await deliverStarcomJob(db, { ...jobs[0], attempts: 2 }, 'unit-test-secret',
        (async () => new Response('', { status: 503 })) as any)
      const retry = (await tx`select *,available_at > (now() at time zone 'Asia/Dhaka') as delayed from starcom_conversion_jobs`)[0]
      expect(retry.status).toBe('queued')
      expect(retry.delayed).toBe(true)
      expect(retry.conversion_id).toBeNull()
      // Both campaigns can share an enabled vendor: only the Starcom QCID is suppressed.
      await tx`insert into campaign_adnetwork values (7,'[]',true,true)`
      await tx`insert into campaign_conversions values (1000,9001),(1001,9002)`
      await tx`insert into campaign_callback_jobs(id,conversion_id,vendor_id,url,status)
        values (1,1000,7,'https://example.com/starcom','queued'),(2,1001,7,'https://example.com/other','queued')`
      const generic = await claimGenericCampaignCallback(db)
      expect(Number(generic.id)).toBe(2)
      const genericJobs = await tx`select id,status,error from campaign_callback_jobs order by id`
      expect(genericJobs[0].status).toBe('failed')
      expect(genericJobs[0].error).toContain('Starcom')
      expect(genericJobs[1].status).toBe('sending')
      throw rollback
    })
  } catch (error) { if (error !== rollback) throw error }
  finally { if (old === undefined) delete process.env.STARCOM_QCIDS; else process.env.STARCOM_QCIDS = old }
}, 20000)
