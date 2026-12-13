export const dynamic = 'force-static';

// Reputable AI crawlers / assistants we explicitly address. Quizard wants to be
// discoverable and citable, so these are allowed to crawl — while the
// Content-Signal directive expresses that the content may be indexed and used
// to ground AI answers, but not used for model training.
const AI_BOTS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-Web',
  'anthropic-ai',
  'PerplexityBot',
  'Perplexity-User',
  'Google-Extended',
  'Applebot-Extended',
  'Amazonbot',
  'CCBot',
  'Meta-ExternalAgent',
  'cohere-ai',
  'DuckAssistBot',
  'YouBot',
  'Bytespider',
  'Diffbot',
];

// Content Signals Policy (Cloudflare / contentsignals.org). Expresses how
// automated clients may use the content — independent of crawl access above.
const CONTENT_SIGNAL = 'search=yes, ai-train=no, ai-input=yes';

// Keep Next.js assets crawlable so search engines can render public pages.
const DISALLOW = ['/private/', '/api/', '/admin/'];

function group(userAgents) {
  const lines = userAgents.map((ua) => `User-agent: ${ua}`);
  // Content-Signal must live inside each group, because a crawler obeys only its
  // most specific matching group and ignores the wildcard group entirely.
  lines.push(`Content-Signal: ${CONTENT_SIGNAL}`);
  lines.push('Allow: /');
  for (const path of DISALLOW) lines.push(`Disallow: ${path}`);
  return lines.join('\n');
}

const BODY = `# robots.txt for quizard.live
#
# Content-Signal expresses how this site's content may be used by automated
# clients (Content Signals Policy, https://contentsignals.org):
#   search=yes     may be used to build a search index
#   ai-train=no    may NOT be used to train generative AI models
#   ai-input=yes   may be used as input for AI answers (RAG / grounding)

${group(['*'])}

${group(AI_BOTS)}

Host: https://quizard.live
Sitemap: https://quizard.live/sitemap.xml
`;

export async function GET() {
  return new Response(BODY, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
}
