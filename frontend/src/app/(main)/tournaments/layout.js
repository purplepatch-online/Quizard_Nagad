import { seoData } from "../../../helper/seoData";

export const metadata = {
  title: seoData.tournaments.title,
  description: seoData.tournaments.description,
  keywords: seoData.tournaments.keywords,
  alternates: {
    canonical: '/tournaments',
  },
  openGraph: {
    title: seoData.tournaments.title,
    description: seoData.tournaments.description,
    url: '/tournaments',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: seoData.tournaments.title,
    description: seoData.tournaments.description,
  }
};

export default function Layout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seoData.tournaments.jsonLd || {}) }}
      />
      {children}
    </>
  );
}
