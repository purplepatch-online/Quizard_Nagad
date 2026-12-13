export const dynamic = 'force-static';

const BASE_URL = 'https://quizard.live';

// Agent Skills manifest. Honest preview: quizard.live does not yet offer
// programmatically invocable skills, so `skills` is empty and `status` is
// "planned". `documentation` points to real, published resources.
const SKILLS_INDEX = {
  name: 'Quizard Agent Skills',
  description:
    'Planned catalog of programmatic skills for Quizard. None are published ' +
    'yet; this manifest exists for discovery only.',
  version: '0.0.0',
  status: 'planned',
  provider: {
    name: 'Quizard',
    url: BASE_URL,
  },
  documentation: `${BASE_URL}/llms.txt`,
  skills: [],
};

export async function GET() {
  return new Response(JSON.stringify(SKILLS_INDEX, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
}
