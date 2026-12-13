'use client';
import { useContext, useMemo } from 'react';
import { dataContext } from '@/context/DataContext';
import { dhakaDate, visibleEvents } from '@/lib/eventCatalog';

export default function useEventCatalog() {
  const { events = [], playerData } = useContext(dataContext);
  const today=dhakaDate();
  const catalog=useMemo(() => ({ events, activeEvents: visibleEvents(events,today), playerData,
    categories: events.map(event => ({ ...event, id: event.key })),
    byId: Object.fromEntries(events.map(event => [event.id, event])),
  }), [events,today]);
  return {...catalog,playerData};
}
