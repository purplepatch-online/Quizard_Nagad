const fs = require('fs');
const path = require('path');

const srcApp = 'd:/office/quiz/bkash/nextjs/quizard-next/src/app';

const mapping = [
  { route: '(main)/leaderboard', key: 'leader' },
  { route: '(main)/winner', key: 'winner' },
  { route: '(main)/profile', key: 'profile' },
  { route: '(main)/referral', key: 'referral' },
  { route: '(main)/help', key: 'help' },
  { route: '(main)/rewards', key: 'rewards' },
  { route: '(main)/terms', key: 'tc' },
  { route: '(main)/tournaments', key: 'tournaments' },
  { route: 'campaign', key: 'campaign' },
  { route: 'campaign2', key: 'campaign2' },
  { route: 'campaign3', key: 'campaign3' },
  { route: 'campaign4', key: 'campaign4' },
  { route: 'campaign5', key: 'campaign5' },
  { route: 'campaign6', key: 'campaign6' },
  { route: 'campaign7', key: 'campaign7' },
  { route: 'quiz', key: 'quiz' },
  { route: '(main)/category', key: 'category' },
  { route: '(main)/result', key: 'result' },
  { route: '(main)/subscription', key: 'subscription' },
  { route: '(main)/trial', key: 'trial' },
  { route: '(main)/wordly', key: 'wordly' }
];

for (const { route, key } of mapping) {
  const dirPath = path.join(srcApp, route);
  const layoutPath = path.join(dirPath, 'layout.js');
  
  // Depth computation for import path
  const depth = route.split('/').length + 1; // +1 for 'app'
  const relativePath = '../'.repeat(depth) + 'helper/seoData';

  if (!fs.existsSync(dirPath)) {
    console.log(`Directory does not exist: ${dirPath}`);
    continue;
  }

  const urlPath = '/' + route.replace('(main)/', '');

  const content = `import { seoData } from "${relativePath}";

export const metadata = {
  title: seoData.${key}.title,
  description: seoData.${key}.description,
  keywords: seoData.${key}.keywords,
  alternates: {
    canonical: '${urlPath}',
  },
  openGraph: {
    title: seoData.${key}.title,
    description: seoData.${key}.description,
    url: '${urlPath}',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: seoData.${key}.title,
    description: seoData.${key}.description,
  }
};

export default function Layout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seoData.${key}.jsonLd || {}) }}
      />
      {children}
    </>
  );
}
`;

  fs.writeFileSync(layoutPath, content, 'utf8');
  console.log(`Created ${layoutPath}`);
}

