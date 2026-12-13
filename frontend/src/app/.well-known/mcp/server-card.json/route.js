export const dynamic = 'force-static';

const BASE_URL = 'https://quizard.live';

// MCP server discovery card. Honest preview: quizard.live does not yet run a
// live MCP server, so `status` is "planned" and no transport endpoint is
// advertised (an agent must not try to connect to something that isn't there).
// `documentation` and `apiDescription` point to real, published resources.
const SERVER_CARD = {
  name: 'quizard',
  title: 'Quizard MCP Server',
  description:
    'Planned Model Context Protocol server for Quizard — intended to expose ' +
    'public quiz content (categories, tournaments, leaderboard) to AI agents. ' +
    'Not yet live; this card exists for discovery only.',
  version: '0.0.0',
  status: 'planned',
  provider: {
    name: 'Quizard',
    url: BASE_URL,
  },
  documentation: `${BASE_URL}/llms.txt`,
  apiDescription: `${BASE_URL}/openapi.json`,
  // No live transport yet. When the server is stood up, populate `transport`
  // with e.g. { "type": "streamable-http", "url": "https://mcp.quizard.live" }.
  transport: null,
  capabilities: {
    tools: [],
    resources: [],
    prompts: [],
  },
};

export async function GET() {
  return new Response(JSON.stringify(SERVER_CARD, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
}
