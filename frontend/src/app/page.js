import HomeClientView from '../components/HomeClientView';

export const dynamic = 'force-static';

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || 'https://cms.quizard.live';

async function getInitialContentFeed() {
  try {
    const response = await fetch(`${BASE_URL}/api/v1/content?limit=10`, {
      next: { revalidate: 30, tags: ['content-feed'] },
    });
    if (!response.ok) return null;
    const data = await response.json();
    return Array.isArray(data?.items) ? data : null;
  } catch {
    return null;
  }
}

export default async function HomePage() {
  const initialContentFeed = await getInitialContentFeed();
  return <HomeClientView initialContentFeed={initialContentFeed} />;
}
