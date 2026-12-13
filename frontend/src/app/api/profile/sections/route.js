import {getProfileExtraData} from '@/lib/profile';
import {getPlayingHistory} from '@/lib/quiz';
import {getAuthToken} from '@/lib/action';
export const dynamic = 'force-dynamic';
export async function GET(request) {
  const token = await getAuthToken();
  if (!token) return Response.json({error: 'Unauthorized'}, {status: 401});
  const section = new URL(request.url).searchParams.get('section');
  if (!['extras', 'history'].includes(section)) return Response.json({error: 'Unknown profile section'}, {status: 400});
  const data = section === 'extras' ? await getProfileExtraData() : await getPlayingHistory(15, 1, 5);
  return Response.json(data, {status: data && !data.error ? 200 : 502, headers: {'Cache-Control': 'private, no-store'}});
}
