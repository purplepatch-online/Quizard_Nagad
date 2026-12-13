import { seoData } from '../../helper/seoData';

export const dynamic = 'force-static';

const BASE_URL = 'https://quizard.live';

// Curated list of the main public routes (mirrors src/app/sitemap.js) with
// human-readable labels so LLM crawlers get a navigable map of the site.
const KEY_PAGES = [
  ['Home', ''],
  ['Play Quiz', '/quiz'],
  ['Tournaments', '/tournaments'],
  ['Leaderboard', '/leaderboard'],
  ['Winners', '/winner'],
  ['Rewards', '/rewards'],
  ['Refer & Earn', '/referral'],
  ['Campaigns', '/campaign'],
  ['Other Services', '/other-services'],
  ['Help & Support', '/help'],
  ['Terms & Conditions', '/terms'],
];

function buildHomeMarkdown(home) {
  const lines = [];

  lines.push(`# ${home.title}`);
  lines.push('');
  lines.push(`> ${home.description}`);
  lines.push('');

  lines.push('## What is Quizard');
  lines.push('');
  lines.push(
    'Quizard is an online quiz and trivia platform for Bangladesh, playable ' +
      'in both English and Bangla directly in your browser — no app download ' +
      'required. Test your general knowledge across categories like GK, ' +
      'Sports, Current Affairs, and more, climb the leaderboard, join live ' +
      'tournaments, and win rewards.'
  );
  lines.push('');

  // FAQ, sourced from the FAQPage JSON-LD block in seoData.home.jsonLd.
  const faq = Array.isArray(home.jsonLd)
    ? home.jsonLd.find((entry) => entry['@type'] === 'FAQPage')
    : null;
  if (faq && Array.isArray(faq.mainEntity) && faq.mainEntity.length) {
    lines.push('## FAQ');
    lines.push('');
    for (const item of faq.mainEntity) {
      lines.push(`### ${item.name}`);
      lines.push('');
      lines.push(item.acceptedAnswer?.text ?? '');
      lines.push('');
    }
  }

  lines.push('## Key pages');
  lines.push('');
  for (const [label, path] of KEY_PAGES) {
    lines.push(`- [${label}](${BASE_URL}${path})`);
  }
  lines.push('');

  return lines.join('\n');
}

export async function GET() {
  const body = buildHomeMarkdown(seoData.home);
  return new Response(body, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
}
