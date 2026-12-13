'use client';
import useEventCatalog from './useEventCatalog';
export default function useQuizRule(eventId) {
  const { byId } = useEventCatalog();
  return { rule: byId[Number(eventId)] || null, loading: false, error: '' };
}
