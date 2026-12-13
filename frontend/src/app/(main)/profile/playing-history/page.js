import React from 'react';
import { getPlayingHistory } from '../../../../lib/quiz';
import PlayingHistoryPage from '../../../../components/Profile/PlayingHistoryPage/PlayingHistoryPage';

export const dynamic = 'force-dynamic';

export default async function Page({ searchParams }) {
  const params = await searchParams;
  const page = Number(params?.page ?? 1);
  const history = await getPlayingHistory(15, page, 10);
  return <PlayingHistoryPage initialData={history} />;
}
