import { starcomCampaignIds } from './starcom'

export async function claimGenericCampaignCallback(db: any) {
  const excluded = starcomCampaignIds()
  return db.begin(async (tx: any) => {
    // Suppress old queued GET jobs too. Keep their records for reconciliation.
    if (excluded.length) await tx`update campaign_callback_jobs j set status='failed',
      error='Suppressed: this Starcom campaign uses the signed POST queue only.',
      updated_at=(now() at time zone 'Asia/Dhaka')
      where j.status='queued' and exists(select 1 from campaign_conversions c
        where c.id=j.conversion_id and c.campaign_id=any(${tx.array(excluded, 20)}))`
    const row = (await tx`select j.*,v.callback_hosts from campaign_callback_jobs j
      join campaign_adnetwork v on v.id=j.vendor_id
      left join campaign_conversions c on c.id=j.conversion_id
      where j.status='queued' and j.available_at <= (now() at time zone 'Asia/Dhaka')
        and v.callback_enabled and v.enabled
        and not coalesce(c.campaign_id=any(${tx.array(excluded, 20)}),false)
      order by j.id for update of j skip locked limit 1`)[0]
    if (row) await tx`update campaign_callback_jobs set status='sending',attempts=attempts+1,
      updated_at=(now() at time zone 'Asia/Dhaka') where id=${row.id}`
    return row
  })
}
