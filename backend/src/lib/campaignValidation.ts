export const uuid = (value: unknown) => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
export const positiveId = (value: unknown) => Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : null
export const campaignEventId = (campaignId: unknown, configuredEventId: unknown, path?: unknown) =>
 Number(campaignId) === 289 && (path === 'tournament/BCS' || path === 'tournaments/BCS') ? 149 : [177, 288, 281].includes(Number(campaignId)) ? 150 : Number(configuredEventId)
export const text = (v: unknown, max = 500) => String(v ?? '').trim().slice(0, max)
const reservedCampaignSlugs = new Set(['tournament', 'tournaments'])
export const campaignSlugFromName = (value: unknown) => {
 const slug = text(value, 200).normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90).replace(/-+$/g, '')
 const candidate=slug||'campaign'
 return reservedCampaignSlugs.has(candidate)?`${candidate}-campaign`:candidate
}
export async function allocateUniqueCampaignSlug(base: string, isTaken: (candidate: string) => Promise<boolean>) {
 let candidate=base,suffix=2
 while(await isTaken(candidate)){
  candidate=`${base.slice(0,Math.max(1,95-String(suffix).length))}-${suffix++}`
  if(suffix>10000)throw new Error('Could not allocate a unique campaign URL. Choose a different name.')
 }
 return candidate
}
export const mediaUrl = (v: unknown) => {
 const s = text(v, 2000)
 if (s && !(/^\/[^/\\]/.test(s) || /^https:\/\//.test(s))) throw new Error('Assets must use HTTPS or a local /path.')
 return s
}
export const dateTime = (value: unknown) => {
 if (!value) return null
 const s = text(value)
 if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(s) || Number.isNaN(Date.parse(s + '+06:00'))) throw new Error('Use a valid Asia/Dhaka date and time.')
 if (new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(s+'+06:00')) !== s.slice(0,10)) throw new Error('Invalid calendar date.')
 return s
}
export function landingConfig(body: any) {
 if (!['image','image-login','video'].includes(body.layout)) throw new Error('Choose an image or video layout.')
 const color = text(body.accent || '#7c3aed')
 if (!/^#[0-9a-f]{6}$/i.test(color)) throw new Error('Use a six-digit accent color.')
 return { layout:body.layout, heading:text(body.heading,200), description:text(body.description,4000),
  image:mediaUrl(body.image), video:mediaUrl(body.video), poster:mediaUrl(body.poster),
  cta:text(body.cta || 'খেলুন',100), accent:color, rules:body.rules !== false,
  title:text(body.title,200), metadataDescription:text(body.metadataDescription,400), autoplay:body.autoplay === true }
}
export function campaignInput(body: any) {
 const url_mode=body.url_mode||'design'
 if(!['design','subscription-service'].includes(url_mode))throw Error('Choose a valid campaign URL format.')
 const slug = text(body.slug,100)
 const name = text(body.name,200), event = positiveId(body.event_id), landing = positiveId(body.landing_id)
 if (!name || !event || !landing) throw new Error('Name, event and landing are required.')
 if (slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error('Slug must contain lowercase letters, numbers and hyphens.')
 if (reservedCampaignSlugs.has(slug)) throw new Error('That slug is reserved by a Quizard page.')
 const start = dateTime(body.start_at), end = dateTime(body.end_at)
 if (start && end && start >= end) throw new Error('End time must follow start time.')
 const days = Number(body.lookback_days ?? 30), payout = Number(body.payout || 0)
 if (!Number.isInteger(days) || days < 1 || days > 90 || !Number.isFinite(payout) || payout < 0) throw new Error('Invalid payout or attribution period.')
 const currency = text(body.payout_currency || 'USD').toUpperCase()
 if (!['USD','BDT'].includes(currency)) throw new Error('Payout currency must be USD or BDT.')
 return { name,slug,url_mode,event_id:event,landing_id:landing,vendor_id:positiveId(body.vendor_id),start_at:start,end_at:end,
  lookback_days:days,payout,payout_currency:currency,campaign_type:text(body.campaign_type || 'Acquisition',100) }
}
export function recipients(body: any) {
 const emails = Array.isArray(body) ? body : String(body || '').split(/[,\n]/)
 const list = [...new Set(emails.map((v:any)=>text(v,254).toLowerCase()).filter(Boolean))]
 if (!list.length || list.length > 50 || list.some(v=>! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))) throw new Error('Enter 1–50 valid email addresses.')
 return list
}
export const campaignState = (c:any, instant = Date.now()) => {
 if (c.lifecycle !== 'published') return 'unavailable'
 const parse = (s:any) => s ? Date.parse(String(s).replace(' ', 'T').replace(/Z$/, '') + '+06:00') : null
 if (c.start_at && instant < Number(parse(c.start_at))) return 'upcoming'
 if (c.end_at && instant >= Number(parse(c.end_at))) return 'ended'
 return 'active'
}

export function subscriptionServicePath(value:unknown){
 const service=String(value??'').trim()
 if(!service||service.length>100||/[\/\\?#\x00-\x1f\x7f]/.test(service)||service==='.'||service==='..')throw Error('Choose quiz rules with a valid subscription service name.')
 return `tournaments/${service}`
}
