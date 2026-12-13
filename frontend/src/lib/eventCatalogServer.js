import 'server-only';
import { cache } from 'react';
import { CATALOG_TAG, normalizeEvent } from './eventCatalog';

export const getEventCatalog = cache(async () => {
  const response = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL || 'https://cms.quizard.live'}/api/event-catalog?portal=15`, {
    next: { revalidate: 60, tags: [CATALOG_TAG] }, signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error('Event catalog unavailable');
  const rules = await response.json();
  if (!Array.isArray(rules)) throw new Error('Invalid event catalog');
  return rules.map(normalizeEvent);
});
