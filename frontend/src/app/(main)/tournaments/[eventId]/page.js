import { notFound } from 'next/navigation';
import TournamentDetailPage from '@/components/TournamentDetailPage/TournamentDetailPage';
import CampaignPageServer from '@/components/Campaign/CampaignPageServer';

export const dynamic = 'force-dynamic';

export default async function Tournament({ params, searchParams }) {
  const { eventId } = await params;
  const query = (await searchParams) || {};
  const id = Number(eventId);

  // If numeric event ID and no campaign QCID query, render normal tournament detail
  if (Number.isSafeInteger(id) && id >= 1 && !query.qcid) {
    return <TournamentDetailPage eventId={id} />;
  }

  // Non-numeric service name (e.g. Gaza, BCS) or campaign QCID link
  if (!eventId || eventId.length > 100 || /[\/\\?#\x00-\x1f\x7f]/.test(eventId) || eventId === '.' || eventId === '..') {
    notFound();
  }

  return <CampaignPageServer path={`tournaments/${eventId}`} searchParams={searchParams} />;
}
