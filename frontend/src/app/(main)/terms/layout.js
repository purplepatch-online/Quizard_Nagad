import { seoData } from "../../../helper/seoData";

export const metadata = {
  title: seoData.tc.title,
  description: seoData.tc.description,
  keywords: seoData.tc.keywords,
  alternates: {
    canonical: '/terms',
  },
  openGraph: {
    title: seoData.tc.title,
    description: seoData.tc.description,
    url: '/terms',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: seoData.tc.title,
    description: seoData.tc.description,
  }
};

export default function Layout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seoData.tc.jsonLd || {}) }}
      />
      {children}
    </>
  );
}
