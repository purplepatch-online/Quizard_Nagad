import { seoData } from "../../../helper/seoData";

export const metadata = {
  title: seoData.trial.title,
  description: seoData.trial.description,
  keywords: seoData.trial.keywords,
  alternates: {
    canonical: '/trial',
  },
  openGraph: {
    title: seoData.trial.title,
    description: seoData.trial.description,
    url: '/trial',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: seoData.trial.title,
    description: seoData.trial.description,
  },
};

export default function Layout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seoData.trial.jsonLd || {}) }}
      />
      {children}
    </>
  );
}
