import { redirect } from 'next/navigation';
import { getEventCatalog } from '@/lib/eventCatalogServer';
import { visibleEvents, eventHref, eventAvailability } from '@/lib/eventCatalog';
export default async function TournamentsPage() {
  const events=visibleEvents(await getEventCatalog());
  if(events.length) redirect(eventHref(events.find(event=>eventAvailability(event)==='playable') || events[0]));
  return <p className="p-6 text-sm text-slate-600">কোনো সক্রিয় টুর্নামেন্ট নেই।</p>;
}
