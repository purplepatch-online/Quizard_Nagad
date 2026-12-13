export const ANALYTICS_SECTIONS = ['overview','revenue','subscriptions','gameplay','content','users','retention','winners','prizes','campaigns','referrals','rewards','operations','exports'];
export const DEFAULT_TOPICS = { revenue:'overview',subscriptions:'overview',gameplay:'overview',content:'overview',retention:'activity',winners:'daily',prizes:'disbursements',campaigns:'funnel',referrals:'overview',rewards:'xp',operations:'jobs' };
const keys = ['section','topic','from','to','event_id','campaign_id','vendor_id','provider','currency','status','q','category','band','subscription','page','page_size','sort','order','group_by','compare','include_test','as_of','search','limit','sort_by','sort_order','user_id','detail_tab','daily_date','email_preview'];
export function analyticsQuery(params = {}) {
 const query = {};
 for (const key of keys) {
  const value = Array.isArray(params[key]) ? params[key][0] : params[key];
  if (typeof value === 'string' && value.trim() && value !== 'ALL') query[key] = value.trim();
 }
 query.section = ANALYTICS_SECTIONS.includes(query.section) ? query.section : 'overview';
 for(const key of ['page','page_size','limit','user_id','event_id','campaign_id','vendor_id']) if(query[key] && (!/^\d+$/.test(query[key]) || !Number.isSafeInteger(Number(query[key])) || Number(query[key]) < 1)) delete query[key];
 if(query.page) query.page=String(Math.min(Number(query.page),100000));
 for(const key of ['limit','page_size']) if(query[key]) query[key]=String(Math.min(Number(query[key]),100));
 if(query.detail_tab && !['rating','subscriptions','plays','xp'].includes(query.detail_tab)) delete query.detail_tab;
 return query;
}
export function analyticsHref(current = {}, updates = {}) {
 let merged = {...current,...updates};
 if(updates.section && updates.section !== current.section) {
  merged = Object.fromEntries(['from','to','page_size','group_by','compare','include_test'].filter(key=>current[key]).map(key=>[key,current[key]]));
  merged.section=updates.section;
 }
 const query=analyticsQuery(merged);
 return `/admin/analytics?${new URLSearchParams(query)}`;
}
export function reportPath(query) {
 return query.topic ? `${query.section}/${query.topic}` : DEFAULT_TOPICS[query.section] ? `${query.section}/${DEFAULT_TOPICS[query.section]}` : query.section;
}
