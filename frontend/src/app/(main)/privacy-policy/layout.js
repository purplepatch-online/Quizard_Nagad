import { seoData } from "../../../helper/seoData";

export const metadata = {
  title: seoData.privacy.title,
  description: seoData.privacy.description,
  keywords: seoData.privacy.keywords,
  alternates: {
    canonical: '/privacy-policy',
  },
  openGraph: {
    title: seoData.privacy.title,
    description: seoData.privacy.description,
    url: '/privacy-policy',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: seoData.privacy.title,
    description: seoData.privacy.description,
  }
};

export default function Layout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seoData.privacy.jsonLd || {}) }}
      />
      {children}
    </>
  );
}
