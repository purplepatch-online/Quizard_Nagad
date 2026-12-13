export const dynamic = 'force-static';

const BASE_URL = 'https://quizard.live';

// RFC 9727 API Catalog, expressed as an RFC 9264 linkset. `service-desc` points
// to the machine-readable OpenAPI description; `service-doc` points to human/LLM
// oriented documentation.
const CATALOG = {
  linkset: [
    {
      anchor: `${BASE_URL}/`,
      'service-desc': [
        {
          href: `${BASE_URL}/openapi.json`,
          type: 'application/vnd.oai.openapi+json;version=3.1',
          title: 'Quizard Public Content API (OpenAPI 3.1)',
        },
      ],
      'service-doc': [
        {
          href: `${BASE_URL}/llms.txt`,
          type: 'text/markdown',
          title: 'llms.txt',
        },
        {
          href: `${BASE_URL}/index.md`,
          type: 'text/markdown',
          title: 'Homepage (markdown)',
        },
      ],
    },
  ],
};

export async function GET() {
  return new Response(JSON.stringify(CATALOG, null, 2), {
    headers: {
      'Content-Type': 'application/linkset+json',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
}
