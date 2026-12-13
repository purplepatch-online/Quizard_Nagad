import { seoData } from '../../../../helper/seoData';

const seo = seoData.sportsQuiz;

export const metadata = {
  title: seo.title,
  description: seo.description,
  keywords: seo.keywords,
  alternates: {
    canonical: '/tournaments/sports',
  },
  openGraph: {
    title: seo.title,
    description: seo.description,
    url: '/tournaments/sports',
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
