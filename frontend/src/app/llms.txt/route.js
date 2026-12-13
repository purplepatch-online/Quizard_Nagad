export const dynamic = 'force-static';

const BASE_URL = 'https://quizard.live';

// llms.txt per https://llmstxt.org — an H1 project name, a blockquote summary,
// then `##` sections whose bodies are lists of markdown links (with optional
// notes) pointing to clean, LLM-friendly resources.
const LLMS_TXT = `# Quizard

> Quizard (কুইজার্ড) is a free and premium online quiz and trivia platform for Bangladesh, playable in both English and Bangla directly in the browser — no app download required. Players test their general knowledge across categories like GK, sports, and current affairs, join live tournaments, climb the leaderboard, and win rewards.

## Core

- [Markdown homepage](${BASE_URL}/index.md): Structured markdown summary of Quizard, including an FAQ and links to key pages.
- [Homepage](${BASE_URL}/): Main landing page. Also serves markdown to clients sending \`Accept: text/markdown\` or requesting \`/?format=md\`.
- [Play quiz](${BASE_URL}/quiz): Start an online quiz session.
- [Tournaments](${BASE_URL}/tournaments): Live, scheduled trivia tournaments.

## Categories & campaigns

- [Other services](${BASE_URL}/other-services): Browse quiz topics and services.
- [Campaigns](${BASE_URL}/campaign): Special quiz campaigns and offers.
- [Leaderboard](${BASE_URL}/leaderboard): Top-ranked quiz players.
- [Winners](${BASE_URL}/winner): Recent competition winners.

## Account & help

- [Rewards](${BASE_URL}/rewards): View and claim earned prizes.
- [Refer & earn](${BASE_URL}/referral): Invite friends and earn rewards.
- [Help & support](${BASE_URL}/help): Frequently asked questions and support.
- [Terms & conditions](${BASE_URL}/terms): Rules and policies for using Quizard.

## Optional

- [Sitemap](${BASE_URL}/sitemap.xml): Full list of indexable URLs.
- [robots.txt](${BASE_URL}/robots.txt): Crawler rules, including explicit AI bot policy.
`;

export async function GET() {
  return new Response(LLMS_TXT, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
}
