import { isEventSubscribed, visibleEvents } from './eventCatalog.js';

export function getUnsubscribeOptions(events = [], player = {}, today) {
  const homepageEvents = visibleEvents(events, today);
  const visibleIds = new Set(homepageEvents.map(event => event.id));
  // An ended or disabled event can still have recurring billing to cancel.
  const otherSubscriptions = events.filter(event => !visibleIds.has(event.id)
    && Number(event.subscription_price) > 0 && isEventSubscribed(event, player));
  return [...homepageEvents, ...otherSubscriptions]
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
    .map(event => {
      const isFree = !(Number(event.subscription_price) > 0);
      return {
        eventId: event.id, name: event.name, serviceType: event.serviceType,
        isFree,
        canCancel: !isFree && Boolean(event.serviceType) && isEventSubscribed(event, player),
      };
    });
}
