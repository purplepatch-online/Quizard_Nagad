import sql from '../src/db'

try {
  const [database] = await sql`select current_database() as name`
  if (database.name !== 'pp_quiz_portal_stage') throw new Error('Staging database required.')
  const response = await fetch('https://cms.quizard.live/api/campaigns/resolve?path=campaign&qcid=301')
  if (!response.ok) throw new Error('Public campaign configuration unavailable.')
  const source: any = await response.json()
  if (source.id !== 301 || source.event_id !== 150 || !source.config) throw new Error('Unexpected source campaign.')
  await sql.begin(async tx => {
    await tx`select pg_advisory_xact_lock(hashtext('starcom-301-staging-setup'))`
    const existing = (await tx`select id from campaign_campaign where id=301`)[0]
    if (existing) throw new Error('Campaign 301 already exists; no records changed.')
    const [rule] = await tx`select id from cms_rules where id=150 and status='active' and subscription_price=40 and subscription_currency='BDT'`
    if (!rule) throw new Error('Active Tournament BDT 40 rule required.')
    const config = { ...source.config, image: '/banners/campaign/starcom-301.png', poster: '', layout: 'image-login' }
    const [vendor] = await tx`insert into campaign_adnetwork
      (name,description,company_id,enabled,callback_enabled,click_id_name,passback_url,created_at,updated_at)
      values ('Starcom 301 staging','Signed POST only; local workflow test',15,true,false,'click_id','',
      (now() at time zone 'Asia/Dhaka'),(now() at time zone 'Asia/Dhaka')) returning id`
    const [landing] = await tx`insert into campaign_landings(name,config) values ('Starcom 301 staging',${tx.json(config)}) returning id`
    await tx`insert into campaign_campaign
      (id,name,service,company_id,campaign_type,status,payout,conversion_count,slug,event_id,landing_id,vendor_id,lifecycle,lookback_days,payout_currency,legacy_routes,created_at,updated_at)
      values (301,${source.name},15,15,'Acquisition','active',0.3,0,${source.slug},150,${landing.id},${vendor.id},'draft',7,'USD',false,
      (now() at time zone 'Asia/Dhaka'),(now() at time zone 'Asia/Dhaka'))`
    const data = { id:301,name:source.name,slug:source.slug,event_id:150,landing_id:Number(landing.id),vendor_id:Number(vendor.id),
      config,lookback_days:7,start_at:source.start_at,end_at:source.end_at,legacy_routes:false }
    const [revision] = await tx`insert into campaign_revisions(campaign_id,data,actor_id) values (301,${tx.json(data)},null) returning id`
    await tx`update campaign_campaign set lifecycle='published',published_revision_id=${revision.id} where id=301`
    await tx`select setval(pg_get_serial_sequence('campaign_campaign','id'),greatest((select max(id) from campaign_campaign),nextval(pg_get_serial_sequence('campaign_campaign','id'))))`
  })
  console.log('Staging campaign 301 published; event 150, BDT 40, generic GET disabled.')
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Staging setup failed.')
  process.exitCode = 1
} finally {
  await sql.end()
}
