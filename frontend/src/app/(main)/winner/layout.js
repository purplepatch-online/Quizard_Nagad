import { seoData } from "../../../helper/seoData";

export const metadata = {
  title: seoData.winner.title,
  description: seoData.winner.description,
  keywords: seoData.winner.keywords,
  alternates: {
    canonical: '/winner',
  },
  openGraph: {
    title: seoData.winner.title,
    description: seoData.winner.description,
    url: '/winner',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: seoData.winner.title,
    description: seoData.winner.description,
  }
};

export default function Layout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seoData.winner.jsonLd || {}) }}
      />
      {children}
    </>
  );
}
