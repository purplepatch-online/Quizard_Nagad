import { seoData } from "../../../helper/seoData";

export const metadata = {
  title: seoData.rewards.title,
  description: seoData.rewards.description,
  keywords: seoData.rewards.keywords,
  alternates: {
    canonical: '/rewards',
  },
  openGraph: {
    title: seoData.rewards.title,
    description: seoData.rewards.description,
    url: '/rewards',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: seoData.rewards.title,
    description: seoData.rewards.description,
  }
};

export default function Layout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seoData.rewards.jsonLd || {}) }}
      />
      {children}
    </>
  );
}
