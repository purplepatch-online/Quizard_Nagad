import { seoData } from '../../../../helper/seoData';

const seo = seoData.islamicQuiz;

export const metadata = {
  title: seo.title,
  description: seo.description,
  keywords: seo.keywords,
  alternates: {
    canonical: '/tournaments/islamic-quiz',
  },
  openGraph: {
    title: seo.title,
    description: seo.description,
    url: '/tournaments/islamic-quiz',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: seo.title,
    description: seo.description,
  },
};

export default function Layout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seo.jsonLd) }}
      />
      {children}
    </>
  );
}
