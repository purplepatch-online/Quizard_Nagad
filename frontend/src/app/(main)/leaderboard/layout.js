import { seoData } from "../../../helper/seoData";

export const metadata = {
  title: seoData.leader.title,
  description: seoData.leader.description,
  keywords: seoData.leader.keywords,
  alternates: {
    canonical: '/leaderboard',
  },
  openGraph: {
    title: seoData.leader.title,
    description: seoData.leader.description,
    url: '/leaderboard',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: seoData.leader.title,
    description: seoData.leader.description,
  }
};

export default function Layout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seoData.leader.jsonLd || {}) }}
      />
      {children}
    </>
  );
}
