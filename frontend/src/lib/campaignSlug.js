export function slugifyCampaignName(value) {
  const slug = String(value || '').normalize('NFKD').toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 90).replace(/-+$/g, '') || 'campaign'
  return slug === 'tournament' ? 'tournament-campaign' : slug
}

export function canonicalCampaignPath(slug) {
  const safeSlug = String(slug || '').trim()
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(safeSlug) || safeSlug === 'tournament') {
    throw new Error('A saved campaign with a valid unique slug is required.')
  }
  return `/campaign/${encodeURIComponent(safeSlug)}`
}

export function campaignPublicPath({ id, slug, landingName, urlMode, subscriptionService }) {
  if (id == null || id === '') {
    throw new Error('Save the campaign to generate a QCID link.')
  }
  if (urlMode === 'subscription-service') {
    const service=String(subscriptionService || '').trim()
    if (!service || service.length>100 || /[\/\\?#\x00-\x1f\x7f]/.test(service) || service==='.' || service==='..') return ''
    return `/tournaments/${encodeURIComponent(service)}?qcid=${encodeURIComponent(String(id))}`
  }
  const design = String(landingName || '').match(/\bcampaign\s*(\d+)\b/i)
  const designNumber = design ? Number(design[1]) : null
  const route = designNumber === 1
    ? '/campaign'
    : designNumber >= 2 && designNumber <= 11
      ? `/campaign${designNumber}`
      : canonicalCampaignPath(slug)

  const params = new URLSearchParams({ qcid: String(id) })
  return `${route}?${params.toString()}`
}
