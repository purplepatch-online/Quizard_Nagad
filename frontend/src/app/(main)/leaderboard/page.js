import { getEventCatalog } from '@/lib/eventCatalogServer';
import { visibleEvents } from '@/lib/eventCatalog';
import React, { Suspense } from "react";
import Leaderboard from "../../../components/Leaderboard/Leaderboard.js";
import PageLoader from "../../../components/Common/PageLoader";
import { getLeaderboard } from "../../../lib/quiz.js";

export const dynamic = "force-dynamic";

export default async function LeaderboardPage({ searchParams }) {
  const sp = await searchParams;
  const category = sp?.category || "islamic";
  const events=visibleEvents(await getEventCatalog());
  const selected=events.find(event=>event.key===category) || events[0];
  const initialLeaderboard=selected ? await getLeaderboard(selected.id,15) : [];

  return (
    <Suspense fallback={<PageLoader />}>
      <Leaderboard initialCategory={selected?.key || category} initialLeaderboard={initialLeaderboard} />
    </Suspense>
  );
}
