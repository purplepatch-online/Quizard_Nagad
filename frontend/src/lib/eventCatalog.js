import { QUIZ_BY_EVENT_ID } from '../config/quizConfig.js';

export const CATALOG_TAG = 'quiz-event-catalog';
const routes = { 34: 'islamic-quiz', 75: 'sports', 149: 'brain-power', 150: 'eid-tournament' };
const colors = ['#8b5cf6', '#10b981', '#f97316', '#0284c7', '#db2777'];
export function normalizeEvent(rule) {
  const eventId = Number(rule.id || 0);
  const legacy = QUIZ_BY_EVENT_ID[eventId];
  let presentation = {};
  try { presentation = JSON.parse(rule.theme || '{}'); } catch {}
  const color = /^#[0-9a-f]{6}$/i.test(presentation.color || '') ? presentation.color : legacy?.color || colors[eventId % colors.length];
  return { ...rule, id: eventId, eventId, status:String(rule.status || 'inactive').toLowerCase(), key: legacy?.id || `event-${eventId}`, name: rule.events,
    icon: presentation.icon || legacy?.icon || '🏆', color, strokeColor: color,
    badgeBg: `${color}22`, badgeText: color, border: `${color}66`,
    maxScore: Number(rule.question_set || 60), passingScore: Number(rule.passing_score || 0), roundsPerDay: Number(rule.round || 2),
    portalId: Number(rule.company_id || 15), serviceType: rule.subscription_service_type || legacy?.serviceType || `Event-${eventId}`,
    sortOrder: Number(presentation.order ?? ({157:0,34:1,75:2,149:3,150:4})[eventId] ?? 100+eventId),
    routeSlug: routes[eventId] || String(eventId), defaultInitialRating: legacy?.defaultInitialRating || 0,
    description: `প্রতিদিন ${Number(rule.round || 2)} রাউন্ড ${rule.events}`,
  };
}
export function dhakaDate(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
export function eventAvailability(event, today = dhakaDate()) {
  if (event.status !== 'active') return 'inactive';
  if (event.sdate && event.sdate > today) return 'upcoming';
  if (event.edate && event.edate < today) return 'ended';
  return 'playable';
}
export const visibleEvents = (events, today = dhakaDate()) => events.filter(event => ['upcoming', 'playable'].includes(eventAvailability(event, today))).sort((a,b)=>a.sortOrder-b.sortOrder || a.id-b.id);
export function isEventSubscribed(event, player = {}) {
  if (!event || eventAvailability(event) === 'upcoming') return false;
  if (player.isWhitelisted === true || Number(event.subscription_price || 0) <= 0) return true;
  if (Object.hasOwn(player.eventSubscriptions || {}, event.id)) return player.eventSubscriptions[event.id] === true;
  return ({ Daily: player.isSubscribe, Sports: player.isSubscribeSports, BCS: player.isSubscribeBcs, Tournament: player.isSubscribeTournament })[event.serviceType] === true;
}
export const eventHref = event => `/tournaments/${event.routeSlug || event.id}`;
