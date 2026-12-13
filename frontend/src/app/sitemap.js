export const revalidate = 3600;

export default async function sitemap() {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://quizard.live';
  const apiBase = process.env.NEXT_PUBLIC_BASE_URL || 'http://127.0.0.1:5001';

  const staticRoutes = [
    '',
    '/leaderboard',
    '/winner',
    '/profile',
    '/referral',
    '/trial',
    '/help',
    '/campaign',
    '/rewards',
    '/terms',
    '/privacy-policy',
    '/quiz',
    '/other-services',
    '/tournaments/islamic-quiz',
    '/tournaments/sports',
    '/tournaments/brain-power',
    '/tournaments/eid-tournament'
  ].map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: route === '' || route.startsWith('/quiz') ? 'daily' : 'weekly',
    priority: route === '' ? 1.0 : 0.7,
  }));

  let articleRoutes = [];
  try {
    const res = await fetch(`${apiBase}/api/v1/content/sitemap`, {
      next: { revalidate: 3600 },
    });
    if (res.ok) {
      const data = await res.json();
      const items = data.items || [];
      articleRoutes = items.map((item) => ({
        url: `${baseUrl}/content/${encodeURIComponent(item.slug)}`,
        lastModified: item.lastModified ? new Date(item.lastModified) : new Date(),
        changeFrequency: 'weekly',
        priority: 0.9,
      }));
    } else {
      const fallback = await fetch(`${apiBase}/api/v1/content?limit=50`, {
        next: { revalidate: 3600 },
      });
      if (fallback.ok) {
        const data = await fallback.json();
        articleRoutes = (data.items || []).map((item) => ({
          url: `${baseUrl}/content/${encodeURIComponent(item.slug || item.id)}`,
          lastModified: item.publishedAt ? new Date(item.publishedAt) : new Date(),
          changeFrequency: 'weekly',
          priority: 0.9,
        }));
      }
    }
  } catch (err) {
    console.error('Failed to load articles for sitemap:', err);
  }

  return [...staticRoutes, ...articleRoutes];
}

