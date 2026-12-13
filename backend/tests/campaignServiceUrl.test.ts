import { expect,test } from 'bun:test'
import sql from '../src/db'
import { resolveLanding } from '../src/lib/campaigns'
import { migrateCampaignServiceUrls } from '../scripts/migrateCampaignServiceUrls'

test('service campaign URLs persist, resolve the published event and reject mismatched paths',async()=>{
 const rollback=Error('rollback campaign URL fixtures')
 try{await sql.begin(async tx=>{
  await tx.unsafe('set local search_path=pg_temp,public')
  await tx.unsafe('create temporary table campaign_campaign(id bigint primary key,service int,lifecycle text,published_revision_id bigint) on commit drop')
  await tx.unsafe('create temporary table campaign_revisions(id bigint primary key,data jsonb) on commit drop')
  await migrateCampaignServiceUrls(tx)
  await migrateCampaignServiceUrls(tx)
  const snapshot={name:'Service Campaign',slug:'service-campaign',url_mode:'subscription-service',subscription_service_type:'Gaza',event_id:157,config:{layout:'image',image:'/test.png'}}
  await tx`insert into campaign_revisions(id,data) values(1,${tx.json(snapshot)})`
  await tx`insert into campaign_campaign(id,service,lifecycle,published_revision_id,url_mode) values(295,15,'published',1,'subscription-service')`
  const catalog=async()=>[{id:157,subscription_service_type:'Gaza'}]
  const resolved=await resolveLanding('tournaments/Gaza',295,false,tx,catalog)
  expect(resolved).toMatchObject({id:295,event_id:157,state:'active',config:{image:'/test.png'}})
  expect(resolved.rule.subscription_service_type).toBe('Gaza')
  // Singular /tournament/Gaza also resolves for backward compatibility
  expect(await resolveLanding('tournament/Gaza',295,false,tx,catalog)).toMatchObject({id:295,event_id:157})
  await expect(resolveLanding('tournaments/BCS',295,false,tx,catalog)).rejects.toThrow('does not match')
  await expect(resolveLanding('tournament/BCS',295,false,tx,catalog)).rejects.toThrow('does not match')
  expect(await resolveLanding('service-campaign',295,true,tx,catalog)).toMatchObject({event_id:157})
  // Editing draft mode does not affect published revision resolution.
  await tx`update campaign_campaign set url_mode='design' where id=295`
  expect(await resolveLanding('tournaments/Gaza',295,false,tx,catalog)).toMatchObject({event_id:157})
  expect(await resolveLanding('tournament/Gaza',295,false,tx,catalog)).toMatchObject({event_id:157})
  await tx`update campaign_campaign set lifecycle='paused' where id=295`
  expect(await resolveLanding('tournaments/Gaza',295,false,tx,catalog)).toBeNull()
  throw rollback
 })}catch(e){if(e!==rollback)throw e}
})
